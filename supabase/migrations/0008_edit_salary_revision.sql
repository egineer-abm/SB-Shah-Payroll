-- SB Shah Payroll - 0008 edit salary revision
-- Adds update_salary_revision to correct an existing salary revision.
-- Blocks edits used by finalized or closed payroll. Recalculates calculated periods.
-- Safe to re-run.

create or replace function public.update_salary_revision(
  p_revision_id uuid,
  p_effective_from date,
  p_basic_salary numeric,
  p_lines jsonb,
  p_reason text
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rev public.salary_history;
  v_old public.salary_history;
  v_employee public.employees;
  v_effective_to date;
  v_basic numeric(14, 2);
  v_line jsonb;
  v_comp public.salary_components;
  v_amount numeric(14, 2);
  v_percentage numeric(6, 2);
  v_reason text := nullif(trim(p_reason), '');
  v_period record;
begin
  if not public.has_permission('payroll.salary.manage') then
    raise exception 'Permission denied: payroll.salary.manage' using errcode = '42501';
  end if;

  select * into v_rev from public.salary_history where id = p_revision_id for update;
  if not found then raise exception 'Salary revision not found'; end if;
  v_old := v_rev;

  select * into v_employee from public.employees where id = v_rev.employee_id for update;
  if not found then raise exception 'Employee not found'; end if;
  if v_employee.status = 'archived' then raise exception 'Archived employees cannot get a salary revision'; end if;

  if p_effective_from is null then raise exception 'Effective from date is required'; end if;
  if p_basic_salary is null or p_basic_salary <= 0 then raise exception 'Basic salary must be greater than zero'; end if;
  v_basic := round(p_basic_salary, 2);

  if exists (
    select 1
    from public.salary_items si
    join public.salary_periods sp on sp.id = si.period_id
    where si.salary_history_id = p_revision_id
      and sp.status in ('finalized', 'closed')
  ) then
    raise exception 'This revision is used by a finalized or closed payroll period. It cannot be edited.';
  end if;

  if exists (
    select 1 from public.salary_history
    where employee_id = v_rev.employee_id
      and id <> p_revision_id
      and effective_from = p_effective_from
  ) then
    raise exception 'A salary revision already starts on %. Choose a different effective date.', p_effective_from;
  end if;

  -- Trim any earlier revision that overlaps the new start date.
  update public.salary_history
  set effective_to = p_effective_from, updated_at = now(), updated_by = auth.uid()
  where employee_id = v_rev.employee_id
    and id <> p_revision_id
    and effective_from < p_effective_from
    and (effective_to is null or effective_to > p_effective_from);

  select min(effective_from) into v_effective_to
  from public.salary_history
  where employee_id = v_rev.employee_id
    and id <> p_revision_id
    and effective_from > p_effective_from;

  update public.salary_history
  set effective_from = p_effective_from,
      effective_to = v_effective_to,
      basic_salary = v_basic,
      revision_reason = v_reason,
      updated_at = now(),
      updated_by = auth.uid()
  where id = p_revision_id;

  delete from public.salary_structure_lines where salary_history_id = p_revision_id;

  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    select * into v_comp from public.salary_components where id = (v_line ->> 'component_id')::uuid;
    if not found then raise exception 'Salary component not found'; end if;
    if exists (select 1 from public.salary_structure_lines where salary_history_id = p_revision_id and component_id = v_comp.id) then
      raise exception 'Component % is listed more than once', v_comp.name;
    end if;
    if v_comp.calculation_method = 'percentage_of_basic' then
      v_percentage := coalesce(nullif(trim(v_line ->> 'percentage_rate'), '')::numeric, v_comp.default_percentage);
      if v_percentage is null then raise exception 'Percentage is required for %', v_comp.name; end if;
      if v_percentage < 0 or v_percentage > 100 then raise exception 'Percentage for % must be between 0 and 100', v_comp.name; end if;
      v_amount := round(v_basic * v_percentage / 100, 2);
    else
      v_percentage := null;
      v_amount := coalesce(nullif(trim(v_line ->> 'amount'), '')::numeric, v_comp.default_amount);
      if v_amount is null then raise exception 'Amount is required for %', v_comp.name; end if;
      if v_amount < 0 then raise exception 'Amount for % cannot be negative', v_comp.name; end if;
      v_amount := round(v_amount, 2);
    end if;
    insert into public.salary_structure_lines(
      salary_history_id, component_id, component_name_snapshot, component_type_snapshot, calculation_method, percentage_rate, amount
    ) values (
      p_revision_id, v_comp.id, v_comp.name, v_comp.component_type, v_comp.calculation_method, v_percentage, v_amount
    );
  end loop;

  -- Keep calculated periods in line with the edited revision.
  for v_period in
    select distinct sp.id
    from public.salary_periods sp
    where sp.status = 'calculated'
      and (
        exists (
          select 1 from public.salary_items si
          where si.period_id = sp.id and si.salary_history_id = p_revision_id
        )
        or (
          sp.end_date >= p_effective_from
          and (v_effective_to is null or sp.end_date < v_effective_to)
        )
      )
    order by sp.id
  loop
    perform public.calculate_payroll_period(v_period.id);
  end loop;

  perform public.write_audit('salary.revision_updated', 'payroll', 'salary_history', p_revision_id, v_employee.employee_code, v_reason,
    jsonb_build_object(
      'employee_id', v_rev.employee_id,
      'old_effective_from', v_old.effective_from, 'old_effective_to', v_old.effective_to, 'old_basic_salary', v_old.basic_salary,
      'old_revision_reason', v_old.revision_reason,
      'effective_from', p_effective_from, 'effective_to', v_effective_to, 'basic_salary', v_basic,
      'line_count', jsonb_array_length(coalesce(p_lines, '[]'::jsonb))
    ));
  return p_revision_id;
end $$;

grant execute on function public.update_salary_revision(uuid, date, numeric, jsonb, text) to authenticated;
