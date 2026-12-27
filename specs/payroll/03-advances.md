# Payroll 03 - Employee Advances and Allocations

Parent: Spec 03. Related: Spec 02 (cash ledger), Payroll 04 (payroll run).

Implementation status (2026-12-26): Implemented. Advance creation posts one cash-out `cash_transactions` entry to the selected cash account atomically and uses a request key for safe retries. `advance_no` is generated as `ADV-YYYYMM-####` from the advance date. Outstanding status (`outstanding`, `partially_allocated`, `settled`, `voided`) is refreshed by `refresh_advance_status`; a trigger prevents allocations/repayments above principal. Allocations (`advance_allocations`) link to one salary item; direct repayments are allocation rows of type `direct_repayment` with a cash entry. Void is blocked when active allocations exist and posts a reversing ledger entry. **Proof upload is deferred**; use reference and notes.

## Goal

Record each employee advance as its own dated transaction, link it to the cash ledger, and allocate or repay it once only. Keep a clear outstanding balance and history.

## Advance fields

| Field | Required | Notes |
| --- | --- | --- |
| `advance_no` | Auto | Unique, format `ADV-YYYYMM-####` per settings. |
| Employee | Yes | Must be active, on leave or suspended. Not archived or resigned (except final settlement case, OD-21). |
| Advance date | Yes | Cannot be after today unless a setting allows future-dated entries. |
| Amount | Yes | PKR, > 0, 2 decimals. |
| Cash account / cash holder | Yes | Source of cash (OD-03). |
| Payment method | Yes | `cash`, `cheque`, `bank_transfer` (OD-09). |
| Reference number | No | Cheque number or transaction reference. |
| Notes / purpose | No | Reason for the advance. |
| Proof attachment | No | Signed slip or voucher. Private Storage. |
| Status | Auto | `open`, `partially_allocated`, `closed`, `voided`. |
| Cash transaction | Auto | One cash-out entry in `cash_transactions`. |

Advance principal and employee are immutable after posting. Corrections use allocation reversals or void/reversal.

## Posting rule

Creating an advance is one database transaction:

1. Validate employee, amount, account and permission.
2. Check idempotency key so a double submit does not create two advances.
3. Insert `cash_transactions` cash-out with category `employee_advance`, linked to the advance.
4. Insert `employee_advances` with status `open`.
5. Update cash account balance per the cash module rule. Allow negative balance only if the exception policy in Spec 02 is approved.
6. Write an audit event.

If any step fails, nothing is saved. The advance date and the cash transaction date are the same day.

## Outstanding balance

`Outstanding = principal - sum(active salary allocations) - sum(active direct repayments)`.

- Outstanding never goes below zero.
- Advance status is derived from the active totals and kept in sync by the database function: `open` (no active allocation or repayment), `partially_allocated` (some amount applied, outstanding > 0), `closed` (outstanding = 0), `voided`.
- The system blocks any allocation or repayment greater than outstanding at the moment of posting. The function locks the advance row to stop concurrent over-allocation.
- Several open advances per employee are allowed unless a limit is set under OD-22.

## Two ways to reduce an advance

| Type | What happens | Cash ledger | When allowed |
| --- | --- | --- | --- |
| Salary allocation | Part or all of the outstanding advance is deducted in a payroll item | No new entry at allocation. The advance was already paid out. | Payroll period in `calculated` (draft worksheet) only |
| Direct repayment | Employee returns money in cash, cheque or bank transfer | New cash-in entry, category `advance_repayment`, linked to the repayment | Any time while the advance is not closed or voided |

Salary allocation rules:

- One active salary allocation per advance per salary item. A second attempt returns a conflict, not a duplicate row.
- An advance can be split across several months (for example Rs. 3,000 outstanding: Rs. 1,000 in December, Rs. 2,000 in January).
- Allocation amount > 0 and <= outstanding at the time of allocation. Recalculation of the same draft payroll item keeps the existing allocation and validates it against the updated outstanding instead of adding a new one.
- Allocation belongs to the employee of the salary item. Cross-employee allocation is rejected.
- Allocations are locked when the period is finalized. Removing an employee from a draft period or reopening a finalized period releases its allocations with an explicit reversal event and reason (`employee_removed`, `period_reopened`, `manual_correction`). Released amounts become outstanding again and can be allocated again.
- Deduction policy follows OD-01. Default in MVP: HR allocates manually in the payroll worksheet. If the client later selects installments or full deduction, the worksheet can propose amounts, but the same validation and explicit save still apply. No silent automatic deduction without a confirmed policy.

Reversal rules:

- Reversing an allocation sets it to `reversed` with actor, time and reason. The row stays for history. Outstanding is recalculated.
- Allocation reversal is blocked when the period is `submitted`, `approved`, `finalized` or `closed`, unless done by the period reopen or employee-removal functions.
- Direct repayment void is allowed while the advance is not voided. It sets the repayment to reversed, posts a cash-out reversal entry (cash leaves again) and updates outstanding. Reason required.
- Advance void is allowed only when there are no active allocations or active direct repayments. The system posts a cash-in reversal entry to the original cash account and sets the advance to `voided`. The original advance and original cash-out entry stay visible. Reason required.

## Advance ledger

Per employee and date range:

| Column | Meaning |
| --- | --- |
| Opening outstanding | Outstanding at the start of the range |
| New advances | Sum of posted, non-voided advances in range |
| Direct repayments | Sum of active direct repayments in range (negative to outstanding) |
| Salary allocations | Sum of active salary allocations in payroll items with period end date or allocation date in range (state which date is used; default allocation date) |
| Void adjustments | Reversal of advances/repayments that change outstanding in range |
| Closing outstanding | Must equal opening + advances - repayments - allocations - voids |

The closing balance must match the sum of per-advance outstanding at range end. A reconciliation test checks this.

## Screens

| Screen | Contents and actions |
| --- | --- |
| `/payroll/advances` | Table: advance no, employee, date, amount, allocated, repaid, outstanding, status, cash account. Filters: date range, employee, status, cash account. |
| `/payroll/advances/new` | Form with employee selector (shows current outstanding), date, amount, cash account, method, reference, notes, proof. Shows cash account balance before save. |
| `/payroll/advances/[id]` | Summary, cash transaction link, allocation and repayment history with actor, attachments, actions: Allocate (info only; actual allocation is in payroll worksheet), Record direct repayment, Void, Void repayment. |
| Payroll worksheet advances panel | Listed per employee in `04-payroll-runs.md`. |

## Tracer bullet

1. Record advance A: EMP-0001, Rs. 5,000, 2026-12-05, Main Cash. Cash ledger shows a Rs. 5,000 cash-out. Outstanding Rs. 5,000.
2. Record advance B: EMP-0001, Rs. 3,000, 2026-12-10, Main Cash. Cash ledger shows another Rs. 3,000 cash-out. Outstanding for B is Rs. 3,000.
3. In the December payroll worksheet, allocate A Rs. 5,000 and B Rs. 3,000. Both advances become `closed`. Net payable for Rs. 40,000 basic is Rs. 32,000.
4. Recalculate the draft. Allocations stay Rs. 5,000 and Rs. 3,000; outstanding stays zero; no duplicate rows.
5. Try allocating A again in January. Blocked with "no outstanding amount".
6. Void attempt on advance A. Blocked while payroll is in draft because it has active allocations; reversing the allocation in the draft first is required.
7. Record a direct repayment of Rs. 1,000 on a new advance C of Rs. 4,000. Cash ledger shows a Rs. 1,000 cash-in. Outstanding is Rs. 3,000.
8. Void advance C after reversing the repayment: cash ledger shows reversal entries totaling the original outflow/inflow; history is intact.

## Tests

- Unit: outstanding calculation, status derivation, ledger opening/closing math.
- Integration: advance create posts exactly one cash-out; idempotent retry returns same record; direct repayment posts cash-in; void posts reversal; allocation/reversal rules per period status.
- Concurrency: two allocations of the same advance at the same time; total never exceeds principal; one fails cleanly.
- Database constraints: unique active allocation per (advance, salary item), amount > 0, cross-employee allocation rejected.
- Reports: advance ledger closing equals sum of per-advance outstanding.
- RLS: roles without `payroll.advances.view` cannot read advances; only `payroll.advances.manage` can create or void; Accounts can record repayments if granted `payroll.pay`.

## Done when

- Advances post to the cash ledger atomically and show correct outstanding.
- Salary allocation and direct repayment work, are reversible with audit, and cannot double-deduct.
- Advance ledger and outstanding reports reconcile.
