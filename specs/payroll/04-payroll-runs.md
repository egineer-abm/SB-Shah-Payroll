# Payroll 04 - Payroll Runs, Approvals and Finalization

Parent: Spec 03. Related: Payroll 02 (salary), Payroll 03 (advances), Payroll 05 (payments).

Implementation status (2026-12-26): Implemented. Periods use calendar months with `period_code` `YYYY-MM`; creation rejects overlapping dates, but out-of-order calculation is not blocked and there is no override dialog. Lifecycle RPCs: `create_payroll_period`, `calculate_payroll_period`, `add/remove_payroll_adjustment`, `remove_draft_payroll_item`, `submit_payroll_period`, `approve_payroll_period`, `reject_payroll_period`, `finalize_payroll_period`, `reopen_payroll_period`, `close_payroll_period`. Approval is always one step (no approval-disabled setting). Calculation uses salary effective on the period end date, recalculates auto lines, keeps manual adjustments, and flags excluded employees, negative net and mid-period salary changes. Finalize locks the period and items, stores `last_calculation`, locks advance allocations, records a liability summary and is idempotent with a request key. Reopen requires a reason, is blocked when any salary payment exists, releases allocations and marks slips superseded. Close requires every item to be fully paid. Finalized/closed data is protected by RLS plus guard checks in functions and triggers.

## Goal

Run payroll for one month as a controlled flow: calculate, adjust, submit, approve, finalize and close. Results are deterministic, locked after finalization and never allocated twice.

## Payroll period

Fields: `period_code` (`YYYY-MM`, unique), name (e.g. "December 2026"), start date, end date, status, timestamps and actors per stage, notes, reopen count.

Rules:

- One period per calendar month by default (OD-16). Start date is the first day and end date is the last day of the month. If the client confirms a different cycle (for example 26th to 25th), period dates become configurable while `period_code` stays unique.
- Periods cannot overlap. A new period cannot be created while an earlier period is still `draft` without a warning and explicit confirm? Proposed rule: allow drafting a future period, but block calculation of the new period until the previous period is `finalized` or `closed` unless permission `payroll.prepare` overrides with a reason. This prevents out-of-order settlements.
- Only one open period per month. Duplicate create returns the existing period or a conflict.

## Status lifecycle

| Status | Meaning | Allowed next |
| --- | --- | --- |
| `draft` | Period created, no calculated items | `calculated` (via Calculate) |
| `calculated` | Items and lines exist and are editable | `calculated` (recalculate), `submitted` |
| `submitted` | Waiting for approval, read-only for prepare role | `approved`, `calculated` (reject) |
| `approved` | Approved, no edits, ready to finalize | `finalized`, `calculated` (approved cancel by approver with reason before finalize) |
| `finalized` | Liability recorded, items locked. Payments and slips allowed | `closed` (all items paid), `calculated` (reopen only when no posted payments) |
| `closed` | Fully paid and locked. No more changes in MVP | None |

Rules:

- Every transition is done by a database function with row lock, permission check and audit event.
- Invalid transitions are rejected with a clear message.
- A period action is idempotent. Calling finalize twice returns the finalized period on retry with the same idempotency key, or a conflict without the key. It never posts twice.
- Concurrency: two users clicking finalize at the same time; one succeeds, the other gets the current status.

## Calculation

`calculate_payroll_period(period_id)` is one transaction. Inputs: period dates, active employees, salary revisions effective on period end, advance outstanding, existing draft manual lines and allocations.

Steps:

1. Lock the period row. Require status `draft` or `calculated`.
2. Find eligible employees: status `active`, `joining_date <= period_end`, and `leaving_date is null or leaving_date >= period_start`. Statuses `on_leave`, `suspended`, `resigned`, `terminated`, `archived` are excluded. Excluded employees with salary set are listed in an "excluded" panel with the reason.
3. For each eligible employee, read the salary revision effective on `period_end`.
   - If none exists, exclude with flag `missing_salary`.
   - Build basic line and component lines from the revision (snapshotted names and resolved amounts).
   - Set flag `mid_month_join` if joining date > period start, `mid_month_leave` if leaving date exists and < period end, `salary_changed_in_period` if a revision boundary falls inside the period.
4. Keep existing manual adjustment lines for the employee. If the salary revision or basic changed since the lines were entered, keep the lines but set flag `review_adjustments`.
5. Keep existing active advance allocations for this employee's salary item. Validate each: same employee, advance not voided, total active allocations across all items + repayments <= principal, amount > 0. Invalid allocations block calculation with a clear error; the user reverses or edits them in the worksheet.
6. Create or update the `salary_item` for each eligible employee. New employees get a new item. Items for employees who are no longer eligible are blocked from removal if they have active allocations (release first), then removed or marked `voided` in draft with audit. Draft items with no payments can be removed; finalized items never.
7. Compute lines and totals in the database:
   - Earnings = basic + earning component lines + manual earning lines.
   - Deductions = deduction component lines + manual deduction lines.
   - Advance allocation total = sum of active salary allocations for the item.
   - Net payable = earnings - deductions - advance allocations.
   - Round each line to 2 decimals, round half up. Then total.
8. Set flag `negative_net` if net payable < 0. Calculation still saves the draft so HR can fix the cause. Finalization is blocked while any item has negative net unless OD-20 allows carry-forward.
9. Update period status to `calculated`, timestamps and audit event with counts and totals.

Recalculation rules:

- Re-running calculation is safe. It updates auto lines in place and keeps one item per employee, one auto line per component and one active allocation per advance.
- Amounts already allocated are never applied twice.
- Manual lines are not duplicated or silently deleted.
- Recalculation is blocked in `submitted`, `approved`, `finalized` and `closed`.

## Manual adjustments

| Field | Notes |
| --- | --- |
| Salary item | Target employee in the period |
| Direction | `earning` (addition) or `deduction` |
| Description | Required, printed on payslip, e.g. "Overtime", "Unpaid leave deduction", "Bonus" |
| Amount | Required, > 0, PKR |
| Reason | Required for audit |
| Reference | Optional, e.g. approval letter number |

Rules:

- Manual adjustments are allowed only while the period is `calculated` (or `draft` for none; no items before calculation).
- Adding or removing an adjustment writes an audit event with actor, reason, old and new values.
- Adjustments are approved as part of the whole payroll at submit/approve. No separate approval per line in MVP.
- Categories for reporting are free text or a configured list per OD-17. MVP provides labels: overtime, bonus, arrears, unpaid_leave, penalty, other.
- After finalization, corrections go to the next open period (for example an arrears earning or recovery deduction) and reference the original period in the description. Editing a finalized item directly is impossible.

## Advance allocation in the worksheet

- Each employee row expands to show outstanding advances: advance no, date, principal, outstanding, allocation input.
- HR enters an allocation amount per advance up to outstanding. Save calls the allocation function per advance in one request with idempotency protection.
- Allocations belong to the payroll item and are visible on the payslip.
- Release allocation action reverses the allocation with reason before finalization.
- If the employee has outstanding advances and none is allocated, the worksheet shows an information flag (not a block). Deduction is policy-driven under OD-01.

## Approval

- Submit: require status `calculated`, at least one active item, no `missing_salary` blockers? `missing_salary` employees are excluded and shown; HR confirms awareness via checkbox. Set status `submitted`, record actor/time, create notification for approvers.
- Approve: permission `payroll.approve` (default CEO). Require status `submitted`. Block if any item has `negative_net` (unless OD-20 allows). Sets status `approved`, records actor/time, audit.
- Reject: permission `payroll.approve`, reason required. Returns to `calculated`, stores rejection in audit, notifies HR.
- Approval workflow toggle in settings follows OD-02. If the client disables approval, the default flow is `calculated -> finalized` directly by a role that holds both `payroll.finalize` and `payroll.approve`. Audit still records who finalized. Until OD-02 is confirmed, approval is enabled.

## Finalization

`finalize_payroll_period(period_id, idempotency_key)` in one transaction:

1. Lock period row. Require status `approved` (or `calculated` when approval is disabled).
2. Re-validate every active item: net payable >= 0 (unless OD-20 says otherwise), totals equal line sums, allocations valid and within outstanding.
3. Snapshot finalized values. Set items active and locked. Set period `finalized`, actor/time.
4. Advance allocations for this period become locked (no reversal outside reopen or correction flow).
5. Record salary liability per OD-15. Default: update payroll reports and liability totals only; do not post cash ledger entries because salaries are unpaid at this stage. If client chooses cash-basis, post one cash-out per item at finalize and block separate payment entries to avoid double counting.
6. Write audit event with item count, total net payable and liability amount.
7. Return stable period data and totals.

A finalized item cannot be edited. Payment status is tracked from Payroll 05.

## Reopen

- Allowed only from `finalized`, only when the period has zero posted salary payments, and only by permission `payroll.reopen` (default CEO or Super Admin). Reason required.
- Action: reverse all active salary allocations of the period (status `reversed`, reason `period_reopened`, allocations released to outstanding), remove liability posting per OD-15, set period to `calculated`, increment reopen count, audit event, notify HR and approver.
- After reopen, HR must recalculate, re-allocate advances and submit again. Approval is required again.
- Reopen includes a clear warning: released advances are outstanding again and can be allocated in another period.

Closed periods and periods with payments are not reopened in MVP. Corrections go to the next open period (OD-20).

## Close

- Allowed from `finalized` when every active item has `payment_status = 'paid'`. Default rule until OD-16 confirms a close-with-unpaid policy.
- Sets period `closed`, actor/time, audit. No further payroll, payment, void, allocation or slip changes for that period. Payslips can still be downloaded.
- If client approves close-with-unpaid, the rule changes to a CEO override with reason; unpaid items are carried on the unpaid salary report.

## Screens

| Screen | Contents and actions |
| --- | --- |
| `/payroll/periods` | Period list: code, name, dates, status, employees, net payable, paid, outstanding, actions. Primary: Create period. |
| Create period dialog | Month picker or start/end dates, name, notes. Shows existing period conflict or previous open period warning. |
| `/payroll/periods/[id]` | Worksheet. Header: period, status, totals (gross, deductions, advances, net, paid, outstanding) and action buttons for current status. Table: employee, code, designation, department, site, basic, earnings, deductions, advances, net, flags, paid status. Expand row for lines and adjustments. Review panel for flags. |
| Row expand | Auto lines, manual adjustments (add/remove in `calculated`), outstanding advances with allocation inputs, payment history summary, link to employee. |
| Review/submit dialog | Summary counts, excluded employees, flags, confirmation checkbox. |
| Approval page/tab | Submitted period summary, line-level view, Approve or Reject with reason. |
| Finalize dialog | Confirms totals, liability amount and lock effect. Requires explicit confirm. |
| Reopen dialog | Warning about allocation release, reason, zero-payment check shown. |
| Close dialog | Shows paid total and confirms lock. |

## Tracer bullet

1. Create period `2026-12`, 2026-12-01 to 2026-12-31.
2. Calculate. EMP-0001 has basic Rs. 40,000. Allocate advances Rs. 5,000 and Rs. 3,000 in the worksheet. Net payable Rs. 32,000.
3. Recalculate. Net stays Rs. 32,000; lines and allocations are not duplicated.
4. Add manual deduction "Advance deduction correction" Rs. 500 with reason, then remove it. Totals return to Rs. 32,000; both actions are audited.
5. Submit. Worksheet becomes read-only. CEO approves. Finalize. Period is locked; liability total is Rs. 32,000.
6. Call finalize again with the same key: no change. With a new key: rejected because status is `finalized`.
7. Add salary revision for EMP-0001 to Rs. 45,000 effective 2027-01-01. The December item stays Rs. 32,000. The January period calculates at Rs. 45,000.
8. Reopen a separate paid-free test period. Allocations are reversed and outstanding returns. Recalculate and re-allocate without double deduction. Re-finalize.

## Tests

- Unit: net payable formula, rounding, flags, eligible employee rules, approval state rules.
- Integration: calculate idempotency, recalculation preservation, manual adjustment add/remove, submit/approve/reject, finalize locks period and allocations, double finalize, reopen releases allocations and requires re-approval, close requires all paid.
- Concurrency: two finalize calls in parallel; two recalculation calls; allocation and finalize in parallel.
- Isolation: salary revision effective after a finalized period leaves the finalized item unchanged; changing component definitions later leaves prior items unchanged.
- RLS: prepare, approve, finalize, reopen, close permissions enforced in functions and policies.
- E2E: full period workflow on the worksheet; audit tab shows every transition.

## Done when

- Periods run through draft, calculated, submitted, approved, finalized and closed end to end.
- Recalculation and finalization are safe under retries and concurrency.
- Finalized payroll is immutable; reopen works only under the stated rules; every action is audited.
