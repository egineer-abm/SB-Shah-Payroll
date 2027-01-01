-- SB Shah Payroll - 0006 permanent employee deletion
-- Permanently removes one employee and every record that belongs to them:
-- identity/bank rows, salary history and lines, advances and allocations,
-- salary items and lines, payslips, salary payments and linked cash entries.
-- Requires employees.manage and a reason. The deletion is written to audit_logs.

update public.permissions
set description = 'Create, edit, delete and change employee status'
where code = 'employees.manage';

create or replace function public.delete_employee(p_employee_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_emp public.employees;
  v_reason text := nullif(trim(p_reason), '');
  v_item_ids uuid[] := '{}';
  v_cash_ids uuid[] := '{}';
  v_slips integer := 0;
  v_payments integer := 0;
  v_allocations integer := 0;
  v_advances integer := 0;
  v_items integer := 0;
  v_revisions integer := 0;
  v_cash integer := 0;
  v_deleted integer := 0;
begin
  if not public.has_permission('employees.manage') then
    raise exception 'Permission denied: employees.manage' using errcode = '42501';
  end if;
  if v_reason is null then
    raise exception 'A reason is required to delete an employee';
  end if;
  select * into v_emp from public.employees where id = p_employee_id for update;
  if not found then raise exception 'Employee not found'; end if;

  select coalesce(array_agg(id), '{}') into v_item_ids
  from public.salary_items where employee_id = p_employee_id;

  with recursive base as (
    select cash_transaction_id as id from public.employee_advances where employee_id = p_employee_id
    union
    select cash_transaction_id as id from public.advance_allocations
      where employee_id = p_employee_id and cash_transaction_id is not null
    union
    select cash_transaction_id as id from public.salary_payments where employee_id = p_employee_id
  ), reach as (
    select id from base
    union
    select ct.id from public.cash_transactions ct join reach r on ct.reversal_of = r.id
  )
  select coalesce(array_agg(id), '{}') into v_cash_ids from reach;

  delete from public.salary_slips where salary_item_id = any(v_item_ids);
  get diagnostics v_slips = row_count;

  delete from public.salary_payments where employee_id = p_employee_id;
  get diagnostics v_payments = row_count;

  delete from public.advance_allocations where employee_id = p_employee_id;
  get diagnostics v_allocations = row_count;

  delete from public.employee_advances where employee_id = p_employee_id;
  get diagnostics v_advances = row_count;

  delete from public.salary_items where employee_id = p_employee_id;
  get diagnostics v_items = row_count;

  delete from public.salary_history where employee_id = p_employee_id;
  get diagnostics v_revisions = row_count;

  delete from public.employee_identity_data where employee_id = p_employee_id;
  delete from public.employee_bank_data where employee_id = p_employee_id;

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

  delete from public.employees where id = p_employee_id;

  perform public.write_audit('employee.deleted', 'employees', 'employees', p_employee_id, v_emp.employee_code, v_reason,
    jsonb_build_object(
      'employee_code', v_emp.employee_code,
      'full_name', v_emp.full_name,
      'status', v_emp.status,
      'salary_revisions', v_revisions,
      'salary_items', v_items,
      'salary_slips', v_slips,
      'salary_payments', v_payments,
      'advances', v_advances,
      'advance_allocations', v_allocations,
      'cash_transactions', v_cash
    ));
end $$;

grant execute on function public.delete_employee(uuid, text) to authenticated;
