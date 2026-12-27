-- SB Shah Payroll - 0005 full administrator access, role defaults and reopen fix
-- Safe to re-run. Apply after 0004 on an existing project.

-- 1. Super Admin is the owner account and can use every payroll module.
--    Row level security still checks permissions on every read and write.
insert into public.role_permissions (role_code, permission_code)
select 'super_admin', code from public.permissions
on conflict do nothing;

-- 2. Manager and Viewer had no permissions in 0001. Give them safe defaults.
insert into public.role_permissions (role_code, permission_code) values
  ('manager', 'employees.view'),
  ('manager', 'payroll.salary.view'),
  ('manager', 'payroll.advances.view'),
  ('manager', 'payroll.reports.view'),
  ('manager', 'payroll.slips.view'),
  ('manager', 'payroll.export'),
  ('viewer', 'employees.view'),
  ('viewer', 'payroll.advances.view'),
  ('viewer', 'payroll.reports.view'),
  ('viewer', 'payroll.slips.view')
on conflict do nothing;

-- 3. Reopen now supersedes active payslips, because recalculation can change figures.
create or replace function public.reopen_payroll_period(p_period_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_reason text := nullif(trim(p_reason), '');
  v_released numeric := 0;
  v_alloc public.advance_allocations;
  v_item public.salary_items;
  v_advance_ids uuid[] := '{}';
  v_advance_id uuid;
  v_superseded integer := 0;
begin
  if not public.has_permission('payroll.reopen') then
    raise exception 'Permission denied: payroll.reopen' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to reopen a payroll period'; end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status <> 'finalized' then raise exception 'Only a finalized period can be reopened. Current status: %', v_period.status; end if;
  if exists (select 1 from public.salary_payments where period_id = p_period_id and status = 'posted') then
    raise exception 'This period has posted salary payments and cannot be reopened';
  end if;

  for v_alloc in
    select aa.* from public.advance_allocations aa
    join public.salary_items si on si.id = aa.salary_item_id
    where si.period_id = p_period_id and aa.allocation_type = 'salary' and aa.status = 'active'
    for update of aa
  loop
    update public.advance_allocations
    set status = 'reversed', reversed_at = now(), reversed_by = auth.uid(), reversal_reason = 'period_reopened'
    where id = v_alloc.id;
    v_released := v_released + v_alloc.amount;
    if not (v_alloc.advance_id = any(v_advance_ids)) then
      v_advance_ids := array_append(v_advance_ids, v_alloc.advance_id);
    end if;
  end loop;
  for v_item in select * from public.salary_items where period_id = p_period_id loop
    perform public.recalculate_salary_item(v_item.id);
    update public.salary_items set total_paid = 0, payment_status = 'unpaid', updated_at = now(), updated_by = auth.uid() where id = v_item.id;
  end loop;
  foreach v_advance_id in array v_advance_ids loop
    perform public.refresh_advance_status(v_advance_id);
  end loop;

  update public.salary_slips
  set status = 'superseded', reason = 'Payroll period reopened: ' || v_reason
  where period_id = p_period_id and status = 'active';
  get diagnostics v_superseded = row_count;

  update public.salary_periods set
    status = 'calculated', submitted_at = null, submitted_by = null, approved_at = null, approved_by = null,
    finalized_at = null, finalized_by = null, reopen_count = reopen_count + 1, updated_at = now(), updated_by = auth.uid()
  where id = p_period_id;
  perform public.write_audit('payroll.reopened', 'payroll', 'salary_periods', p_period_id, v_period.period_code, v_reason,
    jsonb_build_object('released_allocation_total', v_released, 'superseded_payslips', v_superseded, 'reopen_count', v_period.reopen_count + 1));
end $$;
