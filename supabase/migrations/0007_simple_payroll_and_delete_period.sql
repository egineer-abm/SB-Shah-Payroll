-- SB Shah Payroll - 0007 simple payroll pipeline and permanent period deletion
-- Pipeline: draft -> calculated -> finalized -> closed. Approval steps are removed.
-- Finalize confirms and locks a calculated period in one step.
-- Adds delete_payroll_period(uuid, text) to remove a period and all linked records.
-- Gives CEO, HR Officer and Accounts Officer a full single-person payroll cycle.
-- Safe to re-run.

-- 1. Simplify period statuses. Existing submitted/approved periods return to calculated.
alter table public.salary_periods drop constraint if exists salary_periods_status_chk;
update public.salary_periods
set status = 'calculated', submitted_at = null, submitted_by = null, approved_at = null, approved_by = null
where status in ('submitted', 'approved');
alter table public.salary_periods
  add constraint salary_periods_status_chk check (status in ('draft', 'calculated', 'finalized', 'closed'));

-- 2. Roles: remove approval and let each payroll role run the full cycle.
delete from public.role_permissions where permission_code = 'payroll.approve';
delete from public.permissions where code = 'payroll.approve';

update public.permissions set description = 'Create, calculate, edit and delete payroll periods' where code = 'payroll.prepare';
update public.permissions set description = 'Confirm and finalize payroll after review' where code = 'payroll.finalize';

-- CEO can view, verify and edit records in every module except user management.
insert into public.role_permissions (role_code, permission_code)
select 'ceo', code from public.permissions where code <> 'users.manage'
on conflict do nothing;

-- HR Officer can also finalize, pay, close, reopen and manage payroll settings.
-- Accounts Officer can also prepare payroll, manage salary and advances, reopen and manage payroll settings.
insert into public.role_permissions (role_code, permission_code) values
  ('hr_officer', 'payroll.finalize'),
  ('hr_officer', 'payroll.pay'),
  ('hr_officer', 'payroll.close'),
  ('hr_officer', 'payroll.reopen'),
  ('hr_officer', 'payroll.settings'),
  ('accounts_officer', 'payroll.prepare'),
  ('accounts_officer', 'payroll.salary.view'),
  ('accounts_officer', 'payroll.salary.manage'),
  ('accounts_officer', 'payroll.advances.manage'),
  ('accounts_officer', 'payroll.reopen'),
  ('accounts_officer', 'payroll.settings')
on conflict do nothing;

-- 3. Read helper no longer needs the approval permission.
create or replace function public.has_payroll_read()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.has_permission('payroll.reports.view')
      or public.has_permission('payroll.prepare')
      or public.has_permission('payroll.finalize')
      or public.has_permission('payroll.close')
      or public.has_permission('payroll.pay')
      or public.has_permission('payroll.salary.view')
      or public.has_permission('payroll.advances.view')
      or public.has_permission('payroll.slips.view');
$$;

-- 4. Remove the old approval functions so they cannot be called.
drop function if exists public.submit_payroll_period(uuid);
drop function if exists public.approve_payroll_period(uuid);
drop function if exists public.reject_payroll_period(uuid, text);

-- 5. Finalize directly from calculated after the user confirms.
create or replace function public.finalize_payroll_period(p_period_id uuid, p_request_id uuid default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_existing uuid;
  v_item public.salary_items;
  v_count integer := 0;
  v_net numeric := 0;
  v_invalid integer;
begin
  if not public.has_permission('payroll.finalize') then
    raise exception 'Permission denied: payroll.finalize' using errcode = '42501';
  end if;
  v_existing := public.claim_request(p_request_id, 'finalize');
  if v_existing is not null then
    return v_existing;
  end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status <> 'calculated' then
    raise exception 'Only a calculated period can be finalized. Current status: %', v_period.status;
  end if;

  for v_item in select * from public.salary_items where period_id = p_period_id and status = 'active' loop
    perform public.recalculate_salary_item(v_item.id);
    select * into v_item from public.salary_items where id = v_item.id;
    if v_item.net_payable < 0 then
      raise exception 'Cannot finalize: % has a negative net payable', v_item.employee_code_snapshot;
    end if;
    v_count := v_count + 1;
    v_net := v_net + v_item.net_payable;
  end loop;
  if v_count = 0 then raise exception 'Cannot finalize a period with no active salary items'; end if;

  select count(*) into v_invalid
  from public.advance_allocations aa
  join public.employee_advances ea on ea.id = aa.advance_id
  join public.salary_items si on si.id = aa.salary_item_id
  where si.period_id = p_period_id and aa.allocation_type = 'salary' and aa.status = 'active' and ea.status = 'voided';
  if v_invalid > 0 then raise exception 'Cannot finalize: a voided advance has an active allocation'; end if;

  update public.salary_periods set status = 'finalized', finalized_at = now(), finalized_by = auth.uid(), updated_at = now(), updated_by = auth.uid() where id = p_period_id;
  perform public.finish_request(p_request_id, p_period_id);
  perform public.write_audit('payroll.finalized', 'payroll', 'salary_periods', p_period_id, v_period.period_code, null,
    jsonb_build_object('item_count', v_count, 'total_net_payable', round(v_net, 2), 'liability_basis', 'recorded_at_finalization'));
  return p_period_id;
end $$;

grant execute on function public.finalize_payroll_period(uuid, uuid) to authenticated;

-- 6. Permanently delete one payroll period and all records linked to it.
create or replace function public.delete_payroll_period(p_period_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_reason text := nullif(trim(p_reason), '');
  v_item_ids uuid[] := '{}';
  v_advance_ids uuid[] := '{}';
  v_cash_ids uuid[] := '{}';
  v_advance_id uuid;
  v_slips integer := 0;
  v_payments integer := 0;
  v_allocations integer := 0;
  v_items integer := 0;
  v_cash integer := 0;
  v_deleted integer := 0;
begin
  if not (public.has_permission('payroll.prepare') or public.has_permission('payroll.finalize')) then
    raise exception 'Permission denied: payroll.prepare or payroll.finalize' using errcode = '42501';
  end if;
  if v_reason is null then
    raise exception 'A reason is required to delete a payroll period';
  end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;

  select coalesce(array_agg(id), '{}') into v_item_ids
  from public.salary_items where period_id = p_period_id;

  select coalesce(array_agg(distinct aa.advance_id), '{}') into v_advance_ids
  from public.advance_allocations aa
  where aa.salary_item_id = any(v_item_ids);

  with recursive base as (
    select cash_transaction_id as id from public.salary_payments where period_id = p_period_id
    union
    select cash_transaction_id as id from public.advance_allocations
      where salary_item_id = any(v_item_ids) and cash_transaction_id is not null
  ), reach as (
    select id from base
    union
    select ct.id from public.cash_transactions ct join reach r on ct.reversal_of = r.id
  )
  select coalesce(array_agg(id), '{}') into v_cash_ids from reach;

  delete from public.salary_slips where period_id = p_period_id;
  get diagnostics v_slips = row_count;

  delete from public.salary_payments where period_id = p_period_id;
  get diagnostics v_payments = row_count;

  delete from public.advance_allocations where salary_item_id = any(v_item_ids);
  get diagnostics v_allocations = row_count;

  delete from public.salary_items where period_id = p_period_id;
  get diagnostics v_items = row_count;

  foreach v_advance_id in array v_advance_ids loop
    perform public.refresh_advance_status(v_advance_id);
  end loop;

  if cardinality(v_cash_ids) > 0 then
    loop
      delete from public.cash_transactions ct
      where ct.id = any(v_cash_ids)
        and not exists (
          select 1 from public.cash_transactions child where child.reversal_of = ct.id
        );
      get diagnostics v_deleted = row_count;
      v_cash := v_cash + v_deleted;
      exit when v_deleted = 0;
    end loop;
  end if;

  delete from public.payroll_request_keys where operation = 'finalize' and result_id = p_period_id;

  delete from public.salary_periods where id = p_period_id;

  perform public.write_audit('payroll.deleted', 'payroll', 'salary_periods', p_period_id, v_period.period_code, v_reason,
    jsonb_build_object(
      'period_code', v_period.period_code,
      'name', v_period.name,
      'status', v_period.status,
      'salary_items', v_items,
      'salary_slips', v_slips,
      'salary_payments', v_payments,
      'advance_allocations', v_allocations,
      'released_advances', cardinality(v_advance_ids),
      'cash_transactions', v_cash
    ));
end $$;

grant execute on function public.delete_payroll_period(uuid, text) to authenticated;

-- 7. Dashboard counts calculated periods that are waiting for final confirmation.
create or replace function public.get_payroll_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.has_permission('payroll.reports.view') then
    raise exception 'Permission denied: payroll reports' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'active_employees', (select count(*) from public.employees where status = 'active'),
      'pending_finalize_count', (select count(*) from public.salary_periods where status = 'calculated'),
      'pending_finalize_net', (
        select coalesce(sum(si.net_payable), 0) from public.salary_items si
        join public.salary_periods sp on sp.id = si.period_id
        where sp.status = 'calculated' and si.status = 'active'
      ),
      'unpaid_salary', (
        select coalesce(sum(si.net_payable - si.total_paid), 0) from public.salary_items si
        join public.salary_periods sp on sp.id = si.period_id
        where si.status = 'active' and sp.status = 'finalized'
      ),
      'paid_this_month', (
        select coalesce(sum(amount), 0) from public.salary_payments
        where status = 'posted' and payment_date >= date_trunc('month', (now() at time zone 'Asia/Karachi')::date)::date
      ),
      'outstanding_advances', (
        select coalesce(sum(ea.amount - coalesce((
          select sum(aa.amount) from public.advance_allocations aa where aa.advance_id = ea.id and aa.status = 'active'
        ), 0)), 0)
        from public.employee_advances ea where ea.status <> 'voided'
      ),
      'latest_finalized', (
        select row_to_json(x) from (
          select sp.id, sp.period_code, sp.name, sp.end_date,
                 (select coalesce(sum(si.net_payable), 0) from public.salary_items si where si.period_id = sp.id and si.status = 'active') as net_total,
                 (select count(*) from public.salary_items si where si.period_id = sp.id and si.status = 'active') as employee_count
          from public.salary_periods sp
          where sp.status in ('finalized', 'closed')
          order by sp.end_date desc limit 1
        ) x
      ),
      'recent_periods', (
        select coalesce(jsonb_agg(to_jsonb(y) order by y.end_date desc), '[]'::jsonb) from (
          select sp.id, sp.period_code, sp.name, sp.status, sp.start_date, sp.end_date,
                 (select count(*) from public.salary_items si where si.period_id = sp.id and si.status = 'active') as employee_count,
                 (select coalesce(sum(si.net_payable), 0) from public.salary_items si where si.period_id = sp.id and si.status = 'active') as net_total
          from public.salary_periods sp
          order by sp.end_date desc limit 6
        ) y
      )
    )
  );
end $$;

grant execute on function public.get_payroll_dashboard() to authenticated;
