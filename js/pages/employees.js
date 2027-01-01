import { rpc, fetchRows, fetchOne } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, openModal, confirmAction, toast, optionsHtml } from '../lib/dom.js';
import { money, formatDate, todayKarachi, humanStatus } from '../lib/format.js';
import { validateEmployee, buildSalaryPreview } from '../lib/validation.js';
import { statusBadge, flagBadges, paymentMethodLabel } from '../lib/ui.js';

const statusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'on_leave', label: 'On leave' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'resigned', label: 'Resigned' },
  { value: 'terminated', label: 'Terminated' },
  { value: 'archived', label: 'Archived' },
];
const typeOptions = [
  { value: 'permanent', label: 'Permanent' },
  { value: 'contract', label: 'Contract' },
  { value: 'probation', label: 'Probation' },
];
const paymentOptions = [
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'bank_transfer', label: 'Bank transfer' },
];

function textValue(value) {
  return value === null || value === undefined ? '' : String(value);
}

function cnicPatternListeners(form) {
  const input = form.querySelector('[name="cnic"]');
  if (!input) return;
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '').slice(0, 13);
    let formatted = digits;
    if (digits.length > 5) formatted = `${digits.slice(0, 5)}-${digits.slice(5)}`;
    if (digits.length > 12) formatted = `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
    input.value = formatted;
  });
}

function showFieldErrors(container, errors) {
  container.querySelectorAll('[data-error-for]').forEach((node) => node.remove());
  container.querySelectorAll('[aria-invalid="true"]').forEach((node) => node.removeAttribute('aria-invalid'));
  for (const [name, message] of Object.entries(errors)) {
    const input = container.querySelector(`[name="${name}"]`);
    if (!input) continue;
    input.setAttribute('aria-invalid', 'true');
    const error = document.createElement('p');
    error.className = 'field-error';
    error.dataset.errorFor = name;
    error.textContent = message;
    input.closest('.field')?.appendChild(error);
  }
}

export async function renderEmployeeList(container, params, query, ctx) {
  if (!ctx.access.can('employees.view')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view employees.');
    return;
  }
  container.innerHTML = loadingHtml('Loading employees...');
  let employees;
  try {
    employees = await fetchRows('employees', { orderBy: 'full_name' });
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load employees</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const canManage = ctx.access.can('employees.manage');
  const state = { search: query.search || '', status: query.status || '' };

  const render = () => {
    const term = state.search.trim().toLowerCase();
    const filtered = employees.filter((employee) => {
      if (state.status && employee.status !== state.status) return false;
      if (!term) return true;
      return [employee.full_name, employee.employee_code, employee.phone, employee.designation, employee.department, employee.site]
        .some((value) => String(value || '').toLowerCase().includes(term));
    });
    const rows = filtered.map((employee) => `
      <tr class="row-click" data-href="#/employees/${escapeHtml(employee.id)}">
        <td><span class="code">${escapeHtml(employee.employee_code)}</span></td>
        <td><div class="cell-main">${escapeHtml(employee.full_name)}</div><div class="cell-sub">${escapeHtml(employee.phone || '')}</div></td>
        <td>${escapeHtml(employee.designation)}</td>
        <td>${escapeHtml(employee.department)}${employee.site ? `<div class="cell-sub">${escapeHtml(employee.site)}</div>` : ''}</td>
        <td>${statusBadge(employee.status)}</td>
        <td>${escapeHtml(formatDate(employee.joining_date))}</td>
        <td class="actions"><a class="btn btn-sm" href="#/employees/${escapeHtml(employee.id)}">Open</a></td>
      </tr>`).join('');

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Employees</h1>
          <p class="page-sub">${escapeHtml(String(employees.length))} registered employee(s). Search by name, code, phone or department.</p>
        </div>
        <div class="page-actions">
          ${canManage ? '<a class="btn btn-primary" href="#/employees/new">Register employee</a>' : ''}
        </div>
      </div>
      <div class="filter-bar">
        <div class="field grow">
          <label for="employee-search">Search</label>
          <input class="input" id="employee-search" type="search" placeholder="Name, code, phone, department" value="${escapeHtml(state.search)}">
        </div>
        <div class="field">
          <label for="employee-status">Status</label>
          <select class="select" id="employee-status">${optionsHtml(statusOptions, state.status, 'All statuses')}</select>
        </div>
      </div>
      ${employees.length === 0
    ? emptyState('No employees yet', 'Register the first employee, then add the salary structure.', canManage ? '<a class="btn btn-primary" href="#/employees/new">Register employee</a>' : '')
    : `<div class="table-wrap">
          <table class="data">
            <thead><tr><th>Code</th><th>Employee</th><th>Designation</th><th>Department</th><th>Status</th><th>Joined</th><th></th></tr></thead>
            <tbody>${rows || '<tr><td colspan="7" class="empty-cell">No employees match these filters.</td></tr>'}</tbody>
          </table>
        </div>`}`;

    const searchInput = container.querySelector('#employee-search');
    searchInput.addEventListener('input', () => {
      state.search = searchInput.value;
      render();
      const next = container.querySelector('#employee-search');
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    });
    container.querySelector('#employee-status').addEventListener('change', (event) => {
      state.status = event.target.value;
      render();
    });
    container.querySelectorAll('tr[data-href]').forEach((row) => {
      row.addEventListener('click', (event) => {
        if (event.target.closest('a, button')) return;
        window.location.hash = row.dataset.href;
      });
    });
  };
  render();
}

export async function renderEmployeeForm(container, params, query, ctx) {
  if (!ctx.access.can('employees.manage')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot register or edit employees.');
    return;
  }
  const editing = Boolean(params.id);
  let employee = { status: 'active', employment_type: 'permanent', joining_date: todayKarachi(), payment_preference: '' };
  let identity = {};
  let bank = {};
  if (editing) {
    container.innerHTML = loadingHtml('Loading employee...');
    try {
      const found = await fetchOne('employees', { filters: { id: params.id } });
      if (!found) throw new Error('Employee not found or you do not have access.');
      employee = found;
      if (ctx.access.can('employees.sensitive.view')) {
        identity = (await fetchOne('employee_identity_data', { filters: { employee_id: params.id } })) || {};
      }
      if (ctx.access.can('employees.bank.view')) {
        bank = (await fetchOne('employee_bank_data', { filters: { employee_id: params.id } })) || {};
      }
    } catch (error) {
      container.innerHTML = `<div class="state state-error"><strong>Could not load employee</strong><span>${escapeHtml(error.message)}</span></div>`;
      return;
    }
  }

  const canSensitive = ctx.access.can('employees.sensitive.view');
  const canBank = ctx.access.can('employees.bank.view');
  const cancelHref = editing ? `#/employees/${employee.id}` : '#/employees';

  container.innerHTML = `
    <a class="crumb" href="${cancelHref}">${editing ? 'Back to employee' : 'Back to employees'}</a>
    <div class="page-head">
      <div>
        <h1>${editing ? 'Edit employee' : 'Register employee'}</h1>
        <p class="page-sub">${editing ? `Update the profile of ${escapeHtml(employee.full_name)}.` : 'Add the employee profile and monthly salary in one step. The salary is saved once and used for every payroll run.'}</p>
      </div>
    </div>
    <form id="employee-form" class="panel panel-pad" novalidate>
      <div id="employee-form-error" class="form-error" role="alert" hidden></div>

      <div class="form-section">
        <div class="form-section-head"><h3>Personal details</h3><p>Shown on the profile and used on payroll records.</p></div>
        <div class="form-grid">
          <div class="field"><label for="full_name">Full name <span class="req">*</span></label><input class="input" id="full_name" name="full_name" value="${escapeHtml(textValue(employee.full_name))}" required></div>
          <div class="field"><label for="father_name">Father or guardian name</label><input class="input" id="father_name" name="father_name" value="${escapeHtml(textValue(employee.father_name))}"></div>
          <div class="field"><label for="phone">Phone <span class="req">*</span></label><input class="input" id="phone" name="phone" value="${escapeHtml(textValue(employee.phone))}" required></div>
          <div class="field"><label for="email">Email</label><input class="input" id="email" name="email" type="email" value="${escapeHtml(textValue(employee.email))}"></div>
          ${canSensitive ? `
          <div class="field"><label for="cnic">CNIC</label><input class="input" id="cnic" name="cnic" inputmode="numeric" placeholder="00000-0000000-0" value="${escapeHtml(textValue(identity.cnic))}"><span class="hint">Stored in a restricted table. Visible only to permitted roles.</span></div>
          <div class="field"><label for="date_of_birth">Date of birth</label><input class="input" id="date_of_birth" name="date_of_birth" type="date" value="${escapeHtml(textValue(identity.date_of_birth))}"></div>` : ''}
          <div class="field span-2"><label for="address">Address</label><input class="input" id="address" name="address" value="${escapeHtml(textValue(employee.address))}"></div>
          <div class="field"><label for="emergency_contact_name">Emergency contact name</label><input class="input" id="emergency_contact_name" name="emergency_contact_name" value="${escapeHtml(textValue(employee.emergency_contact_name))}"></div>
          <div class="field"><label for="emergency_contact_phone">Emergency contact phone</label><input class="input" id="emergency_contact_phone" name="emergency_contact_phone" value="${escapeHtml(textValue(employee.emergency_contact_phone))}"></div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-head"><h3>Employment</h3><p>Eligibility for payroll uses status, joining date and leaving date.</p></div>
        <div class="form-grid form-grid-3">
          <div class="field"><label for="employee_code">Employee code ${editing ? '' : '<span class="hint">(optional)</span>'}</label><input class="input code" id="employee_code" name="employee_code" value="${escapeHtml(textValue(employee.employee_code))}" ${editing ? 'disabled' : 'placeholder="Auto: EMP-0001"'}>${editing ? '' : '<span class="hint">Leave blank to generate the next code.</span>'}</div>
          <div class="field"><label for="designation">Designation <span class="req">*</span></label><input class="input" id="designation" name="designation" value="${escapeHtml(textValue(employee.designation))}" required></div>
          <div class="field"><label for="department">Department <span class="req">*</span></label><input class="input" id="department" name="department" value="${escapeHtml(textValue(employee.department))}" required></div>
          <div class="field"><label for="site">Site or project</label><input class="input" id="site" name="site" value="${escapeHtml(textValue(employee.site))}"></div>
          <div class="field"><label for="employment_type">Employment type <span class="req">*</span></label><select class="select" id="employment_type" name="employment_type">${optionsHtml(typeOptions, employee.employment_type)}</select></div>
          <div class="field"><label for="joining_date">Joining date <span class="req">*</span></label><input class="input" id="joining_date" name="joining_date" type="date" value="${escapeHtml(textValue(employee.joining_date))}" required></div>
          <div class="field"><label for="probation_end_date">Probation end date</label><input class="input" id="probation_end_date" name="probation_end_date" type="date" value="${escapeHtml(textValue(employee.probation_end_date))}"></div>
          <div class="field"><label for="payment_preference">Payment preference</label><select class="select" id="payment_preference" name="payment_preference">${optionsHtml(paymentOptions, employee.payment_preference, 'Not set')}</select></div>
          ${editing ? '' : `<div class="field"><label for="status">Starting status</label><select class="select" id="status" name="status">${optionsHtml(statusOptions.slice(0, 3), employee.status)}</select></div>`}
          <div class="field span-2"><label for="notes">Internal notes</label><textarea class="textarea" id="notes" name="notes">${escapeHtml(textValue(employee.notes))}</textarea><span class="hint">Not printed on payslips.</span></div>
        </div>
      </div>

      ${editing ? '' : `
      <div class="form-section">
        <div class="form-section-head"><h3>Salary</h3><p>Set the monthly salary once. You can change it later from the Salary history tab.</p></div>
        <div class="form-grid">
          <div class="field"><label for="basic_salary">Basic salary (PKR) <span class="req">*</span></label><input class="input input-num" id="basic_salary" name="basic_salary" type="number" step="0.01" min="0.01" placeholder="For example 30000" required></div>
          <div class="field"><label for="gross_salary">Gross salary (PKR) <span class="req">*</span></label><input class="input input-num" id="gross_salary" name="gross_salary" type="number" step="0.01" min="0.01" placeholder="For example 40000" required><span class="hint">Total monthly salary before advances and deductions. It must be equal to or more than the basic salary.</span></div>
        </div>
        <p class="hint">Payroll pays the gross salary minus open advances and other deductions. If gross is more than basic, the difference is saved as an allowance.</p>
      </div>`}

      ${canBank ? `
      <div class="form-section">
        <div class="form-section-head"><h3>Bank details</h3><p>Restricted to roles with bank access. Used for bank transfer payment sheets.</p></div>
        <div class="form-grid form-grid-3">
          <div class="field"><label for="bank_name">Bank name</label><input class="input" id="bank_name" name="bank_name" value="${escapeHtml(textValue(bank.bank_name))}"></div>
          <div class="field"><label for="bank_account_title">Account title</label><input class="input" id="bank_account_title" name="bank_account_title" value="${escapeHtml(textValue(bank.bank_account_title))}"></div>
          <div class="field"><label for="bank_account_number">Account number or IBAN</label><input class="input" id="bank_account_number" name="bank_account_number" value="${escapeHtml(textValue(bank.bank_account_number))}"></div>
        </div>
      </div>` : ''}

      <div class="form-actions">
        <a class="btn" href="${cancelHref}">Cancel</a>
        <button class="btn btn-primary" type="submit" id="employee-save">${editing ? 'Save changes' : 'Register employee'}</button>
      </div>
    </form>`;

  const form = container.querySelector('#employee-form');
  cnicPatternListeners(form);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorBox = container.querySelector('#employee-form-error');
    errorBox.hidden = true;
    const values = Object.fromEntries(new FormData(form).entries());
    const errors = validateEmployee(values);
    if (!editing) {
      const basic = values.basic_salary === '' ? NaN : Number(values.basic_salary);
      const gross = values.gross_salary === '' ? NaN : Number(values.gross_salary);
      if (!Number.isFinite(basic) || basic <= 0) errors.basic_salary = 'Enter a basic salary greater than zero.';
      if (!Number.isFinite(gross) || gross <= 0) errors.gross_salary = 'Enter a gross salary greater than zero.';
      else if (Number.isFinite(basic) && gross < basic) errors.gross_salary = 'Gross salary cannot be less than basic salary.';
    }
    showFieldErrors(form, errors);
    if (Object.keys(errors).length) {
      errorBox.textContent = 'Check the highlighted fields.';
      errorBox.hidden = false;
      return;
    }
    const payload = {
      full_name: values.full_name.trim(),
      father_name: values.father_name.trim(),
      phone: values.phone.trim(),
      email: values.email.trim(),
      address: values.address.trim(),
      emergency_contact_name: values.emergency_contact_name.trim(),
      emergency_contact_phone: values.emergency_contact_phone.trim(),
      designation: values.designation.trim(),
      department: values.department.trim(),
      site: values.site.trim(),
      employment_type: values.employment_type,
      joining_date: values.joining_date,
      probation_end_date: values.probation_end_date || null,
      payment_preference: values.payment_preference || null,
      notes: values.notes.trim(),
    };
    if (!editing) {
      payload.employee_code = values.employee_code.trim();
      payload.status = values.status || 'active';
      payload.basic_salary = Number(values.basic_salary);
      payload.gross_salary = Number(values.gross_salary);
    }
    const button = container.querySelector('#employee-save');
    button.disabled = true;
    button.textContent = 'Saving...';
    try {
      let employeeId = employee.id;
      if (editing) {
        await rpc('update_employee', { p_employee_id: employee.id, p_employee: payload });
        const identityPayload = canSensitive ? { cnic: values.cnic.trim() || null, date_of_birth: values.date_of_birth || null } : null;
        const bankPayload = canBank ? {
          bank_name: values.bank_name.trim() || null,
          bank_account_title: values.bank_account_title.trim() || null,
          bank_account_number: values.bank_account_number.trim() || null,
        } : null;
        if (identityPayload || bankPayload) {
          await rpc('update_employee_sensitive_data', { p_employee_id: employee.id, p_identity: identityPayload, p_bank: bankPayload });
        }
        toast('Employee updated.', 'success');
      } else {
        const identityPayload = canSensitive ? { cnic: values.cnic.trim() || null, date_of_birth: values.date_of_birth || null } : {};
        const bankPayload = canBank ? {
          bank_name: values.bank_name.trim() || null,
          bank_account_title: values.bank_account_title.trim() || null,
          bank_account_number: values.bank_account_number.trim() || null,
        } : {};
        employeeId = await rpc('register_employee', { p_employee: payload, p_identity: identityPayload, p_bank: bankPayload });
        toast('Employee registered with salary.', 'success');
      }
      window.location.hash = `#/employees/${employeeId}`;
    } catch (error) {
      errorBox.textContent = error.message || 'Could not save the employee.';
      errorBox.hidden = false;
      button.disabled = false;
      button.textContent = editing ? 'Save changes' : 'Register employee';
      errorBox.scrollIntoView({ block: 'nearest' });
    }
  });
}

async function deleteEmployee(employee) {
  const result = await confirmAction({
    title: 'Delete this employee permanently?',
    message: `This removes ${employee.full_name} (${employee.employee_code}) and all related records: salary history, advances, payroll items, payslips, payments and linked cash entries. This cannot be undone.`,
    confirmLabel: 'Delete employee',
    danger: true,
    requireReason: true,
    reasonLabel: 'Reason for deletion',
  });
  if (!result.confirmed) return;
  try {
    await rpc('delete_employee', { p_employee_id: employee.id, p_reason: result.reason });
    toast('Employee deleted.', 'success');
    window.location.hash = '#/employees';
  } catch (error) {
    toast(error.message || 'Could not delete the employee.', 'error');
  }
}

function changeStatusModal(ctx, employee, reload) {
  const options = statusOptions.filter((option) => !(employee.status === 'archived' && option.value === 'archived'));
  const body = `
    <div class="inline-note">
      Current status: <strong>${escapeHtml(humanStatus(employee.status))}</strong>. A change affects future payroll calculations only. Finalized payroll is never changed.
    </div>
    <div class="field">
      <label for="status-new">New status <span class="req">*</span></label>
      <select class="select" id="status-new" name="status">${optionsHtml(options, employee.status === 'archived' ? 'active' : employee.status)}</select>
    </div>
    <div class="field" id="leaving-field" hidden>
      <label for="status-leaving">Leaving date <span class="req">*</span></label>
      <input class="input" id="status-leaving" name="leaving_date" type="date">
      <span class="hint">The employee stays in payroll history. Future periods exclude them.</span>
    </div>
    <div class="field">
      <label for="status-reason">Reason <span class="req">*</span></label>
      <textarea class="textarea" id="status-reason" name="reason" required></textarea>
    </div>`;
  openModal({
    title: 'Change employee status',
    body,
    submitLabel: 'Update status',
    onMount: (dialog) => {
      const select = dialog.querySelector('#status-new');
      const leavingField = dialog.querySelector('#leaving-field');
      const leavingInput = dialog.querySelector('#status-leaving');
      const toggle = () => {
        const needsDate = ['resigned', 'terminated'].includes(select.value);
        leavingField.hidden = !needsDate;
        leavingInput.required = needsDate;
      };
      select.addEventListener('change', toggle);
      toggle();
    },
    onSubmit: async (form) => {
      const status = form.get('status');
      const leaving = form.get('leaving_date') || null;
      const reason = String(form.get('reason') || '').trim();
      if (['resigned', 'terminated'].includes(status) && !leaving) throw new Error('Enter a leaving date for resigned or terminated status.');
      if (!reason) throw new Error('Enter a reason for the status change.');
      await rpc('change_employee_status', { p_employee_id: employee.id, p_status: status, p_leaving_date: leaving, p_reason: reason });
      toast('Employee status updated.', 'success');
      reload();
      return true;
    },
  });
}

function salaryRevisionModal(ctx, employee, components, reload, revision = null) {
  const editing = Boolean(revision);
  const existingLines = editing ? (revision.salary_structure_lines || []) : [];
  const lineFor = (componentId) => existingLines.find((line) => line.component_id === componentId);
  const formComponents = editing
    ? components.filter((component) => component.active || lineFor(component.id))
    : components.filter((component) => component.active);
  const rowHtml = formComponents.map((component) => {
    const percentage = component.calculation_method === 'percentage_of_basic';
    const existing = editing ? lineFor(component.id) : null;
    const defaultValue = existing
      ? (percentage ? (existing.percentage_rate ?? '') : (existing.amount ?? ''))
      : (percentage ? (component.default_percentage ?? '') : (component.default_amount ?? ''));
    const inactiveNote = component.active ? '' : ', inactive';
    return `
      <tr data-component-row="${escapeHtml(component.id)}">
        <td><div class="cell-main">${escapeHtml(component.name)}</div><div class="cell-sub">${escapeHtml(component.component_type === 'earning' ? 'Earning' : 'Deduction')}${component.is_statutory ? ', statutory' : ''}${inactiveNote}</div></td>
        <td class="num">
          ${percentage
    ? `<input class="input input-sm input-num" style="max-width:110px" data-component="${escapeHtml(component.id)}" data-kind="percentage" type="number" step="0.01" min="0" max="100" value="${escapeHtml(String(defaultValue))}" aria-label="${escapeHtml(component.name)} percentage">`
    : `<input class="input input-sm input-num" style="max-width:130px" data-component="${escapeHtml(component.id)}" data-kind="fixed" type="number" step="0.01" min="0" value="${escapeHtml(String(defaultValue))}" aria-label="${escapeHtml(component.name)} amount">`}
        </td>
        <td class="num"><span class="hint" data-preview="${escapeHtml(component.id)}">—</span></td>
      </tr>`;
  }).join('');

  const body = `
    <div class="form-grid">
      <div class="field"><label for="revision-from">Effective from <span class="req">*</span></label><input class="input" id="revision-from" name="effective_from" type="date" value="${escapeHtml(editing ? revision.effective_from : todayKarachi())}" required></div>
      <div class="field"><label for="revision-basic">Basic salary (PKR) <span class="req">*</span></label><input class="input input-num" id="revision-basic" name="basic_salary" type="number" step="0.01" min="0.01" value="${editing ? escapeHtml(String(revision.basic_salary ?? '')) : ''}" required></div>
      <div class="field span-2"><label for="revision-reason">Revision reason</label><input class="input" id="revision-reason" name="revision_reason" value="${editing ? escapeHtml(String(revision.revision_reason ?? '')) : ''}" placeholder="Annual review, promotion, joining salary"></div>
    </div>
    <div>
      <h3 class="subsection-title">Salary components</h3>
      ${formComponents.length ? `
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Component</th><th class="num">Rate or amount</th><th class="num">Computed amount</th></tr></thead>
            <tbody>${rowHtml}</tbody>
          </table>
        </div>` : '<p class="hint">No active salary components. Add them in Settings first.</p>'}
    </div>
    <div class="summary-strip" style="margin-bottom:0">
      <div class="summary-item"><div class="summary-label">Gross earnings</div><div class="summary-value" id="preview-gross">PKR 0.00</div></div>
      <div class="summary-item"><div class="summary-label">Total deductions</div><div class="summary-value" id="preview-deductions">PKR 0.00</div></div>
      <div class="summary-item"><div class="summary-label">Net before advances</div><div class="summary-value" id="preview-net">PKR 0.00</div></div>
    </div>
    <p class="hint">${editing
      ? 'Saving updates this revision and closes any earlier revision that overlaps the new date. Calculated periods are recalculated. Finalized or closed payroll is never changed.'
      : 'Saving closes any earlier revision that overlaps this effective date. Revisions used by finalized payroll are never edited.'}</p>`;

  openModal({
    title: editing ? 'Edit salary revision' : 'Add salary revision',
    size: 'wide',
    body,
    submitLabel: editing ? 'Save changes' : 'Save revision',
    onMount: (dialog) => {
      const basicInput = dialog.querySelector('#revision-basic');
      const updatePreview = () => {
        const basic = Number(basicInput.value) || 0;
        const inputs = {};
        for (const input of dialog.querySelectorAll('[data-component]')) {
          const value = input.value === '' ? null : Number(input.value);
          inputs[input.dataset.component] = input.dataset.kind === 'percentage' ? { percentage_rate: value } : { amount: value };
        }
        const preview = buildSalaryPreview(basic, formComponents, inputs);
        for (const row of preview.rows) {
          const node = dialog.querySelector(`[data-preview="${row.component_id}"]`);
          if (node) node.textContent = money(row.amount, { currency: false });
        }
        dialog.querySelector('#preview-gross').textContent = money(preview.total_earnings);
        dialog.querySelector('#preview-deductions').textContent = money(preview.total_deductions);
        dialog.querySelector('#preview-net').textContent = money(preview.net_before_advances);
      };
      dialog.addEventListener('input', updatePreview);
      updatePreview();
    },
    onSubmit: async (form, dialog) => {
      const basic = Number(form.get('basic_salary'));
      if (!form.get('effective_from')) throw new Error('Choose the effective from date.');
      if (!Number.isFinite(basic) || basic <= 0) throw new Error('Basic salary must be greater than zero.');
      const lines = [];
      for (const component of formComponents) {
        const input = dialog.querySelector(`[data-component="${component.id}"]`);
        const value = input.value === '' ? null : Number(input.value);
        if (value !== null && (!Number.isFinite(value) || value < 0)) throw new Error(`Enter a valid value for ${component.name}.`);
        if (value === null && component.calculation_method === 'fixed' && component.default_amount === null) throw new Error(`Enter an amount for ${component.name}.`);
        if (value === null && component.calculation_method === 'percentage_of_basic' && component.default_percentage === null) throw new Error(`Enter a percentage for ${component.name}.`);
        lines.push(component.calculation_method === 'percentage_of_basic'
          ? { component_id: component.id, percentage_rate: value }
          : { component_id: component.id, amount: value });
      }
      const payload = {
        p_effective_from: form.get('effective_from'),
        p_basic_salary: basic,
        p_lines: lines,
        p_reason: String(form.get('revision_reason') || '').trim() || null,
      };
      if (editing) {
        await rpc('update_salary_revision', { p_revision_id: revision.id, ...payload });
      } else {
        await rpc('set_salary_revision', { p_employee_id: employee.id, ...payload });
      }
      toast(editing ? 'Salary revision updated.' : 'Salary revision added.', 'success');
      reload();
      return true;
    },
  });
}

function revisionTotals(revision) {
  const lines = revision.salary_structure_lines || [];
  const earningLines = lines.filter((line) => line.component_type_snapshot === 'earning');
  const deductionLines = lines.filter((line) => line.component_type_snapshot === 'deduction');
  const gross = Number(revision.basic_salary) + earningLines.reduce((sum, line) => sum + Number(line.amount), 0);
  const deductions = deductionLines.reduce((sum, line) => sum + Number(line.amount), 0);
  return { lines, gross, deductions, net: gross - deductions };
}

export async function renderEmployeeDetail(container, params, query, ctx) {
  if (!ctx.access.can('employees.view')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view employees.');
    return;
  }
  container.innerHTML = loadingHtml('Loading employee...');
  const canManage = ctx.access.can('employees.manage');
  const canSensitive = ctx.access.can('employees.sensitive.view');
  const canBank = ctx.access.can('employees.bank.view');
  const canSalary = ctx.access.can('payroll.salary.view');
  const canSalaryManage = ctx.access.can('payroll.salary.manage');
  const canSlips = ctx.access.can('payroll.slips.view');
  const canAnyPayroll = ctx.access.canAny('payroll.salary.view', 'payroll.pay', 'payroll.slips.view', 'payroll.reports.view');

  let employee;
  try {
    employee = await fetchOne('employees', { filters: { id: params.id } });
    if (!employee) throw new Error('Employee not found or you do not have access.');
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load employee</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const safe = async (promise) => {
    try { return await promise; } catch { return []; }
  };
  const [identity, bank, revisions, components, advances, items] = await Promise.all([
    canSensitive ? safe(fetchOne('employee_identity_data', { filters: { employee_id: employee.id } })) : Promise.resolve(null),
    canBank ? safe(fetchOne('employee_bank_data', { filters: { employee_id: employee.id } })) : Promise.resolve(null),
    canSalary ? safe(fetchRows('salary_history', { select: '*, salary_structure_lines(*)', orderBy: 'effective_from', ascending: false, filters: { employee_id: employee.id } })) : Promise.resolve([]),
    canSalary ? safe(fetchRows('salary_components', { orderBy: 'display_order' })) : Promise.resolve([]),
    ctx.access.canAny('payroll.advances.view', 'payroll.salary.view', 'payroll.prepare', 'payroll.pay')
      ? safe(fetchRows('employee_advances', { select: 'id, advance_no, advance_date, amount, status, advance_allocations(amount, status, allocation_type)', orderBy: 'advance_date', ascending: false, filters: { employee_id: employee.id } }))
      : Promise.resolve([]),
    canAnyPayroll
      ? safe(fetchRows('salary_items', { select: 'id, period_id, salary_history_id, net_payable, total_paid, payment_status, flags, salary_periods(period_code, name, status)', filters: { employee_id: employee.id } }))
      : Promise.resolve([]),
  ]);
  const identityRow = Array.isArray(identity) ? null : identity;
  const bankRow = Array.isArray(bank) ? null : bank;
  const sortedRevisions = Array.isArray(revisions) ? [...revisions].sort((a, b) => String(b.effective_from).localeCompare(String(a.effective_from))) : [];
  const sortedItems = (Array.isArray(items) ? [...items] : []).sort((a, b) => String(b.salary_periods?.period_code || '').localeCompare(String(a.salary_periods?.period_code || '')));
  const lockedRevisions = new Set((Array.isArray(items) ? items : [])
    .filter((item) => ['finalized', 'closed'].includes(item.salary_periods?.status))
    .map((item) => item.salary_history_id)
    .filter(Boolean));

  const tab = ['overview', 'salary', 'advances', 'payroll'].includes(query.tab) ? query.tab : 'overview';
  const tabs = [
    { key: 'overview', label: 'Profile' },
    ...(canSalary ? [{ key: 'salary', label: 'Salary history' }] : []),
    ...(ctx.access.canAny('payroll.advances.view', 'payroll.salary.view', 'payroll.prepare', 'payroll.pay') ? [{ key: 'advances', label: 'Advances' }] : []),
    ...(canAnyPayroll ? [{ key: 'payroll', label: 'Payroll history' }] : []),
  ];

  const def = (label, value) => `<div class="def-item"><div class="def-label">${escapeHtml(label)}</div><div class="def-value${value === null || value === undefined || value === '' ? ' empty-value' : ''}">${escapeHtml(value === null || value === undefined || value === '' ? 'Not recorded' : String(value))}</div></div>`;

  const overviewHtml = `
    <section class="panel panel-pad" style="margin-bottom:18px">
      <h2 class="section-title">Profile</h2>
      <div class="def-grid">
        ${def('Employee code', employee.employee_code)}
        ${def('Full name', employee.full_name)}
        ${def('Father or guardian', employee.father_name)}
        ${def('Phone', employee.phone)}
        ${def('Email', employee.email)}
        ${def('Address', employee.address)}
        ${def('Emergency contact', employee.emergency_contact_name)}
        ${def('Emergency phone', employee.emergency_contact_phone)}
        ${def('Designation', employee.designation)}
        ${def('Department', employee.department)}
        ${def('Site or project', employee.site)}
        ${def('Employment type', humanStatus(employee.employment_type))}
        ${def('Joining date', formatDate(employee.joining_date))}
        ${def('Probation ends', employee.probation_end_date ? formatDate(employee.probation_end_date) : '')}
        ${def('Leaving date', employee.leaving_date ? formatDate(employee.leaving_date) : '')}
        ${def('Payment preference', employee.payment_preference ? paymentMethodLabel(employee.payment_preference) : '')}
        ${def('Notes', employee.notes)}
      </div>
    </section>
    ${canSensitive ? `
    <section class="panel panel-pad" style="margin-bottom:18px">
      <h2 class="section-title">Identity</h2>
      ${identityRow ? `<div class="def-grid">${def('CNIC', identityRow.cnic)}${def('Date of birth', identityRow.date_of_birth ? formatDate(identityRow.date_of_birth) : '')}</div>` : '<p class="small muted">No identity data recorded.</p>'}
    </section>` : ''}
    ${canBank ? `
    <section class="panel panel-pad">
      <h2 class="section-title">Bank details</h2>
      ${bankRow ? `<div class="def-grid">${def('Bank name', bankRow.bank_name)}${def('Account title', bankRow.bank_account_title)}${def('Account number or IBAN', bankRow.bank_account_number)}</div>` : '<p class="small muted">No bank details recorded.</p>'}
    </section>` : ''}`;

  const currentRevision = sortedRevisions[0];
  const salaryHtml = canSalary ? `
    <div class="row-between" style="margin-bottom:14px">
      <div>
        <h2 class="section-title" style="margin-bottom:3px">Salary history</h2>
        <p class="small muted">Payroll uses the revision effective on the period end date. Later revisions never rewrite earlier months.</p>
      </div>
      ${canSalaryManage ? '<button type="button" class="btn btn-primary" id="add-revision">Add salary revision</button>' : ''}
    </div>
    ${currentRevision ? (() => {
    const totals = revisionTotals(currentRevision);
    return `
      <div class="summary-strip">
        <div class="summary-item"><div class="summary-label">Basic salary</div><div class="summary-value">${escapeHtml(money(currentRevision.basic_salary))}</div></div>
        <div class="summary-item"><div class="summary-label">Gross earnings</div><div class="summary-value">${escapeHtml(money(totals.gross))}</div></div>
        <div class="summary-item"><div class="summary-label">Deductions</div><div class="summary-value">${escapeHtml(money(totals.deductions))}</div></div>
        <div class="summary-item"><div class="summary-label">Net before advances</div><div class="summary-value">${escapeHtml(money(totals.net))}</div></div>
      </div>`;
  })() : ''}
    <section class="panel panel-pad mt-md">
      ${sortedRevisions.length ? `<div class="timeline">${sortedRevisions.map((revision) => {
    const totals = revisionTotals(revision);
    return `
          <article class="timeline-item">
            <div class="timeline-when"><span class="code">${escapeHtml(formatDate(revision.effective_from))}</span>${escapeHtml(revision.effective_to ? `ends before ${formatDate(revision.effective_to)}` : 'until further notice')}</div>
            <div class="timeline-body">
              <h3>${escapeHtml(money(revision.basic_salary))} basic</h3>
              <div class="numbers">
                <span>Gross <strong>${escapeHtml(money(totals.gross))}</strong></span>
                <span>Deductions <strong>${escapeHtml(money(totals.deductions))}</strong></span>
                <span>Net before advances <strong>${escapeHtml(money(totals.net))}</strong></span>
              </div>
              ${revision.revision_reason ? `<p class="small muted" style="margin-top:6px">${escapeHtml(revision.revision_reason)}</p>` : ''}
              <div class="timeline-lines">${totals.lines.map((line) => `<span class="flag">${escapeHtml(line.component_name_snapshot)}: ${escapeHtml(money(line.amount, { currency: false }))}</span>`).join('')}</div>
              ${canSalaryManage ? (lockedRevisions.has(revision.id)
    ? '<p class="hint" style="margin-top:8px">Locked: used by a finalized payroll.</p>'
    : `<div style="margin-top:8px"><button type="button" class="btn btn-sm" data-edit-revision="${escapeHtml(revision.id)}">Edit revision</button></div>`) : ''}
            </div>
          </article>`;
  }).join('')}</div>` : emptyState('No salary revision yet', 'Add the effective-dated basic salary and components for this employee.', canSalaryManage ? '<button type="button" class="btn btn-primary" id="add-revision-empty">Add salary revision</button>' : '')}
    </section>` : emptyState('Salary data is restricted', 'Your role cannot view salary revisions.');

  const advancesHtml = `
    <h2 class="section-title">Advances</h2>
    ${advances.length ? `
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Advance</th><th>Date</th><th class="num">Principal</th><th class="num">Applied</th><th class="num">Outstanding</th><th>Status</th><th></th></tr></thead>
          <tbody>${advances.map((advance) => {
    const applied = (advance.advance_allocations || []).filter((item) => item.status === 'active').reduce((sum, item) => sum + Number(item.amount), 0);
    const outstanding = Number(advance.amount) - applied;
    return `<tr>
              <td><span class="code">${escapeHtml(advance.advance_no)}</span></td>
              <td>${escapeHtml(formatDate(advance.advance_date))}</td>
              <td class="num">${escapeHtml(money(advance.amount))}</td>
              <td class="num">${escapeHtml(money(applied))}</td>
              <td class="num">${escapeHtml(money(outstanding))}</td>
              <td>${statusBadge(advance.status)}</td>
              <td class="actions"><a class="btn btn-sm" href="#/advances/${escapeHtml(advance.id)}">Open</a></td>
            </tr>`;
  }).join('')}</tbody>
        </table>
      </div>`
    : emptyState('No advances for this employee', ctx.access.can('payroll.advances.manage') ? `<a class="btn btn-primary" href="#/advances?new=1&employee=${escapeHtml(employee.id)}">Record advance</a>` : '')}`;

  const payrollHtml = `
    <h2 class="section-title">Payroll history</h2>
    ${sortedItems.length ? `
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Period</th><th>Status</th><th class="num">Net payable</th><th class="num">Paid</th><th class="num">Outstanding</th><th>Payment status</th><th>Flags</th><th></th></tr></thead>
          <tbody>${sortedItems.map((item) => {
    const period = item.salary_periods || {};
    const outstanding = Number(item.net_payable) - Number(item.total_paid);
    const finalized = ['finalized', 'closed'].includes(period.status);
    return `<tr>
              <td><div class="cell-main">${escapeHtml(period.name || 'Period')}</div><div class="cell-sub code">${escapeHtml(period.period_code || '')}</div></td>
              <td>${statusBadge(period.status)}</td>
              <td class="num">${escapeHtml(money(item.net_payable))}</td>
              <td class="num">${escapeHtml(money(item.total_paid))}</td>
              <td class="num">${escapeHtml(money(outstanding))}</td>
              <td>${statusBadge(item.payment_status)}</td>
              <td>${flagBadges(item.flags)}</td>
              <td class="actions">${finalized && canSlips ? `<a class="btn btn-sm" href="#/payslips/${escapeHtml(item.id)}">Payslip</a>` : ''}</td>
            </tr>`;
  }).join('')}</tbody>
        </table>
      </div>`
    : emptyState('No payroll history yet', 'Payroll items appear here after the employee is included in a calculated period.')}`;

  const tabContent = { overview: overviewHtml, salary: salaryHtml, advances: advancesHtml, payroll: payrollHtml }[tab];

  container.innerHTML = `
    <a class="crumb" href="#/employees">All employees</a>
    <div class="page-head">
      <div>
        <div class="row" style="gap:10px; margin-bottom:4px">
          <h1>${escapeHtml(employee.full_name)}</h1>
          ${statusBadge(employee.status)}
        </div>
        <p class="page-sub"><span class="code">${escapeHtml(employee.employee_code)}</span>, ${escapeHtml(employee.designation)}, ${escapeHtml(employee.department)}${employee.site ? `, ${escapeHtml(employee.site)}` : ''}</p>
      </div>
      <div class="page-actions">
        ${canManage ? `<a class="btn" href="#/employees/${escapeHtml(employee.id)}/edit">Edit profile</a>` : ''}
        ${canManage ? `<button type="button" class="btn" id="change-status">Change status</button>` : ''}
        ${ctx.access.can('payroll.advances.manage') ? `<a class="btn btn-primary" href="#/advances?new=1&employee=${escapeHtml(employee.id)}">Record advance</a>` : ''}
        ${canManage ? `<button type="button" class="btn btn-danger" id="delete-employee">Delete employee</button>` : ''}
      </div>
    </div>
    <nav class="tabs" aria-label="Employee sections">
      ${tabs.map((item) => `<a class="tab${item.key === tab ? ' is-active' : ''}" href="#/employees/${escapeHtml(employee.id)}?tab=${item.key}">${escapeHtml(item.label)}</a>`).join('')}
    </nav>
    <div>${tabContent}</div>`;

  const reload = () => ctx.reload();
  if (canManage) {
    container.querySelector('#change-status')?.addEventListener('click', () => changeStatusModal(ctx, employee, reload));
    container.querySelector('#delete-employee')?.addEventListener('click', () => deleteEmployee(employee));
  }
  if (canSalary && canSalaryManage) {
    const openSalary = () => salaryRevisionModal(ctx, employee, components, reload);
    container.querySelector('#add-revision')?.addEventListener('click', openSalary);
    container.querySelector('#add-revision-empty')?.addEventListener('click', openSalary);
    container.querySelectorAll('[data-edit-revision]').forEach((button) => {
      button.addEventListener('click', () => {
        const revision = sortedRevisions.find((item) => item.id === button.dataset.editRevision);
        if (revision) salaryRevisionModal(ctx, employee, components, reload, revision);
      });
    });
  }
}
