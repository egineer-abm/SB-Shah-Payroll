# SB Shah Payroll — User Guide

This guide is for the people who use the payroll app every day. You do not need to know how to code to use it. Each step tells you where to click and what the screen will show.

Annotated screenshots for the application’s navigation and workflows are collected in section 20.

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
15. The app does the whole month in one step: it creates the month, calculates each active employee's salary, deducts open advances, pays every employee and posts the salary payments to the account. The run becomes **Paid**. See section 9.1.
16. Open **Payroll** and click **Open** on the run to check the employee list, figures, advances and payments. See section 9.2.
17. To correct a run, open the run, click **Delete run** and enter a reason. The app removes the run and reverses its payments. Fix the employee, salary or advance data, then click **Run payroll** for the same month again. See section 9.3.

### Part E. Print and keep records

18. Open **Payslips**. Click **Generate payslip** or **Open payslip**, then **Print or save PDF**. Choose your printer or **Save as PDF** in the print window. See section 11.
19. Open **Reports** and export the **Payroll register** and the **Cash account statement** as CSV for your records. See section 13.

### Part F. If something goes wrong

- Wrong payroll run: delete the run with a reason, fix the data, then run payroll again for the month. See section 9.3.
- Wrong payment: delete the payroll run and run it again. See section 9.3.
- Wrong advance: void it with a reason, then run payroll again for the month. See section 8.3.
- Wrong employee details: edit the profile. If the employee should not exist at all, delete the employee with a reason. See section 7.5.
- Wrong person or permission missing: ask the Admin to fix roles in **Settings > Users and roles**, then reload the page. See section 14.3.

---

## 1. What this app does

SB Shah Payroll keeps all employee salary work in one place:

- Employee records (personal details, CNIC, bank details).
- Salary history (basic salary and allowances/deductions with effective dates).
- Employee advances (money given to an employee before payday).
- Monthly payroll runs (one action: run and pay).
- Salary payments (cash, cheque or bank transfer).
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
| **Run payroll** | The one action that creates the month, deducts advances and pays every active employee. |
| **Paid** | The run is complete. Salaries are paid and cash entries are posted. |
| **Net payable** | Take-home salary for the month. |
| **Outstanding** | The part of an advance or salary that is still unpaid. |
| **Flag** | A warning on a payroll item, asking you to check it. |
| **Void** | Cancel a payment or advance. The record stays in history, with a reversing entry. |

### One-shot payroll

Payroll has no stages. There is no separate calculate, finalize, pay or close step. You click **Run payroll** once for the month. The app does all steps in one action and the run becomes **Paid**. To correct a run, delete it and run payroll again.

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
| Run payroll and delete payroll runs | Yes | Yes | Yes | Yes | No | No |
| Print and make payslips | Yes | Yes | Yes | Yes | Yes | Yes |
| Export reports (CSV) | Yes | Yes | Yes | Yes | Yes | No |
| Manage payroll settings | Yes | Yes | Yes | Yes | No | No |
| Manage users and roles | Yes | No | No | No | No | No |

There is no approval step and no payroll stages. HR Officer or Accounts Officer can complete the full month alone: register salary, record advances, then click Run payroll. The CEO can open any page, check and edit records, run payroll and change settings. Only user and role management stays with the Super Admin.

**Common ways to run the office**

- **Small office, one person:** use the Super Admin account, one HR Officer account, or one Accounts Officer account for the full month.
- **With duties separated:** HR registers employees, sets salary and records advances. The Accounts Officer runs payroll for the month. The CEO can review and edit any record at any time. The Admin handles users and roles.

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
| **Payroll** | Run the month in one action and open a run to review items, advances, payments, or delete it. | Sections 9.1–9.5 |
| **Payments** | Review salary payments posted by payroll runs. | Section 10.1 |
| **Payslips** | Generate or open a slip for a paid item, then print or save it as PDF. | Section 11 |
| **Reports** | Choose a report, set its filters, apply them, and export CSV if permitted. | Section 13 |
| **Settings → Salary components** | Add or edit earning and deduction components. | Section 14.1 |
| **Settings → Company details** | Set the company name and address printed on slips. | Section 14.2 |
| **Settings → Users and roles** | Assign permissions to accounts that have already signed up. | Section 14.3 |

**Common path through a month:** Dashboard → Employees → Advances (as needed) → Payroll → Payments → Payslips → Reports. Settings is usually a one-time setup, with Users and roles revisited when staff access changes.

Click the **sun or moon** button to switch between the light theme and the dark theme. The button is in the top bar after sign-in, and at the top right of the sign-in screen. The app starts with the theme of your device. Your choice is saved in this browser.

If a menu item is missing, your role does not have that permission. Ask the Admin to add the role.

![Application navigation and dashboard layout. The sidebar links are outlined in red; dashboard figures are masked.](assets/user-guide/04-dashboard.png)

---

## 7. First: register employees and set salary (HR or Admin)

Payroll needs at least one employee with a salary revision.

![Employees list: search by name, code, phone, or department; filter by status; choose Open to view a profile. Employee data is masked.](assets/user-guide/05-employees.png)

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

![Register employee form. Complete Personal details, Employment, Salary, and Bank details. The bottom of the form contains Cancel and Register employee.](assets/user-guide/06-employee-registration.png)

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
- You can edit a revision only if no payroll run uses it. The card shows **Locked: used by a payroll run** in that case.
- Payroll runs that are already paid never change. Add a new revision for later months.
- Editing a revision date can close or shorten an earlier revision. Check the timeline after the save.
- Salary components are set up in **Settings > Salary components**. Fixed amounts or a percentage of basic both work. Statutory items (tax, EOBI) are plain deduction components; the app never guesses a rate for you.
- Payroll uses the revision that is effective on the **last day of the payroll period**.

![Salary history tab. Existing values are masked; Add salary revision opens the dialog shown below.](assets/user-guide/08-salary-history.png)

![Add salary revision dialog. Set the effective date and basic salary, fill component amounts, then save the revision.](assets/user-guide/09-salary-revision-dialog.png)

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

![Employee profile tabs and actions. Profile values are masked.](assets/user-guide/07-employee-profile.png)

![Employee Advances tab. Record rows are masked.](assets/user-guide/10-employee-advances.png)

![Employee Payroll history tab.](assets/user-guide/11-employee-payroll-history.png)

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
- If the employee is in a paid payroll run, that run's totals will no longer match the deleted records. Delete only when you are sure.
- For a normal exit, do not delete. Use **Change status** to **Resigned** or **Terminated** so old payroll and history stay correct.

---

## 8. Employee advances (HR or Admin)

An advance is money given to an employee before payday.

![Advances list. Use search and status filters, choose Open for details, or Record advance to add one. Record values are masked.](assets/user-guide/12-advances.png)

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

![Record employee advance dialog. Select an employee and account, enter date and amount, and add the reference for cheque or bank transfer.](assets/user-guide/13-record-advance-dialog.png)

### 8.2 Pay back an advance

There are two ways:

- **From salary:** the app deducts open advances automatically when you run payroll (see section 9.5).
- **Direct repayment:** open the advance, click **Record direct repayment**, enter amount, date, account, method and reference. This posts a cash-in entry.

The **Outstanding** amount is always: principal minus all active allocations and repayments.

![Advance details. The available actions include Record direct repayment and Void advance. Employee and balance details are masked.](assets/user-guide/31-advance-detail.png)

![Record direct repayment dialog. Enter amount and date, select an account and method, and add a reference if needed. The amount is masked.](assets/user-guide/32-record-repayment-dialog.png)

### 8.3 Void an advance

Open the advance and click **Void advance**. Enter a reason. You can void an advance only when it has no active allocation or repayment. The app posts a reversing cash-in entry and keeps the advance as voided.

![Void advance confirmation. Enter a reason, then confirm only when the advance was entered incorrectly.](assets/user-guide/33-void-advance-dialog.png)

### 8.4 Change an advance deduction

Open advances are deducted automatically when you run payroll. To change the deduction, delete the payroll run for that month (see section 9.3), fix the advance, then run payroll again.

---

## 9. Payroll runs: one-shot monthly cycle

Payroll has no stages. You do not calculate, finalize, pay or close in separate steps. One person clicks **Run payroll** once for the month.

### 9.1 Run payroll

1. Open **Payroll**.
2. In **Run payroll**, choose the **Month**. The app shows the start and end dates.
3. Choose the **Payment date**.
4. Choose the **Payment method**: cash, cheque or bank transfer.
5. Choose the **Pay from account**: the cash or bank account that pays the salaries.
6. For cheque or bank transfer, enter the **Reference number**. It is required.
7. Add notes if needed.
8. Click **Run payroll** and confirm.

![Payroll page. Choose the month, payment date, method, and account, then enter a reference if required. The Run payroll action processes the full month.](assets/user-guide/14-run-payroll.png)

The app does the whole month in one step:

- Creates the month if it does not exist.
- Builds one salary item for each active employee with salary.
- Calculates basic + allowances - deductions - open advances.
- Deducts open advances automatically (oldest first, up to the net salary).
- Records one full salary payment for every employee and posts the cash-out entry to the selected account.
- Marks the run as **Paid**.

Rules:

- One run per month. The code looks like `2026-12`.
- A run cannot overlap another month.
- If the month already has a run, the app stops and asks you to delete it first.
- If no employee is ready (for example no salary is set), the app stops and shows a clear message. No partial run is saved.
- An employee with a negative net salary stops the run. Check deductions and advances first.
- Each employee salary is saved once at registration and used for every run. The CEO can open any run to view records, and can also run or delete.

### 9.2 Review a payroll run

1. Open **Payroll** and click **Open** on a run.
2. Check the totals, the employee table and the excluded note.
3. Click **Details** on an employee row to see earnings, deductions, the advance deduction and the payment.
4. Click **Payslip** to open the payslip for an employee.

The run page is view-only. It shows no calculate, finalize, pay, close or reopen buttons. To change a paid run, delete it and run payroll again.

### 9.3 Delete a payroll run and run it again

Use this to correct a paid run, for example a wrong month, a wrong payment account or a wrong employee amount.

1. Open the run from **Payroll** with **Open**.
2. Click **Delete run** (red button in the page header).
3. Read the warning. It lists everything that will be removed.
4. Type a reason for deletion. The reason is required.
5. Click **Delete run** to confirm.

What the app deletes from the database for that run:

- All salary items and their lines.
- All advance allocations made in the run.
- All salary payments for the run and their cash and bank entries, including reversal entries.
- All payslip records for the run.
- The payroll period itself.

What stays and what changes:

- Advances stay. The allocations removed from the run become outstanding again.
- Other runs, employees and reports are not changed.

Rules:

- Super Admin, CEO, HR Officer and Accounts Officer can delete a run (permission `payroll.prepare` or `payroll.finalize`).
- You must enter a reason.
- This action cannot be undone. There is no restore button.
- After you fix the data, click **Run payroll** for the same month again.

### 9.4 Excluded employees and review flags

- **Excluded from calculation** appears in a yellow note above the table. The usual reason is **Missing salary**: the employee has no salary revision for this month. Add the salary revision, delete the run and run payroll again.
- **Flags** appear on item rows:
  - **Mid-month join**, **Mid-month leave**: the employee joined or left during the month. The app does not guess a part-month salary. Check the salary and dates.
  - **Salary changed in period**: a salary revision started or ended inside the month. Check the amount.
  - **Negative net**: deductions are larger than earnings. The run stops.
  - **Missing salary**: listed in the excluded note.

### 9.5 Advance deduction (automatic)

You do not need to allocate advances by hand. When you run payroll for the month, the app deducts each open advance of the employee automatically:

- Oldest advance first.
- Up to the outstanding advance amount.
- Up to the net salary (earnings minus normal deductions). The net payable never goes below zero because of an advance.
- Only advances dated on or before the month end.

Rules:

- The total of all active allocations and repayments for an advance cannot be more than the advance amount.
- An advance can be allocated only to the salary item of the same employee.
- To change an advance deduction, delete the run for that month, fix the advance, then run payroll again.

---

## 10. Salary payments (HR, Accounts, CEO or Admin)

Every salary payment is created by **Run payroll** (section 9.1). There is no separate payment step. The app records one full payment for every active employee and posts one cash-out entry to the account you choose. Payment numbers look like `PAY-202612-0001`.

To correct a payment, delete the payroll run and run payroll again for the month (section 9.3). The app removes the payment and its cash entry, and returns any advance deduction to outstanding.

### 10.1 Payments page

**Payments** lists every salary payment with filters for status and method, plus search. Roles with export permission can click **Export CSV**.

![Payments page with search, status and method filters, and Export CSV. This workspace has no salary payments yet.](assets/user-guide/15-payments.png)

---

## 11. Payslips (HR, CEO, Accounts, Admin, Manager, Viewer)

Payslips come from paid salary items.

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
- If you delete the payroll run, its payslip records are removed too. Run payroll again to make new slips.

![Payslips page. Payroll must be run before a slip appears; this workspace has no generated slips yet.](assets/user-guide/16-payslips.png)

---

## 12. Dashboard

The Dashboard shows:

- Latest payroll cost, with employee count and period end date.
- Active employees count.
- Unpaid salary.
- Paid this month.
- Outstanding advances.
- Recent payroll periods with status, employee count and net payable.
- Shortcut buttons such as **Register employee**, **Open payroll runs** and **Record advance** when your role can use them.

Only posted payroll records count toward money figures.

The dashboard screenshot is in section 6 above. Its count and amount values are masked.

---

## 13. Reports

Open **Reports** and choose a report in the **Report** list. Each report has its own filters and an **Apply** button. Roles with export permission can click **Export CSV**. CSV files open in Excel.

| Report | What it shows | Main filters |
| --- | --- | --- |
| **Payroll register** | Every active item of one period: basic, earnings, deductions, advances, net, paid, outstanding, payment status | Period |
| **Payroll cost summary** | Totals for one period grouped by department or site | Period, group by |
| **Unpaid salary** | Items in paid runs that still have money to pay | Period or all payroll periods |
| **Statutory deductions** | Deduction lines for statutory components (for example Income Tax, EOBI) in one period | Period |
| **Outstanding advances** | Advances that are not fully paid back, with days open | None |
| **Salary payments register** | All salary payments in a date range, with posted and voided totals | From, To |
| **Cash account statement** | Opening balance, money in, money out, running balance and closing balance for one account | Account, From, To |
| **Salary revision history** | Salary revisions with basic, components and totals | Employee, effective date range |
| **Employee directory** | All employees with department, site, type and status | None |

![Payroll register report.](assets/user-guide/17-report-payroll-register.png)

![Outstanding advances report.](assets/user-guide/18-report-outstanding-advances.png)

![Payroll cost summary report.](assets/user-guide/19-report-cost-summary.png)

![Unpaid salary report.](assets/user-guide/20-report-unpaid-salary.png)

![Statutory deductions report.](assets/user-guide/21-report-statutory-deductions.png)

![Salary payments register report, including its date filters.](assets/user-guide/22-report-payment-register.png)

![Cash account statement report, including account and date filters.](assets/user-guide/23-report-cash-statement.png)

![Salary revision history report.](assets/user-guide/24-report-salary-revisions.png)

![Employee directory report.](assets/user-guide/25-report-employee-directory.png)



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

![Salary components settings. Component values are masked.](assets/user-guide/26-settings-components.png)

![Add salary component dialog. Set its code, name, type, calculation method, defaults, statutory status, and active status.](assets/user-guide/27-add-component-dialog.png)

### 14.2 Company details

Enter **Company name** and **Company address**. They appear on payslips and use the company name in reports. Click **Save company details**.

![Company details settings with the company name and address fields.](assets/user-guide/28-company-details.png)

### 14.3 Users and roles

- New users create an account on the sign-in screen first. Their account appears here with **No role**.
- Click **Edit roles**, tick the roles, and click **Save roles**.
- Permissions are the union of the ticked roles.
- The last Super Admin cannot be removed.
- Role changes apply after the user reloads the page.

![Users and roles list. Account details are masked.](assets/user-guide/29-settings-users.png)

![Assign roles dialog. Select the roles and save. This screenshot was closed with Cancel and made no changes.](assets/user-guide/30-assign-roles-dialog.png)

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
- A paid payroll run never changes. To correct it, delete the run and run payroll again.
- A negative net payable stops the payroll run.
- Advances are not hard-deleted one by one; use void or reversal. Their history stays. Payroll payments are removed only when you delete the whole run.
- There are two hard deletes: **Delete employee** on an employee profile, and **Delete run** on a payroll run. Each removes the record and all linked records and requires a reason.

---

## 16. Quick answers to common questions

**Why can I not see Employees or Payroll?**
Your role does not have the permission. Ask the Admin to add the right role in Settings > Users and roles, then reload the page.

**Why is the Payroll runs list empty?**
No payroll has been run yet. Open **Payroll**, choose a month and click **Run payroll**.

**Why is an employee missing from my payroll calculation?**
Check three things: the employee must be **Active**, joined on or before the period end, and have a salary revision effective on the period end date. The excluded note names employees without salary.

**Can I pay part of a salary?**
No. Run payroll pays each employee the full net salary in one payment. Pay any extra amount as an advance, or fix the salary first.

**How do I correct a payroll run?**
Open the run, click **Delete run**, enter a reason, fix the data, then run payroll again for the month.

**How do I correct a wrong payment?**
Delete the payroll run and run payroll again. The app reverses the old payment automatically.

**How do I delete an advance?**
You do not delete it. Void it with a reason. It stays in history with a reversing cash entry.

**How do I delete an employee?**
Open the employee profile, click **Delete employee**, enter a reason and confirm. This removes the employee and all linked records permanently. For a normal exit, use **Change status** to **Resigned** or **Terminated** instead, so history stays.

**How do I delete a payroll run?**
Open the run, click **Delete run**, enter a reason and confirm. This removes the run and all linked records permanently. Then you can run payroll again for the month.

**Can I change last month's salary?**
No. Last month's paid payroll run never changes. Add a new salary revision with a new effective date; new payroll runs use it.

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
- One trained person can run the full month.
- Check the excluded list and flags after each run. If something is wrong, delete the run and run it again.
- Void wrong entries with a clear reason; never try to hide a mistake.
- Export a payroll register and cash statement each month for your records.
- Sign out when you leave a shared computer.

---

## 18. Monthly checklist (print this)

**One person can tick every line: HR Officer, Accounts Officer, CEO or Admin**
- [ ] Register new employees and set their salary revisions.
- [ ] Record advances and repayments.
- [ ] Set salary revisions and record advances.
- [ ] Open Payroll and click **Run payroll** for the month.
- [ ] Check the run, the excluded list and all flags.
- [ ] Print payslips.
- [ ] Export the payroll register and the cash account statement.

**Admin**
- [ ] Check users and roles when staff changes.

---

## 19. Known limits (as of December 2026)

- No file uploads (employee documents, payment proof).
- No email sending from the app (no self-service payslips). The **Forgot password?** flow sends its reset email through Supabase Auth, so the app address must be in the Supabase redirect list and email delivery must work.
- Payslips print through the browser only; there is no direct PDF download button.
- Reports export CSV only, not Excel or PDF.
- Payroll is one shot. There is no approval, finalize or reopen step. To correct a run, delete it and run payroll again.
- Deleting an employee or a payroll run is permanent. There is no restore button.
- No automatic part-month calculation for joining or leaving mid-month. The run flags the employee. Delete the run and adjust the salary revision before running again.
- Password reset links need the Supabase redirect URL and email setup. The fallback is an Admin reset from the Supabase dashboard.
- Cash and bank accounts are set up by the owner at installation (Main Cash and Bank Account). There is no screen to add accounts yet.
- Daily Expense, Materials/Fuel and Vehicle modules are separate projects and are not in this app.

### Screenshot coverage

The annotated screenshots in section 20 were captured from the running application with agent-browser. Red boxes and numbers point to screen controls; read the nearby labels and captions to follow each step. Employee names, contact details, account identities, and payroll amounts are masked in the screenshots.

This signed-in workspace has employees and advances, but no payroll runs. The guide includes screenshots of the available payroll setup, payment, payslip, and report pages. Payroll-period detail, payment entry, and generated payslip screens require a payroll run, so those screens are described in the walkthrough but are not shown with fabricated records.

## 20. Visual walkthrough and annotated screenshots

The screenshots are embedded beside the relevant instructions in sections 3, 6–14. Use these links to open an individual full-size image:

- Sign in: [01](assets/user-guide/01-sign-in.png)
- Create account: [02](assets/user-guide/02-create-account.png)
- Password reset: [03](assets/user-guide/03-password-reset.png)
- Dashboard and navigation: [04](assets/user-guide/04-dashboard.png)
- Employee list, registration, profile, salary history, employee advances, and payroll history: [05](assets/user-guide/05-employees.png), [06](assets/user-guide/06-employee-registration.png), [07](assets/user-guide/07-employee-profile.png), [08](assets/user-guide/08-salary-history.png), [09](assets/user-guide/09-salary-revision-dialog.png), [10](assets/user-guide/10-employee-advances.png), [11](assets/user-guide/11-employee-payroll-history.png)
- Advances and repayment: [12](assets/user-guide/12-advances.png), [13](assets/user-guide/13-record-advance-dialog.png), [31](assets/user-guide/31-advance-detail.png), [32](assets/user-guide/32-record-repayment-dialog.png), [33](assets/user-guide/33-void-advance-dialog.png)
- Payroll, payments, and payslips: [14](assets/user-guide/14-run-payroll.png), [15](assets/user-guide/15-payments.png), [16](assets/user-guide/16-payslips.png)
- Reports: [17 Payroll register](assets/user-guide/17-report-payroll-register.png), [18 Outstanding advances](assets/user-guide/18-report-outstanding-advances.png), [19 Payroll cost summary](assets/user-guide/19-report-cost-summary.png), [20 Unpaid salary](assets/user-guide/20-report-unpaid-salary.png), [21 Statutory deductions](assets/user-guide/21-report-statutory-deductions.png), [22 Salary payments register](assets/user-guide/22-report-payment-register.png), [23 Cash account statement](assets/user-guide/23-report-cash-statement.png), [24 Salary revision history](assets/user-guide/24-report-salary-revisions.png), [25 Employee directory](assets/user-guide/25-report-employee-directory.png)
- Settings: [26 Salary components](assets/user-guide/26-settings-components.png), [27 Add component](assets/user-guide/27-add-component-dialog.png), [28 Company details](assets/user-guide/28-company-details.png), [29 Users and roles](assets/user-guide/29-settings-users.png), [30 Assign roles](assets/user-guide/30-assign-roles-dialog.png)
