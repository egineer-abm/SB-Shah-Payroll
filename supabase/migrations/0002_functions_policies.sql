-- SB Shah Payroll - 0002 helpers, triggers and RLS policies

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at = now();
  return new;
end $$;

create or replace function public.has_permission(p_permission text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_code = ur.role_code
    where ur.user_id = auth.uid()
      and rp.permission_code = p_permission
  );
$$;

create or replace function public.has_payroll_read()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.has_permission('payroll.reports.view')
      or public.has_permission('payroll.prepare')
      or public.has_permission('payroll.approve')
      or public.has_permission('payroll.finalize')
      or public.has_permission('payroll.close')
      or public.has_permission('payroll.pay')
      or public.has_permission('payroll.salary.view')
      or public.has_permission('payroll.advances.view')
      or public.has_permission('payroll.slips.view');
$$;

create or replace function public.write_audit(
  p_action text,
  p_module text,
  p_table text,
  p_record_id uuid,
  p_reference text,
  p_reason text,
  p_details jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_email text;
begin
  select email into v_email from public.profiles where id = auth.uid();
  insert into public.audit_logs(actor_id, actor_email, action, module, table_name, record_id, record_reference, reason, details)
  values (auth.uid(), v_email, p_action, p_module, p_table, p_record_id::text, p_reference, nullif(trim(p_reason), ''), coalesce(p_details, '{}'::jsonb));
end $$;

create or replace function public.post_cash_entry(
  p_date date,
  p_account_id uuid,
  p_direction text,
  p_amount numeric,
  p_category text,
  p_reference_type text,
  p_reference_id uuid,
  p_description text,
  p_reversal_of uuid default null
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_active boolean;
  v_amount numeric(14, 2) := round(p_amount, 2);
begin
  if v_amount is null or v_amount <= 0 then
    raise exception 'Cash amount must be greater than zero';
  end if;
  if p_direction not in ('in', 'out') then
    raise exception 'Invalid cash direction';
  end if;
  select active into v_active from public.cash_accounts where id = p_account_id;
  if v_active is null then
    raise exception 'Cash or bank account not found';
  end if;
  if not v_active then
    raise exception 'Cash or bank account is inactive';
  end if;
  insert into public.cash_transactions(
    transaction_date, cash_account_id, direction, amount, category, description,
    reference_type, reference_id, reversal_of, created_by
  ) values (
    p_date, p_account_id, p_direction, v_amount, p_category, p_description,
    p_reference_type, p_reference_id, p_reversal_of, auth.uid()
  ) returning id into v_id;
  return v_id;
end $$;

create or replace function public.refresh_advance_status(p_advance_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_principal numeric;
  v_status text;
  v_applied numeric;
begin
  select amount, status into v_principal, v_status
  from public.employee_advances where id = p_advance_id for update;
  if v_status is null then
    raise exception 'Advance not found';
  end if;
  if v_status = 'voided' then
    return;
  end if;
  select coalesce(sum(amount), 0) into v_applied
  from public.advance_allocations where advance_id = p_advance_id and status = 'active';
  update public.employee_advances
  set status = case
        when v_applied >= v_principal then 'closed'
        when v_applied > 0 then 'partially_allocated'
        else 'open'
      end,
      updated_at = now(),
      updated_by = auth.uid()
  where id = p_advance_id;
end $$;

create or replace function public.recalculate_salary_item(p_item_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_earnings numeric;
  v_deductions numeric;
  v_advances numeric;
  v_net numeric;
  v_flags text[];
begin
  select
    coalesce(sum(amount) filter (where line_type in ('basic', 'earning')), 0),
    coalesce(sum(amount) filter (where line_type = 'deduction'), 0)
  into v_earnings, v_deductions
  from public.salary_item_lines where salary_item_id = p_item_id;

  select coalesce(sum(amount), 0) into v_advances
  from public.advance_allocations
  where salary_item_id = p_item_id and allocation_type = 'salary' and status = 'active';

  v_earnings := round(v_earnings, 2);
  v_deductions := round(v_deductions, 2);
  v_advances := round(v_advances, 2);
  v_net := round(v_earnings - v_deductions - v_advances, 2);

  select flags into v_flags from public.salary_items where id = p_item_id;
  v_flags := coalesce(v_flags, '{}'::text[]);
  if v_net < 0 then
    v_flags := array(select distinct unnest(v_flags || array['negative_net']));
  else
    v_flags := array_remove(v_flags, 'negative_net');
  end if;

  update public.salary_items
  set total_earnings = v_earnings,
      total_deductions = v_deductions,
      total_advance_allocation = v_advances,
      net_payable = v_net,
      flags = v_flags,
      updated_at = now(),
      updated_by = auth.uid()
  where id = p_item_id;
end $$;

create or replace function public.claim_request(p_request_id uuid, p_operation text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_operation text;
  v_result uuid;
begin
  if p_request_id is null then
    return null;
  end if;
  insert into public.payroll_request_keys(request_id, operation)
  values (p_request_id, p_operation)
  on conflict (request_id) do nothing;
  select operation, result_id into v_operation, v_result
  from public.payroll_request_keys where request_id = p_request_id for update;
  if v_operation <> p_operation then
    raise exception 'This request key was already used for a different action';
  end if;
  return v_result;
end $$;

create or replace function public.finish_request(p_request_id uuid, p_result_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_request_id is not null then
    update public.payroll_request_keys set result_id = p_result_id where request_id = p_request_id;
  end if;
end $$;

create or replace function public.enforce_advance_limit()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_principal numeric;
  v_applied numeric;
begin
  if new.status = 'active' then
    select amount into v_principal from public.employee_advances where id = new.advance_id for update;
    if v_principal is null then
      raise exception 'Advance not found';
    end if;
    select coalesce(sum(amount), 0) into v_applied
    from public.advance_allocations
    where advance_id = new.advance_id and status = 'active' and id <> new.id;
    if v_applied + new.amount > v_principal then
      raise exception 'Allocation exceeds the outstanding advance amount' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles(id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.profiles(id, email, full_name)
select id, email, coalesce(nullif(trim(raw_user_meta_data ->> 'full_name'), ''), split_part(email, '@', 1))
from auth.users
on conflict (id) do nothing;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'app_settings', 'employees', 'employee_identity_data', 'employee_bank_data',
    'salary_components', 'salary_history', 'salary_periods', 'salary_items',
    'cash_accounts', 'employee_advances'
  ]
  loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

drop trigger if exists advance_allocations_limit_trg on public.advance_allocations;
create trigger advance_allocations_limit_trg
before insert or update on public.advance_allocations
for each row execute function public.enforce_advance_limit();

-- RLS policies: read only for clients. All writes go through permissioned RPC functions.
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy roles_select on public.roles for select to authenticated using (true);
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);
create policy user_roles_select_own on public.user_roles for select to authenticated using (user_id = auth.uid());
create policy app_settings_select on public.app_settings for select to authenticated using (true);

create policy employees_select on public.employees for select to authenticated using (public.has_permission('employees.view'));
create policy employee_identity_select on public.employee_identity_data for select to authenticated using (public.has_permission('employees.sensitive.view'));
create policy employee_bank_select on public.employee_bank_data for select to authenticated using (public.has_permission('employees.bank.view'));

create policy salary_components_select on public.salary_components for select to authenticated
  using (public.has_permission('payroll.salary.view') or public.has_permission('payroll.settings'));
create policy salary_history_select on public.salary_history for select to authenticated using (public.has_permission('payroll.salary.view'));
create policy salary_structure_lines_select on public.salary_structure_lines for select to authenticated using (public.has_permission('payroll.salary.view'));

create policy salary_periods_select on public.salary_periods for select to authenticated using (public.has_payroll_read());
create policy salary_items_select on public.salary_items for select to authenticated using (
  public.has_permission('payroll.salary.view')
  or (
    (public.has_permission('payroll.pay') or public.has_permission('payroll.slips.view') or public.has_permission('payroll.reports.view'))
    and exists (
      select 1 from public.salary_periods sp
      where sp.id = salary_items.period_id and sp.status in ('finalized', 'closed')
    )
  )
);
create policy salary_item_lines_select on public.salary_item_lines for select to authenticated using (
  public.has_permission('payroll.salary.view')
  or (
    (public.has_permission('payroll.pay') or public.has_permission('payroll.slips.view') or public.has_permission('payroll.reports.view'))
    and exists (
      select 1
      from public.salary_items si
      join public.salary_periods sp on sp.id = si.period_id
      where si.id = salary_item_lines.salary_item_id and sp.status in ('finalized', 'closed')
    )
  )
);

create policy cash_accounts_select on public.cash_accounts for select to authenticated using (public.has_payroll_read());
create policy cash_transactions_select on public.cash_transactions for select to authenticated using (public.has_payroll_read());

create policy employee_advances_select on public.employee_advances for select to authenticated using (
  public.has_permission('payroll.advances.view')
  or public.has_permission('payroll.salary.view')
  or public.has_permission('payroll.prepare')
  or public.has_permission('payroll.pay')
  or public.has_permission('payroll.slips.view')
);
create policy advance_allocations_select on public.advance_allocations for select to authenticated using (
  public.has_permission('payroll.advances.view')
  or public.has_permission('payroll.salary.view')
  or public.has_permission('payroll.prepare')
  or public.has_permission('payroll.pay')
  or public.has_permission('payroll.slips.view')
);

create policy salary_payments_select on public.salary_payments for select to authenticated using (
  public.has_permission('payroll.pay')
  or public.has_permission('payroll.salary.view')
  or public.has_permission('payroll.slips.view')
  or public.has_permission('payroll.reports.view')
);
create policy salary_slips_select on public.salary_slips for select to authenticated using (
  public.has_permission('payroll.slips.view')
  or public.has_permission('payroll.salary.view')
  or public.has_permission('payroll.pay')
);

create policy audit_logs_select on public.audit_logs for select to authenticated using (public.has_permission('payroll.audit.view'));

-- Table privileges: clients may read only. RLS decides which rows.
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;
grant select on public.cash_account_balances to authenticated;
revoke all on all sequences in schema public from anon, authenticated;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.has_payroll_read() to authenticated;
