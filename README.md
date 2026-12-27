# SB Shah Payroll

Payroll management for SB Shah Construction (Sujawal Head Office). Plain HTML, CSS and JavaScript front end with Supabase (PostgreSQL + Auth + Row Level Security) as the backend. No build step.

## What is included

- **Employees first:** register employees, restricted identity/bank data, status changes, effective-dated salary revisions.
- **Salary structure:** configurable earning and deduction components, fixed/percentage calculation, starter components seeded.
- **Advances:** create/void advances, allocate to payroll (never more than outstanding), direct repayments, cash ledger entries.
- **Payroll runs:** create period, calculate, add/remove adjustments, submit, approve/reject, finalize, reopen (only before any payment), close.
- **Payments:** record full or partial salary payments per item, void with reversal, cash/bank ledger postings.
- **Payslips:** versioned salary slips for finalized items; printable via the browser (Print / Save as PDF).
- **Reports:** payroll register, payroll cost summary, unpaid salary, statutory deductions, outstanding advances, salary payments register, cash account statement, salary revision history and employee directory, with CSV export and export audit log.
- **Security:** RLS on every table, clients have read-only table access, all writes go through permission-checked RPCs with row locks, audit events and idempotency keys for advance, payment and finalize.

## Quick start

### 1. Create the Supabase project

Create a project at <https://supabase.com/dashboard>. Open **SQL Editor** and run these five files **in order** (each one once):

1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_functions_policies.sql`
3. `supabase/migrations/0003_rpc.sql`
4. `supabase/migrations/0004_seed.sql`
5. `supabase/migrations/0005_full_access_and_fixes.sql`

Each file ends with a verification query/notice. See `supabase/README.md` for details. If you already ran `0001` to `0004`, run only `0005` now. It is safe to re-run.

In **Authentication > Providers**, keep Email enabled. Email confirmation can be on or off. There is no password-reset screen yet, so for a quick start you may turn confirmation off while testing.

### 2. Add the public config

Open **Project Settings > API** and copy the **Project URL** and the **anon / publishable key** into `js/config.js`:

```js
window.SB_CONFIG = {
  supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
  supabaseAnonKey: 'YOUR-ANON-PUBLISHABLE-KEY',
};
```

Never put the `service_role` key or database password in this file or anywhere in the front end. The anon key is public by design; RLS and function checks provide the security.

### 3. Run the app

```bash
npm start
```

Open <http://127.0.0.1:8080>. Any static file server works (for example `python -m http.server 8080`). Do not open `index.html` from the file system: ES modules need http(s). The site can be hosted on any static host (Netlify, Cloudflare Pages, GitHub Pages, cPanel, etc.).

### 4. First-time setup and roles

1. On the sign-in screen choose **Create an account** and create the first user.
2. Sign in. The app shows **Finish first-time setup**. Press **Claim first administrator setup**. This makes that user the Super Admin and locks the claim RPC for everyone else.
3. As Super Admin open **Settings > Users and roles**, enter the email of each user who has signed up, pick their role and save. Only emails that already have an account can be assigned.
4. Give at least one user **HR Officer** before registering employees.

Default roles:

| Role | Main permissions |
| --- | --- |
| `ceo` | View everything, approve payroll, reopen, close, reports, slips, export, audit |
| `super_admin` | Every permission: users and roles, settings, audit log, employees, salary, advances, payroll, payments, payslips and reports. The first account that claims setup gets this role |
| `hr_officer` | Employees (including sensitive and bank data), salary revisions, advances, prepare payroll, reports, slips, export |
| `accounts_officer` | Employee basic view and bank data, advances view, finalize, pay, close, reports, slips, export |

One user can hold several roles. Section access on screen is only a convenience: the database checks permissions on every read and write.

## Monthly payroll flow

1. **Employees > Register employee** (HR): basic details, identity, bank details, then set the first salary revision with effective date (today or earlier for the current month).
2. **Advances > New advance** (HR): records a cash outflow and an outstanding balance. Allocations happen inside the payroll worksheet.
3. **Payroll > Create period** (HR): pick the month. **Calculate** builds draft items from salary active in that month: basic + earning lines - deduction lines - active advance allocations. Overtime is not hard-coded; add manual adjustments for extra hours or one-off amounts.
4. Open an item to add adjustments or allocate advances. **Submit** the period for approval.
5. **CEO approves or rejects** with a reason. HR can reopen a rejected period, edit and resubmit.
6. **Accounts Officer finalizes** the approved period. Finalized results are locked; advance allocations are locked to that item; the period totals are stored.
7. **Payments**: record full or partial payments by cash or bank account with a reference. Overpayment is blocked. **Void** posts a reversing ledger entry.
8. **Payslips**: generate a slip for a finalized item; re-generating adds a new version and supersedes the old one. Use **Print / Save as PDF**.
9. **Close** the period when all items are fully paid. **Reopen** (Super Admin or CEO) is allowed only when no payment exists on the period; it releases advance allocations and marks the old slips superseded.
10. **Reports** export the selected report as CSV; each export is written to the audit log.

Money is stored as `numeric(14,2)` PKR and calculated only inside PostgreSQL functions. The browser never sends totals.

## Tests and checks

```bash
npm test                 # Node test runner: format + validation helpers (17 tests)
npm run check:sql        # Parses all 5 migrations with pglast (pip install pglast)
```

`scripts/check-sql.py` only checks syntax. A live Supabase project is required for integration checks (RLS, RPCs, calculation, concurrency). Migrations `0001` to `0004` were applied to the live project on 2026-12-27. Authenticated flows still need a live test with a signed-in account.

## Project structure

```
index.html                 Single page shell (hash routes)
css/tokens.css, base.css   Design tokens and base styles (Coral / Hallmark theme)
css/app.css                Screen, table, form, modal, payslip styles
js/config.js               Supabase URL + anon key (your only edit)
js/main.js                 Auth boot, config check, session handling
js/app/                    Shell, auth screens, hash router and permission guards
js/pages/                  Dashboard, employees, advances, payroll, payments, payslips, reports, settings, audit
js/lib/                    Supabase client, RPC/read helpers, validation, formatting, DOM/UI helpers
supabase/migrations/       0001 schema, 0002 functions/policies, 0003 RPCs, 0004 seeds, 0005 access and reopen fixes
specs/                     Business specs (00 to 05, 03, payroll/01 to 09)
.specify/                  Project constitution and spec-kit feature plan for payroll
tests/                     Node unit tests for helpers
scripts/check-sql.py       SQL syntax check
server.mjs                 Tiny static server for local use
```

## Docs map

- `USER-GUIDE.md` - complete guide for office users (non-technical, step by step).
- `specs/` - requirements for the full company system; `specs/03-employees-payroll.md` and `specs/payroll/01` to `09` for payroll.
- `.agents/tasks/PLAN.md` - implementation plan and current status.
- `PROGRESS.md` - phase status and what remains.
- `.specify/` - project constitution, payroll feature plan and task list (spec-kit style).
- `supabase/README.md` - migration and database security notes.

## Current MVP limits

- No file uploads or attachments yet (employee photos/documents, payment proof). Tables and UI are ready for amounts, references and notes only.
- No PDF library: payslips print through the browser to PDF. Reports export CSV, not XLSX/PDF.
- Reports export CSV, not XLSX/PDF. Not built yet: bulk ZIP payslips, global search, password reset screen, Excel/PDF report output.
- Payroll periods do not block out-of-order calculation or have an "approval disabled" setting; approval is always one step and period numbering is fixed prefixes (`EMP-`, `ADV-`, `PAY-`, `SLIP-`).
- Daily Expense, Materials/Fuel and Vehicles specs are not part of this build.
- The builder verified helper tests, SQL syntax parsing, the static server and the sign-in screen in Chrome with the live keys. Signed-in database flows (employee, advance, payroll, payment, payslip) still need a live test.
