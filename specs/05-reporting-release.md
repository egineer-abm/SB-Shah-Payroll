# Spec 05 - Dashboard, Search, Reports, Open Decisions and Release

Source: SDD Sections 4.1, 4.9, 4.10, 12, 13, 14 (Phases 5-6), 15, 16.

Implementation status (2026-12-27): Partial for the payroll MVP. Implemented: payroll dashboard cards; nine payroll reports (payroll register, payroll cost summary, unpaid salary, statutory deductions, outstanding advances, salary payments register, cash account statement, salary revision history, employee directory) with CSV export and export audit; audit log viewer. Not yet implemented: Excel/PDF exports (except browser-print payslips), bulk ZIP payslips, global search, password reset, UAT, backup/restore drill and production deployment.

## Goal

Dashboard, global search, report catalogue, exports, audit viewer, QA, UAT, backup/restore, deployment and handover.

## Dashboard

- Company name/branding, current date, user profile, notifications, global search.
- Financial cards: total receipts, total expenses, current cash position, pending approvals (only when approval workflow is enabled).
- Payroll cards when the payroll module is enabled: active employees, payroll cost for the current month, paid and unpaid salary, outstanding advances, pending payroll approval. See `specs/payroll/06-reports-analytics.md`.
- Module shortcuts: Employees, Daily Expenses, Cash Receipts, Materials, Fuel & Vehicles, Accounts, Reports, Documents, Audit Logs.
- Recent activity: date, reference, type, amount, actor, status.
- Date range selector: today, yesterday, this week, this month, previous month, custom range.
- Totals come only from valid posted transactions; no double counting of transfers or salary advance deductions.

## Global search

- One entry point across authorized employee, expense, receipt, material, supplier, vehicle and document metadata.
- Search by name, reference number, particular, site, vehicle registration, supplier, amount, relevant date.
- Filters and paginated results; test exact and partial match.
- Respect RLS; never reveal restricted employee or financial information.

## Reports and exports

| Report | Required filters / output |
| --- | --- |
| Daily expense sheet | Date, opening balance, receipts, expenses, total available, closing balance; Excel/PDF |
| Monthly expense summary | Month, daily totals, source/paid-by breakdown, closing balance |
| Cash receipt report | Date range, source, method, receiving cash holder |
| Cash account statement | Cash holder/account, date range, opening, inflow, outflow, closing |
| Employee payroll / payroll register | Employee, month, department, site, salary, advances, deductions, net payable, paid status, outstanding; Excel/PDF |
| Payroll cost summary | Month, group by department or site; totals; Excel/PDF |
| Salary revision history | Employee, date range; basic and component revisions |
| Employee advance ledger | Employee, date range, opening outstanding, advances, repayments, allocations, closing outstanding |
| Outstanding advances | As of date, employee, status |
| Salary payments register | Date range, period, employee, method, cash account, status; Excel/PDF |
| Unpaid salary | Period range, employee, department/site; net payable, paid, outstanding |
| Payroll cash reconciliation | Period, cash account; payroll payments vs cash ledger outflows, difference must be zero |
| Statutory deductions | Period, deduction component (only when statutory components are configured) |
| Payslips | Period, employee; single PDF and bulk ZIP |
| Material purchase report | Material, supplier, vehicle, site, quantity, amount, payment balance |
| Fuel/vehicle report | Vehicle, fuel type, station, quantity, cost, date range |
| Supplier outstanding | Supplier, invoice, amount paid, balance due |
| Audit report | Actor, action, module, record, date range, reason |

- Exports respect user permissions and filters; include generation timestamp and selected period.
- Excel formulas are not the sole source of financial truth; values come from database records.

## Open decisions (confirm with SB Shah before finalizing behavior)

| ID | Decision | Options / question |
| --- | --- | --- |
| OD-01 | Salary advance deduction | Full same month; installments; manual allocation? Multiple outstanding advances? |
| OD-02 | Expense approvals | CEO approves all; manager approves under limits; or none? Different rules for receipts vs expenses? |
| OD-03 | Cash accounts | One company balance, per cash holder, or both? Who transfers? |
| OD-04 | Material scope | Purchase register only; purchase + stock; stock + issue/consumption? |
| OD-05 | Delete/correction policy | Void/cancel only, soft delete with reason, or both? Who restores a mistaken void? |
| OD-06 | Roles | Confirm CEO, Super Admin, Accounts, HR, Manager, Viewer; named users and boundaries |
| OD-07 | Attendance | Manual, mobile check-in/out, biometric, or excluded from initial release? |
| OD-08 | Projects/sites | Are project/site masters required now? Must every transaction be assigned to one? |
| OD-09 | Payment methods | Cash, cheque, bank transfer, others? Track bank accounts or just method/reference? |
| OD-10 | Legacy data | Which Excel files and date ranges to migrate? Who validates opening balances? |
| OD-11 | Approvals and limits | Limits by role, amount, category or transaction type? |
| OD-12 | Production operations | User count, monthly volume, backup retention, uptime and support expectations |
| OD-13 | Payroll statutory deductions | Income tax, EOBI, social security or others: applicable, rates, caps, who calculates? |
| OD-14 | Payroll proration | Mid-month join/leave and unpaid leave: fixed 30 days, calendar days, working days, or manual? |
| OD-15 | Payroll accounting basis | Salary liability at finalization vs cash-basis ledger entry at finalization? |
| OD-16 | Payroll cycle and cutoff | Pay day, cutoff date, arrears, salary hold, close-with-unpaid rule? |
| OD-17 | Payroll additions policy | Overtime, bonus, commission, arrears: formula, approval, limits? |
| OD-18 | Daily-wage workers | Paid through this payroll or a separate attendance-based process? |
| OD-19 | Payslip distribution | Printed, emailed, self-view? Language: English, Urdu, Sindhi? |
| OD-20 | Payroll rounding, negative net, reopen | Rounding method; block or carry negative net; reopen policy? |
| OD-21 | Final settlement | Gratuity, notice pay, leave encashment on leaving? |
| OD-22 | Advance limits and write-off | Maximum advance, number of open advances, who approves write-off? |

Payroll detail for OD-01 and OD-13 to OD-22 is in Spec 03 (`specs/03-employees-payroll.md`).

## Testing strategy

- Unit tests: salary, advance allocation, material totals, cash balances.
- Integration tests: receipt/expense posting, transfers, approvals, voids, audit triggers.
- RLS tests for each role.
- Regression tests vs known Excel examples.
- Concurrency tests for two users posting to the same cash account.
- Attachment, export and backup-restore tests.
- UAT with CEO/accounts/HR/manager using dummy or sanitized records.

## Acceptance criteria

| ID | Criterion |
| --- | --- |
| AC-01 | Multiple cash receipts on one date; independently listed and searchable |
| AC-02 | Closing balance reflects opening, receipts, expenses and transfers without double counting |
| AC-03 | Audited edit stores old/new values, actor, timestamp, reason |
| AC-04 | No silent hard delete of financial transactions through the app |
| AC-05 | Advances recorded separately and allocated once only |
| AC-06 | Payroll history unchanged when salary changes for a later date |
| AC-07 | Material totals and outstanding reconcile with invoice and payment records |
| AC-08 | Fuel records support receipt attachment and vehicle-wise reporting |
| AC-09 | Global search returns relevant authorized records only |
| AC-10 | Excel/PDF reports match selected filters and database totals |
| AC-11 | RLS tests prove unauthorized users cannot read or modify restricted data |
| AC-12 | Audit history for create, update, approval, void and attachment replacement |

Payroll-specific acceptance criteria PA-01 to PA-12 are in Spec 03.

## Phase 6 QA and production

Security tests, data reconciliation, UAT, backup/restore, deployment, training and handover.

## Tracer bullet

1. Dashboard cards and date filters read from posted transactions only.
2. Global search returns permitted records; an unpermitted user gets no restricted data.
3. Each report previews and exports with filters, timestamp and period.
4. Audit viewer filters by user, date, module, action, record reference.
5. Staging backup restored and verified before production handover.

## Done when

- All acceptance criteria pass with tests.
- Handover items listed in Spec 00 are complete and UAT is signed off.
