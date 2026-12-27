import { rpc, fetchRows, fetchOne, newRequestId } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, openModal, confirmAction, toast, optionsHtml } from '../lib/dom.js';
import { money, formatDate, formatDateTime, todayKarachi, humanStatus } from '../lib/format.js';
import { outstandingAdvance } from '../lib/validation.js';
import { statusBadge, paymentMethodLabel } from '../lib/ui.js';

const methodOptions = [
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'bank_transfer', label: 'Bank transfer' },
];
const statusOptions = [
  { value: 'open', label: 'Open' },
  { value: 'partially_allocated', label: 'Partially allocated' },
  { value: 'closed', label: 'Closed' },
  { value: 'voided', label: 'Voided' },
];

async function loadAccounts() {
  return fetchRows('cash_account_balances', { filters: { active: true }, orderBy: 'name' });
}

function accountOptions(accounts) {
  return accounts.map((account) => ({
    value: account.id,
    label: `${account.name} · ${money(account.balance)}`,
  }));
}

function openAdvanceModal(ctx, employees, accounts, preselect, reload) {
  const eligible = employees.filter((employee) => ['active', 'on_leave', 'suspended'].includes(employee.status));
  const body = `
    <div class="form-grid">
      <div class="field span-2">
        <label for="adv-employee">Employee <span class="req">*</span></label>
        <select class="select" id="adv-employee" name="employee_id" required>
          ${optionsHtml(eligible.map((employee) => ({ value: employee.id, label: `${employee.employee_code} · ${employee.full_name}` })), preselect, 'Select employee')}
        </select>
      </div>
      <div class="field"><label for="adv-date">Advance date <span class="req">*</span></label><input class="input" id="adv-date" name="advance_date" type="date" value="${escapeHtml(todayKarachi())}" max="${escapeHtml(todayKarachi())}" required></div>
      <div class="field"><label for="adv-amount">Amount (PKR) <span class="req">*</span></label><input class="input input-num" id="adv-amount" name="amount" type="number" step="0.01" min="0.01" required></div>
      <div class="field"><label for="adv-account">Cash or bank account <span class="req">*</span></label><select class="select" id="adv-account" name="cash_account_id" required>${optionsHtml(accountOptions(accounts), '', 'Select account')}</select></div>
      <div class="field"><label for="adv-method">Payment method <span class="req">*</span></label><select class="select" id="adv-method" name="payment_method">${optionsHtml(methodOptions, 'cash')}</select></div>
      <div class="field"><label for="adv-reference">Reference number</label><input class="input" id="adv-reference" name="reference_no" placeholder="Cheque or transaction reference"></div>
      <div class="field span-2"><label for="adv-notes">Purpose or notes</label><textarea class="textarea" id="adv-notes" name="notes"></textarea></div>
    </div>
    <p class="hint">Saving posts one cash-out entry to the selected account. The advance is later reduced by salary allocation or a direct repayment.</p>`;

  openModal({
    title: 'Record employee advance',
    body,
    submitLabel: 'Record advance',
    onSubmit: async (form) => {
      const employeeId = form.get('employee_id');
      const amount = Number(form.get('amount'));
      if (!employeeId) throw new Error('Select an employee.');
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an advance amount greater than zero.');
      if (!form.get('advance_date')) throw new Error('Choose the advance date.');
      if (!form.get('cash_account_id')) throw new Error('Select the cash or bank account.');
      await rpc('create_employee_advance', {
        p_employee_id: employeeId,
        p_advance_date: form.get('advance_date'),
        p_amount: amount,
        p_cash_account_id: form.get('cash_account_id'),
        p_payment_method: form.get('payment_method'),
        p_reference_no: String(form.get('reference_no') || '').trim() || null,
        p_notes: String(form.get('notes') || '').trim() || null,
        p_request_id: newRequestId(),
      });
      toast('Advance recorded and posted to the cash ledger.', 'success');
      reload();
      return true;
    },
  });
}

export async function renderAdvancesList(container, params, query, ctx) {
  if (!ctx.access.can('payroll.advances.view')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view advances.');
    return;
  }
  container.innerHTML = loadingHtml('Loading advances...');
  let advances;
  let accounts = [];
  let employees = [];
  try {
    advances = await fetchRows('employee_advances', {
      select: '*, employees(full_name, employee_code), cash_accounts(name), advance_allocations(id, amount, status, allocation_type)',
      orderBy: 'advance_date', ascending: false,
    });
    if (ctx.access.canAny('payroll.advances.manage', 'payroll.pay')) {
      accounts = await loadAccounts();
      employees = await fetchRows('employees', { orderBy: 'full_name' });
    }
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load advances</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const canManage = ctx.access.can('payroll.advances.manage');
  const state = { search: query.search || '', status: query.status || '' };

  const render = () => {
    const term = state.search.trim().toLowerCase();
    const filtered = advances.filter((advance) => {
      if (state.status && advance.status !== state.status) return false;
      if (!term) return true;
      return [advance.advance_no, advance.employees?.full_name, advance.employees?.employee_code, advance.reference_no]
        .some((value) => String(value || '').toLowerCase().includes(term));
    });
    const rows = filtered.map((advance) => {
      const outstanding = outstandingAdvance(advance.amount, advance.advance_allocations || []);
      return `
        <tr class="row-click" data-href="#/advances/${escapeHtml(advance.id)}">
          <td><span class="code">${escapeHtml(advance.advance_no)}</span></td>
          <td><div class="cell-main">${escapeHtml(advance.employees?.full_name || 'Employee')}</div><div class="cell-sub code">${escapeHtml(advance.employees?.employee_code || '')}</div></td>
          <td>${escapeHtml(formatDate(advance.advance_date))}</td>
          <td class="num">${escapeHtml(money(advance.amount))}</td>
          <td class="num">${escapeHtml(money(outstanding))}</td>
          <td>${statusBadge(advance.status)}</td>
          <td>${escapeHtml(advance.cash_accounts?.name || '')}</td>
          <td class="actions"><a class="btn btn-sm" href="#/advances/${escapeHtml(advance.id)}">Open</a></td>
        </tr>`;
    }).join('');

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Employee advances</h1>
          <p class="page-sub">Each advance posts to the cash ledger once. Outstanding is reduced by salary allocation or direct repayment.</p>
        </div>
        <div class="page-actions">
          ${canManage ? '<button type="button" class="btn btn-primary" id="new-advance">Record advance</button>' : ''}
        </div>
      </div>
      <div class="filter-bar">
        <div class="field grow"><label for="advance-search">Search</label><input class="input" id="advance-search" type="search" placeholder="Advance no, employee, reference" value="${escapeHtml(state.search)}"></div>
        <div class="field"><label for="advance-status">Status</label><select class="select" id="advance-status">${optionsHtml(statusOptions, state.status, 'All statuses')}</select></div>
      </div>
      ${advances.length === 0
    ? emptyState('No advances recorded', 'Record an employee advance to link it to the cash ledger.', canManage ? '<button type="button" class="btn btn-primary" id="new-advance-empty">Record advance</button>' : '')
    : `<div class="table-wrap">
          <table class="data">
            <thead><tr><th>Advance</th><th>Employee</th><th>Date</th><th class="num">Principal</th><th class="num">Outstanding</th><th>Status</th><th>Account</th><th></th></tr></thead>
            <tbody>${rows || '<tr><td colspan="8" class="empty-cell">No advances match these filters.</td></tr>'}</tbody>
          </table>
        </div>`}`;

    const search = container.querySelector('#advance-search');
    search?.addEventListener('input', () => {
      state.search = search.value;
      render();
      const next = container.querySelector('#advance-search');
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    });
    container.querySelector('#advance-status')?.addEventListener('change', (event) => {
      state.status = event.target.value;
      render();
    });
    container.querySelectorAll('tr[data-href]').forEach((row) => {
      row.addEventListener('click', (event) => {
        if (event.target.closest('a, button')) return;
        window.location.hash = row.dataset.href;
      });
    });
    const openModalListener = () => openAdvanceModal(ctx, employees, accounts, '', () => {
      if (query.new) window.location.hash = '#/advances';
      else ctx.reload();
    });
    container.querySelector('#new-advance')?.addEventListener('click', openModalListener);
    container.querySelector('#new-advance-empty')?.addEventListener('click', openModalListener);
  };
  render();

  if (query.new === '1' && canManage && employees.length) {
    openAdvanceModal(ctx, employees, accounts, query.employee || '', () => {
      window.location.hash = '#/advances';
      ctx.reload();
    });
  }
}

export async function renderAdvanceDetail(container, params, query, ctx) {
  if (!ctx.access.canAny('payroll.advances.view', 'payroll.salary.view', 'payroll.prepare', 'payroll.pay')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view advances.');
    return;
  }
  container.innerHTML = loadingHtml('Loading advance...');
  let advance;
  let accounts = [];
  try {
    advance = await fetchOne('employee_advances', {
      select: '*, employees(full_name, employee_code), cash_accounts(name), advance_allocations(*, cash_transactions(direction, transaction_date, amount))',
      filters: { id: params.id },
    });
    if (!advance) throw new Error('Advance not found or you do not have access.');
    if (ctx.access.canAny('payroll.pay', 'payroll.advances.manage')) accounts = await loadAccounts();
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load advance</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const allocations = advance.advance_allocations || [];
  const applied = allocations.filter((item) => item.status === 'active').reduce((sum, item) => sum + Number(item.amount), 0);
  const outstanding = Number(advance.amount) - applied;
  const canManage = ctx.access.can('payroll.advances.manage');
  const canRepay = ctx.access.canAny('payroll.pay', 'payroll.advances.manage');
  const reload = () => ctx.reload();

  const def = (label, value) => `<div class="def-item"><div class="def-label">${escapeHtml(label)}</div><div class="def-value">${escapeHtml(value)}</div></div>`;

  const allocationRows = allocations.map((allocation) => {
    const typeLabel = allocation.allocation_type === 'salary' ? 'Salary allocation' : 'Direct repayment';
    return `
      <tr>
        <td>${escapeHtml(formatDateTime(allocation.created_at))}</td>
        <td>${escapeHtml(typeLabel)}</td>
        <td class="num">${escapeHtml(money(allocation.amount))}</td>
        <td>${statusBadge(allocation.status)}</td>
        <td>${escapeHtml(allocation.reversal_reason ? humanStatus(allocation.reversal_reason) : '')}</td>
        <td class="actions">
          ${allocation.allocation_type === 'direct_repayment' && allocation.status === 'active' && canRepay
    ? `<button type="button" class="btn btn-sm btn-danger" data-void-repayment="${escapeHtml(allocation.id)}">Void repayment</button>` : ''}
        </td>
      </tr>`;
  }).join('');

  container.innerHTML = `
    <a class="crumb" href="#/advances">&larr; All advances</a>
    <div class="page-head">
      <div>
        <div class="row" style="gap:10px; margin-bottom:4px">
          <h1><span class="code">${escapeHtml(advance.advance_no)}</span></h1>
          ${statusBadge(advance.status)}
        </div>
        <p class="page-sub">${escapeHtml(advance.employees?.full_name || 'Employee')} · <a class="link" href="#/employees/${escapeHtml(advance.employee_id)}">${escapeHtml(advance.employees?.employee_code || 'Profile')}</a></p>
      </div>
      <div class="page-actions">
        ${canRepay && advance.status !== 'voided' && outstanding > 0 ? '<button type="button" class="btn btn-primary" id="record-repayment">Record direct repayment</button>' : ''}
        ${canManage && advance.status !== 'voided' && applied <= 0 ? '<button type="button" class="btn btn-danger" id="void-advance">Void advance</button>' : ''}
      </div>
    </div>

    <div class="summary-strip">
      <div class="summary-item"><div class="summary-label">Principal</div><div class="summary-value">${escapeHtml(money(advance.amount))}</div></div>
      <div class="summary-item"><div class="summary-label">Applied</div><div class="summary-value">${escapeHtml(money(applied))}</div></div>
      <div class="summary-item"><div class="summary-label">Outstanding</div><div class="summary-value">${escapeHtml(money(outstanding))}</div></div>
      <div class="summary-item"><div class="summary-label">Date</div><div class="summary-value is-plain">${escapeHtml(formatDate(advance.advance_date))}</div></div>
    </div>

    ${advance.status === 'voided' ? `<div class="inline-note is-danger" style="margin-bottom:16px">Voided on ${escapeHtml(formatDateTime(advance.voided_at))}: ${escapeHtml(advance.void_reason || '')}</div>` : ''}

    <section class="panel panel-pad" style="margin-bottom:18px">
      <h2 class="section-title">Advance details</h2>
      <div class="def-grid">
        ${def('Employee', `${advance.employees?.full_name || ''} (${advance.employees?.employee_code || ''})`)}
        ${def('Cash or bank account', advance.cash_accounts?.name || '')}
        ${def('Payment method', paymentMethodLabel(advance.payment_method))}
        ${def('Reference number', advance.reference_no || '—')}
        ${def('Purpose or notes', advance.notes || '—')}
        ${def('Recorded', formatDateTime(advance.created_at))}
      </div>
      <p class="hint mt-sm">Salary allocation is done in the payroll worksheet while the period is calculated. Release the allocation there to make the amount outstanding again.</p>
    </section>

    <section>
      <h2 class="section-title">Allocation and repayment history</h2>
      ${allocations.length ? `
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Recorded</th><th>Type</th><th class="num">Amount</th><th>Status</th><th>Reversal reason</th><th></th></tr></thead>
            <tbody>${allocationRows}</tbody>
          </table>
        </div>` : emptyState('No allocations or repayments yet', 'Allocate this advance to a payroll item or record a direct repayment.')}
    </section>`;

  container.querySelector('#record-repayment')?.addEventListener('click', () => {
    const body = `
      <div class="form-grid">
        <div class="field"><label for="repay-amount">Amount (PKR) <span class="req">*</span></label><input class="input input-num" id="repay-amount" name="amount" type="number" step="0.01" min="0.01" max="${escapeHtml(String(outstanding))}" value="${escapeHtml(String(outstanding))}" required></div>
        <div class="field"><label for="repay-date">Repayment date <span class="req">*</span></label><input class="input" id="repay-date" name="repayment_date" type="date" value="${escapeHtml(todayKarachi())}" max="${escapeHtml(todayKarachi())}" required></div>
        <div class="field"><label for="repay-account">Cash or bank account <span class="req">*</span></label><select class="select" id="repay-account" name="cash_account_id" required>${optionsHtml(accountOptions(accounts), '', 'Select account')}</select></div>
        <div class="field"><label for="repay-method">Payment method <span class="req">*</span></label><select class="select" id="repay-method" name="payment_method">${optionsHtml(methodOptions, 'cash')}</select></div>
        <div class="field"><label for="repay-reference">Reference number</label><input class="input" id="repay-reference" name="reference_no" placeholder="Required for cheque or bank transfer"></div>
        <div class="field"><label for="repay-notes">Notes</label><input class="input" id="repay-notes" name="notes"></div>
      </div>
      <p class="hint">A direct repayment posts a cash-in entry to the selected account. Voiding it later posts the reverse cash-out entry.</p>`;
    openModal({
      title: 'Record direct repayment',
      body,
      submitLabel: 'Record repayment',
      onMount: (dialog) => {
        const method = dialog.querySelector('#repay-method');
        const reference = dialog.querySelector('#repay-reference');
        const toggle = () => { reference.required = method.value !== 'cash'; };
        method.addEventListener('change', toggle);
        toggle();
      },
      onSubmit: async (form) => {
        const amount = Number(form.get('amount'));
        if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a repayment amount greater than zero.');
        if (amount > outstanding) throw new Error(`Repayment cannot exceed the outstanding amount of ${money(outstanding)}.`);
        if (!form.get('cash_account_id')) throw new Error('Select the cash or bank account.');
        if (!form.get('repayment_date')) throw new Error('Choose the repayment date.');
        await rpc('record_advance_repayment', {
          p_advance_id: advance.id,
          p_amount: amount,
          p_repayment_date: form.get('repayment_date'),
          p_cash_account_id: form.get('cash_account_id'),
          p_payment_method: form.get('payment_method'),
          p_reference_no: String(form.get('reference_no') || '').trim() || null,
          p_notes: String(form.get('notes') || '').trim() || null,
        });
        toast('Repayment recorded.', 'success');
        reload();
        return true;
      },
    });
  });

  container.querySelector('#void-advance')?.addEventListener('click', async () => {
    const result = await confirmAction({
      title: 'Void this advance?',
      message: 'This posts a cash-in reversal to the original account. The advance and its cash entry stay in history as voided.',
      confirmLabel: 'Void advance',
      danger: true,
      requireReason: true,
    });
    if (!result.confirmed) return;
    try {
      await rpc('void_employee_advance', { p_advance_id: advance.id, p_reason: result.reason });
      toast('Advance voided and reversed in the cash ledger.', 'success');
      reload();
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  container.querySelectorAll('[data-void-repayment]').forEach((button) => {
    button.addEventListener('click', async () => {
      const result = await confirmAction({
        title: 'Void this repayment?',
        message: 'This posts a cash-out reversal and makes the amount outstanding again.',
        confirmLabel: 'Void repayment',
        danger: true,
        requireReason: true,
      });
      if (!result.confirmed) return;
      try {
        await rpc('void_advance_repayment', { p_allocation_id: button.dataset.voidRepayment, p_reason: result.reason });
        toast('Repayment voided and reversed.', 'success');
        reload();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });
}
