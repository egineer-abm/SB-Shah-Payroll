# Payroll 02 - Salary Structure and Salary History

Parent: Spec 03. Related: Payroll 01 (employee), Payroll 04 (payroll calculation).

Implementation status (2026-12-26): Implemented. Components are managed in Settings (earning/deduction, `fixed` or `percentage_of_basic`, statutory flag, active toggle, display order). `set_salary_revision` validates effective dates and overlap (GiST exclusion constraint on `salary_history`), resolves component amounts into `salary_structure_lines` snapshots, stores the revision reason and writes audit. The revision effective on the period end date is used; a revision starting inside the period adds a review flag for manual adjustment. No automatic proration, overtime or statutory rates. Codes use fixed prefixes (`EMP-`, `ADV-`, `PAY-`, `SLIP-`); numbering, approval toggle and period settings are not configurable in this MVP.

## Goal

Define what an employee earns and which deductions apply, with effective dates. A salary change for a future date must never rewrite an earlier month.

## Salary components

Configurable definitions used to build a salary revision.

| Field | Notes |
| --- | --- |
| Code | Unique, uppercase, e.g. `HOUSE_RENT`, `CONVEYANCE`, `SITE_ALLOWANCE`, `INCOME_TAX`. Immutable. |
| Name | Printed on salary slips and reports. |
| Type | `earning` or `deduction`. |
| Calculation method | `fixed` (PKR amount) or `percentage_of_basic` (percent with 2 decimals). |
| Default amount / percentage | Suggested value in the UI. Changing it does not change existing salary revisions. |
| Statutory flag | Marks a deduction as statutory (OD-13). No rate is hard-coded. |
| Active | Inactive components cannot be added to new revisions but stay on old revisions. |
| Display order | Payslip and worksheet order. |
| Notes | Optional guidance text. |

Rules:

- Basic salary is a required column on every salary revision. It is not a component row.
- Components are deactivated, never deleted, when used in any salary revision.
- Seed examples only: House Rent, Conveyance, Fuel, Mobile, Site Allowance, Other Allowance (earnings); Income Tax, EOBI, Other Deduction (deductions, statutory flag where relevant). Values are left empty or zero until client confirms.
- Statutory deduction amounts follow OD-13. The system stores the amount or percentage chosen by HR. It does not calculate tax or EOBI on its own.
- Component names and resolved amounts are copied to salary item lines when payroll is calculated, so later edits to a component do not change history.

## Salary revision (salary history)

Each revision is one row in `salary_history` with its lines in `salary_structure_lines`.

Fields: employee, `effective_from` (required), `effective_to` (optional, exclusive), `basic_salary` (required, > 0), component lines (component, amount or percentage), revision reason, optional attachment (approval letter or letter copy), created by, approved by (when approval is enabled).

Rules:

- Revisions do not overlap for one employee. Range is `[effective_from, effective_to)`. The database enforces this with an exclusion constraint.
- `effective_to` must be after `effective_from`. An open revision has no end date. Only the latest open revision is normally needed.
- Adding a new revision with an earlier effective date must close or split the existing revision. The UI proposes the end date (new `effective_from - 1 day`). The database rejects overlaps.
- Editing a revision that is already used by a finalized salary item is blocked. Create a new revision instead.
- Editing a future revision is allowed with audit.
- When approval is enabled for salary setup (OD-02/OD-11), a submitted revision takes effect only after approval. Pending revisions do not apply to payroll.
- Resolved component amounts are stored in `salary_structure_lines` as `amount` at save time, plus the `percentage_rate` when relevant. Percentage is applied to basic salary and rounded half up to 2 decimals.
- Deleting a revision is allowed only if no salary item references it and it is not yet effective for any finalized period. Otherwise use a correcting revision.

## Salary for a payroll period

- Payroll uses the revision effective on the **period end date**.
- If a revision starts or ends inside the period, the item gets a review flag `salary_changed_in_period`. HR must handle it with a manual adjustment line per OD-14. The system does not guess proration.
- If no revision is effective on the period end date, the employee is excluded from calculation and listed in a "missing salary" warning on the worksheet.
- A salary revision effective on or before a planned future date is visible in the employee's timeline and does not touch earlier periods.

## Salary calculation

For a revision:

- Earning lines: fixed amount, or basic salary x percentage / 100, rounded half up to 2 decimals.
- Deduction lines: same rule.
- Gross earnings = basic salary + sum of earning component amounts.
- Total deductions = sum of deduction component amounts.
- Estimated net before adjustments = gross earnings - total deductions.
- Advance allocations and manual adjustments are added only in the payroll run (Payroll 04).

## Screens

| Screen | Contents and actions |
| --- | --- |
| Employee > Salary history tab | Timeline of revisions: effective from, effective to, basic salary, gross, deductions, net before advances, reason, status (pending/approved/active/ended). Actions: Add revision, Edit, Add approval attachment. |
| Add/Edit revision | Effective from, basic salary, component rows with amount or percent, calculated preview of earnings and deductions, reason, attachment. Overlap warning. |
| `/settings/payroll/components` | Component list and create/edit/deactivate form. Permission `payroll.settings`. |
| `/settings/payroll` | Numbering (`EMP-`, `ADV-`, `PAY-`, `SLIP-`), approval toggles, proration setting (placeholder until OD-14), rounding, payroll currency PKR, timezone display. Every field is shown in the UI and saved by the backend. |

Frontend/backend sync: every payroll settings key added to the backend must appear in `/settings/payroll` and be handled by its form.

## Tracer bullet

1. Create components: House Rent (earning, fixed), Income Tax (deduction, fixed, statutory flag).
2. For EMP-0001, add revision: basic Rs. 40,000, House Rent Rs. 5,000, Income Tax Rs. 1,000, effective from 2026-12-01. Preview shows gross Rs. 45,000 and net before advances Rs. 44,000.
3. Add revision basic Rs. 45,000, effective from 2027-01-01. The UI closes the old one at 2026-12-31.
4. Try adding an overlapping revision from 2026-12-15. The server rejects it.
5. Calculate December 2026 payroll: basic is Rs. 40,000. Calculate January 2027: basic is Rs. 45,000. December values stay the same.
6. Add a revision effective 2026-12-15 while December is still draft. The December worksheet shows the `salary_changed_in_period` flag and requires manual adjustment instead of automatic proration.

## Tests

- Unit: component amount calculation (fixed and percentage), rounding, gross and deduction totals, effective-date selection, overlap detection.
- Integration: overlapping revision rejected by database; edit of used revision blocked; effective date changes with reason and audit; pending approval revision not used in payroll.
- Regression: salary change effective in a later month leaves a finalized earlier salary item and payslip unchanged (AC-06 / PA-01).
- RLS: only roles with `payroll.salary.manage` can write; only roles with `payroll.salary.view` can read salary tables.
- E2E: add revision, preview, overlap error, salary timeline.

## Done when

- Components and effective-dated salary revisions work end to end.
- Payroll uses the revision effective on period end, and review flags cover mid-period changes.
- Prior finalized months are unchanged after any later salary change.
