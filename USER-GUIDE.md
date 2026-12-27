# SB Shah Payroll — User Guide

This guide is for the people who use the payroll app every day. You do not need to know how to code to use it. Each step tells you where to click and what the screen will show.

---

## 1. What this app does

SB Shah Payroll keeps all employee salary work in one place:

- Employee records (personal details, CNIC, bank details).
- Salary history (basic salary and allowances/deductions with effective dates).
- Employee advances (money given to an employee before payday).
- Monthly payroll runs (calculate, check, approve, finalize).
- Salary payments (cash, cheque, bank transfer, full or part payment).
- Salary slips (print or save as PDF).
- Reports (registers, summaries, cash statement, audit log).

All money is in **PKR**. Dates and times use **Asia/Karachi** time.

---

## 2. Words you will see

| Word | Simple meaning |
| --- | --- |
| **Employee** | A person on the salary roll. |
| **Salary revision** | A new basic salary with its allowances and deductions, starting from a date. Old months are not changed. |
| **Advance** | Money paid to an employee before salary. It is paid back later. |
| **Allocation** | The part of an advance taken out of one monthly salary. |
| **Direct repayment** | Cash the employee pays back, outside payroll. |
| **Payroll period** | One month of payroll (for example, December 2026). |
| **Draft** | A new payroll period with no calculation yet. |
| **Calculated** | Payroll items are ready for review. You can still edit. |
| **Submitted** | Waiting for approval. It is read-only now. |
| **Approved** | Approval is done. Ready to finalize. |
| **Finalized** | Figures are locked. You can now record payments and make payslips. |
| **Closed** | All salaries are paid. The period is fully locked. |
| **Net payable** | Take-home salary for the month. |
| **Outstanding** | The part of an advance or salary that is still unpaid. |
| **Flag** | A warning on a payroll item, asking you to check it. |
| **Void** | Cancel a payment or advance. The record stays in history, with a reversing entry. |

### The payroll status flow

```
Draft  →  Calculated  →  Submitted  →  Approved  →  Finalized  →  Closed
             ↑              |                          |
             |              └── Rejected ──────────────┘
             └──────────────── Reopen ─────────────────┘
```

- **Reject** sends a submitted period back to Calculated.
- **Reopen** sends a finalized period back to Calculated. It works only when no salary payment is posted for that period.

---

## 3. Signing in

1. Open the app address given by your office (for this computer: `http://127.0.0.1:8080`).
2. Enter your work **email** and **password**.
3. Click **Sign in**.

To sign out, click **Sign out** at the top right.

> Use your own account. Do not share your password. The app records your email in the audit log for every action.

### If you do not have an account yet

1. On the sign-in screen, click **Create an account**.
2. Enter your full name, email and a password of at least 8 characters.
3. Click **Create account**.
4. If the app says to check your email, open the email and confirm the account. Then sign in.
5. Your new account has **no permissions** at first. Ask the Admin to give you a role. Reload the page after the Admin saves your role.

### If you forget your password

There is no "Forgot password" button in the app yet. Ask the Admin to reset your password from the Supabase dashboard (Authentication > Users). Then sign in with the new password.

---

## 4. One-time setup (owner or Admin only)

The owner does this once. If your app is already set up, skip to section 5.

### First administrator

1. Create the first account with **Create an account** (see section 3).
2. Sign in. The screen says **Finish first-time setup**.
3. Click **Claim first administrator setup**. Your account becomes **Super Admin**.
4. This button works only once. After this, it is locked for everyone.

### Make the Admin able to use all modules

The Super Admin role gets every permission from the database update `0005_full_access_and_fixes.sql`. If you have not run it yet, run it in Supabase SQL Editor and reload the app. After that, the Admin account can open Dashboard, Employees, Advances, Payroll runs, Payments, Payslips, Reports, Audit log and Settings.

### Add other users

1. Ask each person to create an account on the sign-in screen first.
2. As Admin, open **Settings > Users and roles**. Each account appears in the list.
3. Click **Edit roles** on the account.
4. Tick the roles for that person and click **Save roles**.
5. That person must reload the page to see the new menus.

The last Super Admin role cannot be removed. Keep at least one Super Admin account safe.

### Technical setup (done by the owner or IT)

The app needs a Supabase project with the five SQL files in `supabase/migrations/` run in order (`0001`, `0002`, `0003`, `0004`, then `0005`). Then put the project URL and anon key in `js/config.js`. Start the app with `npm start` in the project folder. New computers need the same steps as in `README.md`.

---

## 5. Roles: who can do what

One person can hold more than one role. Permission checks run in the database, not only on screen.

| Task | Super Admin | CEO | HR Officer | Accounts Officer | Manager | Viewer |
| --- | --- | --- | --- | --- | --- | --- |
| View dashboard and reports | Yes | Yes | Yes | Yes | Yes | Yes |
| View employees | Yes | Yes | Yes | Yes | Yes | Yes |
| Register or edit employees | Yes | No | Yes | No | No | No |
| View CNIC and date of birth | Yes | Yes | Yes | No | No | No |
| View bank details | Yes | Yes | Yes | Yes | No | No |
| Add salary revisions | Yes | No | Yes | No | No | No |
| View salary revisions | Yes | Yes | Yes | Finalized items only | Yes | No |
| Record and void advances | Yes | No | Yes | No | No | No |
| Create and calculate payroll | Yes | No | Yes | No | No | No |
| Approve or reject payroll | Yes | Yes | No | No | No | No |
| Finalize payroll | Yes | No | No | Yes | No | No |
| Record salary payments | Yes | No | No | Yes | No | No |
| Close payroll period | Yes | Yes | No | Yes | No | No |
| Reopen payroll period | Yes | Yes | No | No | No | No |
| Print and make payslips | Yes | Yes | Yes | Yes | Yes | Yes |
| Export reports (CSV) | Yes | Yes | Yes | Yes | Yes | No |
| View audit log | Yes | Yes | No | No | No | No |
| Manage settings | Yes | No | No | No | No | No |
| Manage users and roles | Yes | No | No | No | No | No |

**Common ways to run the office**

- **Small office, one Admin:** one person uses the Super Admin account for everything.
- **With duties separated:** HR registers employees, sets salary, records advances and prepares payroll. The CEO approves. Accounts finalizes, pays and closes. The Admin handles users, settings, audit and reopen.

---

## 6. The screen layout

- **Left sidebar:** the pages you are allowed to see, grouped as Overview, People, Payroll, Records and System.
- **Top bar:** your name and role, a **Sign out** button, a theme button (sun or moon), and (on small screens) a menu button to open the sidebar.
- **Main area:** the current page. Lists have filters, tables and action buttons.
- **Notifications:** small messages appear at the bottom when a save succeeds or fails.

Click the **sun or moon** button to switch between the light theme and the dark theme. The button is in the top bar after sign-in, and at the top right of the sign-in screen. The app starts with the theme of your device. Your choice is saved in this browser.

If a menu item is missing, your role does not have that permission. Ask the Admin to add the role.

---

## 7. First: register employees and set salary (HR or Admin)

Payroll needs at least one employee with a salary revision.

### 7.1 Register an employee

1. Open **Employees**.
2. Click **Register employee**.
3. Fill the sections:
   - **Personal details:** full name, phone, father/guardian name, email, address, emergency contact, CNIC and date of birth.
   - **Employment:** employee code (leave blank to get the next code, for example `EMP-0001`), designation, department, site or project, employment type, joining date, probation end date, payment preference, starting status, notes.
   - **Bank details:** bank name, account title, account number or IBAN.
4. Click **Register employee**.

Rules to know:

- **Full name**, **phone**, **designation**, **department** and **joining date** are required.
- Phone must have at least 7 digits.
- CNIC must use the format `00000-0000000-0`. The form adds dashes as you type.
- A CNIC must belong to one employee only.
- Bank details and CNIC are visible only to roles that may see them.
- A new employee starts as **Active**, **On leave** or **Suspended**.
- The app opens the employee profile on the **Salary history** tab after saving.

### 7.2 Add the first salary revision

1. On the employee profile, open the **Salary history** tab.
2. Click **Add salary revision**.
3. Set **Effective from**. Use today or an earlier date for the current month. Future dates delay the salary start.
4. Enter **Basic salary**.
5. Check each salary component. The app shows the computed amount for each line.
6. Add a reason if you want (for example, "Joining salary").
7. Click **Save revision**.

Rules to know:

- A revision starts the day you choose and ends just before the next revision. Old months never change.
- You cannot add two revisions that start on the same date.
- Salary components are set up in **Settings > Salary components**. Fixed amounts or a percentage of basic both work. Statutory items (tax, EOBI) are plain deduction components; the app never guesses a rate for you.
- Payroll uses the revision that is effective on the **last day of the payroll period**.

### 7.3 Edit an employee or change status

- **Edit profile:** open the employee and click **Edit profile**. The employee code cannot be changed.
- **Change status:** open the employee and click **Change status**. Pick the new status and type a reason. For **Resigned** or **Terminated** you must enter a leaving date.
- Only **Active** employees with a salary revision are included in payroll.
- **On leave** and **Suspended** employees can still take advances, but they are not paid in a payroll run until they are active again.
- Old payroll and salary history stay in the profile for every status.

### 7.4 Employee tabs

- **Profile:** personal, employment, CNIC and bank details.
- **Salary history:** current salary cards, the revision timeline, and each component line.
- **Advances:** all advances for this employee with amount applied and outstanding.
- **Payroll history:** every payroll item, payment status and payslip link.

---

## 8. Employee advances (HR or Admin)

An advance is money given to an employee before payday.

### 8.1 Record an advance

1. Open **Advances**.
2. Click **Record advance** (or use **Record advance** on an employee profile).
3. Choose the employee. Only **Active**, **On leave** and **Suspended** employees appear.
4. Enter the advance date. Future dates are not allowed.
5. Enter the amount.
6. Choose the **Cash or bank account** (for example, Main Cash or Bank Account).
7. Choose the payment method. For cheque or bank transfer, enter the reference number.
8. Add notes if needed.
9. Click **Record advance**.

The app posts one cash-out entry to the selected account. The advance number looks like `ADV-202612-0001`.

### 8.2 Pay back an advance

There are two ways:

- **From salary:** allocate it inside the payroll worksheet (see section 10.5).
- **Direct repayment:** open the advance, click **Record direct repayment**, enter amount, date, account, method and reference. This posts a cash-in entry.

The **Outstanding** amount is always: principal minus all active allocations and repayments.

### 8.3 Void an advance

Open the advance and click **Void advance**. Enter a reason. You can void an advance only when it has no active allocation or repayment. The app posts a reversing cash-in entry and keeps the advance as voided.

### 8.4 Release an allocation

If an allocation was made by mistake while the period is still in **Calculated**, open the payroll worksheet, expand the employee, and click **Release** next to the advance. Enter a reason. The amount becomes outstanding again.

---

## 9. Payroll runs: the monthly cycle

The normal order is:

1. HR creates the period and calculates.
2. HR checks items, adds adjustments, allocates advances and submits.
3. CEO (or Admin) approves or rejects.
4. Accounts (or Admin) finalizes.
5. Accounts records salary payments.
6. Accounts or HR prints payslips.
7. Accounts closes the period when all salaries are paid.

### 9.1 Create a payroll period

1. Open **Payroll runs**.
2. Click **Create payroll period**.
3. Choose the **Month**. The app shows the start and end dates.
4. Add notes if needed.
5. Click **Create period**.

Rules:

- One period per month. The code looks like `2026-12`.
- A period cannot overlap another period.
- A new period is in **Draft**.

### 9.2 Calculate payroll

1. Open the period.
2. Click **Calculate payroll** (later it becomes **Recalculate payroll**).

The app builds one salary item for each **Active** employee who:

- joined on or before the period end date, and
- did not leave before the period start date, and
- has a salary revision effective on the period end date.

For each item it uses:

- Basic salary + earning components + manual earning adjustments
- Minus deduction components + manual deduction adjustments
- Minus active advance allocations
- Result = **Net payable**

After calculation the period status becomes **Calculated**.

You can recalculate while the period is Draft or Calculated. Recalculation does not duplicate items or lines. Manual adjustments stay. Advance allocations stay.

### 9.3 Excluded employees and review flags

- **Excluded from calculation** appears in a yellow note above the table. The usual reason is **Missing salary**: the employee has no salary revision for this month. Add the salary revision and recalculate.
- **Flags** appear on item rows:
  - **Mid-month join**, **Mid-month leave**: the employee joined or left during the month. The app does not guess a part-month salary. Add a manual adjustment if a part salary is due.
  - **Salary changed in period**: a salary revision started or ended inside the month. Check the amount and adjust if needed.
  - **Review adjustments**: a manual adjustment exists and the basic salary changed. Check it.
  - **Negative net**: deductions are larger than earnings. Fix the lines before you submit.
  - **Missing salary**: listed in the excluded note.

### 9.4 Add or remove manual adjustments

Manual adjustments cover overtime, bonus, arrears, unpaid leave, penalties and other one-off amounts.

1. Expand the employee row with **Details**.
2. In **Add manual adjustment**, enter a description.
3. Choose **Earning** or **Deduction**.
4. Choose a category.
5. Enter an amount greater than zero.
6. Enter a reason. The reason is required.
7. Click **Add adjustment**.

To remove a manual adjustment while the period is still **Calculated**, click **Remove**, enter a reason, and confirm.

Manual adjustments are kept when you recalculate. They are approved as part of the whole payroll.

### 9.5 Allocate an advance to salary

You can allocate advances only while the period is **Calculated**.

1. Expand the employee row with **Details**.
2. Find **Advance allocation**. Each open advance shows its principal, outstanding amount and maximum you can allocate.
3. Type the amount to deduct from this salary.
4. Click **Save**.
5. To undo, click **Release** and enter a reason.

Rules:

- The total of all active allocations and repayments for an advance cannot be more than the advance amount.
- An advance can be allocated only to the salary item of the same employee.
- Allocations lock when the period is finalized.
- The number left in the box is the maximum. You can allocate less than the maximum or nothing.

### 9.6 Submit for approval

1. Check the totals, excluded employees and flags.
2. Click **Submit for approval**.
3. Tick **I reviewed the totals, excluded employees and review flags.**
4. Click **Submit for approval**.

Now the status is **Submitted** and the worksheet is read-only.

### 9.7 Approve or reject

The CEO, Admin or anyone with the approve permission does this.

- **Approve:** click **Approve payroll** and confirm. Status becomes **Approved**.
- **Reject:** click **Reject**, enter a reason, and confirm. Status returns to **Calculated** so HR can fix the payroll and submit it again.

Approval is blocked if any active item has a negative net payable. The app also blocks submit when there are no active salary items.

### 9.8 Finalize

Accounts, CEO or Admin does this on an **Approved** period.

1. Click **Finalize payroll**.
2. Check the employee count and total net payable.
3. Click **Finalize payroll** again to confirm.

After finalization:

- Figures, lines and advance allocations are locked.
- Payment recording and payslips become available.
- The status becomes **Finalized**.

A second finalize on the same period is rejected.

### 9.9 Close the period

You can close a period only after all active salary items are fully paid.

1. Click **Close period**.
2. Confirm.

The status becomes **Closed**. No more payments, voids, allocations or payroll changes are allowed. You can still open and print payslips.

### 9.10 Reopen a period

The CEO, Admin or anyone with the reopen permission can do this.

1. Open the finalized period.
2. Click **Reopen period**.
3. Enter the reason and confirm.

Rules:

- Reopen works only while the period is **Finalized** and no posted salary payment exists. To reopen after a payment, void the payment first.
- Reopen reverses active salary advance allocations. Those amounts become outstanding again.
- Reopen marks active payslips as superseded. The next payslip opening creates a new version.
- The status returns to **Calculated**. Recalculate, check, submit, approve and finalize again.
- Every reopen is counted and saved in the audit log.

---

## 10. Salary payments (Accounts or Admin)

Payments are recorded only for a **Finalized** period.

### 10.1 Record a payment

There are two places to do this:

- On the payroll worksheet: expand the employee row and click **Record payment**.
- Open **Payments** to see all payments, but recording is done from the worksheet.

Steps:

1. Enter the **Amount**. A part payment is allowed. The amount cannot be more than the outstanding salary.
2. Set the **Payment date**.
3. Choose the **Payment method**: cash, cheque or bank transfer.
4. Choose the **Cash or bank account**.
5. For cheque or bank transfer, enter the **Reference number**. It is required.
6. Add notes if needed.
7. Click **Record payment**.

The app posts one cash-out entry to the selected account. Payment numbers look like `PAY-202612-0001`.

- Items show **Unpaid**, **Partially paid** or **Paid**.
- You can record several part payments for the same employee.
- Overpayment is blocked.

### 10.2 Void a payment

A payment can be voided only while the period is **Finalized**.

- On the worksheet or on the **Payments** page, click **Void**.
- Enter a reason and confirm.

The app posts a reversing cash-in entry. The payment stays in history as **Voided**. The amount becomes outstanding again and can be paid again. Close the period only after all items are paid again.

### 10.3 Payments page

**Payments** lists every salary payment with filters for status and method, plus search. Roles with export permission can click **Export CSV**. The export is written to the audit log.

---

## 11. Payslips (HR, CEO, Accounts, Admin, Manager, Viewer)

Payslips come from finalized salary items.

1. Open **Payslips**. Items are grouped by payroll period.
2. Click **Generate payslip** or **Open payslip** for an employee.
3. The app creates version 1 of the slip if it does not exist yet.
4. Click **Print or save PDF**. In the print window, choose your printer or "Save as PDF".
5. To make a new version, click **Regenerate payslip** and enter the reason.

What the payslip shows:

- Company name and address (from Settings > Company details).
- Employee code, name, designation, department and site at the time of payroll.
- Period dates, slip number, version and payment status.
- Earnings and deductions (each line).
- Advance allocation for the month.
- Gross earnings, deductions, advance allocation, net payable.
- Amount paid and outstanding salary.
- Net payable in words.
- Payment history for this item.
- Generation time in Asia/Karachi time.

Rules:

- Slip numbers look like `SLIP-2026-12-EMP-0001-V1`.
- Regenerating keeps the old version as **Superseded** and creates the next version.
- A payslip never changes when a later salary revision is added.
- If the period is reopened, active slips become superseded and you can print a new version later.

---

## 12. Dashboard

The Dashboard shows:

- Latest finalized payroll cost, with employee count and period end date.
- Active employees count.
- Unpaid salary (finalized periods).
- Paid this month.
- Outstanding advances.
- A yellow note when payroll periods are waiting for approval.
- Recent payroll periods with status, employee count and net payable.
- Shortcut buttons such as **Register employee**, **Open payroll runs** and **Record advance** when your role can use them.

Only posted and finalized records count toward money figures.

---

## 13. Reports

Open **Reports** and choose a report in the **Report** list. Each report has its own filters and an **Apply** button. Roles with export permission can click **Export CSV**. CSV files open in Excel.

| Report | What it shows | Main filters |
| --- | --- | --- |
| **Payroll register** | Every active item of one period: basic, earnings, deductions, advances, net, paid, outstanding, payment status | Period |
| **Payroll cost summary** | Totals for one period grouped by department or site | Period, group by |
| **Unpaid salary** | Items in finalized periods that still have money to pay | Period or all finalized periods |
| **Statutory deductions** | Deduction lines for statutory components (for example Income Tax, EOBI) in one period | Period |
| **Outstanding advances** | Advances that are not fully paid back, with days open | None |
| **Salary payments register** | All salary payments in a date range, with posted and voided totals | From, To |
| **Cash account statement** | Opening balance, money in, money out, running balance and closing balance for one account | Account, From, To |
| **Salary revision history** | Salary revisions with basic, components and totals | Employee, effective date range |
| **Employee directory** | All employees with department, site, type and status | None |

Each export is saved in the audit log with the filters you used.

---

## 14. Settings (Admin or Super Admin)

Open **Settings**. Tabs appear based on your permission.

### 14.1 Salary components

- Shows all components with code, name, type, method, default, order and status.
- Click **Add component** to create one. Code must be 2 to 30 characters: capital letters, digits or underscore (for example `FUEL_ALLOWANCE`).
- A component is either an **Earning** or a **Deduction**.
- Method: **Fixed amount** or **Percentage of basic** (0 to 100).
- Tick **Statutory deduction** for items such as tax or EOBI. The app does not supply rates; HR enters the amount or percentage in each salary revision.
- Default amount is only a suggestion for new revisions. Changing it never changes old salary revisions.
- Untick **Active** to stop using a component. Old salary history keeps it.
- The code cannot be changed after creation. Edit other fields with **Edit**.

Starter components: House Rent, Conveyance, Site Allowance, Other Allowance, Income Tax, EOBI, Other Deduction.

### 14.2 Company details

Enter **Company name** and **Company address**. They appear on payslips and use the company name in reports. Click **Save company details**.

### 14.3 Users and roles

- New users create an account on the sign-in screen first. Their account appears here with **No role**.
- Click **Edit roles**, tick the roles, and click **Save roles**.
- Permissions are the union of the ticked roles.
- The last Super Admin cannot be removed.
- Role changes apply after the user reloads the page.

---

## 15. Audit log

Open **Audit log** (Admin, CEO and anyone with audit permission).

- Shows up to the 300 latest events. Oldest events are dropped from the screen, not from the database.
- Search by action, actor, reference or reason. Filter by module (Payroll, Employees, Users).
- Click **View** in the Details column to see saved values.
- The log records employee create/edit/status, salary revisions, advances, allocations, repayments, payroll create/calculate/submit/approve/reject/finalize/reopen/close, payments and voids, payslips, settings changes, role changes and report exports.
- Sensitive values are masked (for example, only the last digit of CNIC and last 4 characters of a bank account).
- The log is append-only. There is no edit or delete button.

---

## 16. Numbering and money rules

| Record | Format | Example |
| --- | --- | --- |
| Employee code | `EMP-0001` (or your own code) | `EMP-0001` |
| Payroll period | `YYYY-MM` | `2026-12` |
| Advance | `ADV-YYYYMM-####` | `ADV-202612-0001` |
| Salary payment | `PAY-YYYYMM-####` | `PAY-202612-0001` |
| Payslip | `SLIP-<period>-<employee>-V<version>` | `SLIP-2026-12-EMP-0001-V1` |

Money rules:

- All amounts are stored and calculated on the server. The browser never sends totals.
- Rounding is to 2 decimals, round half up.
- Net payable = basic + earning components + earning adjustments − deduction components − deduction adjustments − advances allocated.
- Advance outstanding = principal − active salary allocations − active direct repayments.
- Finalized payroll never changes. Add a new salary revision instead.
- A negative net payable blocks approval and finalization.
- No record is hard-deleted. Use void or reversal. All history stays.

---

## 17. Quick answers to common questions

**Why can I not see Employees or Payroll?**
Your role does not have the permission. Ask the Admin to add the right role in Settings > Users and roles, then reload the page.

**Why is the Payroll runs list empty?**
No period has been created yet. HR or Admin must click **Create payroll period**.

**Why is an employee missing from my payroll calculation?**
Check three things: the employee must be **Active**, joined on or before the period end, and have a salary revision effective on the period end date. The excluded note names employees without salary.

**How do I pay half the salary this month?**
Record a part payment for half the amount. The item becomes **Partially paid** with the rest outstanding. You can pay the rest later.

**How do I correct a finalized payroll?**
Reopen it (no posted payment may exist). Void payments first if needed. After reopen, fix the issue, recalculate and go through submit, approve and finalize again.

**How do I correct a wrong payment?**
Void the payment with a reason while the period is finalized. Then record the correct payment.

**How do I delete an advance?**
You do not delete it. Void it with a reason. It stays in history with a reversing cash entry.

**Can I change last month's salary?**
No. Last month's finalized payroll never changes. Add a new salary revision with a new effective date; new payroll runs use it.

**What if the app shows "Session expired"?**
Sign in again.

**What if the app says "Permission denied"?**
Your account lacks that permission. Ask the Admin to update your role. Then reload.

**What if two people edit the same payroll period?**
The app locks rows in the database. The second action waits or fails safely, and the totals are never doubled. If you see an error, reload the page and check the current status before you retry.

**Can I use the app on a phone or tablet?**
Yes. It works in a modern browser. The sidebar becomes a menu. Tables scroll sideways on small screens.

**Does the app send payslips by email?**
No. Print the payslip or save it as PDF from the print window.

**Can I upload documents or payment proof?**
Not yet. The app has no file upload. Use the reference number and notes fields.

**Can I export to Excel?**
Reports export CSV. Open the CSV file in Excel.

---

## 18. Good practice and safety

- Give each person their own account. Do not share the Admin account.
- Keep the Super Admin role for the owner or one trusted person.
- Use the role split when different people prepare, approve and pay payroll.
- Check the excluded list and flags before every submit.
- Void wrong entries with a clear reason; never try to hide a mistake.
- Export a payroll register and cash statement each month for your records.
- Before you close a period, check that every item shows **Paid**.
- Sign out when you leave a shared computer.
- Review the audit log from time to time.

---

## 19. Monthly checklist (print this)

**HR**
- [ ] Register new employees and set their salary revisions.
- [ ] Record advances and repayments.
- [ ] Create the month's payroll period and calculate it.
- [ ] Check the excluded list and all flags.
- [ ] Add manual adjustments where needed.
- [ ] Allocate advances.
- [ ] Submit for approval.

**CEO / Admin**
- [ ] Check the totals and flagged items.
- [ ] Approve or reject with a reason.

**Accounts**
- [ ] Finalize the approved period.
- [ ] Record salary payments (full or part).
- [ ] Print payslips.
- [ ] Check that every item is **Paid**, then close the period.
- [ ] Export the payroll register and the cash account statement.

**Admin**
- [ ] Check users and roles when staff changes.
- [ ] Review the audit log.

---

## 20. Known limits (as of December 2026)

- No file uploads (employee documents, payment proof).
- No email sending from the app (no self-service payslips, no email reset password screen).
- Payslips print through the browser only; there is no direct PDF download button.
- Reports export CSV only, not Excel or PDF.
- Payroll has one approval step. There is no "approval off" setting.
- No automatic part-month calculation for joining or leaving mid-month. Use a manual adjustment.
- No "Forgot password" button. The Admin resets a password from the Supabase dashboard.
- Cash and bank accounts are set up by the owner at installation (Main Cash and Bank Account). There is no screen to add accounts yet.
- Daily Expense, Materials/Fuel and Vehicle modules are separate projects and are not in this app.
