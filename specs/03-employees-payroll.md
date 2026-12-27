# Spec 03 - Employee Management and Payroll

Source: SDD Sections 4.2, 5, 6, 13, 14 (Phase 3), Appendix A3.
Status: Payroll MVP implemented (December 2026) as a static HTML/CSS/JS app with Supabase. See "As-built implementation notes" below and `PROGRESS.md`.
Detailed sub-specs are in `specs/payroll/`. This file is the module index: scope, core rules, lifecycle, acceptance criteria and open decisions. Each sub-spec has the detailed flows, screens, tests and "done when".

## Goal

Employee master, effective-dated salary history, separately recorded advances, configurable deduction allocation, monthly payroll calculation, approval, salary payments and printable salary slips.

## Scope

In the MVP:

- Employee registration first: master with restricted sensitive data. Document attachments are deferred (no Storage in the MVP).
- Effective-dated salary structure built from configurable earning and deduction components.
- Employee advances linked to the cash ledger, with salary allocations, direct repayments and an advance ledger.
- Monthly payroll periods: create, calculate, adjust, submit, approve or reject, finalize, close.
- Salary payments recorded separately from calculation, linked to the cash ledger.
- Printable salary slips (browser Print / Save as PDF).
- Core payroll reports and CSV exports (not Excel/PDF yet).
- RBAC, RLS, audit trail, idempotency and concurrency control.

Configurable, subject to open decisions: statutory deductions, mid-month proration, overtime/bonus rules, pay cycle and cutoff day, payroll liability basis, daily-wage workers, final settlement.

Out of MVP unless separately approved: bank API payments, attendance/biometric integration, employee self-service portal, loans or benefits beyond advances, gratuity/leave encashment automation, multi-company payroll, multi-currency, Urdu/Sindhi payslips.

## Payroll module map

| File | Covers |
| --- | --- |
| `specs/payroll/01-employee-master.md` | Employee profile, sensitive fields, documents, statuses, search, screens |
| `specs/payroll/02-salary-structure.md` | Salary components, effective-dated revisions, calculation, proration boundary |
| `specs/payroll/03-advances.md` | Advance posting, cash ledger link, allocations, direct repayment, void, ledger |
| `specs/payroll/04-payroll-runs.md` | Period lifecycle, calculation, adjustments, approvals, finalization, reopen, close |
| `specs/payroll/05-payments-payslips.md` | Salary payments, partial payment, void, payslip generation |
| `specs/payroll/06-reports-analytics.md` | Payroll dashboard, report catalogue, exports, global search |
| `specs/payroll/07-security-audit.md` | Permissions, RLS matrix, privacy, audit events, idempotency |
| `specs/payroll/08-data-model.md` | Tables, constraints, indexes, status rules, database functions |
| `specs/payroll/09-test-plan.md` | Tracer bullet scenario, unit/integration/RLS/e2e tests, acceptance mapping |

## Core rules and calculations

| Rule | Definition |
| --- | --- |
| Salary for a period | Salary revision effective on the period end date. A revision effective inside the period sets a review flag for manual adjustment (OD-14). |
| Earnings total | Basic salary + sum of earning component amounts + sum of manual earning adjustments. |
| Deductions total | Sum of deduction component amounts (including any approved statutory deductions) + sum of manual deduction adjustments. |
| Advance outstanding | Advance principal - active salary allocations - active direct repayments. |
| Advance allocation | Explicit allocation of one outstanding advance to one salary item. Total active allocations + direct repayments cannot exceed the advance principal. |
| Net payable | Basic salary + approved additions - approved deductions - advance allocations. |
| Salary item paid | Sum of posted salary payments for that item. Outstanding salary = net payable - salary paid. |
| Payroll total payable | Sum of net payable for active items in a finalized period. |
| Employee advance example | Basic Rs. 40,000; advances Rs. 5,000 and Rs. 3,000; both allocated this month -> net payable Rs. 32,000. |
| Rounding | Round half up to 2 decimals. Policy for negative net is OD-20. |
| Cash ledger link | Advance posting creates one cash-out entry. Salary payment creates one cash-out entry. Void/reversal creates a separate traceable entry. |
| Transfer between cash accounts | Internal transfer only. No change to total company cash. |

All monetary values use `NUMERIC(14,2)`. Currency is PKR. Timestamps are stored in UTC and shown in Asia/Karachi.

## Payroll lifecycle

| Stage | Status | Who can do it | Locked? |
| --- | --- | --- | --- |
| Create period | `draft` | HR Officer (permission `payroll.prepare`) | No |
| Calculate items | `calculated` | HR Officer | No. Adjustments and allocations are editable. |
| Submit for approval | `submitted` | HR Officer | Yes for editing. Approver can act. |
| Approve or reject | `approved` or return to `calculated` | CEO or permission `payroll.approve` | Approval requires a reason on reject. |
| Finalize payroll | `finalized` | Permission `payroll.finalize` | Yes. Liability recorded. Payments and slips allowed. |
| Record salary payments | Period stays `finalized` | Accounts Officer (permission `payroll.pay`) | Items stay paid or partly paid. |
| Close period | `closed` | Permission `payroll.close` | Yes, when all items are fully paid. |
| Reopen | `finalized` -> `calculated` | Permission `payroll.reopen` (CEO/Super Admin) | Only when no posted payment exists. Reason required. |

Advance allocations are locked when the period is finalized. Reopen releases them with an audit event so they can be allocated again.

## Tracer bullets

1. Create an employee with an effective salary revision; list, search and open the profile. Deactivation keeps salary and payroll history.
2. Record an advance linked to a cash account; the cash ledger shows the outflow and the advance outstanding amount is correct.
3. Run payroll for December 2026 for an employee with Rs. 40,000 basic; allocate the Rs. 5,000 and Rs. 3,000 advances; net payable is Rs. 32,000. Recalculate; amounts are not duplicated.
4. Submit, approve and finalize the period; a second finalize is rejected. Change salary to a later effective date; the December statement is unchanged.
5. Generate the salary slip (printable HTML in the MVP); figures match the finalized salary item.
6. Record a partial cash payment and a bank transfer payment; cash ledger outflows match. Void the bank payment; ledger reversal appears and payment status returns to partial. Re-post, then close the period.
7. A user without permission cannot read salary, CNIC or payslip data through the API, and every sensitive action writes an audit row.

## Acceptance criteria

| ID | Criterion | Covers |
| --- | --- | --- |
| PA-01 | Salary revisions are effective-dated; prior finalized payroll never changes | AC-06 |
| PA-02 | Advance is recorded separately and linked to one cash-out ledger entry | AC-05 |
| PA-03 | Advance outstanding = principal - active allocations/repayments at all times | AC-05 |
| PA-04 | One advance cannot be allocated twice to the same salary item or beyond its outstanding amount | AC-05 |
| PA-05 | Net payable = basic + approved additions - approved deductions - advance allocations | AC-10 |
| PA-06 | Payroll period and salary item are unique; recalculation does not duplicate items, lines or allocations | AC-05 |
| PA-07 | Only permitted roles can approve, finalize, reopen or close; finalized figures cannot be silently edited | AC-04, AC-12 |
| PA-08 | Salary payment is separate, cannot exceed net payable, creates one cash-out ledger entry, and void creates a reversal with audit | AC-02, AC-04, AC-12 |
| PA-09 | Payslip (printable HTML in the MVP) matches the finalized salary item and shows payment status | AC-10 |
| PA-10 | Payroll, advance and payment reports reconcile with salary items, allocations and the cash ledger; exports match filters and totals | AC-10 |
| PA-11 | RLS and permissions restrict salary, CNIC and bank details to authorized roles (documents deferred) | AC-11 |
| PA-12 | Audit log records employee, salary, advance, allocation, payroll, payment, slip, void, reopen and settings events | AC-12 |

## Open decisions (payroll)

Do not hard-code any rate, cap or policy blocked by these decisions. Until confirmed, the system applies the safe default in the last column and shows a review flag where manual action is needed.

| ID | Decision | Options / question | Default until confirmed |
| --- | --- | --- | --- |
| OD-01 | Salary advance deduction | Full same month; installments across months; manual allocation? Multiple outstanding advances? | Manual allocation in payroll worksheet |
| OD-13 | Statutory deductions | Are income tax withholding, EOBI, social security or others applicable? Rates, caps, who calculates? | No statutory rates in system; configurable deduction components with manual amounts |
| OD-14 | Proration | Mid-month join/leave and unpaid leave: fixed 30 days, calendar days, working days, or manual? | Full month for full-month employees; flag mid-month and mid-period salary changes for manual adjustment |
| OD-15 | Payroll accounting basis | Record salary liability at finalization; cash only at payment? Or cash-basis at finalization? | Liability recorded at finalization; cash ledger posts at payment |
| OD-16 | Payroll cycle and cutoff | Pay day, cutoff date, arrears, salary hold, close-with-unpaid rule? | Calendar month; close only when all items are fully paid |
| OD-17 | Additions policy | Overtime, bonus, commission, arrears: formula, approval, limits? | Manual adjustment lines approved as part of the payroll approval |
| OD-18 | Daily-wage workers | Are daily-wage/site workers paid through this payroll or a separate attendance-based process? | Monthly salaried employees only |
| OD-19 | Payslip distribution | Printed, emailed, employee self-view? Language: English, Urdu, Sindhi? | Printable/downloadable English slip (print to PDF in the MVP); no self-service portal |
| OD-20 | Rounding, negative net, reopen policy | Rounding method; block or carry negative net; who can reopen and under what conditions? | Round half up; block finalization on negative net; reopen only before any payment |
| OD-21 | Final settlement | Gratuity, notice pay, leave encashment on leaving? | Manual adjustment in the final payroll period after approval |
| OD-22 | Advance limits and write-off | Maximum advance, number of open advances, who approves write-off? | No automatic limit; write-off not in MVP |

## As-built implementation notes (2026-12-26)

- **Stack:** static SPA (`index.html`, `css/`, ES modules in `js/`) with Supabase Auth and PostgreSQL; all writes through permissioned RPCs in `supabase/migrations/0003_rpc.sql`. No Next.js/TypeScript.
- **Employee first:** the HR landing flow starts at Employees (`#/employees`); registration collects basic profile, identity, bank and first salary revision in one modal.
- **Sensitive data split:** `employee_identity_data` (CNIC, date of birth) and `employee_bank_data` (bank details) replace the proposed `employee_sensitive_data`; each has its own RLS policy and permission.
- **Deferred from this MVP:** attachments/photos/documents/proof uploads and Storage buckets, bulk payment sheet, ZIP payslips, Excel/PDF exports, full report catalogue, global search, approval-disabled setting, out-of-order period override, configurable numbering/period rules.
- **Slips and reports:** printable HTML payslip with version rows; CSV report exports from database rows with an audit event. Implemented reports: payroll register, payroll cost summary, unpaid salary, statutory deductions, outstanding advances, payments register, cash account statement, salary revision history, employee directory.
- **Security model:** Super Admin has every permission (owner account; migration 0005). HR prepares, CEO approves (and can finalize/close), Accounts finalizes/pays/closes. Manager and Viewer have read defaults.
- **Sub-spec notes:** each file in `specs/payroll/` carries a short implementation status block; `08-data-model.md` and `07-security-audit.md` hold the as-built table/function/policy details.

## Implementation phases

| Phase | Deliverables | Sub-specs |
| --- | --- | --- |
| 3A. Payroll data model | Migrations for payroll tables, constraints, functions, RLS, seed components and settings | 07, 08 |
| 3B. Employee master and salary | Employee CRUD, restricted data, salary revisions, search (documents deferred) | 01, 02 |
| 3C. Advances | Advance posting, cash ledger link, allocations, direct repayment, void, advance ledger | 03 |
| 3D. Payroll run | Periods, calculation, adjustments, approval, finalization, reopen, close | 04 |
| 3E. Payments and slips | Salary payments, void, printable payslip and versioning | 05 |
| 3F. Reports and hardening | Report catalogue, exports, dashboard cards, RLS tests, e2e tests | 06, 07, 09 |

Progress is tracked in `PROGRESS.md`. The implementation plan is in `.agents/tasks/PLAN.md`.

## Legacy considerations

If SB Shah keeps employee or payroll registers in Excel, map and reconcile them before importing real data (OD-10). Keep historical salary and advance records intact.

## Done when

- Employee master, salary history, advances, allocations, payroll periods, approvals, payments and payslips work end to end.
- All payroll acceptance criteria PA-01 to PA-12 pass with tests.
- Payroll, advance and payment reports reconcile with salary items, allocations and the cash ledger.
- RLS and audit tests pass.
