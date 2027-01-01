# Payroll 05 - Salary Payments and Payslips

Parent: Spec 03. Related: Spec 02 (cash ledger), Payroll 04 (finalization), Payroll 01 (employee bank details).

Implementation status (2027-01-01): The normal payment path is `run_payroll` (`0011`): the Payroll page pays every active employee automatically from the chosen account and closes the run. Reopening a run voids the posted payments with cash reversals. The finalized period page also has **Pay all salaries** (`pay_all_salary_items` in `0009`), which records one full payment for every employee with outstanding salary in one action, and per-employee **Record payment** for part payments. Each payment still posts one cash-out entry. Original notes: Implemented. Payment numbers use `PAY-YYYYMM-####`. `record_salary_payment` locks the period and item rows, blocks overpayment, posts one cash-out entry to the chosen cash/bank account, updates `total_paid`/`payment_status` and is idempotent with a request key. `void_salary_payment` records a separate reversing ledger entry, refreshes paid status and writes audit. **Payment proof upload is deferred**; use `reference_no` and notes. Payslips are **printable HTML built from finalized item snapshots, not a PDF file**: generation works only for finalized/closed items, increments version, marks older slips superseded, logs an audit event and supports refresh details. Draft items can be previewed with a watermark; previews are not stored. **Bulk payment sheet export and ZIP payslip download are deferred.**

## Goal

Record salary payments separately from payroll calculation, link every payment to the cash ledger, and produce a verifiable salary slip for each employee.

## Salary payment rules

| Field | Required | Notes |
| --- | --- | --- |
| `payment_no` | Auto | Unique, format `PAY-YYYYMM-####`. |
| Salary item / employee / period | Auto | Chosen from a finalized period item. |
| Payment date | Yes | Date money is paid. |
| Amount | Yes | PKR, > 0, <= outstanding on the salary item. |
| Payment method | Yes | `cash`, `cheque`, `bank_transfer` (OD-09). |
| Cash account / bank account | Yes | Ledger account (OD-03). Bank accounts are cash accounts in the ledger per Spec 02. |
| Reference number | Conditional | Required for cheque and bank transfer. Optional for cash. |
| Proof attachment | Recommended | Bank slip, signed voucher or receipt. |
| Notes | No | Internal note, not printed on payslip. |
| Status | Auto | `posted` or `voided`. |
| Cash transaction | Auto | One cash-out entry linked to the payment. |

Rules:

- Payments can be recorded only when the period is `finalized`. Not in `draft`, `calculated`, `submitted` or `approved` (no payment before finalized liability), and not in `closed` (period fully paid and locked).
- Partial payments are allowed. The item's `total_paid` is the sum of posted payments. `payment_status` is derived: `unpaid` (0), `partially_paid` (0 < paid < net), `paid` (paid = net).
- The amount cannot be more than outstanding (`net_payable - total_paid`). Blocked in the database function with a row lock on the salary item.
- Each posted payment creates exactly one cash-out `cash_transactions` row with category `salary_payment`, linked to the payment. The cash account balance changes per Spec 02. Negative balance guard applies.
- Payment recording is one transaction with the ledger entry and an audit event. Idempotency key prevents duplicate payment on retry.
- An employee can receive multiple payments in one period: for example part in cash, part by bank transfer, or correction after a failed transfer.
- Payment method does not change the salary item net payable. It only splits how the amount is paid.
- Payment date can differ from the period end date (for example paid on the next month's first working day). This does not move the expense to another payroll period in payroll reports; cash reports show the actual payment date.
- Payroll total paid = sum of posted salary payments for the period. It must equal the sum of item paid amounts.

## Payment void

- Allowed only while the period is `finalized` and payment status is `posted`. Reason required, permission `payroll.pay`.
- Void in one transaction: set payment `voided` with actor/time/reason, create a cash-in reversal entry linked to the payment, recalculate item paid total and payment status, write audit event.
- The original payment and original cash-out remain in history. Nothing is deleted.
- Duplicate void is rejected.
- If the period was about to be closed, close is blocked while any payment is voided or pending re-payment results in unpaid balance.

## Bulk payment sheet (no bank API)

For bank transfer or cheque runs, generate a disbursement sheet for the period (Excel/PDF):

- Filter by payment method and cash/bank account.
- Rows: employee code, name, bank name, account title, account number/IBAN, net payable, already paid, balance to pay.
- Includes period, total amount, generation timestamp and user.
- Generated sheet is a helper for the bank or cashier. Actual payments are still recorded in the system after disbursement.
- Export event is audited and requires permission `payroll.pay` or `payroll.export`. Sensitive bank fields are included only for roles allowed to see bank details.

## Payslips

A salary slip is generated from a finalized salary item. Draft preview is allowed from the worksheet with a large "DRAFT" watermark and is never treated as final.

### Slip identity and versioning

- `salary_slips` row per generated version: unique `slip_no` (`SLIP-YYYYMM-EMPCODE`), `salary_item_id`, `period_id`, version, status (`active`, `superseded`), generated at/by, optional PDF attachment in private Storage.
- Only one active slip per salary item.
- Generating again when payment status changed creates a new version, marks the old version `superseded` and keeps the old PDF. Reason recorded. Both versions are auditable.
- After period reopen, the old slip is marked `superseded`. A new slip can be generated after re-finalization.
- Slip figures come from the salary item and its lines, not recalculated from current salary or components.

### Slip contents

Header: company name and logo, office address, "Salary Slip", slip number, period name and dates, status of slip (Final or Draft preview).

Employee block: employee code, full name, designation, department, site, joining date, employment type. CNIC is masked by default (for example `xxxxx-xxxxxxx-1`), full value only if the slip setting and user permission allow it. Bank account shows last 4 digits only.

Earnings table: basic salary, each earning component, each manual earning adjustment. Total earnings.

Deductions table: each deduction component, each manual deduction adjustment. Total deductions.

Advances table: advance number, original advance date, amount allocated this period. Total advance allocation.

Summary: gross earnings, total deductions, total advance allocation, net payable, amount paid, outstanding salary, payment status, net payable in words (PKR).

Payment history: date, method, reference (masked as needed), amount, status. Voided payments are not shown on the final slip; only posted payments.

Footer: computer-generated note, generation timestamp in Asia/Karachi, page number. No signature required unless client asks.

### Access and formats

- PDF download and print from the period worksheet and employee payroll history.
- Bulk download of all payslips for a finalized period as a ZIP of PDFs, permission-checked.
- Employee self-service access is out of MVP (OD-19).
- Language English first (OD-19).

## Screens

| Screen | Contents and actions |
| --- | --- |
| Worksheet > employee row > Payments | List of payments, outstanding salary, Add payment button, Void payment. |
| Record payment dialog | Amount (default outstanding), date, method, cash/bank account with balance, reference, proof upload, notes. Cannot submit over outstanding. |
| Void payment dialog | Payment summary, reason required. |
| `/payroll/payments` | Payment register with filters: date range, period, employee, method, cash account, status. Export Excel/PDF. Permission-gated. |
| `/payroll/payslips` | Finalized periods list; per period actions: view slips, bulk ZIP. |
| Payslip preview | PDF/HTML preview with Print and Download. Regenerate action when payment status changed. |

## Tracer bullet

1. Period `2026-12` is finalized with EMP-0001 net payable Rs. 32,000.
2. Record payment 1: Rs. 20,000, 2026-12-31, cash, Main Cash, reference empty, proof attached. Cash ledger shows Rs. 20,000 out. Item is `partially_paid` with Rs. 20,000 paid.
3. Record payment 2: Rs. 12,000, 2026-12-31, bank transfer, Bank Account, reference `TXN-123`, proof attached. Cash ledger shows another Rs. 12,000 out. Item is `paid`.
4. Close period succeeds. Close is attempted before payment 2 in a second test and is blocked with unpaid amount.
5. Generate payslip. Figures: earns Rs. 40,000, deductions as configured, advances Rs. 8,000, net Rs. 32,000, paid Rs. 32,000, outstanding Rs. 0. Two posted payments listed.
6. Void payment 2 in an open finalized test period. Reversal cash-in Rs. 12,000 appears; item returns to `partially_paid`; payslip regeneration creates version 2 showing Rs. 12,000 outstanding; version 1 is superseded.
7. Try recording Rs. 15,000 more after payment 1 only (outstanding Rs. 12,000). Rejected.
8. Download bulk payslips ZIP for the period. Only permitted role succeeds.

## Tests

- Unit: outstanding and payment status calculation, overpayment guard, net in words, CNIC masking.
- Integration: payment posts one ledger entry; partial payments; full payment; payment void creates reversal and updates status; close blocked when unpaid; duplicate payment with same idempotency key returns same record; payslip versioning and supersede.
- Concurrency: two payments for the same item at the same time; sum never exceeds net payable.
- Ledger reconciliation: sum of posted salary payments equals sum of ledger salary-payment outflows for the period/account, minus reversals.
- Authorization: payroll payment permission, bank-detail access on disbursement sheet, payslip access and storage signed URL denial for unauthorized users.
- Export: payslip PDF text and totals match salary item lines; bulk ZIP count equals paid/finalized items; disbursement sheet filters match.

## Done when

- Salary payments, partial payments, voids and ledger links work with correct totals.
- Payslip PDF matches finalized data, shows payment status and keeps version history.
- Payment register, disbursement sheet and bulk payslip exports work with permissions.
