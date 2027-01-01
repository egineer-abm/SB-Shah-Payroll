-- SB Shah Payroll - 0011 simple run payroll and salary at registration
-- 1. register_employee accepts basic_salary and gross_salary and saves the first salary revision.
-- 2. run_payroll(month, pay date, method, account) does the whole month in one action:
--    create the month, calculate, deduct open advances, finalize, pay every employee, close.
-- 3. reopen_payroll_period works for finalized and closed runs. It voids posted salary payments
--    with cash reversals, releases advance allocations and returns the run to calculated for edits.
-- Safe to re-run after 0010.

-- 1. Register employee with salary (basic + gross). The gross amount is saved as one earning line.
create or replace function public.register_employee(
  p_employee jsonb,
  p_identity jsonb default '{}'::jsonb,
  p_bank jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_code text;
  v_full_name text := nullif(trim(p_employee ->> 'full_name'), '');
  v_phone text := nullif(trim(p_employee ->> 'phone'), '');
  v_designation text := nullif(trim(p_employee ->> 'designation'), '');
  v_department text := nullif(trim(p_employee ->> 'department'), '');
  v_joining date := nullif(trim(p_employee ->> 'joining_date'), '')::date;
  v_status text := coalesce(nullif(trim(p_employee ->> 'status'), ''), 'active');
  v_type text := coalesce(nullif(trim(p_employee ->> 'employment_type'), ''), 'permanent');
  v_probation date := nullif(trim(p_employee ->> 'probation_end_date'), '')::date;
  v_leaving date := nullif(trim(p_employee ->> 'leaving_date'), '')::date;
  v_pref text := nullif(trim(p_employee ->> 'payment_preference'), '');
  v_cnic text := nullif(trim(p_identity ->> 'cnic'), '');
  v_dob date := nullif(trim(p_identity ->> 'date_of_birth'), '')::date;
  v_bank_name text := nullif(trim(p_bank ->> 'bank_name'), '');
  v_bank_title text := nullif(trim(p_bank ->> 'bank_account_title'), '');
  v_bank_number text := nullif(trim(p_bank ->> 'bank_account_number'), '');
  v_basic numeric;
  v_gross numeric;
  v_allowance numeric;
  v_rev_id uuid;
  v_comp public.salary_components;
begin
  if not public.has_permission('employees.manage') then
    raise exception 'Permission denied: employees.manage' using errcode = '42501';
  end if;
  if v_full_name is null or char_length(v_full_name) < 2 then raise exception 'Full name is required (at least 2 characters)'; end if;
  if v_phone is null or char_length(v_phone) < 7 then raise exception 'A valid phone number is required'; end if;
  if v_designation is null then raise exception 'Designation is required'; end if;
  if v_department is null then raise exception 'Department is required'; end if;
  if v_joining is null then raise exception 'Joining date is required'; end if;
  if v_status not in ('active', 'on_leave', 'suspended', 'resigned', 'terminated', 'archived') then raise exception 'Invalid employee status'; end if;
  if v_type not in ('permanent', 'contract', 'probation') then raise exception 'Invalid employment type'; end if;
  if v_pref is not null and v_pref not in ('cash', 'cheque', 'bank_transfer') then raise exception 'Invalid payment preference'; end if;
  if v_probation is not null and v_probation < v_joining then raise exception 'Probation end date cannot be before joining date'; end if;
  if v_leaving is not null and v_leaving < v_joining then raise exception 'Leaving date cannot be before joining date'; end if;

  v_basic := nullif(trim(p_employee ->> 'basic_salary'), '')::numeric;
  v_gross := nullif(trim(p_employee ->> 'gross_salary'), '')::numeric;
  if v_basic is null and v_gross is not null then raise exception 'Basic salary is required when gross salary is given'; end if;
  if v_basic is not null then
    if not public.has_permission('payroll.salary.manage') then
      raise exception 'Permission denied: payroll.salary.manage' using errcode = '42501';
    end if;
    if v_basic <= 0 then raise exception 'Basic salary must be greater than zero'; end if;
    v_basic := round(v_basic, 2);
    if v_gross is null then v_gross := v_basic; end if;
    if v_gross <= 0 then raise exception 'Gross salary must be greater than zero'; end if;
    v_gross := round(v_gross, 2);
    if v_gross < v_basic then raise exception 'Gross salary cannot be less than basic salary'; end if;
    v_allowance := round(v_gross - v_basic, 2);
    if v_allowance > 0 then
      select * into v_comp from public.salary_components
      where active and component_type = 'earning'
      order by (case when code = 'OTHER_ALLOWANCE' then 0 else 1 end), display_order, id
      limit 1;
      if not found then
        raise exception 'Add an earning component in Settings before you set gross salary above basic';
      end if;
    end if;
  end if;

  v_code := upper(nullif(trim(p_employee ->> 'employee_code'), ''));
  if v_code is null then
    v_code := 'EMP-' || lpad(nextval('public.employee_code_seq')::text, 4, '0');
  end if;
  if exists (select 1 from public.employees where employee_code = v_code) then
    raise exception 'Employee code % already exists', v_code;
  end if;

  if v_cnic is not null and v_cnic !~ '^\d{5}-\d{7}-\d$' then
    raise exception 'CNIC must be in the format 00000-0000000-0';
  end if;

  insert into public.employees(
    employee_code, full_name, father_name, phone, email, address,
    emergency_contact_name, emergency_contact_phone, designation, department, site,
    employment_type, joining_date, probation_end_date, leaving_date, status, payment_preference, notes,
    created_by, updated_by
  ) values (
    v_code, v_full_name, nullif(trim(p_employee ->> 'father_name'), ''), v_phone,
    nullif(trim(p_employee ->> 'email'), ''), nullif(trim(p_employee ->> 'address'), ''),
    nullif(trim(p_employee ->> 'emergency_contact_name'), ''), nullif(trim(p_employee ->> 'emergency_contact_phone'), ''),
    v_designation, v_department, nullif(trim(p_employee ->> 'site'), ''),
    v_type, v_joining, v_probation, v_leaving, v_status, v_pref,
    nullif(trim(p_employee ->> 'notes'), ''), auth.uid(), auth.uid()
  ) returning id into v_id;

  if v_cnic is not null or v_dob is not null then
    if not public.has_permission('employees.sensitive.view') then
      raise exception 'Permission denied: employees.sensitive.view' using errcode = '42501';
    end if;
    insert into public.employee_identity_data(employee_id, cnic, date_of_birth, updated_by)
    values (v_id, v_cnic, v_dob, auth.uid());
  end if;

  if v_bank_name is not null or v_bank_title is not null or v_bank_number is not null then
    if not public.has_permission('employees.bank.view') then
      raise exception 'Permission denied: employees.bank.view' using errcode = '42501';
    end if;
    insert into public.employee_bank_data(employee_id, bank_name, bank_account_title, bank_account_number, updated_by)
    values (v_id, v_bank_name, v_bank_title, v_bank_number, auth.uid());
  end if;

  if v_basic is not null then
    insert into public.salary_history(employee_id, effective_from, basic_salary, revision_reason, created_by, updated_by)
    values (v_id, v_joining, v_basic, 'Joining salary', auth.uid(), auth.uid())
    returning id into v_rev_id;
    if v_allowance > 0 then
      insert into public.salary_structure_lines(
        salary_history_id, component_id, component_name_snapshot, component_type_snapshot, calculation_method, percentage_rate, amount
      ) values (
        v_rev_id, v_comp.id, v_comp.name, 'earning', 'fixed', null, v_allowance
      );
    end if;
  end if;

  return v_id;
end $$;

-- 2. Run the whole month in one action: create, calculate, deduct advances, finalize, pay and close.
create or replace function public.run_payroll(
  p_month text,
  p_payment_date date,
  p_payment_method text,
  p_cash_account_id uuid,
  p_reference_no text default null,
  p_notes text default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_id uuid;
  v_code text := nullif(trim(p_month), '');
  v_start date;
  v_end date;
  v_name text;
  v_calc jsonb;
  v_pay jsonb;
  v_items integer;
  v_gross numeric;
  v_deductions numeric;
  v_advances numeric;
  v_net numeric;
begin
  if not (public.has_permission('payroll.prepare') and public.has_permission('payroll.pay')) then
    raise exception 'Permission denied: payroll.prepare and payroll.pay' using errcode = '42501';
  end if;
  if v_code is null or v_code !~ '^\d{4}-\d{2}$' then raise exception 'Month must be YYYY-MM'; end if;
  v_start := to_date(v_code || '-01', 'YYYY-MM-DD');
  if to_char(v_start, 'YYYY-MM') <> v_code then raise exception 'Invalid month'; end if;
  v_end := (v_start + interval '1 month - 1 day')::date;
  if p_payment_date is null then raise exception 'Payment date is required'; end if;
  if p_payment_method is null or p_payment_method not in ('cash', 'cheque', 'bank_transfer') then raise exception 'Invalid payment method'; end if;
  if p_cash_account_id is null then raise exception 'Select the cash or bank account'; end if;
  if p_payment_method <> 'cash' and nullif(trim(p_reference_no), '') is null then
    raise exception 'Reference number is required for cheque or bank transfer';
  end if;

  select * into v_period from public.salary_periods where period_code = v_code for update;
  if found then
    if v_period.status in ('finalized', 'closed') then
      raise exception 'Payroll for % is already done. Open it to view, or reopen or delete it first.', v_code;
    end if;
    v_id := v_period.id;
  else
    if exists (select 1 from public.salary_periods where start_date <= v_end and end_date >= v_start) then
      raise exception 'Another payroll period overlaps %', v_code;
    end if;
    v_name := trim(to_char(v_start, 'FMMonth YYYY'));
    insert into public.salary_periods(period_code, name, start_date, end_date, status, created_by, updated_by)
    values (v_code, v_name, v_start, v_end, 'draft', auth.uid(), auth.uid())
    returning id into v_id;
  end if;

  v_calc := public.calculate_payroll_period(v_id);

  select count(*), coalesce(sum(total_earnings), 0), coalesce(sum(total_deductions), 0),
         coalesce(sum(total_advance_allocation), 0), coalesce(sum(net_payable), 0)
  into v_items, v_gross, v_deductions, v_advances, v_net
  from public.salary_items where period_id = v_id and status = 'active';
  if v_items = 0 then
    raise exception 'No employee is ready for payroll in %. Add salary to active employees first.', v_code;
  end if;
  if exists (select 1 from public.salary_items where period_id = v_id and status = 'active' and net_payable < 0) then
    raise exception 'One or more employees have a negative net salary. Check deductions and advances first.';
  end if;

  perform public.finalize_payroll_period(v_id, null);
  v_pay := public.pay_all_salary_items(
    v_id, p_payment_date, p_payment_method, p_cash_account_id,
    nullif(trim(p_reference_no), ''), nullif(trim(p_notes), '')
  );
  perform public.close_payroll_period(v_id);

  select * into v_period from public.salary_periods where id = v_id;
  return jsonb_build_object(
    'period_id', v_id,
    'period_code', v_period.period_code,
    'period_name', v_period.name,
    'item_count', v_items,
    'total_gross', round(v_gross, 2),
    'total_deductions', round(v_deductions, 2),
    'total_advances', round(v_advances, 2),
    'total_net', round(v_net, 2),
    'total_paid', round(coalesce((v_pay ->> 'total_paid')::numeric, 0), 2)
  );
end $$;

revoke all on function public.run_payroll(text, date, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.run_payroll(text, date, text, uuid, text, text) to authenticated;

-- 3. Reopen a finalized or closed run for editing. Posted payments are voided and reversed automatically.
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
  v_payment public.salary_payments;
  v_original public.cash_transactions;
  v_txn uuid;
  v_voided integer := 0;
  v_voided_amount numeric := 0;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not public.has_permission('payroll.reopen') then
    raise exception 'Permission denied: payroll.reopen' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to reopen a payroll period'; end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status not in ('finalized', 'closed') then
    raise exception 'Only a finalized or closed period can be reopened. Current status: %', v_period.status;
  end if;

  -- Void every posted salary payment and post a cash-in reversal.
  for v_payment in
    select * from public.salary_payments
    where period_id = p_period_id and status = 'posted'
    order by payment_no
    for update
  loop
    select * into v_original from public.cash_transactions where id = v_payment.cash_transaction_id;
    v_txn := public.post_cash_entry(v_today, v_original.cash_account_id, 'in', v_payment.amount,
      'salary_payment_void', 'salary_payment_void', v_payment.id,
      'Payroll reopened: void salary payment ' || v_payment.payment_no, v_original.id);
    update public.salary_payments
    set status = 'voided', void_reason = 'Payroll reopened: ' || v_reason, voided_at = now(), voided_by = auth.uid()
    where id = v_payment.id;
    v_voided := v_voided + 1;
    v_voided_amount := round(v_voided_amount + v_payment.amount, 2);
  end loop;

  -- Release active advance allocations.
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
    finalized_at = null, finalized_by = null, closed_at = null, closed_by = null,
    reopen_count = reopen_count + 1, updated_at = now(), updated_by = auth.uid()
  where id = p_period_id;
end $$;
