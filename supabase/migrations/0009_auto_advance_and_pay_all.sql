-- SB Shah Payroll - 0009 simple payroll: automatic advance deduction and pay all
-- 1. Calculate deducts open employee advances automatically (oldest first), up to the net salary.
-- 2. Adds pay_all_salary_items(...) to pay every unpaid employee in one action.
-- Safe to re-run.

-- 1. Auto-deduct open advances for one salary item.
--    Rules:
--    - Keep an active allocation that already exists on the item (manual or earlier auto).
--    - Do not re-add an allocation that the user released by hand.
--    - Allocations released by a period reopen can be added again.
--    - Never deduct more than the net salary (earnings minus normal deductions).
--    - Only advances dated on or before the period end date are included.
create or replace function public.auto_allocate_advances(p_salary_item_id uuid, p_period_end date)
returns numeric language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_item public.salary_items;
  v_advance public.employee_advances;
  v_earnings numeric;
  v_deductions numeric;
  v_available numeric;
  v_existing_id uuid;
  v_other_applied numeric;
  v_max numeric;
  v_amount numeric;
  v_applied numeric := 0;
  v_total numeric := 0;
  v_id uuid;
begin
  select * into v_item from public.salary_items where id = p_salary_item_id;
  if not found then return 0; end if;

  select
    coalesce(sum(amount) filter (where line_type in ('basic', 'earning')), 0),
    coalesce(sum(amount) filter (where line_type = 'deduction'), 0)
  into v_earnings, v_deductions
  from public.salary_item_lines where salary_item_id = p_salary_item_id;

  select coalesce(sum(amount), 0) into v_applied
  from public.advance_allocations
  where salary_item_id = p_salary_item_id and allocation_type = 'salary' and status = 'active';

  v_available := greatest(round(round(v_earnings, 2) - round(v_deductions, 2) - v_applied, 2), 0);

  for v_advance in
    select * from public.employee_advances
    where employee_id = v_item.employee_id
      and status <> 'voided'
      and advance_date <= p_period_end
    order by advance_date, advance_no
    for update
  loop
    select id into v_existing_id
    from public.advance_allocations
    where advance_id = v_advance.id and salary_item_id = p_salary_item_id
      and allocation_type = 'salary' and status = 'active'
    limit 1;
    if v_existing_id is not null then
      continue;
    end if;

    if exists (
      select 1 from public.advance_allocations
      where advance_id = v_advance.id and salary_item_id = p_salary_item_id
        and allocation_type = 'salary' and status = 'reversed'
        and coalesce(reversal_reason, '') <> 'period_reopened'
    ) then
      continue;
    end if;

    if v_available <= 0 then
      exit;
    end if;

    select coalesce(sum(amount), 0) into v_other_applied
    from public.advance_allocations
    where advance_id = v_advance.id and status = 'active';
    v_max := round(v_advance.amount - v_other_applied, 2);
    if v_max <= 0 then
      continue;
    end if;

    v_amount := least(v_max, v_available);
    if v_amount <= 0 then
      continue;
    end if;

    insert into public.advance_allocations(advance_id, employee_id, allocation_type, salary_item_id, amount, status, created_by)
    values (v_advance.id, v_item.employee_id, 'salary', p_salary_item_id, v_amount, 'active', auth.uid())
    returning id into v_id;

    perform public.refresh_advance_status(v_advance.id);
    v_available := round(v_available - v_amount, 2);
    v_total := round(v_total + v_amount, 2);
    perform public.write_audit('advance.auto_allocated', 'payroll', 'advance_allocations', v_id, v_advance.advance_no, 'Auto-deducted in payroll',
      jsonb_build_object('advance_id', v_advance.id, 'salary_item_id', p_salary_item_id, 'employee_code', v_item.employee_code_snapshot, 'amount', v_amount));
  end loop;
  return v_total;
end $$;

revoke all on function public.auto_allocate_advances(uuid, date) from public, anon, authenticated;

-- 2. Calculate payroll period with automatic advance deduction.
create or replace function public.calculate_payroll_period(p_period_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_emp public.employees;
  v_rev public.salary_history;
  v_item public.salary_items;
  v_structure public.salary_structure_lines;
  v_alloc public.advance_allocations;
  v_created integer := 0;
  v_updated integer := 0;
  v_removed integer := 0;
  v_excluded jsonb := '[]'::jsonb;
  v_flags text[];
  v_old_basic numeric;
  v_has_manual boolean;
  v_total_net numeric := 0;
  v_total_earnings numeric := 0;
  v_count integer := 0;
  v_summary jsonb;
begin
  if not public.has_permission('payroll.prepare') then
    raise exception 'Permission denied: payroll.prepare' using errcode = '42501';
  end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status not in ('draft', 'calculated') then
    raise exception 'Payroll period cannot be calculated in status %', v_period.status;
  end if;

  -- Remove draft items that are no longer eligible or lost their salary revision.
  -- Active advance allocations on the removed item are reversed first.
  for v_item in select * from public.salary_items where period_id = p_period_id loop
    if not exists (
      select 1
      from public.employees e
      join public.salary_history sh on sh.employee_id = e.id
        and sh.effective_from <= v_period.end_date
        and (sh.effective_to is null or sh.effective_to > v_period.end_date)
      where e.id = v_item.employee_id
        and e.status = 'active'
        and e.joining_date <= v_period.end_date
        and (e.leaving_date is null or e.leaving_date >= v_period.start_date)
    ) then
      for v_alloc in
        select * from public.advance_allocations
        where salary_item_id = v_item.id and allocation_type = 'salary' and status = 'active'
        for update
      loop
        update public.advance_allocations
        set status = 'reversed', reversed_at = now(), reversed_by = auth.uid(), reversal_reason = 'recalculated'
        where id = v_alloc.id;
        perform public.refresh_advance_status(v_alloc.advance_id);
      end loop;
      delete from public.advance_allocations where salary_item_id = v_item.id;
      delete from public.salary_items where id = v_item.id;
      v_removed := v_removed + 1;
      perform public.write_audit('payroll.item_removed', 'payroll', 'salary_items', v_item.id, v_item.employee_code_snapshot, 'Removed during recalculation',
        jsonb_build_object('period_code', v_period.period_code));
    end if;
  end loop;

  for v_emp in
    select * from public.employees e
    where e.status = 'active'
      and e.joining_date <= v_period.end_date
      and (e.leaving_date is null or e.leaving_date >= v_period.start_date)
    order by e.employee_code
  loop
    select * into v_rev from public.salary_history sh
    where sh.employee_id = v_emp.id
      and sh.effective_from <= v_period.end_date
      and (sh.effective_to is null or sh.effective_to > v_period.end_date)
    order by sh.effective_from desc limit 1;
    if not found then
      v_excluded := v_excluded || jsonb_build_array(jsonb_build_object('employee_code', v_emp.employee_code, 'full_name', v_emp.full_name, 'reason', 'missing_salary'));
      continue;
    end if;

    v_flags := '{}';
    if v_emp.joining_date > v_period.start_date then v_flags := array_append(v_flags, 'mid_month_join'); end if;
    if v_emp.leaving_date is not null and v_emp.leaving_date < v_period.end_date then v_flags := array_append(v_flags, 'mid_month_leave'); end if;
    if exists (
      select 1 from public.salary_history sh2
      where sh2.employee_id = v_emp.id and sh2.id <> v_rev.id
        and (
          (sh2.effective_from > v_period.start_date and sh2.effective_from <= v_period.end_date)
          or (sh2.effective_to is not null and sh2.effective_to > v_period.start_date and sh2.effective_to < v_period.end_date)
        )
    ) then
      v_flags := array_append(v_flags, 'salary_changed_in_period');
    end if;

    select * into v_item from public.salary_items where period_id = p_period_id and employee_id = v_emp.id for update;
    if found then
      v_old_basic := v_item.basic_salary;
      v_has_manual := exists (select 1 from public.salary_item_lines where salary_item_id = v_item.id and source = 'manual');
      if v_has_manual and v_old_basic is distinct from v_rev.basic_salary then
        v_flags := array_append(v_flags, 'review_adjustments');
      end if;
      update public.salary_items set
        salary_history_id = v_rev.id, employee_code_snapshot = v_emp.employee_code, employee_name_snapshot = v_emp.full_name,
        designation_snapshot = v_emp.designation, department_snapshot = v_emp.department, site_snapshot = v_emp.site,
        basic_salary = v_rev.basic_salary, flags = v_flags, updated_at = now(), updated_by = auth.uid()
      where id = v_item.id returning * into v_item;
      v_updated := v_updated + 1;
    else
      insert into public.salary_items(
        period_id, employee_id, salary_history_id, employee_code_snapshot, employee_name_snapshot,
        designation_snapshot, department_snapshot, site_snapshot, basic_salary, flags, created_by, updated_by
      ) values (
        p_period_id, v_emp.id, v_rev.id, v_emp.employee_code, v_emp.full_name,
        v_emp.designation, v_emp.department, v_emp.site, v_rev.basic_salary, v_flags, auth.uid(), auth.uid()
      ) returning * into v_item;
      v_created := v_created + 1;
    end if;

    delete from public.salary_item_lines where salary_item_id = v_item.id and source = 'auto';
    insert into public.salary_item_lines(salary_item_id, line_type, source, component_id, description, amount, created_by)
    values (v_item.id, 'basic', 'auto', null, 'Basic salary', v_rev.basic_salary, auth.uid());
    for v_structure in select * from public.salary_structure_lines where salary_history_id = v_rev.id order by id loop
      insert into public.salary_item_lines(salary_item_id, line_type, source, component_id, description, amount, created_by)
      values (v_item.id, case when v_structure.component_type_snapshot = 'earning' then 'earning' else 'deduction' end,
              'auto', v_structure.component_id, v_structure.component_name_snapshot, v_structure.amount, auth.uid());
    end loop;

    perform public.auto_allocate_advances(v_item.id, v_period.end_date);
    perform public.recalculate_salary_item(v_item.id);
    select * into v_item from public.salary_items where id = v_item.id;
    v_total_net := v_total_net + v_item.net_payable;
    v_total_earnings := v_total_earnings + v_item.total_earnings;
    v_count := v_count + 1;
  end loop;

  v_summary := jsonb_build_object(
    'calculated_at', now(), 'created', v_created, 'updated', v_updated, 'removed', v_removed,
    'excluded', v_excluded, 'item_count', v_count,
    'total_earnings', round(v_total_earnings, 2), 'total_net', round(v_total_net, 2)
  );
  update public.salary_periods set
    status = 'calculated', calculated_at = now(), calculated_by = auth.uid(), last_calculation = v_summary,
    updated_at = now(), updated_by = auth.uid()
  where id = p_period_id;
  perform public.write_audit('payroll.calculated', 'payroll', 'salary_periods', p_period_id, v_period.period_code, null,
    jsonb_build_object('created', v_created, 'updated', v_updated, 'removed', v_removed, 'excluded_count', jsonb_array_length(v_excluded), 'item_count', v_count, 'total_net', round(v_total_net, 2)));
  return v_summary;
end $$;

grant execute on function public.calculate_payroll_period(uuid) to authenticated;

-- 3. Pay every unpaid salary item in a finalized period in one action.
create or replace function public.pay_all_salary_items(
  p_period_id uuid,
  p_payment_date date,
  p_payment_method text,
  p_cash_account_id uuid,
  p_reference_no text default null,
  p_notes text default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_item public.salary_items;
  v_amount numeric;
  v_count integer := 0;
  v_total numeric := 0;
begin
  if not public.has_permission('payroll.pay') then
    raise exception 'Permission denied: payroll.pay' using errcode = '42501';
  end if;
  if p_payment_date is null then raise exception 'Payment date is required'; end if;
  if p_payment_method is null or p_payment_method not in ('cash', 'cheque', 'bank_transfer') then raise exception 'Invalid payment method'; end if;
  if p_cash_account_id is null then raise exception 'Select the cash or bank account'; end if;
  if p_payment_method <> 'cash' and nullif(trim(p_reference_no), '') is null then
    raise exception 'Reference number is required for cheque or bank transfer';
  end if;

  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status <> 'finalized' then
    raise exception 'Salary payments are allowed only for a finalized period. Current status: %', v_period.status;
  end if;

  for v_item in
    select * from public.salary_items
    where period_id = p_period_id and status = 'active'
      and round(net_payable - total_paid, 2) > 0
    order by employee_code_snapshot
    for update
  loop
    v_amount := round(v_item.net_payable - v_item.total_paid, 2);
    perform public.record_salary_payment(
      v_item.id, p_payment_date, v_amount, p_payment_method, p_cash_account_id,
      nullif(trim(p_reference_no), ''), nullif(trim(p_notes), ''), null
    );
    v_count := v_count + 1;
    v_total := round(v_total + v_amount, 2);
  end loop;

  if v_count = 0 then raise exception 'All salary items in this period are already paid'; end if;

  perform public.write_audit('payroll.paid_all', 'payroll', 'salary_periods', p_period_id, v_period.period_code, null,
    jsonb_build_object('item_count', v_count, 'total_paid', v_total, 'payment_method', p_payment_method, 'cash_account_id', p_cash_account_id));
  return jsonb_build_object('item_count', v_count, 'total_paid', v_total);
end $$;

revoke all on function public.pay_all_salary_items(uuid, date, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.pay_all_salary_items(uuid, date, text, uuid, text, text) to authenticated;
