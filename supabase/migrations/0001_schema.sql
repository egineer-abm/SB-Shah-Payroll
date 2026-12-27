-- SB Shah Payroll - 0001 schema
-- Run in Supabase SQL editor or with Supabase CLI migrations.
-- Security notes the client depends on:
--   * All money is NUMERIC(14,2). All timestamps are timestamptz.
--   * Clients never write tables directly. Tables allow SELECT only, gated by RLS.
--   * Writes go through permissioned SECURITY DEFINER functions in 0002_functions.sql.

create extension if not exists btree_gist;

create sequence public.employee_code_seq start 1;
create sequence public.advance_no_seq start 1;
create sequence public.payment_no_seq start 1;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  code text primary key,
  name text not null
);

create table public.permissions (
  code text primary key,
  description text not null
);

create table public.role_permissions (
  role_code text not null references public.roles(code) on delete cascade,
  permission_code text not null references public.permissions(code) on delete cascade,
  primary key (role_code, permission_code)
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_code text not null references public.roles(code) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_code text not null unique,
  full_name text not null,
  father_name text,
  phone text not null,
  email text,
  address text,
  emergency_contact_name text,
  emergency_contact_phone text,
  designation text not null,
  department text not null,
  site text,
  employment_type text not null default 'permanent',
  joining_date date not null,
  probation_end_date date,
  leaving_date date,
  status text not null default 'active',
  payment_preference text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  constraint employees_code_fmt check (employee_code = upper(employee_code) and employee_code ~ '^[A-Z0-9][A-Z0-9_-]{1,19}$'),
  constraint employees_name_len check (char_length(trim(full_name)) >= 2),
  constraint employees_phone_len check (char_length(trim(phone)) >= 7),
  constraint employees_type_chk check (employment_type in ('permanent', 'contract', 'probation')),
  constraint employees_status_chk check (status in ('active', 'on_leave', 'suspended', 'resigned', 'terminated', 'archived')),
  constraint employees_payment_chk check (payment_preference is null or payment_preference in ('cash', 'cheque', 'bank_transfer')),
  constraint employees_dates_chk check (
    (probation_end_date is null or probation_end_date >= joining_date)
    and (leaving_date is null or leaving_date >= joining_date)
  ),
  constraint employees_leaving_chk check (
    (status in ('resigned', 'terminated') and leaving_date is not null)
    or (status not in ('resigned', 'terminated') and leaving_date is null)
  )
);

create index employees_status_idx on public.employees(status);
create index employees_department_idx on public.employees(department);
create index employees_name_idx on public.employees(lower(full_name));

-- Sensitive data is split so RLS can separate identity from bank fields.
create table public.employee_identity_data (
  employee_id uuid primary key references public.employees(id) on delete restrict,
  cnic text unique,
  date_of_birth date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  constraint employee_identity_cnic_fmt check (cnic is null or cnic ~ '^\d{5}-\d{7}-\d$')
);

create table public.employee_bank_data (
  employee_id uuid primary key references public.employees(id) on delete restrict,
  bank_name text,
  bank_account_title text,
  bank_account_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table public.salary_components (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  component_type text not null,
  calculation_method text not null,
  default_amount numeric(14, 2),
  default_percentage numeric(6, 2),
  is_statutory boolean not null default false,
  active boolean not null default true,
  display_order integer not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  constraint salary_components_code_fmt check (code = upper(code) and code ~ '^[A-Z0-9_]{2,30}$'),
  constraint salary_components_type_chk check (component_type in ('earning', 'deduction')),
  constraint salary_components_method_chk check (calculation_method in ('fixed', 'percentage_of_basic')),
  constraint salary_components_defaults_chk check (
    (default_amount is null or default_amount >= 0)
    and (default_percentage is null or default_percentage between 0 and 100)
    and (default_amount is null or default_percentage is null)
  )
);

create table public.salary_history (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  effective_from date not null,
  effective_to date,
  basic_salary numeric(14, 2) not null,
  revision_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  constraint salary_history_basic_chk check (basic_salary > 0),
  constraint salary_history_dates_chk check (effective_to is null or effective_to > effective_from),
  constraint salary_history_no_overlap exclude using gist (
    employee_id with =,
    daterange(effective_from, effective_to, '[)') with &&
  )
);

create index salary_history_employee_idx on public.salary_history(employee_id, effective_from desc);

create table public.salary_structure_lines (
  id uuid primary key default gen_random_uuid(),
  salary_history_id uuid not null references public.salary_history(id) on delete cascade,
  component_id uuid not null references public.salary_components(id) on delete restrict,
  component_name_snapshot text not null,
  component_type_snapshot text not null,
  calculation_method text not null,
  percentage_rate numeric(6, 2),
  amount numeric(14, 2) not null,
  created_at timestamptz not null default now(),
  unique (salary_history_id, component_id),
  constraint salary_structure_type_chk check (component_type_snapshot in ('earning', 'deduction')),
  constraint salary_structure_amount_chk check (amount >= 0)
);

create table public.salary_periods (
  id uuid primary key default gen_random_uuid(),
  period_code text not null unique,
  name text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'draft',
  last_calculation jsonb,
  calculated_at timestamptz,
  calculated_by uuid references auth.users(id),
  submitted_at timestamptz,
  submitted_by uuid references auth.users(id),
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  finalized_at timestamptz,
  finalized_by uuid references auth.users(id),
  closed_at timestamptz,
  closed_by uuid references auth.users(id),
  reopen_count integer not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  constraint salary_periods_code_chk check (period_code ~ '^\d{4}-\d{2}$'),
  constraint salary_periods_dates_chk check (start_date <= end_date),
  constraint salary_periods_status_chk check (status in ('draft', 'calculated', 'submitted', 'approved', 'finalized', 'closed'))
);

create index salary_periods_status_idx on public.salary_periods(status);
create index salary_periods_dates_idx on public.salary_periods(start_date, end_date);

create table public.salary_items (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.salary_periods(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  salary_history_id uuid references public.salary_history(id) on delete restrict,
  employee_code_snapshot text not null,
  employee_name_snapshot text not null,
  designation_snapshot text not null,
  department_snapshot text not null,
  site_snapshot text,
  basic_salary numeric(14, 2) not null default 0,
  total_earnings numeric(14, 2) not null default 0,
  total_deductions numeric(14, 2) not null default 0,
  total_advance_allocation numeric(14, 2) not null default 0,
  net_payable numeric(14, 2) not null default 0,
  total_paid numeric(14, 2) not null default 0,
  payment_status text not null default 'unpaid',
  status text not null default 'active',
  flags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  unique (period_id, employee_id),
  constraint salary_items_basic_chk check (basic_salary >= 0),
  constraint salary_items_earnings_chk check (total_earnings >= 0),
  constraint salary_items_deductions_chk check (total_deductions >= 0),
  constraint salary_items_advance_chk check (total_advance_allocation >= 0),
  constraint salary_items_paid_chk check (total_paid >= 0 and total_paid <= greatest(net_payable, 0)),
  constraint salary_items_net_chk check (net_payable = total_earnings - total_deductions - total_advance_allocation),
  constraint salary_items_payment_status_chk check (payment_status in ('unpaid', 'partially_paid', 'paid')),
  constraint salary_items_status_chk check (status in ('active', 'voided'))
);

create index salary_items_period_idx on public.salary_items(period_id);
create index salary_items_employee_idx on public.salary_items(employee_id);

create table public.salary_item_lines (
  id uuid primary key default gen_random_uuid(),
  salary_item_id uuid not null references public.salary_items(id) on delete cascade,
  line_type text not null,
  source text not null,
  component_id uuid references public.salary_components(id) on delete restrict,
  description text not null,
  category text,
  amount numeric(14, 2) not null,
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint salary_item_lines_type_chk check (line_type in ('basic', 'earning', 'deduction')),
  constraint salary_item_lines_source_chk check (source in ('auto', 'manual')),
  constraint salary_item_lines_amount_chk check (amount >= 0),
  constraint salary_item_lines_component_chk check (source = 'manual' or component_id is not null or line_type = 'basic'),
  constraint salary_item_lines_manual_chk check (
    source <> 'manual'
    or (amount > 0 and reason is not null and char_length(trim(reason)) > 0)
  ),
  constraint salary_item_lines_basic_chk check (line_type <> 'basic' or source = 'auto')
);

create unique index salary_item_lines_component_uq on public.salary_item_lines(salary_item_id, component_id)
  where source = 'auto' and component_id is not null;
create unique index salary_item_lines_basic_uq on public.salary_item_lines(salary_item_id)
  where line_type = 'basic';
create index salary_item_lines_item_idx on public.salary_item_lines(salary_item_id);

create table public.cash_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  account_type text not null,
  opening_balance numeric(14, 2) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cash_accounts_type_chk check (account_type in ('cash', 'bank'))
);

create table public.cash_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_date date not null default ((now() at time zone 'Asia/Karachi')::date),
  cash_account_id uuid not null references public.cash_accounts(id) on delete restrict,
  direction text not null,
  amount numeric(14, 2) not null,
  category text not null,
  description text,
  reference_type text,
  reference_id uuid,
  reversal_of uuid references public.cash_transactions(id) on delete restrict,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint cash_transactions_direction_chk check (direction in ('in', 'out')),
  constraint cash_transactions_amount_chk check (amount > 0)
);

create index cash_transactions_date_idx on public.cash_transactions(transaction_date);
create index cash_transactions_reference_idx on public.cash_transactions(reference_type, reference_id);
create index cash_transactions_account_idx on public.cash_transactions(cash_account_id);

create table public.employee_advances (
  id uuid primary key default gen_random_uuid(),
  advance_no text not null unique,
  employee_id uuid not null references public.employees(id) on delete restrict,
  advance_date date not null,
  amount numeric(14, 2) not null,
  cash_account_id uuid not null references public.cash_accounts(id) on delete restrict,
  payment_method text not null,
  reference_no text,
  notes text,
  status text not null default 'open',
  cash_transaction_id uuid not null unique references public.cash_transactions(id) on delete restrict,
  void_reason text,
  voided_at timestamptz,
  voided_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  constraint employee_advances_amount_chk check (amount > 0),
  constraint employee_advances_method_chk check (payment_method in ('cash', 'cheque', 'bank_transfer')),
  constraint employee_advances_status_chk check (status in ('open', 'partially_allocated', 'closed', 'voided')),
  constraint employee_advances_void_chk check (status <> 'voided' or (void_reason is not null and voided_at is not null))
);

create index employee_advances_employee_idx on public.employee_advances(employee_id, status);
create index employee_advances_date_idx on public.employee_advances(advance_date);

create table public.advance_allocations (
  id uuid primary key default gen_random_uuid(),
  advance_id uuid not null references public.employee_advances(id) on delete restrict,
  employee_id uuid not null references public.employees(id) on delete restrict,
  allocation_type text not null,
  salary_item_id uuid references public.salary_items(id) on delete restrict,
  cash_transaction_id uuid references public.cash_transactions(id) on delete restrict,
  amount numeric(14, 2) not null,
  status text not null default 'active',
  reversed_at timestamptz,
  reversed_by uuid references auth.users(id),
  reversal_reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  constraint advance_allocations_amount_chk check (amount > 0),
  constraint advance_allocations_type_chk check (allocation_type in ('salary', 'direct_repayment')),
  constraint advance_allocations_status_chk check (status in ('active', 'reversed')),
  constraint advance_allocations_shape_chk check (
    (allocation_type = 'salary' and salary_item_id is not null and cash_transaction_id is null)
    or (allocation_type = 'direct_repayment' and salary_item_id is null and cash_transaction_id is not null)
  ),
  constraint advance_allocations_reversal_chk check (
    status <> 'reversed' or (reversed_at is not null and reversal_reason is not null)
  )
);

create unique index advance_allocations_salary_uq on public.advance_allocations(advance_id, salary_item_id)
  where status = 'active' and allocation_type = 'salary';
create index advance_allocations_advance_idx on public.advance_allocations(advance_id, status);
create index advance_allocations_item_idx on public.advance_allocations(salary_item_id, status);

create table public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  payment_no text not null unique,
  employee_id uuid not null references public.employees(id) on delete restrict,
  salary_item_id uuid not null references public.salary_items(id) on delete restrict,
  period_id uuid not null references public.salary_periods(id) on delete restrict,
  payment_date date not null,
  amount numeric(14, 2) not null,
  payment_method text not null,
  cash_account_id uuid not null references public.cash_accounts(id) on delete restrict,
  reference_no text,
  notes text,
  status text not null default 'posted',
  cash_transaction_id uuid not null unique references public.cash_transactions(id) on delete restrict,
  void_reason text,
  voided_at timestamptz,
  voided_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  constraint salary_payments_amount_chk check (amount > 0),
  constraint salary_payments_method_chk check (payment_method in ('cash', 'cheque', 'bank_transfer')),
  constraint salary_payments_reference_chk check (
    payment_method = 'cash' or (reference_no is not null and char_length(trim(reference_no)) > 0)
  ),
  constraint salary_payments_status_chk check (status in ('posted', 'voided')),
  constraint salary_payments_void_chk check (status <> 'voided' or (void_reason is not null and voided_at is not null))
);

create index salary_payments_item_idx on public.salary_payments(salary_item_id, status);
create index salary_payments_period_idx on public.salary_payments(period_id);
create index salary_payments_date_idx on public.salary_payments(payment_date);

create table public.salary_slips (
  id uuid primary key default gen_random_uuid(),
  slip_no text not null unique,
  salary_item_id uuid not null references public.salary_items(id) on delete restrict,
  period_id uuid not null references public.salary_periods(id) on delete restrict,
  version integer not null,
  status text not null default 'active',
  generated_at timestamptz not null default now(),
  generated_by uuid references auth.users(id),
  reason text,
  unique (salary_item_id, version),
  constraint salary_slips_version_chk check (version >= 1),
  constraint salary_slips_status_chk check (status in ('active', 'superseded')),
  constraint salary_slips_reason_chk check (status <> 'superseded' or reason is not null)
);

create unique index salary_slips_active_uq on public.salary_slips(salary_item_id) where status = 'active';

create table public.payroll_request_keys (
  request_id uuid primary key,
  operation text not null,
  result_id uuid,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigserial primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null,
  module text not null,
  table_name text,
  record_id text,
  record_reference text,
  reason text,
  details jsonb not null default '{}'::jsonb
);

create index audit_logs_time_idx on public.audit_logs(occurred_at desc);
create index audit_logs_action_idx on public.audit_logs(action);
create index audit_logs_record_idx on public.audit_logs(record_id);

create view public.cash_account_balances with (security_invoker = true) as
select
  a.id,
  a.name,
  a.account_type,
  a.opening_balance,
  a.active,
  a.opening_balance + coalesce(sum(case when t.direction = 'in' then t.amount else -t.amount end), 0) as balance
from public.cash_accounts a
left join public.cash_transactions t on t.cash_account_id = a.id
group by a.id;

-- Enable RLS everywhere. Policies are created in 0002 after helper functions exist.
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'roles', 'permissions', 'role_permissions', 'user_roles', 'app_settings',
    'employees', 'employee_identity_data', 'employee_bank_data', 'salary_components',
    'salary_history', 'salary_structure_lines', 'salary_periods', 'salary_items',
    'salary_item_lines', 'cash_accounts', 'cash_transactions', 'employee_advances',
    'advance_allocations', 'salary_payments', 'salary_slips', 'payroll_request_keys', 'audit_logs'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Reference data (fixed keys, safe to re-run).
insert into public.roles (code, name) values
  ('ceo', 'CEO'),
  ('super_admin', 'Super Admin'),
  ('hr_officer', 'HR Officer'),
  ('accounts_officer', 'Accounts Officer'),
  ('manager', 'Manager'),
  ('viewer', 'Viewer')
on conflict (code) do update set name = excluded.name;

insert into public.permissions (code, description) values
  ('users.manage', 'Create and assign user roles'),
  ('employees.view', 'View employee profiles'),
  ('employees.manage', 'Create, edit and change employee status'),
  ('employees.sensitive.view', 'View CNIC, date of birth'),
  ('employees.bank.view', 'View bank account details'),
  ('payroll.salary.view', 'View salary revisions'),
  ('payroll.salary.manage', 'Manage salary components and revisions'),
  ('payroll.advances.view', 'View employee advances'),
  ('payroll.advances.manage', 'Record, allocate and void advances'),
  ('payroll.prepare', 'Create, calculate and submit payroll periods'),
  ('payroll.approve', 'Approve or reject submitted payroll'),
  ('payroll.finalize', 'Finalize approved payroll'),
  ('payroll.reopen', 'Reopen a finalized payroll period'),
  ('payroll.close', 'Close a fully paid payroll period'),
  ('payroll.pay', 'Record salary payments and direct advance repayments'),
  ('payroll.reports.view', 'View payroll dashboard and reports'),
  ('payroll.slips.view', 'View, generate and print payslips'),
  ('payroll.export', 'Export payroll registers and reports'),
  ('payroll.settings', 'Manage payroll settings'),
  ('payroll.audit.view', 'View payroll audit events')
on conflict (code) do update set description = excluded.description;

insert into public.role_permissions (role_code, permission_code) values
  ('ceo', 'employees.view'),
  ('ceo', 'employees.sensitive.view'),
  ('ceo', 'employees.bank.view'),
  ('ceo', 'payroll.salary.view'),
  ('ceo', 'payroll.advances.view'),
  ('ceo', 'payroll.approve'),
  ('ceo', 'payroll.reopen'),
  ('ceo', 'payroll.close'),
  ('ceo', 'payroll.reports.view'),
  ('ceo', 'payroll.slips.view'),
  ('ceo', 'payroll.export'),
  ('ceo', 'payroll.audit.view'),
  ('super_admin', 'users.manage'),
  ('super_admin', 'payroll.reopen'),
  ('super_admin', 'payroll.settings'),
  ('super_admin', 'payroll.audit.view'),
  ('hr_officer', 'employees.view'),
  ('hr_officer', 'employees.manage'),
  ('hr_officer', 'employees.sensitive.view'),
  ('hr_officer', 'employees.bank.view'),
  ('hr_officer', 'payroll.salary.view'),
  ('hr_officer', 'payroll.salary.manage'),
  ('hr_officer', 'payroll.advances.view'),
  ('hr_officer', 'payroll.advances.manage'),
  ('hr_officer', 'payroll.prepare'),
  ('hr_officer', 'payroll.reports.view'),
  ('hr_officer', 'payroll.slips.view'),
  ('hr_officer', 'payroll.export'),
  ('accounts_officer', 'employees.view'),
  ('accounts_officer', 'employees.bank.view'),
  ('accounts_officer', 'payroll.advances.view'),
  ('accounts_officer', 'payroll.finalize'),
  ('accounts_officer', 'payroll.pay'),
  ('accounts_officer', 'payroll.close'),
  ('accounts_officer', 'payroll.reports.view'),
  ('accounts_officer', 'payroll.slips.view'),
  ('accounts_officer', 'payroll.export')
on conflict do nothing;

-- Super Admin is the owner account and can use every payroll module.
insert into public.role_permissions (role_code, permission_code)
select 'super_admin', code from public.permissions
on conflict do nothing;

-- Manager and Viewer defaults.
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

insert into public.app_settings (key, value) values
  ('company_name', '"SB Shah Construction"'::jsonb),
  ('company_address', '"Sujawal Head Office, Sindh, Pakistan"'::jsonb)
on conflict (key) do nothing;
