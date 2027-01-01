# Payroll Management - Implementation Plan

Status: Implemented (code complete; live Supabase verification pending credentials).
Updated: 2026-12-26.
Spec: `specs/03-employees-payroll.md` and `specs/payroll/01` to `09`.
Constitution and spec-kit artifacts: `.specify/memory/constitution.md`, `.specify/features/001-payroll/plan.md`, `.specify/features/001-payroll/tasks.md`.

## Context and approved change

SB Shah Payroll, Sujawal Head Office. The user changed the target stack from Next.js/TypeScript/Supabase/Vercel (Spec 00) to **plain HTML + CSS + JavaScript with Supabase** as the complete stack, and asked to add **Employee Registration first**, make the app secure and fully operational, and use agentic skills and spec-kit.

This plan replaces the earlier plan awaiting review. The approval message was the change request itself; implementation started on that basis. The project folder is still inside a parent git repository with unrelated work, so no branch or commits were made here.

## Goal (MVP)

Run monthly payroll for salaried employees:

- Employee registration first: master data, restricted identity and bank data, effective-dated salary structure.
- Advances tied to one cash ledger, allocated once to payroll.
- Monthly period: calculate, adjust, submit, approve/reject, finalize, reopen, close.
- Salary payments recorded separately and linked to the cash ledger.
- Versioned printable salary slips and core payroll reports.
- Database-enforced security (RLS + permissioned RPCs + audit).

## Reasoning and key decisions

- Tracer bullet first: one employee through one payroll cycle end to end.
- Front end is a static SPA: `index.html`, custom CSS, ES modules in `js/`. Supabase JS from CDN. No build step.
- All writes go through `SECURITY DEFINER` RPCs with permission checks, row locks, validation and audit events. Clients get SELECT only via RLS. `service_role` never enters the front end.
- Sensitive data is split into `employee_identity_data` and `employee_bank_data` with separate permissions (Spec 08 proposed `employee_sensitive_data`; RLS cannot hide columns).
- Money math lives in PostgreSQL functions; totals are never sent by the browser. Finalized payroll is immutable. Reopen only works before any payment and releases advance allocations.
- Idempotency keys (`payroll_request_keys`) for advance create, salary payment and finalize.
- Do not hard-code statutory rates, proration or overtime. Use configurable components and manual adjustments/flags.
- Super Admin covers users, settings, audit and reopen but has no employee, salary, advance or report access by default. HR prepares, CEO approves, Accounts finalizes and pays.
- No attachments/Storage, no PDF library: payslips print through the browser; reports export CSV.
- No commits: parent repo has unrelated changes.

## Work breakdown and status

### Phase 3A - Payroll data model

- [ ] Branch and baseline: repo layout not confirmed; no commits made (parent repo has unrelated work).
- [x] Migrations for tables, sequences, checks, unique constraints, indexes and exclusion constraint on `salary_history`.
- [x] Seed cash accounts, salary components and settings keys (`0004_seed.sql`).
- [x] PostgreSQL functions: advance create/void, allocation/reversal, direct repayment, payroll calculate/submit/approve/reject/finalize/reopen/close, salary payment/void, slip generation, dashboard/report helpers.
- [x] RLS policies for every table. Storage bucket policies omitted (attachments deferred).
- [x] Audit events for business actions, append-only audit log, updated_at triggers.
- [- ] Migration and live RLS tests: syntax parse passes (`python scripts/check-sql.py`); live apply pending Supabase credentials.

### Phase 3B - Employee registration, master and salary structure

- [x] Employee list, search/filter, registration form, profile page.
- [x] Create/edit employee, status changes, restricted identity/bank sections via permissions.
- [x] Salary history tab: add revision with effective dates and component lines, timeline, overlap validation.
- [x] Employee deactivation/archive and history preservation.
- [x] Unit tests for validation and salary preview; live sensitive-field access test pending.
- [ ] Photo and document upload (deferred; no Storage in MVP).

### Phase 3C - Advances

- [x] Advance list and create form linked to a cash account; reference/notes fields.
- [x] Atomic advance posting with cash-out ledger entry and idempotency key.
- [x] Advance detail with allocations, direct repayments and void action.
- [x] Advance allocation and reversal functions used by the payroll worksheet.
- [x] Outstanding/max allocatable helper logic and tests (including direct repayments).
- [ ] Proof upload (deferred).
- [ ] Live concurrency and duplicate-allocation integration tests pending.

### Phase 3D - Payroll run

- [x] Periods list, create period, worksheet with per-employee lines, totals and review flags.
- [x] Calculate function, idempotent recalculation, manual adjustment add/remove, advance allocation panel.
- [x] Submit, approve/reject with reason, approval queue in worksheet.
- [x] Finalize with lock, liability total and request-key protection; reopen with reason and allocation release; close when fully paid.
- [x] Calculation helpers and tests (salary preview, advance outstanding); live integration tests pending.
- [ ] Approval-disabled setting, out-of-order period override (deferred).

### Phase 3E - Salary payments and payslips

- [x] Payment recording per salary item/period: amount, method, cash/bank account, reference, notes.
- [x] Payment posting with cash-out ledger entry; void with reversal; paid/partial/unpaid status.
- [x] Payslip printable HTML from finalized items with versioning and supersede rule; draft preview watermark.
- [x] Helper tests for net payable/payment status; live overpayment/void tests pending.
- [ ] Bulk payment sheet export and ZIP payslips (deferred).
- [ ] Proof upload (deferred).

### Phase 3F - Reports, dashboard and hardening

- [x] Payroll dashboard cards and links.
- [x] Reports: payroll register, payments register, outstanding advances, employee directory; CSV export; dashboard needs reports permission.
- [x] Export audit via `log_report_export`.
- [x] RLS permission tightening: Super Admin excluded from employee, payroll read, cash and finalized salary data; audit-only.
- [- ] RLS tests per role and table action: policies written; live tests pending.
- [- ] `agent-browser` check: setup, sign-in and sign-up screens and module imports checked; authenticated screens need a live project.
- [ ] Playwright e2e / live tracer-bullet test (no Supabase credentials yet; Node helper tests only).
- [ ] Full report catalogue, XLSX/PDF exports, global search (deferred).
- [x] Update `PROGRESS.md`, reconcile specs, write README, add `.specify` artifacts.

## Out of scope for MVP (deferred)

Attachments/Storage, Excel/PDF report exports, bulk payment sheets, ZIP payslips, global search, full report catalogue, approval toggle, configurable numbering, Daily Expense, Materials/Fuel/Vehicles modules, bank API integration, attendance/biometrics, employee self-service, gratuity/leave, advance write-off, daily-wage payroll, multi-company/multi-currency, Urdu/Sindhi slips.

## Verification per phase

- Phase 3A: migrations parse cleanly with pglast (done). Fresh database apply and RLS tests still required.
- Phase 3B: salary effective-date and validation helper tests pass (done); live unauthorized-role check pending.
- Phase 3C: max allocatable and outstanding helpers tested (done); live cash ledger/concurrency tests pending.
- Phase 3D: calculation preview tests the Rs. 40,000 - Rs. 8,000 = Rs. 32,000 example (done). Double finalize, locking and period isolation require live tests.
- Phase 3E: payment status/net payable helpers tested (done); live payment/void and payslip checks pending.
- Phase 3F: reports use database rows; CSV export is client-side from queried data; live reconciliation pending.

## Verification record (2026-12-26)

- `npm test`: 17 tests, 17 pass, 0 fail.
- `python scripts/check-sql.py`: 4 files OK (syntax parse via pglast; no live execution).
- `node --check` on all `js/**/*.js`: pass.
- `node server.mjs`: HTTP 200 on `http://127.0.0.1:8080`.
- Browser (agent-browser, Chrome): with blank config shows secure setup screen; with temporary dummy config shows sign-in and create-account screens; all page/lib modules import without errors. Config file restored to blank placeholders.
- Hallmark sloplint (`index.html css/app.css css/tokens.css css/base.css --scope app --genre modern-minimal`): 0 FAIL, 2 WARN, 76 REFLEX.
- Not verified: migrations applied to Postgres/Supabase, RLS behavior, RPC end-to-end, password reset (not built). No Supabase URL/anon key exists in this folder.

## Open items (business defaults)

- OD-01, OD-13 to OD-22 in Spec 03 use documented defaults. Periods use calendar months; no proration or overtime formula; approval always one step; codes fixed prefixes.
- OD-03/OD-09: cash accounts and payment methods seeded/fixed in code (`cash`, `bank`, `cheque`, `other`).
- OD-06: role split as above; client should confirm approver/finalizer coverage (CEO currently also has finalize and close).
- OD-08: department and site are free text.
- OD-10: no legacy import or opening balances UI yet; cash accounts start at 0.
- Repo layout and branch base for commits.

## Next steps to go live

1. Create the Supabase project and run the five migrations in order (`supabase/README.md`).
2. Fill `js/config.js` with Project URL and anon key, run `npm start`.
3. Create the first account, claim Super Admin, assign HR/CEO/Accounts roles.
4. Run the tracer bullet from `specs/payroll/09-test-plan.md`; fix any live RPC/RLS issues found.
5. Add live integration tests (RLS matrix, concurrency, idempotency) before production use.

## Latest update (2027-01-01)

- Added forgot-password reset flow through Supabase Auth and a set-new-password screen.
- Added `0007_simple_payroll_and_delete_period.sql`:
  - Payroll pipeline simplified to `draft -> calculated -> finalized -> closed`. The submit/approve/reject steps are removed. The CEO no longer approves.
  - CEO gets every permission except user management, so the CEO can view, verify and edit records.
  - HR Officer and Accounts Officer can each run the full payroll cycle alone.
  - Added `delete_payroll_period(uuid, text)` to remove a period and all linked records with a reason and audit entry (`payroll.deleted`).
- Updated payroll UI, dashboard counters, employee salary revision gating, USER-GUIDE, README, supabase README, PROGRESS and payroll specs.
- Checks passed: JS syntax, `npm test` 17/17, SQL parse 7/7. Live DB and browser verification pending.
