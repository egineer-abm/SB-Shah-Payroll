# Payroll 01 - Employee Master

Parent: Spec 03. Related: Spec 01 (RBAC/RLS), Spec 04 (attachments).

Implementation status (2026-12-26): Implemented as a static HTML/CSS/JS screen at hash routes `#/employees`, `#/employees/new` and `#/employees/<id>`. The list supports search (name, code, phone, department) and status filter, with no server pagination. **Photo and document uploads are deferred** (no Storage/attachments in the MVP). Sensitive fields are split into `employee_identity_data` (CNIC, date of birth) and `employee_bank_data` (bank name, account title, account number/IBAN); the form shows each section only with the matching permission. Employee codes auto-generate as `EMP-0001` or accept a manual code on create. Department and site are free text. Status changes record leaving date and reason and write audit events. Registration also offers the first salary revision in the same flow.

## Goal

One reliable employee record for payroll: who the employee is, what they do, where they work, when they joined or left, how they are paid and which private documents belong to them.

## Scope

In MVP: create, view, edit, deactivate/archive, search and filter employees; restricted sensitive data; photo and document attachments; status history by audit log.

Out of MVP: org chart, recruitment, disciplinary records, attendance, self-service profile editing.

## Profile fields

| Field | Required | Notes |
| --- | --- | --- |
| `employee_code` | Yes | Unique. Auto-generated `EMP-0001` from settings, or manual entry with duplicate check. Immutable after creation except by Super Admin with audit. |
| Full name | Yes | Legal name as on CNIC. |
| Father/guardian name | Per client | Optional field, shown on profile. |
| CNIC | Per client | Format `00000-0000000-0`. Stored in restricted table. Unique when present. |
| Date of birth | No | Stored in restricted table. |
| Phone | Yes | Primary contact. |
| Alternate phone, email | No | Basic validation. |
| Address | No | Free text or structured per client. |
| Emergency contact name and phone | No | Shown on profile. |
| Designation | Yes | Free text or configured list (OD-08). |
| Department | Yes | Free text or configured list (OD-08). |
| Site / project | No | Free text or configured list (OD-08). Used for grouping in payroll reports. |
| Employment type | Yes | `permanent`, `contract`, `probation`. Daily wage only if OD-18 approves it. |
| Joining date | Yes | Payslip and proration check use this date. |
| Probation end date | No | Must be on or after joining date. |
| Leaving date | On leaving status | Must be on or after joining date. |
| Status | Yes | See lifecycle below. Default `active`. |
| Payment preference | No | `cash`, `cheque`, `bank_transfer`. Default per company setting. |
| Bank name, account title, account number/IBAN | No | Stored in restricted table. Needed for bank transfer payment sheet. |
| Photo | No | Private Storage, image types only. |
| Documents | No | CNIC copy, appointment letter, contract, other. Private Storage, linked through `attachments`. |
| Notes | No | Internal notes. Not printed on payslips. |

Sensitive fields (CNIC, date of birth, bank details, photo, documents) are visible only to roles with the matching permission. See `07-security-audit.md`.

## Status lifecycle

| Status | Meaning | In payroll calculation? |
| --- | --- | --- |
| `active` | Working and paid through payroll | Yes, if joining date is on or before period end and no leaving date before period start |
| `on_leave` | Employment continues, pay handled by HR adjustment | No automatic inclusion; HR can add manual adjustment after inclusion is confirmed |
| `suspended` | Employment record active, salary held | No. Excluded and flagged in reports |
| `resigned` | Left the company | No future periods. Final period flagged for settlement (OD-21) |
| `terminated` | Employment ended by company | Same as resigned |
| `archived` | Duplicate or mistaken record, hidden from normal lists | Never |

Rules:

- Set leaving status together with leaving date. Leaving date cannot be before joining date.
- A resigned or terminated employee can be reactivated if leaving date is removed. Reactivation requires permission `employees.manage` and writes an audit event.
- Reactivation is blocked if the employee has a finalized final settlement or unless an authorized user confirms settlement is cancelled (OD-21).
- No hard delete when the employee is linked to any payroll, salary, advance or payment record. Archive is the delete substitute for unused records and requires Super Admin.
- Payroll calculation includes an eligible employee even if they later resign, as long as the period was already calculated. Finalized items are never changed by status changes.
- Every status change, leaving date change and sensitive-data change writes an audit event with actor, timestamp and reason (reason required for leave, terminate, archive and reactivate).

## Documents and photo

- Upload through `attachments` with record type `employee`.
- Private Storage bucket `employee-documents`. Download uses short-lived signed URLs.
- Validate extension, size (limit in settings) and server-side content type.
- Replacing a document keeps the old file as history and writes an audit event.
- Document types are labels only: `cnic`, `appointment_letter`, `contract`, `other`.

## Screens

| Screen | Contents and actions |
| --- | --- |
| `/payroll/employees` | Table: code, name, designation, department, site, status, joining date. Filters: status, department, site, employment type, joining date range. Search: name, code, phone. CNIC search only for permitted roles. Pagination. Primary action: Add employee. |
| `/payroll/employees/new` | Profile form with sections: Basic, Employment, Payment details, Documents. Salary is added after the employee is created. |
| `/payroll/employees/[id]` | Header with name, code, status and actions (Edit, Change status, Archive). Tabs: Profile, Salary history, Advances, Payroll history, Documents, Audit. Sensitive sections shown only with permission. |
| Status dialog | New status, leaving date when leaving, reason. Shows the payroll effect before confirm. |

## Validation

- Employee code unique, uppercase, no spaces.
- CNIC format and uniqueness when filled.
- Required fields checked on server and in database constraints.
- Joining date not in a closed payroll period? Creation is allowed; the employee is simply not eligible for past periods unless HR adds a manual item in an open period.
- Photo and document type and size limits.
- Server checks permission; RLS blocks direct unauthorized access.

## Tracer bullet

1. Create employee EMP-0001, active, joined 2026-01-01, designation Mason, department Operations.
2. Add restricted CNIC and bank details. HR sees them; Manager and Viewer do not get them from the API.
3. Upload a CNIC copy. Permitted user opens a signed URL; unpermitted user gets denied.
4. Search by name and by code; filter by status and department.
5. Change status to resigned with leaving date 2027-01-31 and reason. Employee appears in payroll history but not in a new February period. History stays visible.

## Tests

- Unit: profile validation, date rules, status transition rules.
- Integration: create/edit, archive block when referenced, document upload/access denial/replacement audit.
- RLS: HR can read and write sensitive fields; Accounts sees bank details only if `payroll.pay` permission includes it; Manager and Viewer cannot read sensitive data. (As built: `employee_identity_data` needs `employees.sensitive.view`, `employee_bank_data` needs `employees.bank.view`; Accounts has bank view, not CNIC/date-of-birth view.)
- E2E: create, search, edit, status change and document upload flow.

## Done when

- Employee create, view, edit, search, status change, archive and document flows work end to end.
- Sensitive data is restricted by RLS and checked on the server.
- History is preserved after leaving or archiving.
