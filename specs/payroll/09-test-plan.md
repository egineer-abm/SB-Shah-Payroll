# Payroll 09 - Test Plan and Tracer Bullet Scenario

Parent: Spec 03. Related: Payroll 01 to 08, Spec 05 testing strategy.

Implementation status (2026-12-26): Partial verification. Automated helper unit tests exist and pass; SQL migrations parse; the setup and sign-in screens were checked in Chrome. Live database, RLS, concurrency and e2e tests have not run yet because no Supabase credentials exist in the folder. See "Verification status" at the end of this file.

## Goal

Prove payroll works end to end with seeded data and confirm the acceptance criteria PA-01 to PA-12. Tests are written per Agent.md: unit tests for all money math, integration tests for functions and RLS, Playwright e2e for the main workflow, and a browser check with `agent-browser`.

## Seed data for the tracer bullet

| Item | Value |
| --- | --- |
| Company | SB Shah, Sujawal Head Office, PKR, Asia/Karachi |
| Cash accounts | `Main Cash` (cash), `Bank Account` (bank) |
| Salary components | House Rent (earning, fixed, Rs. 5,000); Conveyance (earning, fixed, Rs. 2,000); Income Tax (deduction, fixed, statutory flag); EOBI (deduction, fixed, statutory flag) |
| Employee | EMP-0001, active, joined 2026-01-01, designation Mason, department Operations, site Sujawal Office |
| Salary revision 1 | Basic Rs. 40,000; House Rent Rs. 5,000; Conveyance Rs. 2,000; Income Tax Rs. 0; EOBI Rs. 0; effective 2026-12-01 |
| Salary revision 2 | Basic Rs. 45,000; same components; effective 2027-01-01 |
| Advance A | Rs. 5,000, 2026-12-05, Main Cash |
| Advance B | Rs. 3,000, 2026-12-10, Main Cash |

Tax and EOBI amounts are zero in seed data because rates are OD-13. This keeps the arithmetic clear.

## Scenario steps and expected results

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Create employee and salary revision 1 | Employee active; salary timeline shows gross Rs. 47,000 and net before advances Rs. 47,000 |
| 2 | Record advance A and B | Cash ledger outflows Rs. 5,000 and Rs. 3,000 on Main Cash; outstanding A Rs. 5,000, B Rs. 3,000 |
| 3 | Create period `2026-12` (2026-12-01 to 2026-12-31) and calculate | One active item for EMP-0001: basic Rs. 40,000, earnings Rs. 47,000, deductions Rs. 0, net before advances Rs. 47,000 |
| 4 | Allocate A Rs. 5,000 and B Rs. 3,000 in worksheet | Advance allocation total Rs. 8,000; net payable Rs. 39,000; both advances `closed` |
| 5 | Recalculate | Same values. One item, one line per component, two active allocations. No duplicates |
| 6 | Try allocating A again | Rejected: no outstanding |
| 7 | Add manual deduction "Others" Rs. 500 with reason; remove it | Net changes to Rs. 38,500 then back to Rs. 39,000; both actions audited |
| 8 | Confirm and finalize | Status goes from `calculated` to `finalized` in one confirmation step; no approval step; negative net blocks finalize |
| 8b | Delete payroll period | Delete period with reason removes items, lines, allocations, slips, payments and linked cash entries; advances become outstanding again; audit `payroll.deleted` |
| 9 | Finalize period | Status `finalized`; allocations locked; liability total Rs. 39,000; second finalize with same key returns same result; new key conflicts |
| 10 | Add salary revision 2 effective 2027-01-01 | December item, worksheet and totals remain Rs. 39,000 |
| 11 | Generate payslip for EMP-0001 | PDF shows basic Rs. 40,000, House Rent Rs. 5,000, Conveyance Rs. 2,000, deductions Rs. 0, advances Rs. 8,000, net Rs. 39,000, paid Rs. 0, outstanding Rs. 39,000 |
| 12 | Record payment Rs. 20,000 cash on 2026-12-31 | Cash ledger out Rs. 20,000; item `partially_paid`; paid Rs. 20,000; outstanding Rs. 19,000 |
| 13 | Record payment Rs. 19,000 bank transfer on 2026-12-31, reference `TXN-123` | Cash ledger out Rs. 19,000 from Bank Account; item `paid`; period can close |
| 14 | Void bank payment in a parallel test period? Try void in closed period | Void in `finalized` works: cash-in reversal Rs. 19,000, item `partially_paid`, close blocked. Void in `closed` is rejected |
| 15 | Re-post Rs. 19,000 bank transfer and close | Item `paid`; period `closed`; further changes rejected |
| 16 | Generate payslip after payment | Version created; figures show paid Rs. 39,000, outstanding Rs. 0; prior active version superseded if regenerated |
| 17 | Compute 2027-01 period | EMP-0001 basic Rs. 45,000 (gross Rs. 52,000); December unchanged |
| 18 | Record advance C Rs. 4,000 in January; direct repayment Rs. 1,000 | Cash out Rs. 4,000 then cash in Rs. 1,000; outstanding C Rs. 3,000 |
| 19 | Allocate C Rs. 1,000 in January draft; try Rs. 3,000 | Rs. 1,000 accepted (outstanding becomes Rs. 2,000); Rs. 3,000 rejected |
| 20 | Report checks | Payroll register totals Rs. 39,000; salary payments register Rs. 20,000 + Rs. 19,000; cash reconciliation difference Rs. 0; advance ledger closing matches outstanding report |
| 21 | Role checks | Manager and Viewer denied salary, CNIC, documents and payslips; Accounts denied salary edit; HR denied finalize and payment; CEO cannot directly update finalized item |
| 22 | Audit checks | Every step above has an audit row with actor, time and reason where required; no audit row can be updated or deleted |

Note: step 14 is run in two separate periods so the closed-period lock and the finalized-period void rule are both tested.

## Test layers

### Unit tests

- Salary component resolution: fixed and percentage of basic, rounding half up, zero and maximum values.
- Salary for period: revision effective on period end, boundary inside period flags, missing salary exclusion.
- Payroll totals: earnings, deductions, advance allocation, net payable, negative net flag, rounding.
- Advance outstanding and status transitions; allocation split across months; ledger opening/closing math.
- Payment status and outstanding; net payable in words; CNIC masking.
- Eligibility: active with dates; joining after period end; leaving before period start; on leave/suspended excluded; archived excluded.
- Status transition tables for period, item, advance, payment and slip.

### Integration and database tests

- Salary revision overlap rejected by database; edit of a revision used by a finalized item blocked.
- Advance create with cash-out in one transaction; failure in ledger insert rolls back advance; idempotent retry returns same record.
- Allocation lock and over-allocation rejection; reverse allocation only in allowed states; reopen releases allocations once.
- Recalculation idempotency with manual lines and allocations preserved.
- Submit/approve/reject/finalize/reopen/close state machine, including invalid transitions.
- Finalize double call with same and different idempotency keys.
- Payment posts one cash-out; partial payments; void posts one reversal; overpayment blocked; close requires full payment.
- Payslip versioning and supersede; finalized slip snapshot does not change after salary component edits.
- Reconciliation queries: payroll register vs items, payments vs ledger, advance ledger vs outstanding.

### Concurrency tests

- Two allocations on the same advance at once: total never exceeds principal; one returns a clean error.
- Two payments on the same salary item at once: total never exceeds net payable.
- Two finalize calls at once: exactly one transition and one liability event.
- Calculate and allocate in parallel: no duplicate items or lines.

### RLS and permission tests

Test SELECT, INSERT, UPDATE, DELETE for every payroll table for each role in Payroll 07: CEO, Super Admin, HR Officer, Accounts Officer, Manager, Viewer, plus an anonymous user. Include:

- Accounts can read salary items only for `finalized` and `closed` periods.
- As built (migration 0005), Super Admin has every permission. Test instead that HR cannot approve/finalize/pay, Accounts reads only finalized salary items, and a user with no role reads nothing.
- Manager and Viewer denied payroll tables, sensitive data, payslips and Storage signed URLs.
- Direct SQL/REST update to finalized items, audit logs, payments, allocations after finalization fails.
- Export and report endpoints enforce permission server-side.
- Storage buckets are private; signed URLs expire.

### E2E tests (Playwright)

- Employee create, salary revision add, overlap error, salary timeline.
- Advance create, proof upload, cash ledger entry visible in cash module, allocation in payroll worksheet.
- Payroll period flow: create, calculate, adjust, allocate, recalculate, submit, approve, finalize, payslip preview/download.
- Payment record, partial payment, void, re-post, close.
- Reports preview and export; totals match screen.
- Forbidden role sees no payroll menu, and direct URL access returns denied page.
- Audit tab shows events with before/after summary.

### Export and report tests

- Excel values equal report screen and database sums; filter title and timestamp present.
- PDF payslip totals equal salary item lines; bulk ZIP count equals items in period.
- Payment sheet filters by method/account and includes bank fields only for permitted roles.
- Re-running reports after a later salary change leaves prior finalized period report values unchanged.

### Regression and bug-fix tests

- Any bug fix includes at least a unit test. Verify the test fails before the fix with a temporary revert, then passes after.
- Keep the tracer bullet e2e test in the suite for every payroll change.

## Acceptance criteria mapping

| Criterion | Covered by |
| --- | --- |
| PA-01 Salary history isolation | Steps 10, 17; unit and regression tests |
| PA-02 Advance cash ledger link | Steps 2, 18; advance integration tests |
| PA-03 Advance outstanding | Steps 2, 4, 18, 19; unit and report tests |
| PA-04 No double allocation / over-allocation | Steps 5, 6, 19; concurrency and constraint tests |
| PA-05 Net payable formula | Steps 3, 4, 7; unit tests |
| PA-06 Unique period/item, safe recalc | Steps 5, 6; integration and concurrency tests |
| PA-07 Role control and lock | Steps 8, 9, 15, 21; state machine and RLS tests |
| PA-08 Payment rules and ledger link | Steps 12, 13, 14, 15; payment tests |
| PA-09 Payslip accuracy | Steps 11, 16; export tests |
| PA-10 Report reconciliation | Step 20; report and export tests |
| PA-11 RLS restrictions | Step 21; RLS suite |
| PA-12 Audit completeness | Step 22; audit tests for every event |

## Definition of done for acceptance

- All unit, integration, concurrency, RLS, export and e2e tests pass in CI or local run documented in `PROGRESS.md`.
- Tracer bullet scenario passes on seeded data; exact numbers match this file.
- Browser check with `agent-browser` confirms the main screens (employee, worksheet, payment dialog, payslip, reports) render and work.
- No known high-severity defects; open decisions and defaults are documented in Spec 03 and recorded in the plan.

## Verification status (2026-12-26)

**Passed locally:**

- `npm test` (Node test runner): 17 pass, 0 fail.
  - `tests/format.test.mjs`: PKR money formatting, date formatting, amount-to-words helpers (as covered by the file).
  - `tests/validation.test.mjs`: employee validation, salary preview (including Rs. 40,000 basic - Rs. 8,000 deductions = Rs. 32,000 net), outstanding advance, max allocatable cap with salary allocations and active direct repayments, payment status, net payable.
- `python scripts/check-sql.py`: all five migrations parse with pglast (syntax only; no execution).
- `node --check` on all `js/**/*.js`: pass.
- `node server.mjs`: HTTP 200 at `http://127.0.0.1:8080`.
- Chrome via agent-browser: blank config shows Secure setup screen; temporary dummy config shows Sign in and Create account screens with working toggle; 18 JS modules import without errors; temporary config removed and `js/config.js` restored to blank placeholders.
- Hallmark sloplint on `index.html`, `css/app.css`, `css/tokens.css`, `css/base.css`: 0 FAIL, 2 WARN (primary-button recipe, repeated panel recipe), 76 REFLEX (dense off-4px-scale app padding).
- Helper logic covered without a browser: `resolveComponentLine`/salary preview math, `outstandingAdvance`, `maxAllocatable`, `paymentStatus`, `calcNetPayable` in `js/lib/validation.js`.

**Not yet run (blockers):**

- No Supabase project URL/anon key, so migrations have not been applied and no authenticated screen has been rendered live.
- RLS matrix tests for each role/table and sensitive tables.
- Function tests for advance, allocation, repayment, calculation, finalize, reopen, close, payment void, slip versioning.
- Concurrency and idempotency tests (double finalize, double payment, double allocation, duplicate request key).
- Tracer bullet steps 1-22 on seeded data and PA-01 to PA-12 acceptance.
- Playwright e2e (Node test runner is used; Playwright is not installed in this build).

**Next verification step:** after creating the Supabase project and running `supabase/migrations/0001` to `0005`, set `js/config.js`, follow this test plan with the seeded values, and add integration tests for any defect found. Until those checks pass, treat the app as code-complete but not live-verified.
