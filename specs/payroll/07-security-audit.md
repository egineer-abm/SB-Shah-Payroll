# Payroll 07 - Permissions, RLS and Audit

Parent: Spec 03. Related: Spec 01 (RBAC, RLS, audit foundation), Spec 00 security rules.

Implementation status (2027-01-01): The audit log feature is removed completely by `0010_remove_audit_log.sql` (audit page, `audit_logs` table, `write_audit`, `payroll.audit.view` and all audit writes). Audit notes below are historical design only. Implemented with a tightened role matrix and split sensitive tables. Storage buckets and document permissions are not built (attachments deferred). The permission listing and matrix below remain the design target; where they differ, the "As-built security notes" appendix and the migrations are authoritative.

## Goal

Protect payroll and employee personal data with database-enforced access and a complete audit trail. UI hiding is not security.

## Payroll permissions

Use permission keys in `permissions` and assign them to roles through `user_roles`. Default role matrix is proposed and must be confirmed under OD-06.

| Permission | Allows |
| --- | --- |
| `employees.view` | View employee basic profile list and details |
| `employees.manage` | Create, edit, change status, archive employees |
| `employees.sensitive.view` | View CNIC, date of birth, photo and employee documents |
| `employees.bank.view` | View bank name, account title and account number/IBAN |
| `employees.documents.manage` | Upload, replace and remove employee documents and photo |
| `payroll.salary.view` | View salary revisions, components and salary totals |
| `payroll.salary.manage` | Create/edit salary components and employee salary revisions |
| `payroll.advances.view` | View advances, allocations, repayments and advance reports |
| `payroll.advances.manage` | Record and void advances; manage allocations in draft payroll |
| `payroll.prepare` | Create periods, calculate, edit draft lines, submit, remove draft items |
| `payroll.approve` | Approve or reject submitted payroll |
| `payroll.finalize` | Finalize approved payroll |
| `payroll.reopen` | Reopen a finalized period with zero payments |
| `payroll.close` | Close a fully paid finalized period |
| `payroll.pay` | Record and void salary payments and direct advance repayments |
| `payroll.reports.view` | View payroll dashboard cards and reports |
| `payroll.slips.view` | View, print and download payslips |
| `payroll.export` | Export payroll reports, registers, payment sheets and payslip ZIP |
| `payroll.settings` | Manage payroll settings and salary component definitions |
| `payroll.audit.view` | View payroll audit events |

## Default role matrix

`Y` = allowed by default, `-` = denied by default, `config` = can be granted per user or role. Permissions remain configurable; this is the starting matrix.

As built (migration 0005, 2026-12-27): Super Admin has every permission. This keeps a one-person office fully usable. The HR/CEO/Accounts split stays available when duties are separated.

| Permission | CEO | Super Admin | HR Officer | Accounts Officer | Manager | Viewer |
| --- | --- | --- | --- | --- | --- | --- |
| `employees.view` | Y | Y | Y | Y | Y | Y |
| `employees.manage` | - | Y | Y | - | - | - |
| `employees.sensitive.view` | Y | Y | Y | - | - | - |
| `employees.bank.view` | Y | Y | Y | Y | - | - |
| `employees.documents.manage` | - | - | - | - | - | - |
| `payroll.salary.view` | Y | Y | Y | Y (finalized items only) | Y | - |
| `payroll.salary.manage` | - | Y | Y | - | - | - |
| `payroll.advances.view` | Y | Y | Y | Y | Y | Y |
| `payroll.advances.manage` | - | Y | Y | - | - | - |
| `payroll.prepare` | - | Y | Y | - | - | - |
| `payroll.approve` | Y | Y | - | - | - | - |
| `payroll.finalize` | - | Y | - | Y | - | - |
| `payroll.reopen` | Y | Y | - | - | - | - |
| `payroll.close` | Y | Y | - | Y | - | - |
| `payroll.pay` | - | Y | - | Y | - | - |
| `payroll.reports.view` | Y | Y | Y | Y | Y | Y |
| `payroll.slips.view` | Y | Y | Y | Y | Y | Y |
| `payroll.export` | Y | Y | Y | Y | Y | - |
| `payroll.settings` | - | Y | - | - | - | - |
| `payroll.audit.view` | Y | Y | - | - | - | - |

Notes:

- Super Admin is the owner account and can operate every module. HR/CEO/Accounts roles stay available for separation of duties.
- Manager is read-only for payroll and salary. Own-payslip self-view is out of scope (OD-19).
- Accounts Officer sees finalized payroll items needed for payment, advances and bank details needed for bank transfers. Accounts does not edit salary or prepare payroll.
- Viewer only sees reports granted by the CEO, with no sensitive fields, no payslips and no export unless granted.
- Separation of duties default: HR prepares and submits, CEO approves, Accounts finalizes and pays, HR or CEO closes? Close is allowed for Accounts and CEO. A user must not approve a period they prepared unless management approves an exception in OD-06.

## RLS rules

Enable RLS on every payroll and employee table. Test SELECT, INSERT, UPDATE and DELETE separately for each role.

| Table | Read policy | Write policy |
| --- | --- | --- |
| `employees` | `employees.view` | `employees.manage` via RPC/server; archive/manage enforced |
| `employee_sensitive_data` | `employees.sensitive.view` or `employees.bank.view` for bank columns only | `employees.manage` + `employees.sensitive.view` (or bank permission for bank fields) via RPC |
| `salary_components` | `payroll.salary.view` or `payroll.settings` | `payroll.settings` |
| `salary_history`, `salary_structure_lines` | `payroll.salary.view` | `payroll.salary.manage` via function; revisions used by finalized items must be insert-only |
| `salary_periods` | `payroll.prepare`, `payroll.approve`, `payroll.pay`, `payroll.reports.view` or `payroll.audit.view` | None directly; all writes through functions |
| `salary_items`, `salary_item_lines` | `payroll.salary.view`; Accounts read only when period is finalized or closed | None directly; writes through payroll functions |
| `employee_advances` | `payroll.advances.view` | None directly; `create_employee_advance`, `void_employee_advance` functions |
| `advance_allocations` | `payroll.advances.view` or `payroll.salary.view` | None directly; allocation/reversal functions with permission checks |
| `salary_payments` | `payroll.pay` or `payroll.salary.view` (finalized periods) | None directly; payment/void functions |
| `salary_slips` | `payroll.slips.view` | None directly; generate function |
| `payroll_request_keys` | None for clients | Function-only/service role |
| `cash_transactions` | Per Spec 02 cash permissions | Only through cash functions called by payroll functions |
| `audit_logs` | `payroll.audit.view` or audit permission from Spec 01 | Append-only. No UPDATE/DELETE for any application role; insert through triggers/functions |

Additional rules:

- `employee_sensitive_data` stores CNIC, date of birth and bank details. Bank fields are exposed only to roles with `employees.bank.view`; CNIC and date of birth only to `employees.sensitive.view`. Use separate RPC views or column-level grants so Accounts can read bank fields without reading CNIC.
- Accounts Officer reading salary items is restricted to periods in `finalized` or `closed` by RLS condition, not only UI.
- Storage buckets `employee-documents` and `payroll-proofs` are private. Policies check the linked record and the user's permission. Signed URLs expire in minutes.
- Service-role key and database credentials are server-only environment secrets. Never expose them to the browser.
- Server actions and route handlers re-check permission before calling RPCs. RPCs also check permission and use `SECURITY DEFINER` with fixed `search_path`.
- Payroll functions never trust client totals. They read source rows and compute values in the database.
- API list endpoints return only role-visible columns. Search and exports use the same RLS path.
- Rate limiting or abuse controls on login and export endpoints per Spec 01.

## Audit events

`audit_logs` is append-only. Each event stores actor user ID, action, module (`payroll`, `employees`), table, record ID, record reference, timestamp, reason where required, request/correlation ID, and before/after values where appropriate. Never log CNIC, full bank account numbers, passwords, tokens or service keys. Mask bank numbers as last 4 digits in audit values.

| Event | Required reason | Before/after values |
| --- | --- | --- |
| Employee created | No | No / new basic profile |
| Employee profile updated | No | Changed fields only |
| Sensitive data updated | No (log field names, masked values) | Masked old/new |
| Employee status changed / leaving date set | Yes | Old/new status, leaving date |
| Employee archived / reactivated | Yes | Status |
| Employee document or photo uploaded/replaced/removed | Yes for replace/remove | Attachment metadata |
| Salary component created/updated/deactivated | No | Changed fields |
| Salary revision created/updated/approved | Yes for edit of active revision? Standard create no; edit/delete yes | Old/new revision summary and lines |
| Advance created | No | Amount, employee, cash account, cash transaction |
| Advance voided | Yes | Status, reversal transaction |
| Allocation created / reversed | Yes on reversal | Amount, advance, salary item, reason |
| Direct repayment recorded / voided | Yes on void | Amount, cash transaction |
| Period created | No | Period dates |
| Period calculated / recalculated | No | Totals and item count, flags |
| Manual adjustment added / removed | Yes | Direction, amount, description, old/new totals |
| Payroll submitted | No | Status, item count, net total |
| Payroll approved / rejected | Yes on reject | Status, actor, net total |
| Payroll finalized | No | Status, totals, liability basis |
| Payroll reopened | Yes | Status, released allocation total, reopen count |
| Payroll closed | No | Status, paid total |
| Salary payment recorded | No | Amount, employee, period, cash transaction |
| Salary payment voided | Yes | Payment, reversal transaction |
| Payslip generated / superseded | Yes on regeneration | Slip number, version |
| Payroll setting changed | Yes? standard change reason optional; log old/new | Setting key, old/new values |
| Payroll report or export generated | No | Report name, filters, row count, format |
| Role or permission change | Yes | Old/new role/permission (Spec 01) |

Rules:

- Row-level triggers capture direct table changes where functions do not already log them. Avoid duplicate log rows by logging once per action.
- Business actions through functions write one explicit audit event with reason and summary, plus link the resulting cash transaction.
- Audit rows cannot be updated or deleted by application users. Test attempt is denied.
- Audit viewer filters by actor, date range, module, action, record reference, period and employee.

## Idempotency and concurrency

| Operation | Protection |
| --- | --- |
| Create advance | Idempotency key per request; unique `advance_no`; cash transaction unique link |
| Advance allocation | Row lock on advance; unique active allocation per (advance, salary item); check against outstanding |
| Direct repayment | Row lock on advance; idempotency key |
| Calculate period | Row lock on period; idempotent upsert of items and auto lines; status check |
| Submit/approve/reject/finalize/reopen/close | Row lock on period; status transition check; idempotency key on finalize; unique event constraint |
| Record salary payment | Row lock on salary item and period; amount check; idempotency key; unique `payment_no` |
| Void payment / advance | Row lock; status check; unique reversal link; idempotency key |
| Generate payslip | Lock salary item; unique active slip per item; version increments |

Idempotency keys are stored in `payroll_request_keys` keyed by caller-provided UUID, operation name and result record. A repeat with the same key returns the first result. A repeat with a different key against an already completed operation returns a conflict or no-op as defined in the action spec.

## Tests

- RLS tests per role and table for SELECT, INSERT, UPDATE, DELETE, including Accounts restricted to finalized items, HR denied approve/finalize/pay, and Manager/Viewer read-only access.
- Function tests: direct call by unauthorized role fails; direct SQL update to finalized items, audit rows, allocations after finalization fails.
- Storage tests: signed URL allowed for permitted role, denied for others; bucket not public.
- Concurrency tests: double finalize, double payment, double allocation, concurrent recalculation.
- Audit tests: each event row from the table appears after the action; old/new values masked; no delete/update allowed; report export writes audit row.
- Idempotency tests: repeat create advance, payment, finalize with same key returns same record; no duplicate cash entry.
- Regression test: attempt to bypass RPC by calling Supabase REST directly fails for unauthorized roles.

## Done when

- Permission matrix and RLS policies are implemented for every payroll table and Storage bucket.
- All audit events are produced and append-only.
- Idempotency and concurrency tests pass.
- RLS and audit test suites pass for every role.

## As-built security notes (2026-12-26)

- **Seeded roles and permissions (`0001_schema.sql`):**
  - `ceo`: `employees.view`, `employees.sensitive.view`, `employees.bank.view`, `payroll.salary.view`, `payroll.advances.view`, `payroll.approve`, `payroll.reopen`, `payroll.close`, `payroll.reports.view`, `payroll.slips.view`, `payroll.export`, `payroll.audit.view`.
  - `hr_officer`: `employees.view`, `employees.manage`, `employees.sensitive.view`, `employees.bank.view`, `payroll.salary.view`, `payroll.salary.manage`, `payroll.advances.view`, `payroll.advances.manage`, `payroll.prepare`, `payroll.reports.view`, `payroll.slips.view`, `payroll.export`.
  - `accounts_officer`: `employees.view`, `employees.bank.view`, `payroll.advances.view`, `payroll.finalize`, `payroll.pay`, `payroll.close`, `payroll.reports.view`, `payroll.slips.view`, `payroll.export`.
  - `super_admin`: `users.manage`, `payroll.reopen`, `payroll.settings`, `payroll.audit.view`. **No employee, salary, advance, report, slip or cash read by default.**
  - Document permissions (`employees.documents.manage`) and Storage are not seeded/built in the MVP.
- **Grants:** `anon` has no table access. `authenticated` gets SELECT only on application tables (RLS filters rows); all writes go through `SECURITY DEFINER` RPCs with `set search_path = public, pg_temp`. Audit log rows are written only by `write_audit`; no update/delete grants. Execute on RPCs is granted to `authenticated`.
- **Sensitive data:** `employee_identity_data` SELECT requires `employees.sensitive.view`; `employee_bank_data` SELECT requires `employees.bank.view`. `update_employee_sensitive_data` checks each permission only when that object is passed; base profile writes use `employees.manage`. There is no single-table column-hiding trick.
- **Payroll read boundary:** `has_payroll_read()` = `payroll.reports.view`, `prepare`, `approve`, `finalize`, `close`, `pay`, `salary.view`, `advances.view` or `slips.view`. `get_payroll_dashboard` requires `payroll.reports.view`. Since migration 0005 Super Admin has all permissions and can read every module. A role with only `payroll.reopen`, `payroll.settings` or `payroll.audit.view` still cannot read `salary_periods` or cash accounts.
- **Draft vs finalized salary:** `salary_items` and `salary_item_lines` SELECT need `payroll.salary.view` for drafts. `payroll.pay`, `payroll.slips.view` or `payroll.reports.view` can read only rows whose period is `finalized`/`closed`. `payroll.audit.view` alone does not grant finalized salary rows.
- **Advance/direct repayment policies:** visible with `payroll.advances.view`, `payroll.salary.view`, `payroll.prepare`, `payroll.pay` or `payroll.slips.view`. Payments visible with `payroll.pay`, `payroll.salary.view`, `payroll.slips.view` or `payroll.reports.view`. Slips visible with `payroll.slips.view`, `payroll.salary.view` or `payroll.pay`.
- **View:** `cash_account_balances` is created with `security_invoker = true`.
- **Idempotency:** `payroll_request_keys(request_id uuid primary key, operation, result_id, created_at)` via `claim_request` / `finish_request` on advance create, salary payment and finalize. Repeating the same request id returns the stored result; the same id for a different operation is rejected.
- **Locking and invariants:** period row locked for calculation/transitions; item and period locked for payments; advance row locked for allocations/repayments; `enforce_advance_limit` trigger blocks principal overrun; unique partial index blocks duplicate active allocations per advance/item; finalized/closed salary data is protected by RLS plus status checks and guard triggers in `0002`/`0003`.
- **Audit:** employee create/update/status/salary, advances create/void/allocate/reverse/repay, payroll create/calculate/adjust/submit/approve/reject/finalize/reopen/close, payment create/void, slip generate, settings update, role/user changes and report exports write `audit_logs` rows (details masked to identifiers/status/amounts as coded).
- **Not yet verified live:** the RLS, function, concurrency, audit and idempotency tests listed above still need to run against a real Supabase/Postgres database. Until then this section describes the intended and coded policies, not measured behavior.
