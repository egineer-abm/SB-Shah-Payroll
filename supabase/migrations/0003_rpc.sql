-- SB Shah Payroll - 0003 permissioned RPC functions
-- Every function that clients can call checks permission, validates input,
-- runs in one transaction and writes an audit event.

create or replace function public.bootstrap_first_admin()
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then
    raise exception 'Sign in first';
  end if;
  perform pg_advisory_xact_lock(hashtext('sb_shah_bootstrap_admin'));
  insert into public.profiles(id, email, full_name)
  select u.id, u.email, coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1))
  from auth.users u where u.id = v_uid
  on conflict (id) do nothing;
  select email into v_email from public.profiles where id = v_uid;
  if exists (select 1 from public.user_roles) then
    raise exception 'Setup is already complete. Ask an administrator to assign your role.' using errcode = '42501';
  end if;
  insert into public.user_roles(user_id, role_code) values (v_uid, 'super_admin');
  perform public.write_audit('user.role_assigned', 'users', 'user_roles', v_uid, v_email, 'First administrator setup', jsonb_build_object('roles', jsonb_build_array('super_admin')));
  return 'super_admin';
end $$;

create or replace function public.get_my_access()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'profile', (select jsonb_build_object('id', p.id, 'email', p.email, 'full_name', p.full_name) from public.profiles p where p.id = v_uid),
    'roles', coalesce((select jsonb_agg(ur.role_code order by ur.role_code) from public.user_roles ur where ur.user_id = v_uid), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(distinct rp.permission_code)
      from public.user_roles ur
      join public.role_permissions rp on rp.role_code = ur.role_code
      where ur.user_id = v_uid
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.list_users()
returns table(id uuid, email text, full_name text, roles text[], created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.has_permission('users.manage') then
    raise exception 'Permission denied: users.manage' using errcode = '42501';
  end if;
  return query
  select p.id, p.email, p.full_name,
         coalesce(array_agg(ur.role_code order by ur.role_code) filter (where ur.role_code is not null), '{}'::text[]),
         p.created_at
  from public.profiles p
  left join public.user_roles ur on ur.user_id = p.id
  group by p.id
  order by p.email;
end $$;

create or replace function public.set_user_roles(p_email text, p_roles text[])
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_target uuid;
  v_email text;
  v_role text;
begin
  if not public.has_permission('users.manage') then
    raise exception 'Permission denied: users.manage' using errcode = '42501';
  end if;
  p_roles := coalesce(p_roles, '{}'::text[]);
  select id, email into v_target, v_email from public.profiles where lower(email) = lower(trim(p_email));
  if v_target is null then
    raise exception 'No account found for %. Ask the user to sign up first.', p_email;
  end if;
  foreach v_role in array p_roles loop
    if not exists (select 1 from public.roles where code = v_role) then
      raise exception 'Unknown role: %', v_role;
    end if;
  end loop;
  if exists (select 1 from public.user_roles where user_id = v_target and role_code = 'super_admin')
     and not ('super_admin' = any(p_roles)) then
    if (select count(*) from public.user_roles where role_code = 'super_admin') <= 1 then
      raise exception 'Cannot remove the last Super Admin';
    end if;
  end if;
  delete from public.user_roles where user_id = v_target and not (role_code = any(p_roles));
  foreach v_role in array p_roles loop
    insert into public.user_roles(user_id, role_code) values (v_target, v_role) on conflict do nothing;
  end loop;
  perform public.write_audit('user.role_assigned', 'users', 'user_roles', v_target, v_email, null, jsonb_build_object('roles', to_jsonb(p_roles)));
end $$;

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

  perform public.write_audit('employee.created', 'employees', 'employees', v_id, v_code, null,
    jsonb_build_object('full_name', v_full_name, 'designation', v_designation, 'department', v_department, 'status', v_status));
  return v_id;
end $$;

create or replace function public.update_employee(p_employee_id uuid, p_employee jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old public.employees;
  v_code text;
begin
  if not public.has_permission('employees.manage') then
    raise exception 'Permission denied: employees.manage' using errcode = '42501';
  end if;
  select * into v_old from public.employees where id = p_employee_id for update;
  if not found then raise exception 'Employee not found'; end if;
  v_code := v_old.employee_code;
  update public.employees set
    full_name = coalesce(nullif(trim(p_employee ->> 'full_name'), ''), v_old.full_name),
    father_name = nullif(trim(p_employee ->> 'father_name'), ''),
    phone = coalesce(nullif(trim(p_employee ->> 'phone'), ''), v_old.phone),
    email = nullif(trim(p_employee ->> 'email'), ''),
    address = nullif(trim(p_employee ->> 'address'), ''),
    emergency_contact_name = nullif(trim(p_employee ->> 'emergency_contact_name'), ''),
    emergency_contact_phone = nullif(trim(p_employee ->> 'emergency_contact_phone'), ''),
    designation = coalesce(nullif(trim(p_employee ->> 'designation'), ''), v_old.designation),
    department = coalesce(nullif(trim(p_employee ->> 'department'), ''), v_old.department),
    site = nullif(trim(p_employee ->> 'site'), ''),
    employment_type = coalesce(nullif(trim(p_employee ->> 'employment_type'), ''), v_old.employment_type),
    probation_end_date = nullif(trim(p_employee ->> 'probation_end_date'), '')::date,
    payment_preference = nullif(trim(p_employee ->> 'payment_preference'), ''),
    notes = nullif(trim(p_employee ->> 'notes'), ''),
    updated_at = now(),
    updated_by = auth.uid()
  where id = p_employee_id;
  perform public.write_audit('employee.updated', 'employees', 'employees', p_employee_id, v_code, null,
    jsonb_build_object('full_name', coalesce(nullif(trim(p_employee ->> 'full_name'), ''), v_old.full_name), 'department', coalesce(nullif(trim(p_employee ->> 'department'), ''), v_old.department)));
end $$;

create or replace function public.update_employee_sensitive_data(
  p_employee_id uuid,
  p_identity jsonb default null,
  p_bank jsonb default null
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_code text;
  v_cnic text;
  v_bank_number text;
  v_updated text[] := '{}';
begin
  if not public.has_permission('employees.manage') then
    raise exception 'Permission denied: employees.manage' using errcode = '42501';
  end if;
  select employee_code into v_code from public.employees where id = p_employee_id;
  if v_code is null then raise exception 'Employee not found'; end if;

  if p_identity is not null then
    if not public.has_permission('employees.sensitive.view') then
      raise exception 'Permission denied: employees.sensitive.view' using errcode = '42501';
    end if;
    v_cnic := nullif(trim(p_identity ->> 'cnic'), '');
    if v_cnic is not null and v_cnic !~ '^\d{5}-\d{7}-\d$' then
      raise exception 'CNIC must be in the format 00000-0000000-0';
    end if;
    insert into public.employee_identity_data(employee_id, cnic, date_of_birth, updated_by)
    values (p_employee_id, v_cnic, nullif(trim(p_identity ->> 'date_of_birth'), '')::date, auth.uid())
    on conflict (employee_id) do update set
      cnic = excluded.cnic, date_of_birth = excluded.date_of_birth, updated_at = now(), updated_by = auth.uid();
    v_updated := array_append(v_updated, 'identity');
  end if;

  if p_bank is not null then
    if not public.has_permission('employees.bank.view') then
      raise exception 'Permission denied: employees.bank.view' using errcode = '42501';
    end if;
    v_bank_number := nullif(trim(p_bank ->> 'bank_account_number'), '');
    insert into public.employee_bank_data(employee_id, bank_name, bank_account_title, bank_account_number, updated_by)
    values (p_employee_id, nullif(trim(p_bank ->> 'bank_name'), ''), nullif(trim(p_bank ->> 'bank_account_title'), ''), v_bank_number, auth.uid())
    on conflict (employee_id) do update set
      bank_name = excluded.bank_name, bank_account_title = excluded.bank_account_title,
      bank_account_number = excluded.bank_account_number, updated_at = now(), updated_by = auth.uid();
    v_updated := array_append(v_updated, 'bank');
  end if;

  perform public.write_audit('employee.sensitive_updated', 'employees', 'employee_identity_data', p_employee_id, v_code, null,
    jsonb_build_object(
      'updated', to_jsonb(v_updated),
      'cnic', case when v_cnic is null then null else '*****-*******-' || right(v_cnic, 1) end,
      'bank_account', case when v_bank_number is null then null else '****' || right(v_bank_number, 4) end
    ));
end $$;

create or replace function public.change_employee_status(
  p_employee_id uuid,
  p_status text,
  p_leaving_date date,
  p_reason text
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old public.employees;
begin
  if not public.has_permission('employees.manage') then
    raise exception 'Permission denied: employees.manage' using errcode = '42501';
  end if;
  if p_status not in ('active', 'on_leave', 'suspended', 'resigned', 'terminated', 'archived') then
    raise exception 'Invalid employee status';
  end if;
  if p_reason is null or char_length(trim(p_reason)) = 0 then
    raise exception 'A reason is required for a status change';
  end if;
  select * into v_old from public.employees where id = p_employee_id for update;
  if not found then raise exception 'Employee not found'; end if;
  if p_status in ('resigned', 'terminated') and p_leaving_date is null then
    raise exception 'A leaving date is required for % status', p_status;
  end if;
  update public.employees
  set status = p_status,
      leaving_date = case when p_status in ('resigned', 'terminated') then p_leaving_date else null end,
      updated_at = now(),
      updated_by = auth.uid()
  where id = p_employee_id;
  perform public.write_audit('employee.status_changed', 'employees', 'employees', p_employee_id, v_old.employee_code, p_reason,
    jsonb_build_object('old_status', v_old.status, 'new_status', p_status, 'old_leaving_date', v_old.leaving_date, 'new_leaving_date', p_leaving_date));
end $$;

create or replace function public.upsert_salary_component(p_component jsonb)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid := nullif(trim(p_component ->> 'id'), '')::uuid;
  v_code text;
  v_name text := nullif(trim(p_component ->> 'name'), '');
  v_type text := nullif(trim(p_component ->> 'component_type'), '');
  v_method text := nullif(trim(p_component ->> 'calculation_method'), '');
  v_amount numeric := nullif(trim(p_component ->> 'default_amount'), '')::numeric;
  v_percentage numeric := nullif(trim(p_component ->> 'default_percentage'), '')::numeric;
  v_statutory boolean := coalesce((p_component ->> 'is_statutory')::boolean, false);
  v_active boolean := coalesce((p_component ->> 'active')::boolean, true);
  v_order integer := coalesce((p_component ->> 'display_order')::integer, 0);
  v_notes text := nullif(trim(p_component ->> 'notes'), '');
begin
  if not public.has_permission('payroll.settings') then
    raise exception 'Permission denied: payroll.settings' using errcode = '42501';
  end if;
  if v_name is null then raise exception 'Component name is required'; end if;
  if v_type not in ('earning', 'deduction') then raise exception 'Component type must be earning or deduction'; end if;
  if v_method not in ('fixed', 'percentage_of_basic') then raise exception 'Invalid calculation method'; end if;
  if v_method = 'fixed' then
    v_percentage := null;
    if v_amount is not null and v_amount < 0 then raise exception 'Default amount cannot be negative'; end if;
  else
    v_amount := null;
    if v_percentage is not null and (v_percentage < 0 or v_percentage > 100) then raise exception 'Percentage must be between 0 and 100'; end if;
  end if;

  if v_id is null then
    v_code := upper(nullif(trim(p_component ->> 'code'), ''));
    if v_code is null or v_code !~ '^[A-Z0-9_]{2,30}$' then
      raise exception 'Component code must be 2-30 characters: uppercase letters, digits or underscore';
    end if;
    insert into public.salary_components(code, name, component_type, calculation_method, default_amount, default_percentage, is_statutory, active, display_order, notes, created_by, updated_by)
    values (v_code, v_name, v_type, v_method, v_amount, v_percentage, v_statutory, v_active, v_order, v_notes, auth.uid(), auth.uid())
    returning id into v_id;
    perform public.write_audit('salary_component.created', 'payroll', 'salary_components', v_id, v_code, null,
      jsonb_build_object('name', v_name, 'type', v_type, 'method', v_method, 'default_amount', v_amount, 'default_percentage', v_percentage));
  else
    select code into v_code from public.salary_components where id = v_id for update;
    if v_code is null then raise exception 'Salary component not found'; end if;
    update public.salary_components set
      name = v_name, component_type = v_type, calculation_method = v_method,
      default_amount = v_amount, default_percentage = v_percentage,
      is_statutory = v_statutory, active = v_active, display_order = v_order, notes = v_notes,
      updated_at = now(), updated_by = auth.uid()
    where id = v_id;
    perform public.write_audit('salary_component.updated', 'payroll', 'salary_components', v_id, v_code, null,
      jsonb_build_object('name', v_name, 'type', v_type, 'method', v_method, 'default_amount', v_amount, 'default_percentage', v_percentage, 'active', v_active));
  end if;
  return v_id;
end $$;

create or replace function public.set_salary_revision(
  p_employee_id uuid,
  p_effective_from date,
  p_basic_salary numeric,
  p_lines jsonb,
  p_reason text
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_employee public.employees;
  v_effective_to date;
  v_basic numeric(14, 2);
  v_line jsonb;
  v_comp public.salary_components;
  v_amount numeric(14, 2);
  v_percentage numeric(6, 2);
  v_reason text := nullif(trim(p_reason), '');
begin
  if not public.has_permission('payroll.salary.manage') then
    raise exception 'Permission denied: payroll.salary.manage' using errcode = '42501';
  end if;
  select * into v_employee from public.employees where id = p_employee_id for update;
  if not found then raise exception 'Employee not found'; end if;
  if v_employee.status = 'archived' then raise exception 'Archived employees cannot get a salary revision'; end if;
  if p_effective_from is null then raise exception 'Effective from date is required'; end if;
  if p_basic_salary is null or p_basic_salary <= 0 then raise exception 'Basic salary must be greater than zero'; end if;
  v_basic := round(p_basic_salary, 2);
  if exists (select 1 from public.salary_history where employee_id = p_employee_id and effective_from = p_effective_from) then
    raise exception 'A salary revision already starts on %. Choose a different effective date.', p_effective_from;
  end if;

  select min(effective_from) into v_effective_to
  from public.salary_history
  where employee_id = p_employee_id and effective_from > p_effective_from;

  update public.salary_history
  set effective_to = p_effective_from, updated_at = now(), updated_by = auth.uid()
  where employee_id = p_employee_id
    and effective_from < p_effective_from
    and (effective_to is null or effective_to > p_effective_from);

  insert into public.salary_history(employee_id, effective_from, effective_to, basic_salary, revision_reason, created_by, updated_by)
  values (p_employee_id, p_effective_from, v_effective_to, v_basic, v_reason, auth.uid(), auth.uid())
  returning id into v_id;

  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    select * into v_comp from public.salary_components where id = (v_line ->> 'component_id')::uuid;
    if not found then raise exception 'Salary component not found'; end if;
    if exists (select 1 from public.salary_structure_lines where salary_history_id = v_id and component_id = v_comp.id) then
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
      v_id, v_comp.id, v_comp.name, v_comp.component_type, v_comp.calculation_method, v_percentage, v_amount
    );
  end loop;

  perform public.write_audit('salary.revision_added', 'payroll', 'salary_history', v_id, v_employee.employee_code, v_reason,
    jsonb_build_object('employee_id', p_employee_id, 'effective_from', p_effective_from, 'effective_to', v_effective_to, 'basic_salary', v_basic, 'line_count', jsonb_array_length(coalesce(p_lines, '[]'::jsonb))));
  return v_id;
end $$;

create or replace function public.create_payroll_period(
  p_period_code text,
  p_start_date date,
  p_end_date date,
  p_name text default null,
  p_notes text default null
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_code text := trim(p_period_code);
  v_name text := nullif(trim(p_name), '');
begin
  if not public.has_permission('payroll.prepare') then
    raise exception 'Permission denied: payroll.prepare' using errcode = '42501';
  end if;
  if v_code is null or v_code !~ '^\d{4}-\d{2}$' then raise exception 'Period code must be YYYY-MM'; end if;
  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then raise exception 'Period start date must be on or before the end date'; end if;
  if exists (select 1 from public.salary_periods where period_code = v_code) then raise exception 'Period % already exists', v_code; end if;
  if exists (select 1 from public.salary_periods where start_date <= p_end_date and end_date >= p_start_date) then
    raise exception 'Period dates overlap an existing payroll period';
  end if;
  if v_name is null then v_name := trim(to_char(p_start_date, 'FMMonth YYYY')); end if;
  insert into public.salary_periods(period_code, name, start_date, end_date, status, notes, created_by, updated_by)
  values (v_code, v_name, p_start_date, p_end_date, 'draft', nullif(trim(p_notes), ''), auth.uid(), auth.uid())
  returning id into v_id;
  perform public.write_audit('payroll.period_created', 'payroll', 'salary_periods', v_id, v_code, null,
    jsonb_build_object('name', v_name, 'start_date', p_start_date, 'end_date', p_end_date));
  return v_id;
end $$;

create or replace function public.calculate_payroll_period(p_period_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_emp public.employees;
  v_rev public.salary_history;
  v_item public.salary_items;
  v_structure public.salary_structure_lines;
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
      if exists (select 1 from public.advance_allocations where salary_item_id = v_item.id and allocation_type = 'salary') then
        raise exception 'Release advance allocations for % before recalculating', v_item.employee_code_snapshot;
      end if;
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

create or replace function public.add_payroll_adjustment(
  p_salary_item_id uuid,
  p_line_type text,
  p_description text,
  p_category text,
  p_amount numeric,
  p_reason text
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_item public.salary_items;
  v_period public.salary_periods;
  v_id uuid;
  v_desc text := nullif(trim(p_description), '');
  v_reason text := nullif(trim(p_reason), '');
begin
  if not public.has_permission('payroll.prepare') then
    raise exception 'Permission denied: payroll.prepare' using errcode = '42501';
  end if;
  if p_line_type not in ('earning', 'deduction') then raise exception 'Adjustment direction must be earning or deduction'; end if;
  if v_desc is null then raise exception 'Adjustment description is required'; end if;
  if v_reason is null then raise exception 'Adjustment reason is required'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Adjustment amount must be greater than zero'; end if;
  select * into v_item from public.salary_items where id = p_salary_item_id for update;
  if not found then raise exception 'Salary item not found'; end if;
  select * into v_period from public.salary_periods where id = v_item.period_id for update;
  if v_period.status <> 'calculated' then raise exception 'Adjustments are allowed only in a calculated payroll period'; end if;
  if v_item.status <> 'active' then raise exception 'Salary item is not active'; end if;

  insert into public.salary_item_lines(salary_item_id, line_type, source, component_id, description, category, amount, reason, created_by)
  values (p_salary_item_id, p_line_type, 'manual', null, v_desc, nullif(trim(p_category), ''), round(p_amount, 2), v_reason, auth.uid())
  returning id into v_id;
  perform public.recalculate_salary_item(p_salary_item_id);
  perform public.write_audit('payroll.adjustment_added', 'payroll', 'salary_item_lines', v_id, v_item.employee_code_snapshot, v_reason,
    jsonb_build_object('salary_item_id', p_salary_item_id, 'line_type', p_line_type, 'description', v_desc, 'amount', round(p_amount, 2)));
  return v_id;
end $$;

create or replace function public.remove_payroll_adjustment(p_line_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_line public.salary_item_lines;
  v_item public.salary_items;
  v_period public.salary_periods;
  v_reason text := nullif(trim(p_reason), '');
begin
  if not public.has_permission('payroll.prepare') then
    raise exception 'Permission denied: payroll.prepare' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to remove an adjustment'; end if;
  select * into v_line from public.salary_item_lines where id = p_line_id for update;
  if not found then raise exception 'Adjustment line not found'; end if;
  if v_line.source <> 'manual' then raise exception 'Only manual adjustments can be removed'; end if;
  select * into v_item from public.salary_items where id = v_line.salary_item_id for update;
  select * into v_period from public.salary_periods where id = v_item.period_id for update;
  if v_period.status <> 'calculated' then raise exception 'Adjustments are allowed only in a calculated payroll period'; end if;
  delete from public.salary_item_lines where id = p_line_id;
  perform public.recalculate_salary_item(v_item.id);
  perform public.write_audit('payroll.adjustment_removed', 'payroll', 'salary_item_lines', p_line_id, v_item.employee_code_snapshot, v_reason,
    jsonb_build_object('salary_item_id', v_item.id, 'line_type', v_line.line_type, 'description', v_line.description, 'amount', v_line.amount));
end $$;

create or replace function public.remove_draft_payroll_item(p_salary_item_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_item public.salary_items;
  v_period public.salary_periods;
  v_reason text := nullif(trim(p_reason), '');
begin
  if not public.has_permission('payroll.prepare') then
    raise exception 'Permission denied: payroll.prepare' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to remove a payroll item'; end if;
  select * into v_item from public.salary_items where id = p_salary_item_id for update;
  if not found then raise exception 'Salary item not found'; end if;
  select * into v_period from public.salary_periods where id = v_item.period_id for update;
  if v_period.status not in ('draft', 'calculated') then raise exception 'Items can be removed only in a draft or calculated period'; end if;
  if exists (select 1 from public.advance_allocations where salary_item_id = p_salary_item_id) then
    raise exception 'This item has allocation history and cannot be removed. Release active allocations or keep the item.';
  end if;
  delete from public.salary_items where id = p_salary_item_id;
  perform public.write_audit('payroll.item_removed', 'payroll', 'salary_items', p_salary_item_id, v_item.employee_code_snapshot, v_reason,
    jsonb_build_object('period_code', v_period.period_code, 'net_payable', v_item.net_payable));
end $$;

create or replace function public.submit_payroll_period(p_period_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_count integer;
  v_net numeric;
begin
  if not public.has_permission('payroll.prepare') then
    raise exception 'Permission denied: payroll.prepare' using errcode = '42501';
  end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status <> 'calculated' then raise exception 'Only a calculated period can be submitted. Current status: %', v_period.status; end if;
  select count(*), coalesce(sum(net_payable), 0) into v_count, v_net
  from public.salary_items where period_id = p_period_id and status = 'active';
  if v_count = 0 then raise exception 'Cannot submit a period with no active salary items'; end if;
  update public.salary_periods set status = 'submitted', submitted_at = now(), submitted_by = auth.uid(), updated_at = now(), updated_by = auth.uid() where id = p_period_id;
  perform public.write_audit('payroll.submitted', 'payroll', 'salary_periods', p_period_id, v_period.period_code, null,
    jsonb_build_object('item_count', v_count, 'total_net', v_net));
end $$;

create or replace function public.approve_payroll_period(p_period_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_count integer;
  v_net numeric;
begin
  if not public.has_permission('payroll.approve') then
    raise exception 'Permission denied: payroll.approve' using errcode = '42501';
  end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status <> 'submitted' then raise exception 'Only a submitted period can be approved. Current status: %', v_period.status; end if;
  if exists (select 1 from public.salary_items where period_id = p_period_id and status = 'active' and net_payable < 0) then
    raise exception 'Cannot approve: one or more employees have a negative net payable. Fix the adjustments first.';
  end if;
  select count(*), coalesce(sum(net_payable), 0) into v_count, v_net from public.salary_items where period_id = p_period_id and status = 'active';
  update public.salary_periods set status = 'approved', approved_at = now(), approved_by = auth.uid(), updated_at = now(), updated_by = auth.uid() where id = p_period_id;
  perform public.write_audit('payroll.approved', 'payroll', 'salary_periods', p_period_id, v_period.period_code, null,
    jsonb_build_object('item_count', v_count, 'total_net', v_net));
end $$;

create or replace function public.reject_payroll_period(p_period_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_reason text := nullif(trim(p_reason), '');
begin
  if not public.has_permission('payroll.approve') then
    raise exception 'Permission denied: payroll.approve' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to reject a payroll period'; end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status <> 'submitted' then raise exception 'Only a submitted period can be rejected. Current status: %', v_period.status; end if;
  update public.salary_periods set status = 'calculated', submitted_at = null, submitted_by = null, approved_at = null, approved_by = null, updated_at = now(), updated_by = auth.uid() where id = p_period_id;
  perform public.write_audit('payroll.rejected', 'payroll', 'salary_periods', p_period_id, v_period.period_code, v_reason, '{}'::jsonb);
end $$;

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
  if v_period.status <> 'approved' then
    raise exception 'Only an approved period can be finalized. Current status: %', v_period.status;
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

  update public.salary_periods set
    status = 'calculated', submitted_at = null, submitted_by = null, approved_at = null, approved_by = null,
    finalized_at = null, finalized_by = null, reopen_count = reopen_count + 1, updated_at = now(), updated_by = auth.uid()
  where id = p_period_id;
  perform public.write_audit('payroll.reopened', 'payroll', 'salary_periods', p_period_id, v_period.period_code, v_reason,
    jsonb_build_object('released_allocation_total', v_released, 'reopen_count', v_period.reopen_count + 1));
end $$;

create or replace function public.close_payroll_period(p_period_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_period public.salary_periods;
  v_unpaid integer;
  v_paid numeric;
begin
  if not public.has_permission('payroll.close') then
    raise exception 'Permission denied: payroll.close' using errcode = '42501';
  end if;
  select * into v_period from public.salary_periods where id = p_period_id for update;
  if not found then raise exception 'Payroll period not found'; end if;
  if v_period.status <> 'finalized' then raise exception 'Only a finalized period can be closed. Current status: %', v_period.status; end if;
  select count(*) into v_unpaid from public.salary_items where period_id = p_period_id and status = 'active' and payment_status <> 'paid';
  if v_unpaid > 0 then raise exception 'Cannot close: % salary item(s) are not fully paid', v_unpaid; end if;
  select coalesce(sum(total_paid), 0) into v_paid from public.salary_items where period_id = p_period_id and status = 'active';
  update public.salary_periods set status = 'closed', closed_at = now(), closed_by = auth.uid(), updated_at = now(), updated_by = auth.uid() where id = p_period_id;
  perform public.write_audit('payroll.closed', 'payroll', 'salary_periods', p_period_id, v_period.period_code, null, jsonb_build_object('paid_total', v_paid));
end $$;

create or replace function public.create_employee_advance(
  p_employee_id uuid,
  p_advance_date date,
  p_amount numeric,
  p_cash_account_id uuid,
  p_payment_method text,
  p_reference_no text default null,
  p_notes text default null,
  p_request_id uuid default null
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
  v_existing uuid;
  v_advance_no text;
  v_txn uuid;
  v_emp public.employees;
  v_amount numeric(14, 2) := round(p_amount, 2);
  v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not public.has_permission('payroll.advances.manage') then
    raise exception 'Permission denied: payroll.advances.manage' using errcode = '42501';
  end if;
  v_existing := public.claim_request(p_request_id, 'advance.create');
  if v_existing is not null then return v_existing; end if;
  select * into v_emp from public.employees where id = p_employee_id for update;
  if not found then raise exception 'Employee not found'; end if;
  if v_emp.status not in ('active', 'on_leave', 'suspended') then raise exception 'Advances can be recorded only for active, on-leave or suspended employees'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Advance amount must be greater than zero'; end if;
  if p_advance_date is null then raise exception 'Advance date is required'; end if;
  if p_advance_date > v_today then raise exception 'Advance date cannot be in the future'; end if;
  if p_payment_method not in ('cash', 'cheque', 'bank_transfer') then raise exception 'Payment method must be cash, cheque or bank_transfer'; end if;

  v_id := gen_random_uuid();
  v_advance_no := 'ADV-' || to_char(p_advance_date, 'YYYYMM') || '-' || lpad(nextval('public.advance_no_seq')::text, 4, '0');
  v_txn := public.post_cash_entry(p_advance_date, p_cash_account_id, 'out', v_amount, 'employee_advance', 'employee_advance', v_id, 'Employee advance ' || v_advance_no, null);
  insert into public.employee_advances(id, advance_no, employee_id, advance_date, amount, cash_account_id, payment_method, reference_no, notes, status, cash_transaction_id, created_by, updated_by)
  values (v_id, v_advance_no, p_employee_id, p_advance_date, v_amount, p_cash_account_id, p_payment_method, nullif(trim(p_reference_no), ''), nullif(trim(p_notes), ''), 'open', v_txn, auth.uid(), auth.uid());
  perform public.finish_request(p_request_id, v_id);
  perform public.write_audit('advance.created', 'payroll', 'employee_advances', v_id, v_advance_no, null,
    jsonb_build_object('employee_id', p_employee_id, 'employee_code', v_emp.employee_code, 'amount', v_amount, 'cash_account_id', p_cash_account_id, 'cash_transaction_id', v_txn));
  return v_id;
end $$;

create or replace function public.void_employee_advance(p_advance_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_advance public.employee_advances;
  v_reason text := nullif(trim(p_reason), '');
  v_original public.cash_transactions;
  v_txn uuid;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not public.has_permission('payroll.advances.manage') then
    raise exception 'Permission denied: payroll.advances.manage' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to void an advance'; end if;
  select * into v_advance from public.employee_advances where id = p_advance_id for update;
  if not found then raise exception 'Advance not found'; end if;
  if v_advance.status = 'voided' then raise exception 'Advance is already voided'; end if;
  if exists (select 1 from public.advance_allocations where advance_id = p_advance_id and status = 'active') then
    raise exception 'Reverse or settle active allocations before voiding this advance';
  end if;
  select * into v_original from public.cash_transactions where id = v_advance.cash_transaction_id;
  v_txn := public.post_cash_entry(v_today, v_original.cash_account_id, 'in', v_advance.amount, 'employee_advance_void', 'advance_void', p_advance_id, 'Void advance ' || v_advance.advance_no, v_original.id);
  update public.employee_advances set status = 'voided', void_reason = v_reason, voided_at = now(), voided_by = auth.uid(), updated_at = now(), updated_by = auth.uid() where id = p_advance_id;
  perform public.write_audit('advance.voided', 'payroll', 'employee_advances', p_advance_id, v_advance.advance_no, v_reason,
    jsonb_build_object('reversal_transaction_id', v_txn, 'amount', v_advance.amount));
end $$;

create or replace function public.set_salary_advance_allocation(p_advance_id uuid, p_salary_item_id uuid, p_amount numeric)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_advance public.employee_advances;
  v_item public.salary_items;
  v_period public.salary_periods;
  v_existing_id uuid;
  v_other_applied numeric;
  v_outstanding numeric;
  v_amount numeric(14, 2) := round(p_amount, 2);
  v_id uuid;
begin
  if not public.has_permission('payroll.advances.manage') then
    raise exception 'Permission denied: payroll.advances.manage' using errcode = '42501';
  end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Allocation amount must be greater than zero'; end if;
  select * into v_item from public.salary_items where id = p_salary_item_id;
  if not found then raise exception 'Salary item not found'; end if;
  select * into v_period from public.salary_periods where id = v_item.period_id for update;
  select * into v_item from public.salary_items where id = p_salary_item_id for update;
  if v_period.status <> 'calculated' then raise exception 'Advance allocation is allowed only while the payroll period is calculated'; end if;
  if v_item.status <> 'active' then raise exception 'Salary item is not active'; end if;
  select * into v_advance from public.employee_advances where id = p_advance_id for update;
  if not found then raise exception 'Advance not found'; end if;
  if v_advance.status = 'voided' then raise exception 'A voided advance cannot be allocated'; end if;
  if v_advance.employee_id <> v_item.employee_id then raise exception 'Advance does not belong to this employee'; end if;

  select id into v_existing_id from public.advance_allocations
  where advance_id = p_advance_id and salary_item_id = p_salary_item_id and allocation_type = 'salary' and status = 'active';
  select coalesce(sum(amount), 0) into v_other_applied from public.advance_allocations
  where advance_id = p_advance_id and status = 'active' and id <> coalesce(v_existing_id, '00000000-0000-0000-0000-000000000000'::uuid);
  v_outstanding := round(v_advance.amount - v_other_applied, 2);
  if v_amount > v_outstanding then raise exception 'Allocation exceeds the outstanding advance amount of %', v_outstanding; end if;

  if v_existing_id is not null then
    update public.advance_allocations set amount = v_amount where id = v_existing_id;
    v_id := v_existing_id;
  else
    insert into public.advance_allocations(advance_id, employee_id, allocation_type, salary_item_id, amount, status, created_by)
    values (p_advance_id, v_item.employee_id, 'salary', p_salary_item_id, v_amount, 'active', auth.uid())
    returning id into v_id;
  end if;
  perform public.refresh_advance_status(p_advance_id);
  perform public.recalculate_salary_item(p_salary_item_id);
  perform public.write_audit('advance.allocation_set', 'payroll', 'advance_allocations', v_id, v_advance.advance_no, null,
    jsonb_build_object('advance_id', p_advance_id, 'salary_item_id', p_salary_item_id, 'employee_code', v_item.employee_code_snapshot, 'amount', v_amount));
  return v_id;
end $$;

create or replace function public.reverse_advance_allocation(p_allocation_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_alloc public.advance_allocations;
  v_item public.salary_items;
  v_period public.salary_periods;
  v_advance public.employee_advances;
  v_reason text := nullif(trim(p_reason), '');
begin
  if not public.has_permission('payroll.advances.manage') then
    raise exception 'Permission denied: payroll.advances.manage' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to reverse an allocation'; end if;
  select * into v_alloc from public.advance_allocations where id = p_allocation_id for update;
  if not found then raise exception 'Allocation not found'; end if;
  if v_alloc.status <> 'active' or v_alloc.allocation_type <> 'salary' then raise exception 'Only active salary allocations can be reversed here'; end if;
  select * into v_item from public.salary_items where id = v_alloc.salary_item_id for update;
  select * into v_period from public.salary_periods where id = v_item.period_id for update;
  if v_period.status <> 'calculated' then raise exception 'Allocation can be released only while the period is calculated'; end if;
  update public.advance_allocations set status = 'reversed', reversed_at = now(), reversed_by = auth.uid(), reversal_reason = v_reason where id = p_allocation_id;
  perform public.refresh_advance_status(v_alloc.advance_id);
  perform public.recalculate_salary_item(v_item.id);
  select * into v_advance from public.employee_advances where id = v_alloc.advance_id;
  perform public.write_audit('advance.allocation_reversed', 'payroll', 'advance_allocations', p_allocation_id, v_advance.advance_no, v_reason,
    jsonb_build_object('amount', v_alloc.amount, 'salary_item_id', v_item.id, 'employee_code', v_item.employee_code_snapshot));
end $$;

create or replace function public.record_advance_repayment(
  p_advance_id uuid,
  p_amount numeric,
  p_repayment_date date,
  p_cash_account_id uuid,
  p_payment_method text,
  p_reference_no text default null,
  p_notes text default null
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_advance public.employee_advances;
  v_amount numeric(14, 2) := round(p_amount, 2);
  v_outstanding numeric;
  v_id uuid;
  v_txn uuid;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not (public.has_permission('payroll.pay') or public.has_permission('payroll.advances.manage')) then
    raise exception 'Permission denied: payroll.pay or payroll.advances.manage' using errcode = '42501';
  end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Repayment amount must be greater than zero'; end if;
  if p_repayment_date is null then raise exception 'Repayment date is required'; end if;
  if p_repayment_date > v_today then raise exception 'Repayment date cannot be in the future'; end if;
  if p_payment_method not in ('cash', 'cheque', 'bank_transfer') then raise exception 'Invalid payment method'; end if;
  if p_payment_method <> 'cash' and nullif(trim(p_reference_no), '') is null then raise exception 'Reference number is required for cheque or bank transfer'; end if;
  select * into v_advance from public.employee_advances where id = p_advance_id for update;
  if not found then raise exception 'Advance not found'; end if;
  if v_advance.status = 'voided' then raise exception 'A voided advance cannot accept repayments'; end if;
  select round(v_advance.amount - coalesce(sum(amount), 0), 2) into v_outstanding
  from public.advance_allocations where advance_id = p_advance_id and status = 'active';
  if v_outstanding <= 0 then raise exception 'Advance is already fully settled'; end if;
  if v_amount > v_outstanding then raise exception 'Repayment exceeds the outstanding advance amount of %', v_outstanding; end if;

  v_id := gen_random_uuid();
  v_txn := public.post_cash_entry(p_repayment_date, p_cash_account_id, 'in', v_amount, 'advance_repayment', 'advance_repayment', v_id, 'Advance repayment ' || v_advance.advance_no, null);
  insert into public.advance_allocations(id, advance_id, employee_id, allocation_type, cash_transaction_id, amount, status, created_by)
  values (v_id, p_advance_id, v_advance.employee_id, 'direct_repayment', v_txn, v_amount, 'active', auth.uid());
  perform public.refresh_advance_status(p_advance_id);
  perform public.write_audit('advance.repayment_recorded', 'payroll', 'advance_allocations', v_id, v_advance.advance_no, null,
    jsonb_build_object('advance_id', p_advance_id, 'amount', v_amount, 'cash_transaction_id', v_txn));
  return v_id;
end $$;

create or replace function public.void_advance_repayment(p_allocation_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_alloc public.advance_allocations;
  v_advance public.employee_advances;
  v_original public.cash_transactions;
  v_txn uuid;
  v_reason text := nullif(trim(p_reason), '');
  v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not (public.has_permission('payroll.pay') or public.has_permission('payroll.advances.manage')) then
    raise exception 'Permission denied: payroll.pay or payroll.advances.manage' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to void a repayment'; end if;
  select * into v_alloc from public.advance_allocations where id = p_allocation_id for update;
  if not found then raise exception 'Repayment not found'; end if;
  if v_alloc.status <> 'active' or v_alloc.allocation_type <> 'direct_repayment' then raise exception 'Only an active direct repayment can be voided'; end if;
  select * into v_advance from public.employee_advances where id = v_alloc.advance_id for update;
  if v_advance.status = 'voided' then raise exception 'The advance is already voided'; end if;
  select * into v_original from public.cash_transactions where id = v_alloc.cash_transaction_id;
  v_txn := public.post_cash_entry(v_today, v_original.cash_account_id, 'out', v_alloc.amount, 'advance_repayment_void', 'advance_repayment_void', p_allocation_id, 'Void advance repayment ' || v_advance.advance_no, v_original.id);
  update public.advance_allocations set status = 'reversed', reversed_at = now(), reversed_by = auth.uid(), reversal_reason = v_reason where id = p_allocation_id;
  perform public.refresh_advance_status(v_advance.id);
  perform public.write_audit('advance.repayment_voided', 'payroll', 'advance_allocations', p_allocation_id, v_advance.advance_no, v_reason,
    jsonb_build_object('amount', v_alloc.amount, 'reversal_transaction_id', v_txn));
end $$;

create or replace function public.record_salary_payment(
  p_salary_item_id uuid,
  p_payment_date date,
  p_amount numeric,
  p_payment_method text,
  p_cash_account_id uuid,
  p_reference_no text default null,
  p_notes text default null,
  p_request_id uuid default null
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_item public.salary_items;
  v_period public.salary_periods;
  v_existing uuid;
  v_amount numeric(14, 2) := round(p_amount, 2);
  v_outstanding numeric;
  v_ref text := nullif(trim(p_reference_no), '');
  v_payment_id uuid;
  v_payment_no text;
  v_txn uuid;
  v_new_paid numeric;
  v_period_id uuid;
begin
  if not public.has_permission('payroll.pay') then
    raise exception 'Permission denied: payroll.pay' using errcode = '42501';
  end if;
  v_existing := public.claim_request(p_request_id, 'salary.payment');
  if v_existing is not null then return v_existing; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Payment amount must be greater than zero'; end if;
  if p_payment_date is null then raise exception 'Payment date is required'; end if;
  if p_payment_method not in ('cash', 'cheque', 'bank_transfer') then raise exception 'Invalid payment method'; end if;
  if p_payment_method <> 'cash' and v_ref is null then raise exception 'Reference number is required for cheque or bank transfer'; end if;

  select period_id into v_period_id from public.salary_items where id = p_salary_item_id;
  if v_period_id is null then raise exception 'Salary item not found'; end if;
  select * into v_period from public.salary_periods where id = v_period_id for update;
  select * into v_item from public.salary_items where id = p_salary_item_id for update;
  if v_period.status <> 'finalized' then raise exception 'Salary payments are allowed only for a finalized period. Current status: %', v_period.status; end if;
  if v_item.status <> 'active' then raise exception 'Salary item is not active'; end if;
  v_outstanding := round(v_item.net_payable - v_item.total_paid, 2);
  if v_outstanding <= 0 then raise exception 'Salary item is already fully paid'; end if;
  if v_amount > v_outstanding then raise exception 'Payment exceeds the outstanding salary of %', v_outstanding; end if;

  v_payment_id := gen_random_uuid();
  v_payment_no := 'PAY-' || to_char(p_payment_date, 'YYYYMM') || '-' || lpad(nextval('public.payment_no_seq')::text, 4, '0');
  v_txn := public.post_cash_entry(p_payment_date, p_cash_account_id, 'out', v_amount, 'salary_payment', 'salary_payment', v_payment_id, 'Salary payment ' || v_payment_no, null);
  insert into public.salary_payments(id, payment_no, employee_id, salary_item_id, period_id, payment_date, amount, payment_method, cash_account_id, reference_no, notes, status, cash_transaction_id, created_by)
  values (v_payment_id, v_payment_no, v_item.employee_id, p_salary_item_id, v_period_id, p_payment_date, v_amount, p_payment_method, p_cash_account_id, v_ref, nullif(trim(p_notes), ''), 'posted', v_txn, auth.uid());

  v_new_paid := round(v_item.total_paid + v_amount, 2);
  update public.salary_items set
    total_paid = v_new_paid,
    payment_status = case when v_new_paid >= v_item.net_payable then 'paid' when v_new_paid > 0 then 'partially_paid' else 'unpaid' end,
    updated_at = now(), updated_by = auth.uid()
  where id = p_salary_item_id;
  perform public.finish_request(p_request_id, v_payment_id);
  perform public.write_audit('payment.recorded', 'payroll', 'salary_payments', v_payment_id, v_payment_no, null,
    jsonb_build_object('salary_item_id', p_salary_item_id, 'employee_code', v_item.employee_code_snapshot, 'amount', v_amount, 'method', p_payment_method, 'cash_transaction_id', v_txn));
  return v_payment_id;
end $$;

create or replace function public.void_salary_payment(p_payment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_payment public.salary_payments;
  v_item public.salary_items;
  v_period public.salary_periods;
  v_original public.cash_transactions;
  v_txn uuid;
  v_reason text := nullif(trim(p_reason), '');
  v_paid numeric;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not public.has_permission('payroll.pay') then
    raise exception 'Permission denied: payroll.pay' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'A reason is required to void a payment'; end if;
  select * into v_payment from public.salary_payments where id = p_payment_id for update;
  if not found then raise exception 'Payment not found'; end if;
  if v_payment.status <> 'posted' then raise exception 'Payment is already voided'; end if;
  select * into v_period from public.salary_periods where id = v_payment.period_id for update;
  if v_period.status <> 'finalized' then raise exception 'Payments can be voided only while the period is finalized. Current status: %', v_period.status; end if;
  select * into v_item from public.salary_items where id = v_payment.salary_item_id for update;
  select * into v_original from public.cash_transactions where id = v_payment.cash_transaction_id;

  v_txn := public.post_cash_entry(v_today, v_original.cash_account_id, 'in', v_payment.amount, 'salary_payment_void', 'salary_payment_void', p_payment_id, 'Void salary payment ' || v_payment.payment_no, v_original.id);
  update public.salary_payments set status = 'voided', void_reason = v_reason, voided_at = now(), voided_by = auth.uid() where id = p_payment_id;
  select coalesce(sum(amount), 0) into v_paid from public.salary_payments where salary_item_id = v_payment.salary_item_id and status = 'posted';
  v_paid := round(v_paid, 2);
  update public.salary_items set
    total_paid = v_paid,
    payment_status = case when v_paid >= net_payable then 'paid' when v_paid > 0 then 'partially_paid' else 'unpaid' end,
    updated_at = now(), updated_by = auth.uid()
  where id = v_payment.salary_item_id;
  perform public.write_audit('payment.voided', 'payroll', 'salary_payments', p_payment_id, v_payment.payment_no, v_reason,
    jsonb_build_object('amount', v_payment.amount, 'reversal_transaction_id', v_txn));
end $$;

create or replace function public.generate_salary_slip(p_salary_item_id uuid, p_reason text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_item public.salary_items;
  v_period public.salary_periods;
  v_version integer;
  v_slip_id uuid;
  v_slip_no text;
  v_reason text := nullif(trim(p_reason), '');
begin
  if not public.has_permission('payroll.slips.view') then
    raise exception 'Permission denied: payroll.slips.view' using errcode = '42501';
  end if;
  select * into v_item from public.salary_items where id = p_salary_item_id for update;
  if not found then raise exception 'Salary item not found'; end if;
  select * into v_period from public.salary_periods where id = v_item.period_id;
  if v_period.status not in ('finalized', 'closed') then raise exception 'Payslips can be generated only after payroll is finalized'; end if;
  select coalesce(max(version), 0) + 1 into v_version from public.salary_slips where salary_item_id = p_salary_item_id;
  if v_version > 1 and v_reason is null then raise exception 'A reason is required to regenerate a payslip'; end if;
  update public.salary_slips set status = 'superseded', reason = 'Superseded by version ' || v_version where salary_item_id = p_salary_item_id and status = 'active';
  v_slip_no := 'SLIP-' || v_period.period_code || '-' || v_item.employee_code_snapshot || '-V' || v_version;
  insert into public.salary_slips(slip_no, salary_item_id, period_id, version, status, generated_by, reason)
  values (v_slip_no, p_salary_item_id, v_item.period_id, v_version, 'active', auth.uid(), v_reason)
  returning id into v_slip_id;
  perform public.write_audit('payslip.generated', 'payroll', 'salary_slips', v_slip_id, v_slip_no, v_reason,
    jsonb_build_object('salary_item_id', p_salary_item_id, 'version', v_version, 'period_code', v_period.period_code));
  return v_slip_id;
end $$;

create or replace function public.update_payroll_setting(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_key text := lower(trim(p_key));
  v_old jsonb;
begin
  if not public.has_permission('payroll.settings') then
    raise exception 'Permission denied: payroll.settings' using errcode = '42501';
  end if;
  if v_key is null or v_key !~ '^[a-z][a-z0-9_]{1,40}$' then raise exception 'Invalid setting key'; end if;
  if p_value is null then raise exception 'Setting value is required'; end if;
  select value into v_old from public.app_settings where key = v_key;
  insert into public.app_settings(key, value, updated_at, updated_by) values (v_key, p_value, now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform public.write_audit('settings.updated', 'payroll', 'app_settings', null, v_key, null,
    jsonb_build_object('old_value', v_old, 'new_value', p_value));
end $$;

create or replace function public.get_payroll_dashboard()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.has_permission('payroll.reports.view') then
    raise exception 'Permission denied: payroll reports' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'active_employees', (select count(*) from public.employees where status = 'active'),
      'pending_approval_count', (select count(*) from public.salary_periods where status = 'submitted'),
      'pending_approval_net', (
        select coalesce(sum(si.net_payable), 0) from public.salary_items si
        join public.salary_periods sp on sp.id = si.period_id
        where sp.status = 'submitted' and si.status = 'active'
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

create or replace function public.log_report_export(p_report text, p_filters jsonb, p_row_count integer)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_permission('payroll.export') then
    raise exception 'Permission denied: payroll.export' using errcode = '42501';
  end if;
  perform public.write_audit('report.exported', 'payroll', null, null, nullif(trim(p_report), ''), null,
    jsonb_build_object('report', p_report, 'filters', coalesce(p_filters, '{}'::jsonb), 'row_count', p_row_count));
end $$;

-- Let clients call only the public API functions.
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.has_payroll_read() to authenticated;
grant execute on function public.bootstrap_first_admin() to authenticated;
grant execute on function public.get_my_access() to authenticated;
grant execute on function public.list_users() to authenticated;
grant execute on function public.set_user_roles(text, text[]) to authenticated;
grant execute on function public.register_employee(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.update_employee(uuid, jsonb) to authenticated;
grant execute on function public.update_employee_sensitive_data(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.change_employee_status(uuid, text, date, text) to authenticated;
grant execute on function public.upsert_salary_component(jsonb) to authenticated;
grant execute on function public.set_salary_revision(uuid, date, numeric, jsonb, text) to authenticated;
grant execute on function public.create_payroll_period(text, date, date, text, text) to authenticated;
grant execute on function public.calculate_payroll_period(uuid) to authenticated;
grant execute on function public.add_payroll_adjustment(uuid, text, text, text, numeric, text) to authenticated;
grant execute on function public.remove_payroll_adjustment(uuid, text) to authenticated;
grant execute on function public.remove_draft_payroll_item(uuid, text) to authenticated;
grant execute on function public.submit_payroll_period(uuid) to authenticated;
grant execute on function public.approve_payroll_period(uuid) to authenticated;
grant execute on function public.reject_payroll_period(uuid, text) to authenticated;
grant execute on function public.finalize_payroll_period(uuid, uuid) to authenticated;
grant execute on function public.reopen_payroll_period(uuid, text) to authenticated;
grant execute on function public.close_payroll_period(uuid) to authenticated;
grant execute on function public.create_employee_advance(uuid, date, numeric, uuid, text, text, text, uuid) to authenticated;
grant execute on function public.void_employee_advance(uuid, text) to authenticated;
grant execute on function public.set_salary_advance_allocation(uuid, uuid, numeric) to authenticated;
grant execute on function public.reverse_advance_allocation(uuid, text) to authenticated;
grant execute on function public.record_advance_repayment(uuid, numeric, date, uuid, text, text, text) to authenticated;
grant execute on function public.void_advance_repayment(uuid, text) to authenticated;
grant execute on function public.record_salary_payment(uuid, date, numeric, text, uuid, text, text, uuid) to authenticated;
grant execute on function public.void_salary_payment(uuid, text) to authenticated;
grant execute on function public.generate_salary_slip(uuid, text) to authenticated;
grant execute on function public.update_payroll_setting(text, jsonb) to authenticated;
grant execute on function public.get_payroll_dashboard() to authenticated;
grant execute on function public.log_report_export(text, jsonb, integer) to authenticated;
