# SB Shah Payroll — User Guide

This guide is for the people who use the payroll app every day. You do not need to know how to code to use it. Each step tells you where to click and what the screen will show.

---

## Complete walkthrough: first login to monthly payroll

Follow these steps in order the first time. After that, repeat the monthly part each month.

### Part A. Open the app and sign in

1. Open the app address in your browser (for this computer: `http://127.0.0.1:8080`).
2. Enter your work email and password, then click **Sign in**. If you forgot your password, click **Forgot password?**. See section 3 for account help.
3. The first time only: the owner creates the first account, signs in, and clicks **Claim first administrator setup**. That account becomes **Super Admin**. See section 4.
4. The Super Admin opens **Settings > Users and roles** and gives each person a role. The person reloads the page after the role is saved.
5. Open **Settings > Company details** and save the company name and address. These appear on payslips.
6. Open **Settings > Salary components** and check the starter list (House Rent, Conveyance, Income Tax, EOBI and others). Add or edit components if your office needs more. See section 14.1.

### Part B. Add your people and salary

7. Open **Employees** and click **Register employee**. Fill personal details, employment details, bank details and **Salary** (basic salary and gross salary), then click **Register employee**. Leave the employee code blank to get the next code (for example `EMP-0001`). See section 7.1.
8. Repeat step 7 for every employee. The salary is saved once and used for every monthly payroll. You can change it later from the **Salary history** tab. See section 7.2.
9. To fix a profile, open the employee and click **Edit profile**. To record a resignation or termination, click **Change status** and enter the leaving date and reason. See section 7.3.
10. To remove a person completely, open the employee and click **Delete employee**. Enter a reason and confirm. This removes the employee and all linked records from the database. Use this only for mistakes or test data. See section 7.5.

### Part C. Advances during the month

11. Open **Advances** and click **Record advance**. Choose the employee, enter the date, amount, cash or bank account and payment method, then click **Record advance**. See section 8.1.
12. When an employee pays money back in cash or bank, open the advance, click **Record direct repayment** and fill the form. See section 8.2.
13. If an advance was entered by mistake and has no active allocation, open it and click **Void advance** with a reason. See section 8.3.

### Part D. Run the month's payroll

14. Open **Payroll**. Choose the **Month**, **Payment date**, **Payment method** and **Pay from account**. Click **Run payroll** and confirm. See section 9.1.
15. The app does the whole month in one step: it creates the month, calculates each active employee's salary, deducts open advances, pays every employee and posts the salary payments to the account. The run becomes **Closed**. See sections 9.1 and 9.2.
16. Open **Payroll** and click **Open** on the run to check the employee list, figures, advances and payments. See section 9.2.
17. To correct a run, click **Open**, then **Reopen run** and enter a reason. The app voids the salary payments and releases advances. Edit the salary, adjustments or advances, then return to **Payroll** and click **Run payroll** for the same month again. See section 9.8.

### Part E. Print and keep records

18. Open **Payslips**. Click **Generate payslip** or **Open payslip**, then **Print or save PDF**. Choose your printer or **Save as PDF** in the print window. See section 11.
19. Open **Reports** and export the **Payroll register** and the **Cash account statement** as CSV for your records. See section 13.

### Part F. If something goes wrong

- Wrong payment: void it with a reason while the period is finalized, then record it again. See section 10.2.
- Wrong payroll figures before payment: reopen the period with a reason, fix the data, recalculate, then finalize again. See section 9.8.
- Wrong payroll period: delete the period completely with a reason. See section 9.9.
- Wrong advance: void it, or release its allocation while payroll is still Calculated. See sections 8.3 and 8.4.
- Wrong employee details: edit the profile. If the employee should not exist at all, delete the employee with a reason. See section 7.5.
- Wrong person or permission missing: ask the Admin to fix roles in **Settings > Users and roles**, then reload the page. See section 14.3.

---

## 1. What this app does

SB Shah Payroll keeps all employee salary work in one place:

- Employee records (personal details, CNIC, bank details).
- Salary history (basic salary and allowances/deductions with effective dates).
- Employee advances (money given to an employee before payday).
- Monthly payroll runs (calculate, check, confirm and finalize).
- Salary payments (cash, cheque, bank transfer, full or part payment).
- Salary slips (print or save as PDF).
- Reports (registers, summaries, cash statement).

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
| **Calculated** | Payroll items are ready for review. You can still edit, then finalize. |
| **Finalized** | Figures are locked. You can now record payments and make payslips. |
| **Closed** | All salaries are paid. The period is fully locked. |
| **Net payable** | Take-home salary for the month. |
| **Outstanding** | The part of an advance or salary that is still unpaid. |
| **Flag** | A warning on a payroll item, asking you to check it. |
| **Void** | Cancel a payment or advance. The record stays in history, with a reversing entry. |

### The payroll status flow

```
Draft  →  Calculated  →  Finalized  →  Closed
             ↑              |
             └── Reopen ────┘
```

- There is no approval step. When the figures are correct, you confirm and finalize in one step.
- **Reopen** sends a finalized period back to Calculated. It works only when no salary payment is posted for that period.

---

## 3. Signing in

1. Open the app address given by your office (for this computer: `http://127.0.0.1:8080`).
2. Enter your work **email** and **password**.
3. Click **Sign in**.

![Annotated sign-in screen. Numbered markers identify the email field, password field, Sign in button, and links for account creation and password reset.](assets/user-guide/01-sign-in.png)

The red numbered markers are browser annotations. On this screen, **6** is Email, **7** is Password, **8** is Sign in, **9** is Create an account, and **10** is Forgot password?. Marker **4** switches the theme.

To sign out, click **Sign out** at the top right.

> Use your own account. Do not share your password. Each person should have their own account.

### If you do not have an account yet

1. On the sign-in screen, click **Create an account**.
2. Enter your full name, email and a password of at least 8 characters.
3. Click **Create account**.
4. If the app says to check your email, open the email and confirm the account. Then sign in.
5. Your new account has **no permissions** at first. Ask the Admin to give you a role. Reload the page after the Admin saves your role.

![Annotated create account screen. Fill Full name, Email, and Password, then choose Create account.](assets/user-guide/02-create-account.png)

On this screen, **11** is Full name, **12** is Email, **13** is Password, and **14** is Create account. Marker **9** returns to sign in.

### If you forget your password

1. On the sign-in screen, click **Forgot password?**.
2. Enter your work email and click **Send reset link**.
3. Open the reset email and click the link inside it. Check the spam folder if you do not see the email.
4. The app opens the **Set a new password** screen. Enter a new password (at least 8 characters), repeat it, and click **Save new password**.
5. The app signs you in with the new password.

![Annotated password reset screen. Enter the account email, choose Send reset link, or return with Back to sign in.](assets/user-guide/03-password-reset.png)

On this screen, **15** is Email, **16** is Send reset link, and **17** is Back to sign in.

If the link is old, already used or fails, start again from step 1. The reset email needs two settings in the Supabase project: the app address must be in **Authentication > URL Configuration > Redirect URLs**, and email delivery must work. The built-in Supabase email sender has strict limits, so connect your own SMTP server for real users. If email is not ready, ask the Admin to reset your password in the Supabase dashboard (**Authentication > Users**, choose the user, then reset the password).

---

## 4. One-time setup (owner or Admin only)

The owner does this once. If your app is already set up, skip to section 5.

### First administrator

1. Create the first account with **Create an account** (see section 3).
2. Sign in. The screen says **Finish first-time setup**.
3. Click **Claim first administrator setup**. Your account becomes **Super Admin**.
4. This button works only once. After this, it is locked for everyone.

### Add other users

1. Ask each person to create an account on the sign-in screen first.
2. As Admin, open **Settings > Users and roles**. Each account appears in the list.
3. Click **Edit roles** on the account.
4. Tick the roles for that person and click **Save roles**.
5. That person must reload the page to see the new menus.

The last Super Admin role cannot be removed. Keep at least one Super Admin account safe.


---

## 5. Roles: who can do what

One person can hold more than one role. Permission checks run in the database, not only on screen.

| Task | Super Admin | CEO | HR Officer | Accounts Officer | Manager | Viewer |
| --- | --- | --- | --- | --- | --- | --- |
| View dashboard and reports | Yes | Yes | Yes | Yes | Yes | Yes |
| View employees | Yes | Yes | Yes | Yes | Yes | Yes |
| Register or edit employees | Yes | Yes | Yes | No | No | No |
| Delete an employee permanently | Yes | Yes | Yes | No | No | No |
| View CNIC and date of birth | Yes | Yes | Yes | No | No | No |
| View bank details | Yes | Yes | Yes | Yes | No | No |
| Add or edit salary revisions | Yes | Yes | Yes | Yes | No | No |
| View salary revisions | Yes | Yes | Yes | Yes | Yes | No |
| Record and void advances | Yes | Yes | Yes | Yes | No | No |
| Create, calculate and delete payroll | Yes | Yes | Yes | Yes | No | No |
| Finalize payroll (confirm final) | Yes | Yes | Yes | Yes | No | No |
| Record salary payments | Yes | Yes | Yes | Yes | No | No |
| Close payroll period | Yes | Yes | Yes | Yes | No | No |
| Reopen payroll period | Yes | Yes | Yes | Yes | No | No |
| Print and make payslips | Yes | Yes | Yes | Yes | Yes | Yes |
| Export reports (CSV) | Yes | Yes | Yes | Yes | Yes | No |
| Manage payroll settings | Yes | Yes | Yes | Yes | No | No |
| Manage users and roles | Yes | No | No | No | No | No |

There is no payroll approval step. HR Officer or Accounts Officer can complete the full month alone: register salary, advances, calculate, finalize, pay and close. The CEO can open any page, check and edit records, finalize, pay, reopen, close and change settings. Only user and role management stays with the Super Admin.

**Common ways to run the office**

- **Small office, one person:** use the Super Admin account, one HR Officer account, or one Accounts Officer account for the full month.
- **With duties separated:** HR registers employees, sets salary, records advances and prepares payroll. The Accounts Officer (or HR) confirms and finalizes, records payments and closes. The CEO can review and edit any record at any time. The Admin handles users and roles.

---

## 6. The screen layout

- **Left sidebar:** the pages you are allowed to see, grouped as Overview, People, Payroll, Records and System.
- **Top bar:** your name and role, a **Sign out** button, a theme button (sun or moon), and (on small screens) a menu button to open the sidebar.
- **Main area:** the current page. Lists have filters, tables and action buttons.
- **Notifications:** small messages appear at the bottom when a save succeeds or fails.

### Navigation map

The sidebar only shows pages allowed by your role. Open a list from the sidebar, then use its row action (usually **Open**) to reach a detail screen.

| Navigation | What you do there | Walkthrough |
| --- | --- | --- |
| **Dashboard** | Check payroll and employee summaries and use shortcuts. | Section 12 |
| **Employees** | Find and register employees; open a profile for status, salary history, advances, and payroll history. | Sections 7.1–7.5 |
| **Advances** | Record an employee advance; open an advance to record repayment, void it, or review its balance. | Sections 8.1–8.4 |
| **Payroll** | Run the month and open a period to review items, adjustments, advance allocations, finalize, close, reopen, or delete. | Sections 9.1–9.9 |
| **Payments** | Review salary payments and void an incorrect payment with a reason. | Sections 10.2–10.3 |
| **Payslips** | Generate or open a slip for a finalized item, then print or save it as PDF. | Section 11 |
| **Reports** | Choose a report, set its filters, apply them, and export CSV if permitted. | Section 13 |
| **Settings → Salary components** | Add or edit earning and deduction components. | Section 14.1 |
| **Settings → Company details** | Set the company name and address printed on slips. | Section 14.2 |
| **Settings → Users and roles** | Assign permissions to accounts that have already signed up. | Section 14.3 |

**Common path through a month:** Dashboard → Employees → Advances (as needed) → Payroll → Payments → Payslips → Reports. Settings is usually a one-time setup, with Users and roles revisited when staff access changes.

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
   - **Salary:** basic salary and gross salary.
   - **Bank details:** bank name, account title, account number or IBAN.
4. Click **Register employee**.

Rules to know:

- **Full name**, **phone**, **designation**, **department**, **joining date**, **basic salary** and **gross salary** are required.
- Gross salary must be equal to or more than basic salary. The difference is saved as an allowance.
- Payroll pays the gross salary minus open advances and other deductions. You do not enter salary again at payroll time.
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
- To fix a saved revision, click **Edit revision** on that revision card. Change the date, basic salary, components or reason, then click **Save changes**.
- You can edit a revision only if no finalized or closed payroll uses it. The card shows **Locked: used by a finalized payroll** in that case.
- When you edit a revision, the app recalculates any **Calculated** period that uses it. Check the period totals after the save.
- Editing a revision date can close or shorten an earlier revision. Check the timeline after the save.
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

### 7.5 Delete an employee permanently

Use this only when the employee record must be removed completely, for example a duplicate entry or test data.

1. Open the employee profile.
2. Click **Delete employee** (red button on the right of the profile header).
3. Read the warning. It lists everything that will be removed.
4. Type a reason for deletion. The reason is required.
5. Click **Delete employee** to confirm.

What the app deletes from the database for that employee:

- Employee profile, CNIC and date of birth, bank details.
- All salary revisions and their component lines.
- All advances, salary allocations and direct repayments.
- All payroll items, manual adjustments and payslip records.
- All salary payments for that employee.
- All cash and bank entries linked to those advances, repayments and payments, including their reversal entries.

What stays:

- Payroll periods themselves stay, unless you delete them separately (the app keeps periods in history).

Rules:

- Only Super Admin and HR Officer can delete an employee (permission `employees.manage`).
- You must enter a reason.
- This action cannot be undone. There is no restore button.
- If the employee is in a finalized or closed payroll period, that period's totals will no longer match the deleted records. Delete only when you are sure.
- For a normal exit, do not delete. Use **Change status** to **Resigned** or **Terminated** so old payroll and history stay correct.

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

- **From salary:** allocate it inside the payroll worksheet (see section 9.5).
- **Direct repayment:** open the advance, click **Record direct repayment**, enter amount, date, account, method and reference. This posts a cash-in entry.

The **Outstanding** amount is always: principal minus all active allocations and repayments.

### 8.3 Void an advance

Open the advance and click **Void advance**. Enter a reason. You can void an advance only when it has no active allocation or repayment. The app posts a reversing cash-in entry and keeps the advance as voided.

### 8.4 Release an allocation

If an allocation was made by mistake while the period is still in **Calculated**, open the payroll worksheet, expand the employee, and click **Release** next to the advance. Enter a reason. The amount becomes outstanding again.

---

## 9. Payroll runs: the monthly cycle

The normal order is simple. One person can do every step.

1. Open **Payroll** and click **Run payroll** for the month.
2. The app creates the month, calculates salaries, deducts open advances, finalizes, pays every employee from the chosen account and closes the run.
3. Check the run and print payslips.

There is no approval step. Each employee salary is saved once at registration and used for every run. The CEO can open any run to view, check and edit records, and can also run, reopen or delete.

### 9.1 Run payroll

1. Open **Payroll**.
2. In **Run payroll**, choose the **Month**. The app shows the start and end dates.
3. Choose the **Payment date**.
4. Choose the **Payment method**: cash, cheque or bank transfer.
5. Choose the **Pay from account**: the cash or bank account that pays the salaries.
6. For cheque or bank transfer, enter the **Reference number**. It is required.
7. Add notes if needed.
8. Click **Run payroll** and confirm.

The app does the whole month in one step:

- Creates the month if it does not exist.
- Builds one salary item for each active employee with salary, and calculates basic + allowances + manual adjustments - deductions - open advances.
- Deducts open advances automatically (oldest first, up to the net salary).
- Finalizes the run.
- Records one full salary payment for every employee and posts the cash-out entry to the selected account.
- Closes the run.

Rules:

- One run per month. The code looks like `2026-12`.
- A run cannot overlap another month.
- If the month already has a finalized or closed run, the app stops and asks you to reopen or delete it first.
- If no employee is ready (for example no salary is set), the app stops and shows a clear message. No partial run is saved.
- An employee with a negative net salary stops the run. Check deductions and advances first.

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
- Minus active advance allocations (open advances are deducted automatically, oldest first)
- Result = **Net payable**

After calculation the period status becomes **Calculated**.

You can recalculate while the period is Draft or Calculated. Recalculation does not duplicate items or lines. Manual adjustments stay. Existing advance allocations stay. An advance added after the first calculation is deducted on the next recalculation. If the calculation removes an employee who is no longer eligible, the app also releases that employee's advance allocations.

### 9.3 Excluded employees and review flags

- **Excluded from calculation** appears in a yellow note above the table. The usual reason is **Missing salary**: the employee has no salary revision for this month. Add the salary revision and recalculate.
- **Flags** appear on item rows:
  - **Mid-month join**, **Mid-month leave**: the employee joined or left during the month. The app does not guess a part-month salary. Add a manual adjustment if a part salary is due.
  - **Salary changed in period**: a salary revision started or ended inside the month. Check the amount and adjust if needed.
  - **Review adjustments**: a manual adjustment exists and the basic salary changed. Check it.
  - **Negative net**: deductions are larger than earnings. Fix the lines before you finalize.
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

Manual adjustments are kept when you recalculate. They lock when the payroll is finalized.

### 9.5 Advance deduction (automatic)

You do not need to allocate advances by hand. When the app calculates the period, it deducts each open advance of the employee automatically:

- Oldest advance first.
- Up to the outstanding advance amount.
- Up to the net salary (earnings minus normal deductions). The net payable never goes below zero because of an advance.
- Only advances dated on or before the period end date.

To change the automatic amount while the period is **Calculated**:

1. Expand the employee row with **Details**.
2. Find **Advance allocation**. Each open advance shows its principal, outstanding amount and maximum you can allocate.
3. Type a different amount and click **Save**.
4. To skip an advance, click **Release** and enter a reason. The app does not add that advance again when you recalculate.

Rules:

- The total of all active allocations and repayments for an advance cannot be more than the advance amount.
- An advance can be allocated only to the salary item of the same employee.
- Allocations lock when the period is finalized.
- When you reopen a period, its allocations are released. Click **Recalculate payroll** to deduct them again.

### 9.6 Confirm and finalize

Do this on a **Calculated** period. Any role with finalize permission can do it: Super Admin, CEO, HR Officer or Accounts Officer.

1. Check the totals, excluded employees and flags.
2. Click **Finalize payroll**.
3. The confirmation window shows the employee count, net payable, excluded employees and flags.
4. Tick **I checked the totals, excluded employees and flags**.
5. Click **Finalize payroll**.

This single confirmation is the final step. There is no approval.

After finalization:

- Figures, lines and advance allocations are locked.
- Payment recording and payslips become available.
- The status becomes **Finalized**.

Finalization is blocked if any active item has a negative net payable or if the period has no active salary items. A second finalize on the same period is rejected.

### 9.7 Close the period

You can close a period only after all active salary items are fully paid.

1. Click **Close period**.
2. Confirm.

The status becomes **Closed**. No more payments, voids, allocations or payroll changes are allowed. You can still open and print payslips.

### 9.8 Reopen a run for editing

Super Admin, CEO, HR Officer or Accounts Officer with the reopen permission can do this.

1. Open the run from **Payroll** with **Open**.
2. Click **Reopen run**.
3. Enter the reason and confirm.

Rules:

- Reopen works for a **Finalized** or **Closed** run.
- All posted salary payments are voided and reversed in the cash ledger automatically.
- Active salary advance allocations are released and become outstanding again.
- Active payslips are marked as superseded. The next payslip opening creates a new version.
- The status returns to **Calculated**. Edit salary, adjustments or advances, then click **Run payroll** for the same month again to recalculate, pay and close.
- The app counts every reopen on the run.

### 9.9 Delete a payroll period permanently

Use this only when the whole period must be removed, for example a duplicate month or test data.

1. Open the payroll period.
2. Click **Delete period** (red button in the page header).
3. Read the warning. It lists everything that will be removed.
4. Type a reason for deletion. The reason is required.
5. Click **Delete period** to confirm.

What the app deletes from the database for that period:

- All salary items and their lines (salary, components, manual adjustments).
- All advance allocations made in the period.
- All salary payments for the period and their cash and bank entries, including reversal entries.
- All payslip records for the period.
- The payroll period itself.

What stays and what changes:

- Advances stay. The allocations removed from the period become outstanding again.
- Other periods, employees and reports are not changed.

Rules:

- Super Admin, CEO, HR Officer and Accounts Officer can delete a period (permission `payroll.prepare` or `payroll.finalize`).
- You must enter a reason.
- This works in any status, including Finalized and Closed. This action cannot be undone. There is no restore button.
- For normal corrections in a finalized period, use **Reopen period** instead. Delete only when you are sure.

---

## 10. Salary payments (HR, Accounts, CEO or Admin)

Payments are recorded only for a **Finalized** period.

### 10.1 Pay salaries

**Normal way: Run payroll pays everyone automatically.** When you click **Run payroll** on the **Payroll** page, the app pays every active employee from the account you choose and posts the salary payments. See section 9.1.

To pay again or pay by hand, use one of these two ways while the run is Finalized:

**Pay all salaries (normal way)**

1. Open the finalized period.
2. Click **Pay all salaries**.
3. Check the employee count and total outstanding.
4. Set the **Payment date**, **Payment method** and **Cash or bank account**.
5. For cheque or bank transfer, enter the **Reference number**. It is required.
6. Add notes if needed, then confirm.

The app records one full payment for every employee who still has outstanding salary. Payment numbers look like `PAY-202612-0001`.

**Pay one employee**

1. On the payroll worksheet, expand the employee row and click **Record payment**.
2. Enter the **Amount**. A part payment is allowed. The amount cannot be more than the outstanding salary.
3. Set the **Payment date**, **Payment method** and **Cash or bank account**.
4. For cheque or bank transfer, enter the **Reference number**. It is required.
5. Add notes if needed, then click **Record payment**.

Open **Payments** to see all payments. Recording is done from the payroll worksheet. Each payment posts one cash-out entry to the selected account.

- Items show **Unpaid**, **Partially paid** or **Paid**.
- You can record several part payments for the same employee.
- Overpayment is blocked.

### 10.2 Void a payment

A payment can be voided only while the period is **Finalized**.

- On the worksheet or on the **Payments** page, click **Void**.
- Enter a reason and confirm.

The app posts a reversing cash-in entry. The payment stays in history as **Voided**. The amount becomes outstanding again and can be paid again. Close the period only after all items are paid again.

### 10.3 Payments page

**Payments** lists every salary payment with filters for status and method, plus search. Roles with export permission can click **Export CSV**.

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
- A yellow note when calculated payroll periods are ready to finalize.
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

## 15. Numbering and money rules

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
- A negative net payable blocks finalization.
- Advances and payments are not hard-deleted one by one; use void or reversal. Their history stays.
- There are two hard deletes: **Delete employee** on an employee profile, and **Delete period** on a payroll period. Each removes the record and all linked records and requires a reason.

---

## 16. Quick answers to common questions

**Why can I not see Employees or Payroll?**
Your role does not have the permission. Ask the Admin to add the right role in Settings > Users and roles, then reload the page.

**Why is the Payroll runs list empty?**
No period has been created yet. HR or Admin must click **Create payroll period**.

**Why is an employee missing from my payroll calculation?**
Check three things: the employee must be **Active**, joined on or before the period end, and have a salary revision effective on the period end date. The excluded note names employees without salary.

**How do I pay half the salary this month?**
Record a part payment for half the amount. The item becomes **Partially paid** with the rest outstanding. You can pay the rest later.

**How do I correct a finalized payroll?**
Reopen it (no posted payment may exist). Void payments first if needed. After reopen, fix the issue, recalculate, then finalize again.

**How do I correct a wrong payment?**
Void the payment with a reason while the period is finalized. Then record the correct payment.

**How do I delete an advance?**
You do not delete it. Void it with a reason. It stays in history with a reversing cash entry.

**How do I delete an employee?**
Open the employee profile, click **Delete employee**, enter a reason and confirm. This removes the employee and all linked records permanently. For a normal exit, use **Change status** to **Resigned** or **Terminated** instead, so history stays.

**How do I delete a payroll period?**
Open the payroll period, click **Delete period**, enter a reason and confirm. This removes the period and all linked records permanently. For a normal correction in a finalized period, use **Reopen period** instead.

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

## 17. Good practice and safety

- Give each person their own account. Do not share the Admin account.
- Keep the Super Admin role for the owner or one trusted person.
- One trained person can run the full month. Add a second person only if you want a second check before finalize.
- Check the excluded list and flags before you finalize.
- Void wrong entries with a clear reason; never try to hide a mistake.
- Export a payroll register and cash statement each month for your records.
- Before you close a period, check that every item shows **Paid**.
- Sign out when you leave a shared computer.

---

## 18. Monthly checklist (print this)

**One person can tick every line: HR Officer, Accounts Officer, CEO or Admin**
- [ ] Register new employees and set their salary revisions.
- [ ] Record advances and repayments.
- [ ] Create the month's payroll period and calculate it.
- [ ] Check the excluded list and all flags.
- [ ] Add manual adjustments where needed.
- [ ] Allocate advances.
- [ ] Confirm and finalize the payroll.
- [ ] Record salary payments (full or part).
- [ ] Print payslips.
- [ ] Check that every item is **Paid**, then close the period.
- [ ] Export the payroll register and the cash account statement.

**Admin**
- [ ] Check users and roles when staff changes.

---

## 19. Known limits (as of December 2026)

- No file uploads (employee documents, payment proof).
- No email sending from the app (no self-service payslips). The **Forgot password?** flow sends its reset email through Supabase Auth, so the app address must be in the Supabase redirect list and email delivery must work.
- Payslips print through the browser only; there is no direct PDF download button.
- Reports export CSV only, not Excel or PDF.
- There is no payroll approval step. You confirm and finalize in one step. A finalized period can be reopened only before any salary payment is posted.
- Deleting an employee or a payroll period is permanent. There is no restore button.
- No automatic part-month calculation for joining or leaving mid-month. Use a manual adjustment.
- Password reset links need the Supabase redirect URL and email setup. The fallback is an Admin reset from the Supabase dashboard.
- Cash and bank accounts are set up by the owner at installation (Main Cash and Bank Account). There is no screen to add accounts yet.
- Daily Expense, Materials/Fuel and Vehicle modules are separate projects and are not in this app.

### Screenshot coverage

The annotated screenshots in this guide were captured from the running application with the browser automation tool. They cover the sign-in, create account, and reset password screens. The employee, advances, payroll, payments, payslips, reports, dashboard, and settings steps above describe the current interface, but do not yet have captured screenshots. Capturing those screens requires a permitted signed-in guide account with representative records; the screenshot session used for this guide was not signed in.
