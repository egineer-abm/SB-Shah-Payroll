# Supabase setup and database notes

Run the migrations in `supabase/migrations/` in order on a fresh Supabase project. Use **SQL Editor** in the dashboard (paste the whole file and run), or the Supabase CLI (`supabase db reset` / `supabase db push`) if you have it configured.

| File | What it does |
| --- | --- |
| `0001_schema.sql` | Extensions, sequences, tables, constraints, indexes, helper view `cash_account_balances`, RLS enable, role/permission/role-permission seeds, `app_settings` keys |
| `0002_functions_policies.sql` | Permission helpers, cash posting, advance status refresh, salary recalculation, request keys, signup trigger, updated_at triggers, advance limit trigger, all RLS SELECT policies, table grants |
| `0003_rpc.sql` | All write RPCs and dashboard/report helpers (`security definer`, permission checks, row locks) |
| `0004_seed.sql` | Starter cash accounts (`Main Cash`, `Bank Account`) and salary components |
| `0005_full_access_and_fixes.sql` | Super Admin gets every permission, Manager/Viewer defaults, reopen supersedes active payslips (safe to re-run) |
| `0006_delete_employee.sql` | `delete_employee(uuid, text)` RPC: permanently removes one employee and all linked records (identity, bank, salary history, advances, payroll items, payslips, payments, linked cash entries), requires `employees.manage` and a reason |
| `0007_simple_payroll_and_delete_period.sql` | Removes the approval step (pipeline: draft, calculated, finalized, closed), converts old submitted/approved periods to calculated, grants CEO/HR/Accounts the full payroll cycle, adds `delete_payroll_period(uuid, text)` to remove a period and all linked records, and renames dashboard pending counters to `pending_finalize_*` |
| `0008_edit_salary_revision.sql` | `update_salary_revision(uuid, date, numeric, jsonb, text)` RPC: edits an existing salary revision, trims or closes overlapping earlier revisions, blocks edits used by finalized or closed payroll, recalculates calculated periods |
| `0009_auto_advance_and_pay_all.sql` | `calculate_payroll_period` now deducts open employee advances automatically (oldest first, up to net salary) through the internal `auto_allocate_advances` helper; adds `pay_all_salary_items(uuid, date, text, uuid, text, text)` RPC to pay every unpaid employee in a finalized period in one action |
| `0010_remove_audit_log.sql` | Removes the audit log completely: rewrites every function without `write_audit` calls, drops `log_report_export` and `write_audit`, drops the `audit_logs` table, and removes the `payroll.audit.view` permission from roles and the permissions list |
| `0011_simple_run_payroll.sql` | `register_employee` accepts `basic_salary` and `gross_salary` and saves the first salary revision; adds `run_payroll(month, pay date, method, account, reference, notes)` to create, calculate, deduct advances, finalize, pay and close a month in one action; `reopen_payroll_period` now works for finalized and closed runs and voids posted payments with cash reversals |

Run them in order, once each. Do not edit a migration after it has been applied to a shared database; add a new numbered migration instead. On a brand new project run all eleven. A project that already ran `0001` to `0010` needs only `0011`.

## How the schema is secured

- RLS is enabled on every table. `anon` and `authenticated` have **SELECT only** (plus execute on the listed RPCs). There are no direct table write policies.
- All writes go through `SECURITY DEFINER` RPCs in `0003_rpc.sql`. Each one checks permissions, validates state and locks rows. Advance create, salary payment and finalize also use a request key so a double click cannot post twice. There is no audit log (`0010`).
- The client uses only the `anon` / publishable key. `service_role` bypasses RLS and must never be placed in `js/config.js` or anywhere in the browser.
- Sensitive data is split: `employee_identity_data` (CNIC, date of birth) needs `employees.sensitive.view`; `employee_bank_data` (bank name, account title, account number/IBAN) needs `employees.bank.view`. Basic employee profiles need `employees.view`.
- Salary data is separate. Roles without `payroll.salary.view` (Manager and Viewer are view-only; Viewer has no salary permission) follow the RLS policies. HR, CEO, Accounts Officer, Manager and Super Admin can read salary revisions and draft payroll data. Super Admin has every permission; CEO gets every permission except user management; HR and Accounts can run the full payroll cycle alone.
- Payroll has no approval step. `finalize_payroll_period` moves a `calculated` period straight to `finalized` after the user confirms. The removed `submit`/`approve`/`reject` RPCs and the `payroll.approve` permission are dropped by `0007`.
- `calculate_payroll_period` deducts open advances automatically (`0009`). It keeps an existing active allocation on the item, skips an advance the user released by hand, and re-adds allocations released by a period reopen. `pay_all_salary_items` pays each unpaid employee's full outstanding salary and posts one cash entry per employee.
- `run_payroll` (`0011`) is the only Payroll run action in the UI: it creates the month, calculates, deducts advances, pays all employees and closes in one transaction. The Payroll page and the run page have no calculate, finalize, pay, close or reopen controls. To correct a run, the user deletes it (`delete_payroll_period`), fixes the data and runs payroll again. The older stage RPCs stay in the database but the UI does not use them.
- `payroll.reopen` can reopen a finalized period only when it has no posted salary payments. Reopen releases advance allocations and marks existing slips superseded.
- `delete_payroll_period` permanently removes a period with its items, lines, allocations, payslips, payments and linked cash entries, refreshes advance status and writes `payroll.deleted`. Use `delete_employee` for one employee.
- `finalize_payroll_period` is idempotent per request key and locks the period row. Finalized amounts and lines are locked by triggers/functions.
- Request keys are stored in `payroll_request_keys`.
- `cash_account_balances` uses `security_invoker = true`, so it respects the caller's RLS.

## First admin and roles

1. Create a user from the app's **Create an account** form (or Authentication > Users in the dashboard).
2. After sign-in with no roles, press **Claim first administrator setup**. `bootstrap_first_admin()` assigns `super_admin` only when no `user_roles` rows exist. After that it always fails.
3. As Super Admin, open Settings > Users and roles. Pick an account that already signed up and choose roles (`ceo`, `hr_officer`, `accounts_officer`, `manager`, `viewer`, `super_admin`). `set_user_roles` replaces all roles for that user. Super Admin can also operate every module, so one Admin account is enough for a small office.

## Quick database checks

After running the migrations, this should return `false` for all tables (RLS enabled):

```sql
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
```

Seed checks:

```sql
select code, name, component_type, default_amount from public.salary_components order by display_order;
select name, account_type from public.cash_accounts order by name;
select code, name from public.roles order by code;
```

## Local SQL syntax check

`python scripts/check-sql.py` parses all seven migration files with `pglast` (install with `pip install pglast`). It checks PostgreSQL syntax only; it does not execute the SQL. To apply them, use the Supabase SQL Editor or CLI against a real Postgres/Supabase instance.

## If something fails after setup

- **"The app needs the project URL and publishable key"**: fill both values in `js/config.js`. Empty values show the secure-setup screen instead of the sign-in form.
- **Sign-up succeeds but sign-in fails**: check Authentication > Providers > Email and whether confirmation is on. Confirm the email from the inbox or turn confirmation off for testing.
- **"Permission denied" on a page or action**: the signed-in user's roles do not include the permission. Ask the Super Admin to add the role in Settings > Users and roles. Join tables are RLS-protected, so a role change takes effect when you reload the page (or sign out and in).
- **Claim first administrator setup fails**: another user already claimed it, or your session expired. Sign in with the account that owns the first admin role.
