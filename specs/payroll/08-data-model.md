# Payroll 08 - Data Model, Functions and Constraints

Parent: Spec 03. Related: Spec 00 (schema conventions), Spec 01 (audit), Payroll 01 to 07.

Implementation status (2027-01-01): `audit_logs` and `write_audit` are removed by `0010_remove_audit_log.sql`; audit references below are historical. Update `0011_simple_run_payroll.sql` adds `run_payroll` and salary fields on `register_employee`. Implemented with differences from this draft. The migrations in `supabase/migrations/` are authoritative; the "As-built data model" appendix at the end lists actual tables, columns and function signatures.

Conventions: UUID primary keys, `created_at`/`updated_at` timestamptz, `created_by`/`updated_by` user IDs, `NUMERIC(14,2)` for PKR money, dates for calendar dates, enums as PostgreSQL enums or check constraints, soft references never deleted when history exists. Migrations are in source control. Confirm table shapes against the existing cash ledger migration before build; adapt names only where the core schema already fixed them.

## Tables reused from Spec 00

`profiles`, `roles`, `permissions`, `user_roles`, `attachments`, `cash_accounts`, `cash_transactions`, `cash_transfers`, `audit_logs`, `app_settings`.

## New payroll tables

### `employees`

`id`, `employee_code` (unique, uppercase), `full_name`, `father_name` (nullable), `phone`, `email` (nullable), `address` (nullable), `emergency_contact_name` (nullable), `emergency_contact_phone` (nullable), `designation`, `department`, `site` (nullable, text or FK to sites when OD-08 confirms), `employment_type` (`permanent`, `contract`, `probation`), `joining_date`, `probation_end_date` (nullable), `leaving_date` (nullable), `status` (`active`, `on_leave`, `suspended`, `resigned`, `terminated`, `archived`), `payment_preference` (nullable), `photo_attachment_id` (nullable FK), `notes` (nullable), audit columns.

Checks: `leaving_date is null or leaving_date >= joining_date`; `probation_end_date is null or probation_end_date >= joining_date`; leaving status requires `leaving_date`, non-leaving status requires `leaving_date is null` unless corrected by function? Keep check for resigned/terminated: `status not in ('resigned','terminated') or leaving_date is not null`. Index: status, department, site, full_name trigram, employee_code unique.

### `employee_sensitive_data`

`employee_id` (PK, FK employees on delete restrict), `cnic` (nullable, unique when present, format check), `date_of_birth` (nullable), `bank_name` (nullable), `bank_account_title` (nullable), `bank_account_number` (nullable), `created_at`, `updated_at`, `updated_by`.

Separate table so RLS and column-level grants can separate CNIC/DOB from bank fields. No direct delete; values nulled only by archive rule with audit.

### `salary_components`

`id`, `code` (unique), `name`, `component_type` (`earning`, `deduction`), `calculation_method` (`fixed`, `percentage_of_basic`), `default_amount` (nullable), `default_percentage` (nullable), `is_statutory` (bool default false), `active` (bool default true), `display_order` (int), `notes` (nullable), audit columns.

Checks: fixed requires `default_amount is not null and default_amount >= 0 and default_percentage is null`; percentage requires `default_percentage is not null and default_percentage between 0 and 100 and default_amount is null`. Never hard delete components used by any revision.

### `salary_history`

`id`, `employee_id`, `effective_from`, `effective_to` (nullable, exclusive), `basic_salary` (`> 0`), `revision_reason`, `attachment_id` (nullable), `approved_by` (nullable), `approved_at` (nullable), audit columns.

Checks: `effective_to is null or effective_to > effective_from`. Constraint: no overlapping `daterange(effective_from, effective_to, '[)')` per employee (exclusion constraint with btree_gist). Index `(employee_id, effective_from desc)`.

### `salary_structure_lines`

`id`, `salary_history_id` (FK, on delete cascade only while unused), `component_id` (FK), `calculation_method` snapshot, `percentage_rate` (nullable), `amount` (resolved >= 0), audit columns.

Unique `(salary_history_id, component_id)`. Snapshot method and resolved amount at save.

### `salary_periods`

`id`, `period_code` (unique), `name`, `start_date`, `end_date`, `status` (`draft`, `calculated`, `submitted`, `approved`, `finalized`, `closed`), `calculated_at`, `calculated_by`, `submitted_at`, `submitted_by`, `approved_at`, `approved_by`, `finalized_at`, `finalized_by`, `closed_at`, `closed_by`, `reopen_count` (int default 0), `notes`, audit columns.

Checks: `period_code ~ '^\d{4}-\d{2}$'`; `start_date <= end_date`; no overlapping date ranges between non-void periods (exclusion constraint or trigger). Index status, start_date.

### `salary_items`

`id`, `period_id`, `employee_id`, `employee_code_snapshot`, `employee_name_snapshot`, `designation_snapshot`, `department_snapshot`, `site_snapshot` (nullable), `salary_history_id` (nullable when missing salary excluded? item exists only when salary found; keep FK nullable for snapshot), `basic_salary`, `total_earnings`, `total_deductions`, `total_advance_allocation`, `net_payable`, `total_paid` (default 0), `payment_status` (`unpaid`, `partially_paid`, `paid`), `status` (`active`, `voided`), `flags` (text[] or jsonb default empty: `mid_month_join`, `mid_month_leave`, `salary_changed_in_period`, `review_adjustments`, `negative_net`), audit columns.

Unique active `(period_id, employee_id)` (partial unique where status = 'active'). Checks: all totals >= 0 except net_payable >= 0 only when finalized? Keep net_payable may be negative in draft with flag; finalize function blocks. `total_paid >= 0 and total_paid <= net_payable`; `net_payable = total_earnings - total_deductions - total_advance_allocation` enforced by function and check at finalize. Index `(period_id)`, `(employee_id)`.

### `salary_item_lines`

`id`, `salary_item_id`, `line_type` (`basic`, `earning`, `deduction`, `advance_allocation`), `source` (`auto`, `manual`), `component_id` (nullable), `advance_allocation_id` (nullable), `description`, `category` (nullable, for manual adjustments), `quantity` (nullable), `rate` (nullable), `amount` (`> 0`), `reason` (nullable, required for manual), `created_by`, `created_at`.

Checks: `source = 'manual'` requires reason; `line_type = 'basic'` only auto and one per item (partial unique index); `source = 'auto'` for component lines requires `component_id`; `line_type = 'advance_allocation'` requires `advance_allocation_id` and matches the allocation amount for the item. Unique `(salary_item_id, component_id)` for auto component lines where component_id not null. Index `(salary_item_id)`.

### `employee_advances`

`id`, `advance_no` (unique), `employee_id`, `advance_date`, `amount` (`> 0`), `cash_account_id`, `payment_method`, `reference_no` (nullable), `notes` (nullable), `attachment_id` (nullable), `status` (`open`, `partially_allocated`, `closed`, `voided`), `cash_transaction_id` (unique, FK cash_transactions), `void_reason` (nullable), `voided_at`, `voided_by`, audit columns.

Checks: voided requires reason/time; non-voided must keep original amount and employee (immutable by trigger). Index `(employee_id, status, advance_date)`, `(advance_date)`.

### `advance_allocations`

`id`, `advance_id`, `employee_id`, `allocation_type` (`salary`, `direct_repayment`), `salary_item_id` (nullable), `cash_transaction_id` (nullable), `amount` (`> 0`), `status` (`active`, `reversed`), `reversed_at`, `reversed_by`, `reversal_reason` (nullable), `created_by`, `created_at`.

Checks: `salary` requires `salary_item_id is not null and cash_transaction_id is null`; `direct_repayment` requires `cash_transaction_id is not null and salary_item_id is null`. Partial unique: one active salary allocation per `(advance_id, salary_item_id)` where status = 'active'. Reversal requires reason, actor, time. Index `(advance_id, status)`, `(salary_item_id, status)`.

Outstanding is computed, not stored: `employee_advances.amount - sum(active allocations)`. Status kept in sync by functions and a constraint trigger that rejects any active total above principal.

### `salary_payments`

`id`, `payment_no` (unique), `employee_id`, `salary_item_id`, `period_id`, `payment_date`, `amount` (`> 0`), `payment_method`, `cash_account_id`, `reference_no`, `proof_attachment_id` (nullable), `notes` (nullable), `status` (`posted`, `voided`), `cash_transaction_id` (unique), `void_reason`, `voided_at`, `voided_by`, audit columns.

Checks: cheque/bank_transfer require `reference_no` when posted; voided requires reason/actor/time. Index `(salary_item_id, status)`, `(period_id)`, `(payment_date)`, `(cash_account_id)`.

### `salary_slips`

`id`, `slip_no` (unique), `salary_item_id`, `period_id`, `version` (int >= 1), `status` (`active`, `superseded`), `generated_at`, `generated_by`, `reason` (nullable for version > 1), `file_attachment_id` (nullable).

Unique `(salary_item_id, version)`; partial unique active slip per `salary_item_id` where status = 'active'.

### `payroll_idempotency_keys`

`key` (uuid PK), `operation` (text), `actor_id`, `result_table` (text), `result_id` (uuid), `request_hash`, `created_at`, `expires_at`.

Function-only table. Unique key; repeat returns stored result when operation and actor match. TTL per operation at least 24 hours; financial create operations keep keys long enough to cover client retries.

## Cash ledger link changes

Add or confirm in `cash_transactions`: `reference_type` (`employee_advance`, `advance_void`, `advance_repayment`, `advance_repayment_void`, `salary_payment`, `salary_payment_void`), `reference_id` (UUID), `idempotency_key` (unique when present). Index `(reference_type, reference_id)`. The payroll module never updates cash rows directly; it calls cash functions or inserts through the same transaction with matching permissions.

## Status summary

| Entity | Statuses |
| --- | --- |
| Employee | `active`, `on_leave`, `suspended`, `resigned`, `terminated`, `archived` |
| Salary period | `draft` -> `calculated` -> `submitted` -> `approved` -> `finalized` -> `closed`; `submitted` -> `calculated` (reject); `approved` -> `calculated` (cancel); `finalized` -> `calculated` (reopen, zero payments) |
| Salary item | `active`, `voided`; `payment_status`: `unpaid`, `partially_paid`, `paid` |
| Advance | `open`, `partially_allocated`, `closed`, `voided` |
| Allocation | `active`, `reversed` |
| Salary payment | `posted`, `voided` |
| Salary slip | `active`, `superseded` |

## Database functions (RPC)

All functions are `SECURITY DEFINER`, set a fixed `search_path`, check the caller's permission, lock affected rows and write audit events. Return stable record ID, status and validation errors.

| Function | Purpose |
| --- | --- |
| `create_employee_advance(employee_id, advance_date, amount, cash_account_id, payment_method, reference_no, notes, proof_id, idempotency_key)` | Validate, insert cash-out and advance atomically |
| `void_employee_advance(advance_id, reason, idempotency_key)` | Require no active allocations/repayments; post cash-in reversal; mark voided |
| `allocate_advance(advance_id, salary_item_id, amount, idempotency_key)` | Lock advance and draft item; create/validate active allocation; update status |
| `reverse_allocation(allocation_id, reason, idempotency_key)` | Allowed in draft payroll or by internal reopen/remove flow |
| `record_advance_repayment(advance_id, amount, repayment_date, cash_account_id, payment_method, reference_no, proof_id, idempotency_key)` | Direct repayment + cash-in entry |
| `void_advance_repayment(allocation_id, reason, idempotency_key)` | Reverse direct repayment + cash-out reversal |
| `calculate_payroll_period(period_id, idempotency_key)` | Build/update draft items, auto lines, flags and totals |
| `submit_payroll_period(period_id, idempotency_key)` | Require `calculated`; set `submitted`; audit and notify |
| `approve_payroll_period(period_id, idempotency_key)` | Require `submitted`; block negative net; set `approved` |
| `reject_payroll_period(period_id, reason, idempotency_key)` | Require `submitted`; set `calculated` with reason |
| `finalize_payroll_period(period_id, idempotency_key)` | Lock, validate, set `finalized`, record liability per OD-15, lock allocations |
| `reopen_payroll_period(period_id, reason, idempotency_key)` | Require zero posted payments; reverse allocations, remove liability, set `calculated` |
| `close_payroll_period(period_id, idempotency_key)` | Require all items paid; set `closed` |
| `add_payroll_adjustment(salary_item_id, line_type, description, category, amount, reason)` | Draft only; insert manual line, recalculate item totals |
| `remove_payroll_adjustment(line_id, reason)` | Draft only; delete manual line with audit, recalculate totals |
| `remove_payroll_item(salary_item_id, reason)` | Draft only after releasing allocations; mark voided or remove, audit |
| `record_salary_payment(salary_item_id, payment_date, amount, payment_method, cash_account_id, reference_no, proof_id, notes, idempotency_key)` | Validate finalized period and outstanding; insert payment + cash-out; update item paid status |
| `void_salary_payment(payment_id, reason, idempotency_key)` | Require finalized period; post cash-in reversal; update item paid status |
| `generate_salary_slip(salary_item_id, reason)` | Create new active slip version, supersede old one; return slip reference/file |
| `upsert_employee_salary(employee_id, effective_from, basic_salary, lines, reason, attachment_id)` | Validate no overlap, resolve component amounts, write revision and audit |
| `update_employee_sensitive_data(employee_id, fields, reason)` | Restricted write with masked audit values |

## Indexes

Add indexes on: `salary_history(employee_id, effective_from desc)`; `salary_periods(status)`; `salary_items(period_id, employee_id)` partial active; `salary_item_lines(salary_item_id)`; `employee_advances(employee_id, status)`, `(advance_date)`; `advance_allocations(advance_id, status)`, `(salary_item_id, status)`; `salary_payments(salary_item_id, status)`, `(period_id)`, `(payment_date)`; `salary_slips(salary_item_id, status)`; `salary_components(active)`; `cash_transactions(reference_type, reference_id)`. Search columns: employee name/code/phone trigram; advance_no, payment_no, period_code, slip_no unique indexes.

## Concurrency and transaction rules

- Multi-row financial writes happen inside one function call; if one statement fails, nothing is saved.
- Row locks: advance row for allocation/repayment/void; period row for state transitions and calculation; salary item row for payment and slip generation.
- Check constraints are the last line of defense; functions give clear error messages before hitting them.
- Direct table writes from clients are denied by RLS; all writes go through functions or server actions that call them.

## Done when

- Migrations create all tables, enums, checks, indexes, exclusion constraints and functions cleanly on a new database.
- Functions reject invalid status transitions, over-allocation, overpayment, duplicates and unauthorized callers in tests.
- ERD matches these tables and relationships (employees 1-many salary_history, salary_periods 1-many salary_items, employee_advances 1-many advance_allocations, salary_items 1-many salary_payments and salary_slips).

## As-built data model (migrations 0001-0005, 2026-12-27)

**Conventions:** no PostgreSQL enums are used; status/type domains are text with check constraints. Money is `numeric(14,2)`. Most tables carry `created_at`/`updated_at` and `created_by`/`updated_by`; `salary_slips`, `advance_allocations`, `employee_identity_data` and `employee_bank_data` carry only the audit columns shown in their definitions.

### Tables

- `profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, `app_settings` - auth profile mirror and RBAC. `handle_new_user` trigger inserts a profile on `auth.users` insert. `role_permissions` stores the seeded matrix (see 07 appendix).
- `employees` - `employee_code` unique (auto `EMP-0001` or supplied uppercase code), name, father name, phone, email, address, emergency contacts, designation, department, site, employment type, joining date, probation end, leaving date, status (`active`, `on_leave`, `suspended`, `resigned`, `terminated`, `archived`), payment preference, notes. **No photo/document columns.**
- `employee_identity_data` (PK/FK `employee_id`: cnic `00000-0000000-0` pattern, date_of_birth) and `employee_bank_data` (PK/FK `employee_id`: bank_name, bank_account_title, bank_account_number) - replace `employee_sensitive_data`.
- `salary_components` - code, name, type (`earning`/`deduction`), method (`fixed`/`percentage_of_basic`), default amount or percent (mutually exclusive), statutory flag, active, display order, notes.
- `salary_history` - employee, basic salary, effective_from, effective_to (nullable), reason; exclusion constraint `salary_history_no_overlap` prevents overlapping periods; basic > 0.
- `salary_structure_lines` - revision id, component, code/name/type snapshot, amount (>= 0).
- `salary_periods` - period_code `YYYY-MM` unique, name, start/end dates, status (`draft`, `calculated`, `submitted`, `approved`, `finalized`, `closed`), `last_calculation jsonb`, stage timestamps/users, reopen_count, notes. Rejection returns status to `calculated` and logs audit; no extra rejected column.
- `salary_items` - unique (period, employee); employee snapshot fields; basic_salary, total_earnings, total_deductions, total_advance_allocation, net_payable (check: earnings - deductions - advance allocation), total_paid (check: 0..net_payable), payment_status (`unpaid`, `partially_paid`, `paid`), status (`active`, `voided`), flags `text[]`.
- `salary_item_lines` - item, line_type (`basic`, `earning`, `deduction`; no advance line type, allocations are separate), source (`auto`, `manual`), component, component snapshots, description, category, amount (>= 0), reason. Manual adjustment lines are kept on recalculation.
- `cash_accounts` - name unique, account_type (`cash`, `bank`), opening_balance, active, notes. `cash_transactions` - immutable ledger rows: account, date, direction (`in`/`out`), amount (> 0), reference_type, reference_id, reference_no, description, created_by. `cash_transfers` is **not** created in this MVP.
- `cash_account_balances` - view (`security_invoker = true`) of opening balance plus posted in minus out per account. Opening balances are not editable in the UI (seeded at 0).
- `employee_advances` - advance_no unique `ADV-YYYYMM-####`, employee, date, amount (> 0), payment_method (`cash`, `cheque`, `bank_transfer`), cash_account_id, reference_no, notes, status (`outstanding`, `partially_allocated`, `settled`, `voided`), void fields. No proof attachment.
- `advance_allocations` - advance, allocation_type (`salary`, `direct_repayment`), nullable salary_item_id and cash_transaction_id with shape check, amount (> 0), status (`active`, `reversed`), reversal fields; partial unique index on `(advance_id, salary_item_id)` where active salary allocation; advance principal guard trigger.
- `salary_payments` - payment_no unique `PAY-YYYYMM-####`, salary_item_id, period_id, employee_id, payment_date, amount (> 0), payment_method, cash_account_id, reference_no, notes, status (`posted`, `voided`), void fields, request_id. No proof attachment.
- `salary_slips` - slip_no unique `SLIP-<period_code>-<employee_code>-V<version>`, salary_item_id, period_id, version, status (`active`, `superseded`), generated_at/by, reason; unique active slip per item.
- `payroll_request_keys` (not `payroll_idempotency_keys`) - request_id uuid PK, operation, result_id, created_at.
- `audit_logs` - bigserial id, occurred_at, actor_id/email, action, module, table_name, record_id, record_reference, reason, details jsonb; append-only grants.
- **Not created in this MVP:** `attachments`, `expense_records`, `receipt_records`, `suppliers`, `materials`, `material_purchases`, `material_purchase_items`, `material_payments`, `inventory_movements`, `vehicles`, `fuel_records`, `approvals`, `cash_transfers`, `sites`.

### Internal functions (`0002_functions_policies.sql`)

`set_updated_at`, `has_permission`, `has_payroll_read`, `write_audit`, `post_cash_entry`, `refresh_advance_status`, `recalculate_salary_item`, `claim_request`, `finish_request`, `enforce_advance_limit` (trigger), `handle_new_user` (trigger).

### RPCs (`0003_rpc.sql`)

`bootstrap_first_admin()`, `get_my_access()`, `list_users()`, `set_user_roles(p_email, p_roles)`, `register_employee(p_employee, p_identity, p_bank)`, `update_employee(p_employee_id, p_employee)`, `update_employee_sensitive_data(p_employee_id, p_identity, p_bank)`, `change_employee_status(p_employee_id, p_status, p_leaving_date, p_reason)`, `upsert_salary_component(p_component)`, `set_salary_revision(p_employee_id, p_effective_from, p_basic_salary, p_lines, p_reason)`, `create_payroll_period(p_period_code, p_start_date, p_end_date, p_name, p_notes)`, `calculate_payroll_period(p_period_id)`, `add_payroll_adjustment(p_salary_item_id, p_line_type, p_description, p_category, p_amount, p_reason)`, `remove_payroll_adjustment(p_line_id, p_reason)`, `remove_draft_payroll_item(p_salary_item_id, p_reason)`, `submit_payroll_period(p_period_id)`, `approve_payroll_period(p_period_id)`, `reject_payroll_period(p_period_id, p_reason)`, `finalize_payroll_period(p_period_id, p_request_id)`, `reopen_payroll_period(p_period_id, p_reason)`, `close_payroll_period(p_period_id)`, `create_employee_advance(p_employee_id, p_advance_date, p_amount, p_cash_account_id, p_payment_method, p_reference_no, p_notes, p_request_id)`, `void_employee_advance(p_advance_id, p_reason)`, `set_salary_advance_allocation(p_advance_id, p_salary_item_id, p_amount)`, `reverse_advance_allocation(p_allocation_id, p_reason)`, `record_advance_repayment(p_advance_id, p_amount, p_repayment_date, p_cash_account_id, p_payment_method, p_reference_no, p_notes)`, `void_advance_repayment(p_allocation_id, p_reason)`, `record_salary_payment(p_salary_item_id, p_payment_date, p_amount, p_payment_method, p_cash_account_id, p_reference_no, p_notes, p_request_id)`, `void_salary_payment(p_payment_id, p_reason)`, `generate_salary_slip(p_salary_item_id, p_reason)`, `update_payroll_setting(p_key, p_value)`, `get_payroll_dashboard()`, `log_report_export(p_report, p_filters, p_row_count)`.

Signatures above are simplified (types omitted); see `supabase/migrations/0003_rpc.sql` for exact parameter names and defaults. `upsert_employee_salary` from the draft above is implemented as `set_salary_revision`.
