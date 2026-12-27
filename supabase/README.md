# Supabase setup and database notes

Run the migrations in `supabase/migrations/` in order on a fresh Supabase project. Use **SQL Editor** in the dashboard (paste the whole file and run), or the Supabase CLI (`supabase db reset` / `supabase db push`) if you have it configured.

| File | What it does |
| --- | --- |
| `0001_schema.sql` | Extensions, sequences, tables, constraints, indexes, helper view `cash_account_balances`, RLS enable, role/permission/role-permission seeds, `app_settings` keys |
| `0002_functions_policies.sql` | Permission helpers, audit writer, cash posting, advance status refresh, salary recalculation, request keys, signup trigger, updated_at triggers, advance limit trigger, all RLS SELECT policies, table grants |
| `0003_rpc.sql` | All write RPCs and dashboard/report helpers (`security definer`, permission checks, row locks, audit events) |
| `0004_seed.sql` | Starter cash accounts (`Main Cash`, `Bank Account`) and salary components |
| `0005_full_access_and_fixes.sql` | Super Admin gets every permission, Manager/Viewer defaults, reopen supersedes active payslips (safe to re-run) |

Run them in order, once each. Do not edit a migration after it has been applied to a shared database; add a new numbered migration instead. On a brand new project run all five. A project that already ran `0001` to `0004` needs only `0005`.

## How the schema is secured

- RLS is enabled on every table. `anon` and `authenticated` have **SELECT only** (plus execute on the listed RPCs). There are no direct table write policies.
- All writes go through `SECURITY DEFINER` RPCs in `0003_rpc.sql`. Each one checks permissions, validates state, locks rows and writes an `audit_logs` row. Advance create, salary payment and finalize also use a request key so a double click cannot post twice.
- The client uses only the `anon` / publishable key. `service_role` bypasses RLS and must never be placed in `js/config.js` or anywhere in the browser.
- Sensitive data is split: `employee_identity_data` (CNIC, date of birth) needs `employees.sensitive.view`; `employee_bank_data` (bank name, account title, account number/IBAN) needs `employees.bank.view`. Basic employee profiles need `employees.view`.
- Salary data is separate. Roles without `payroll.salary.view` (Accounts Officer) can read only finalized/closed payroll items, and only with pay/slips/reports permission. HR, CEO, Manager and Super Admin can read draft salary data. Super Admin has every permission; other roles stay limited so duties can be separated.
- `payroll.reopen` can reopen a finalized period only when it has no posted salary payments. Reopen releases advance allocations and marks existing slips superseded.
- `finalize_payroll_period` is idempotent per request key and locks the period row. Finalized amounts and lines are locked by triggers/functions.
- Request keys are stored in `payroll_request_keys`; audit entries in `audit_logs` (append-only; no update/delete grant).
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

`python scripts/check-sql.py` parses all four migration files with `pglast` (install with `pip install pglast`). It checks PostgreSQL syntax only; it does not execute the SQL. To apply them, use the Supabase SQL Editor or CLI against a real Postgres/Supabase instance.

## If something fails after setup

- **"The app needs the project URL and publishable key"**: fill both values in `js/config.js`. Empty values show the secure-setup screen instead of the sign-in form.
- **Sign-up succeeds but sign-in fails**: check Authentication > Providers > Email and whether confirmation is on. Confirm the email from the inbox or turn confirmation off for testing.
- **"Permission denied" on a page or action**: the signed-in user's roles do not include the permission. Ask the Super Admin to add the role in Settings > Users and roles. Join tables are RLS-protected, so a role change takes effect when you reload the page (or sign out and in).
- **Claim first administrator setup fails**: another user already claimed it, or your session expired. Sign in with the account that owns the first admin role.
