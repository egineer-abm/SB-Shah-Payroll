import { rpc, fetchRows, fetchOne, newRequestId } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, openModal, confirmAction, toast, optionsHtml } from '../lib/dom.js';
import { money, formatDate, todayKarachi, monthRange, humanStatus } from '../lib/format.js';
import { outstandingAdvance, maxAllocatable } from '../lib/validation.js';
import { statusBadge, flagBadges, paymentMethodLabel, alertBox } from '../lib/ui.js';

const methodOptions = [
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'bank_transfer', label: 'Bank transfer' },
];
const categoryOptions = [
  { value: 'overtime', label: 'Overtime' },
  { value: 'bonus', label: 'Bonus' },
  { value: 'arrears', label: 'Arrears' },
  { value: 'unpaid_leave', label: 'Unpaid leave' },
  { value: 'penalty', label: 'Penalty' },
  { value: 'other', label: 'Other' },
];

function canAccessPayroll(access) {
  return access.canAny('payroll.prepare', 'payroll.finalize', 'payroll.pay', 'payroll.close', 'payroll.reopen', 'payroll.reports.view');
}

export async function renderPayrollList(container, params, query, ctx) {
  if (!canAccessPayroll(ctx.access)) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot open payroll.');
    return;
  }
  container.innerHTML = loadingHtml('Loading payroll...');
  const canRun = ctx.access.can('payroll.prepare') && ctx.access.can('payroll.pay');
  let periods;
  let accounts = [];
  try {
    periods = await fetchRows('salary_periods', {
      select: '*, salary_items(total_earnings, total_deductions, total_advance_allocation, net_payable, total_paid, status, payment_status)',
      orderBy: 'start_date', ascending: false,
    });
    if (canRun) {
      accounts = await fetchRows('cash_account_balances', { filters: { active: true }, orderBy: 'name' });
    }
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load payroll</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const rows = periods.map((period) => {
    const items = (period.salary_items || []).filter((item) => item.status === 'active');
    const net = items.reduce((sum, item) => sum + Number(item.net_payable), 0);
    const advances = items.reduce((sum, item) => sum + Number(item.total_advance_allocation), 0);
    const paid = items.reduce((sum, item) => sum + Number(item.total_paid), 0);
    return `
      <tr class="row-click" data-href="#/payroll/${escapeHtml(period.id)}">
        <td><div class="cell-main">${escapeHtml(period.name)}</div><div class="cell-sub code">${escapeHtml(period.period_code)}</div></td>
        <td>${escapeHtml(formatDate(period.start_date))} to ${escapeHtml(formatDate(period.end_date))}</td>
        <td>${statusBadge(period.status)}</td>
        <td class="num">${escapeHtml(String(items.length))}</td>
        <td class="num">${escapeHtml(money(advances))}</td>
        <td class="num">${escapeHtml(money(net))}</td>
        <td class="num">${escapeHtml(money(paid))}</td>
        <td class="actions">
          <a class="btn btn-sm" href="#/payroll/${escapeHtml(period.id)}">Open</a>
          <button type="button" class="btn btn-sm btn-danger" data-delete-run="${escapeHtml(period.id)}">Delete</button>
        </td>
      </tr>`;
  }).join('');

  const defaultMonth = todayKarachi().slice(0, 7);
  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Payroll</h1>
        <p class="page-sub">Each employee salary is saved once at registration. Run payroll for a month. The app deducts open advances and pays every active employee from the account you choose.</p>
      </div>
    </div>

    ${canRun ? `
    <form id="run-payroll-form" class="panel panel-pad" style="margin-bottom:18px">
      <div class="form-section-head"><h3>Run payroll</h3><p>One step: creates the month, calculates salaries, deducts open advances, pays all employees and posts the payments to the selected account.</p></div>
      <div class="form-grid form-grid-3">
        <div class="field"><label for="run-month">Month <span class="req">*</span></label><input class="input" id="run-month" name="month" type="month" value="${escapeHtml(defaultMonth)}" required><span class="hint" id="run-month-hint"></span></div>
        <div class="field"><label for="run-date">Payment date <span class="req">*</span></label><input class="input" id="run-date" name="payment_date" type="date" value="${escapeHtml(todayKarachi())}" required></div>
        <div class="field"><label for="run-method">Payment method <span class="req">*</span></label><select class="select" id="run-method" name="payment_method">${optionsHtml(methodOptions, 'cash')}</select></div>
        <div class="field"><label for="run-account">Pay from account <span class="req">*</span></label><select class="select" id="run-account" name="cash_account_id" required>${optionsHtml(accounts.map((account) => ({ value: account.id, label: `${account.name}, ${money(account.balance)}` })), '', 'Select account')}</select></div>
        <div class="field"><label for="run-reference">Reference number</label><input class="input" id="run-reference" name="reference_no" placeholder="Required for cheque or bank transfer"></div>
        <div class="field"><label for="run-notes">Notes</label><input class="input" id="run-notes" name="notes"></div>
      </div>
      <div class="form-actions">
        <button type="submit" class="btn btn-primary" id="run-payroll-submit">Run payroll</button>
      </div>
    </form>` : '<p class="hint" style="margin-bottom:14px">Your role can view payroll. To run payroll and pay salaries, you need payroll prepare and pay permission.</p>'}

    ${periods.length ? `
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Period</th><th>Dates</th><th>Status</th><th class="num">Employees</th><th class="num">Advances</th><th class="num">Net salary</th><th class="num">Paid</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>` : emptyState('No payroll runs yet', 'Choose the month above and click Run payroll. Add salary to active employees first.', '')}
  `;

  container.querySelectorAll('tr[data-href]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('a, button')) return;
      window.location.hash = row.dataset.href;
    });
  });

  container.querySelectorAll('[data-delete-run]').forEach((button) => {
    button.addEventListener('click', async () => {
      const period = periods.find((entry) => entry.id === button.dataset.deleteRun);
      if (!period) return;
      const result = await confirmAction({
        title: 'Delete this payroll run permanently?',
        message: `This removes ${period.name} (${period.period_code}) and all linked records: salary items, payslips, salary payments, advance allocations and linked cash entries. Advance balances are updated. This cannot be undone.`,
        confirmLabel: 'Delete run',
        danger: true,
        requireReason: true,
        reasonLabel: 'Reason for deletion',
      });
      if (!result.confirmed) return;
      button.disabled = true;
      try {
        await rpc('delete_payroll_period', { p_period_id: period.id, p_reason: result.reason });
        toast('Payroll run deleted.', 'success');
        ctx.reload();
      } catch (error) {
        toast(error.message || 'Could not delete the payroll run.', 'error');
        button.disabled = false;
      }
    });
  });

  const form = container.querySelector('#run-payroll-form');
  if (!form) return;
  const monthInput = form.querySelector('#run-month');
  const hint = form.querySelector('#run-month-hint');
  const updateMonthHint = () => {
    const range = monthRange(monthInput.value);
    hint.textContent = range ? `${range.name}: ${formatDate(range.start_date)} to ${formatDate(range.end_date)}` : 'Choose a month.';
  };
  monthInput.addEventListener('input', updateMonthHint);
  updateMonthHint();

  const method = form.querySelector('#run-method');
  const reference = form.querySelector('#run-reference');
  const toggleRef = () => { reference.required = method.value !== 'cash'; };
  method.addEventListener('change', toggleRef);
  toggleRef();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const range = monthRange(values.month);
    if (!range) return toast('Choose a payroll month.', 'error');
    if (!values.payment_date) return toast('Choose the payment date.', 'error');
    if (!values.cash_account_id) return toast('Select the cash or bank account.', 'error');
    const referenceNo = String(values.reference_no || '').trim();
    if (values.payment_method !== 'cash' && !referenceNo) return toast('Enter the cheque or transaction reference.', 'error');
    const account = accounts.find((entry) => entry.id === values.cash_account_id);
    const confirmed = await confirmAction({
      title: `Run payroll for ${range.name}?`,
      message: `All active employees with salary will be paid on ${formatDate(values.payment_date)} from ${account ? account.name : 'the selected account'}. Open advances are deducted automatically. Salary payments are posted to the account. If this month already has a run, delete or reopen it first.`,
      confirmLabel: 'Run payroll',
    });
    if (!confirmed.confirmed) return;
    const button = form.querySelector('#run-payroll-submit');
    button.disabled = true;
    button.textContent = 'Running payroll...';
    try {
      const result = await rpc('run_payroll', {
        p_month: values.month,
        p_payment_date: values.payment_date,
        p_payment_method: values.payment_method,
        p_cash_account_id: values.cash_account_id,
        p_reference_no: referenceNo || null,
        p_notes: String(values.notes || '').trim() || null,
      });
      toast(`Payroll done for ${result.period_name}: ${result.item_count} employee(s) paid, net ${money(result.total_net)}, advances deducted ${money(result.total_advances)}.`, 'success');
      ctx.reload();
    } catch (error) {
      toast(error.message || 'Could not run payroll.', 'error');
      button.disabled = false;
      button.textContent = 'Run payroll';
    }
  });
}

function openPayAllModal(period, items, accounts, reload) {
  const unpaid = items.filter((item) => Number(item.net_payable) - Number(item.total_paid) > 0);
  const total = unpaid.reduce((sum, item) => sum + Number(item.net_payable) - Number(item.total_paid), 0);
  const body = `
    <div class="inline-note">
      <strong>${escapeHtml(String(unpaid.length))} employee(s)</strong>, total outstanding salary <strong>${escapeHtml(money(total))}</strong>. Each employee gets one full payment.
    </div>
    <div class="form-grid">
      <div class="field"><label for="payall-date">Payment date <span class="req">*</span></label><input class="input" id="payall-date" name="payment_date" type="date" value="${escapeHtml(todayKarachi())}" required></div>
      <div class="field"><label for="payall-method">Payment method <span class="req">*</span></label><select class="select" id="payall-method" name="payment_method">${optionsHtml(methodOptions, 'cash')}</select></div>
      <div class="field"><label for="payall-account">Cash or bank account <span class="req">*</span></label><select class="select" id="payall-account" name="cash_account_id" required>${optionsHtml(accounts.map((account) => ({ value: account.id, label: `${account.name}, ${money(account.balance)}` })), '', 'Select account')}</select></div>
      <div class="field"><label for="payall-reference">Reference number</label><input class="input" id="payall-reference" name="reference_no" placeholder="Required for cheque or bank transfer"></div>
      <div class="field"><label for="payall-notes">Notes</label><input class="input" id="payall-notes" name="notes"></div>
    </div>
    <p class="hint">Each employee gets one payment for the full outstanding salary. The app posts one cash-out entry for each employee. You can still pay one employee separately from Details.</p>`;
  openModal({
    title: 'Pay all salaries',
    body,
    submitLabel: 'Pay all salaries',
    onMount: (dialog) => {
      const method = dialog.querySelector('#payall-method');
      const reference = dialog.querySelector('#payall-reference');
      const toggle = () => { reference.required = method.value !== 'cash'; };
      method.addEventListener('change', toggle);
      toggle();
    },
    onSubmit: async (form) => {
      if (!form.get('payment_date')) throw new Error('Choose the payment date.');
      if (!form.get('cash_account_id')) throw new Error('Select the cash or bank account.');
      const method = form.get('payment_method');
      const reference = String(form.get('reference_no') || '').trim();
      if (method !== 'cash' && !reference) throw new Error('Enter the cheque or transaction reference.');
      const result = await rpc('pay_all_salary_items', {
        p_period_id: period.id,
        p_payment_date: form.get('payment_date'),
        p_payment_method: method,
        p_cash_account_id: form.get('cash_account_id'),
        p_reference_no: reference || null,
        p_notes: String(form.get('notes') || '').trim() || null,
      });
      toast(`Paid ${result.item_count} employee(s), total ${money(result.total_paid)}.`, 'success');
      reload();
      return true;
    },
  });
}

function openPaymentModal(ctx, item, period, accounts, reload) {
  const outstanding = Number(item.net_payable) - Number(item.total_paid);
  const body = `
    <div class="inline-note">
      ${escapeHtml(item.employee_name_snapshot)}, ${escapeHtml(item.employee_code_snapshot)}, outstanding <strong>${escapeHtml(money(outstanding))}</strong>
    </div>
    <div class="form-grid">
      <div class="field"><label for="pay-amount">Amount (PKR) <span class="req">*</span></label><input class="input input-num" id="pay-amount" name="amount" type="number" step="0.01" min="0.01" max="${escapeHtml(String(outstanding))}" value="${escapeHtml(String(outstanding))}" required></div>
      <div class="field"><label for="pay-date">Payment date <span class="req">*</span></label><input class="input" id="pay-date" name="payment_date" type="date" value="${escapeHtml(todayKarachi())}" required></div>
      <div class="field"><label for="pay-method">Payment method <span class="req">*</span></label><select class="select" id="pay-method" name="payment_method">${optionsHtml(methodOptions, 'cash')}</select></div>
      <div class="field"><label for="pay-account">Cash or bank account <span class="req">*</span></label><select class="select" id="pay-account" name="cash_account_id" required>${optionsHtml(accounts.map((account) => ({ value: account.id, label: `${account.name}, ${money(account.balance)}` })), '', 'Select account')}</select></div>
      <div class="field"><label for="pay-reference">Reference number</label><input class="input" id="pay-reference" name="reference_no" placeholder="Required for cheque or bank transfer"></div>
      <div class="field"><label for="pay-notes">Notes</label><input class="input" id="pay-notes" name="notes"></div>
    </div>
    <p class="hint">A payment posts one cash-out entry to the selected account. Partial payments are allowed. The total cannot exceed the outstanding salary.</p>`;
  openModal({
    title: 'Record salary payment',
    body,
    submitLabel: 'Record payment',
    onMount: (dialog) => {
      const method = dialog.querySelector('#pay-method');
      const reference = dialog.querySelector('#pay-reference');
      const toggle = () => { reference.required = method.value !== 'cash'; };
      method.addEventListener('change', toggle);
      toggle();
    },
    onSubmit: async (form) => {
      const amount = Number(form.get('amount'));
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a payment amount greater than zero.');
      if (amount > outstanding) throw new Error(`Payment cannot exceed the outstanding salary of ${money(outstanding)}.`);
      if (!form.get('payment_date')) throw new Error('Choose the payment date.');
      if (!form.get('cash_account_id')) throw new Error('Select the cash or bank account.');
      const method = form.get('payment_method');
      const reference = String(form.get('reference_no') || '').trim();
      if (method !== 'cash' && !reference) throw new Error('Enter the cheque or transaction reference.');
      await rpc('record_salary_payment', {
        p_salary_item_id: item.id,
        p_payment_date: form.get('payment_date'),
        p_amount: amount,
        p_payment_method: method,
        p_cash_account_id: form.get('cash_account_id'),
        p_reference_no: reference || null,
        p_notes: String(form.get('notes') || '').trim() || null,
        p_request_id: newRequestId(),
      });
      toast('Salary payment recorded and posted to the cash ledger.', 'success');
      reload();
      return true;
    },
  });
}

export async function renderPayrollPeriod(container, params, query, ctx) {
  if (!canAccessPayroll(ctx.access)) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot open payroll runs.');
    return;
  }
  container.innerHTML = loadingHtml('Loading payroll worksheet...');
  const canPrepare = ctx.access.can('payroll.prepare');
  const canFinalize = ctx.access.can('payroll.finalize');
  const canPay = ctx.access.can('payroll.pay');
  const canClose = ctx.access.can('payroll.close');
  const canReopen = ctx.access.can('payroll.reopen');
  const canAdvancesManage = ctx.access.can('payroll.advances.manage');
  const canSlips = ctx.access.can('payroll.slips.view');
  const canDeletePeriod = canPrepare || canFinalize;

  let period;
  let items = [];
  let accounts = [];
  let advances = [];
  try {
    period = await fetchOne('salary_periods', { filters: { id: params.id } });
    if (!period) throw new Error('Payroll period not found or you do not have access.');
    items = await fetchRows('salary_items', {
      select: '*, salary_item_lines(*), salary_payments(*), advance_allocations(*, employee_advances(advance_no, advance_date, amount))',
      orderBy: 'employee_code_snapshot', ascending: true,
      filters: { period_id: period.id },
    });
    const employeeIds = [...new Set(items.map((item) => item.employee_id))];
    if (employeeIds.length) {
      advances = await fetchRows('employee_advances', {
        select: '*, advance_allocations(id, amount, status, allocation_type, salary_item_id)',
        orderBy: 'advance_date', ascending: true,
        filters: { employee_id: employeeIds },
      });
    }
    if (canPay) {
      accounts = await fetchRows('cash_account_balances', { filters: { active: true }, orderBy: 'name' });
    }
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load payroll worksheet</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const reload = () => ctx.reload();
  const activeItems = items.filter((item) => item.status === 'active');
  const totalEarnings = activeItems.reduce((sum, item) => sum + Number(item.total_earnings), 0);
  const totalDeductions = activeItems.reduce((sum, item) => sum + Number(item.total_deductions), 0);
  const totalAdvances = activeItems.reduce((sum, item) => sum + Number(item.total_advance_allocation), 0);
  const totalNet = activeItems.reduce((sum, item) => sum + Number(item.net_payable), 0);
  const totalPaid = activeItems.reduce((sum, item) => sum + Number(item.total_paid), 0);
  const totalOutstanding = totalNet - totalPaid;
  const allPaid = activeItems.length > 0 && activeItems.every((item) => item.payment_status === 'paid');
  const hasPostedPayments = items.some((item) => (item.salary_payments || []).some((payment) => payment.status === 'posted'));
  const flaggedItems = activeItems.filter((item) => (item.flags || []).length > 0);

  const excluded = period.last_calculation?.excluded || [];
  const canCalculate = canPrepare && ['draft', 'calculated'].includes(period.status);
  const canFinalizeNow = canFinalize && period.status === 'calculated' && activeItems.length > 0;
  const canPayAllNow = canPay && period.status === 'finalized' && totalOutstanding > 0;
  const canCloseNow = canClose && period.status === 'finalized' && allPaid;
  const canReopenNow = canReopen && ['finalized', 'closed'].includes(period.status);

  const actionButtons = [];
  if (canCalculate) actionButtons.push(`<button type="button" class="btn btn-primary" id="btn-calculate">${period.status === 'draft' ? 'Calculate payroll' : 'Recalculate payroll'}</button>`);
  if (canFinalizeNow) actionButtons.push('<button type="button" class="btn btn-primary" id="btn-finalize">Finalize payroll</button>');
  if (canPayAllNow) actionButtons.push('<button type="button" class="btn btn-primary" id="btn-pay-all">Pay all salaries</button>');
  if (canCloseNow) actionButtons.push('<button type="button" class="btn btn-primary" id="btn-close">Close period</button>');
  if (canReopenNow) actionButtons.push('<button type="button" class="btn" id="btn-reopen">Reopen run</button>');
  if (canDeletePeriod) actionButtons.push('<button type="button" class="btn btn-danger" id="delete-period">Delete period</button>');

  const buildItemRows = () => activeItems.map((item) => {
    const outstanding = Number(item.net_payable) - Number(item.total_paid);
    const lines = [...(item.salary_item_lines || [])].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
    const earningsLines = lines.filter((line) => ['basic', 'earning'].includes(line.line_type));
    const deductionsLines = lines.filter((line) => line.line_type === 'deduction');
    const employeeAdvances = advances.filter((advance) => advance.employee_id === item.employee_id);
    const editableAllocations = canAdvancesManage && period.status === 'calculated';

    const lineRows = (list) => list.length
      ? list.map((line) => `
          <div class="line-row">
            <span>${escapeHtml(line.description)}${line.source === 'manual' ? ' <span class="flag">manual</span>' : ''}</span>
            <span class="row" style="gap:6px">
              <span class="line-amount">${escapeHtml(money(line.amount, { currency: false }))}</span>
              ${line.source === 'manual' && canPrepare && period.status === 'calculated' ? `<button type="button" class="btn btn-sm btn-ghost" data-remove-adjustment="${escapeHtml(line.id)}">Remove</button>` : ''}
            </span>
          </div>`).join('')
      : '<p class="hint">None.</p>';

    const advancesHtml = employeeAdvances.length ? employeeAdvances.map((advance) => {
      const allAllocations = advance.advance_allocations || [];
      const existing = allAllocations.find((allocation) => allocation.salary_item_id === item.id && allocation.allocation_type === 'salary' && allocation.status === 'active');
      const maximum = maxAllocatable(advance.amount, allAllocations, existing?.id || null);
      const outstandingCurrent = outstandingAdvance(advance.amount, allAllocations);
      if (!editableAllocations) {
        return `<div class="allocation-row">
          <div class="adv-meta"><span class="code">${escapeHtml(advance.advance_no)}</span>, outstanding ${escapeHtml(money(outstandingCurrent))}</div>
          <div class="num">${existing ? escapeHtml(money(existing.amount)) : '—'}</div>
        </div>`;
      }
      if (advance.status === 'voided') return '';
      return `<div class="allocation-row">
        <div class="adv-meta">
          <span class="code">${escapeHtml(advance.advance_no)}</span>, ${escapeHtml(formatDate(advance.advance_date))}<br>
          <span class="hint">Principal ${escapeHtml(money(advance.amount))}, outstanding ${escapeHtml(money(outstandingCurrent))}, max ${escapeHtml(money(maximum))}</span>
        </div>
        <input class="input input-sm input-num" type="number" step="0.01" min="0" max="${escapeHtml(String(maximum))}" placeholder="0.00" value="${existing ? escapeHtml(String(existing.amount)) : ''}" data-alloc-input="${escapeHtml(advance.id)}" aria-label="Allocation for ${escapeHtml(advance.advance_no)}">
        <button type="button" class="btn btn-sm" data-alloc-save="${escapeHtml(advance.id)}">Save</button>
        ${existing ? `<button type="button" class="btn btn-sm btn-ghost" data-alloc-release="${escapeHtml(existing.id)}">Release</button>` : '<span></span>'}
      </div>`;
    }).join('') : '<p class="hint">No open advances for this employee.</p>';

    const payments = [...(item.salary_payments || [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const paymentsHtml = period.status === 'finalized' || period.status === 'closed' ? `
      <div class="detail-block">
        <div class="row-between" style="margin-bottom:8px">
          <h4 style="margin:0">Payments</h4>
          ${period.status === 'finalized' && canPay && outstanding > 0 ? `<button type="button" class="btn btn-sm btn-primary" data-add-payment="${escapeHtml(item.id)}">Record payment</button>` : ''}
        </div>
        ${payments.length ? `<ul class="line-list">${payments.map((payment) => `
          <li class="line-row${payment.status === 'voided' ? ' is-voided' : ''}">
            <span>
              <span class="code">${escapeHtml(payment.payment_no)}</span>, ${escapeHtml(formatDate(payment.payment_date))}, ${escapeHtml(paymentMethodLabel(payment.payment_method))}${payment.reference_no ? `, ${escapeHtml(payment.reference_no)}` : ''}
              ${payment.status === 'voided' ? '<span class="badge">Voided</span>' : ''}
              <span class="line-amount">${escapeHtml(money(payment.amount))}</span>
            </span>
            ${period.status === 'finalized' && canPay && payment.status === 'posted' ? `<button type="button" class="btn btn-sm btn-ghost" data-void-payment="${escapeHtml(payment.id)}">Void</button>` : ''}
          </li>`).join('')}</ul>` : `<p class="hint">Outstanding salary ${escapeHtml(money(outstanding))}.</p>`}
      </div>` : '';

    return `
      <tr class="item-row">
        <td>
          <div class="cell-main">${escapeHtml(item.employee_name_snapshot)}</div>
          <div class="cell-sub"><span class="code">${escapeHtml(item.employee_code_snapshot)}</span>, ${escapeHtml(item.designation_snapshot)}, ${escapeHtml(item.department_snapshot)}${item.site_snapshot ? `, ${escapeHtml(item.site_snapshot)}` : ''}</div>
        </td>
        <td class="num">${escapeHtml(money(item.basic_salary))}</td>
        <td class="num">${escapeHtml(money(item.total_earnings))}</td>
        <td class="num">${escapeHtml(money(item.total_deductions))}</td>
        <td class="num">${escapeHtml(money(item.total_advance_allocation))}</td>
        <td class="num"><strong>${escapeHtml(money(item.net_payable))}</strong></td>
        <td>
          ${statusBadge(item.payment_status)}
          <div class="cell-sub">Paid ${escapeHtml(money(item.total_paid))}</div>
          ${flagBadges(item.flags)}
        </td>
        <td class="actions">
          ${canSlips && ['finalized', 'closed'].includes(period.status) ? `<a class="btn btn-sm" href="#/payslips/${escapeHtml(item.id)}">Payslip</a>` : ''}
          <button type="button" class="btn btn-sm" data-expand="${escapeHtml(item.id)}" aria-expanded="false">Details</button>
        </td>
      </tr>
      <tr class="detail-row" data-detail="${escapeHtml(item.id)}" hidden>
        <td colspan="8">
          <div class="detail-panel">
            <div class="detail-grid">
              <div class="detail-block">
                <h4>Earnings</h4>
                <ul class="line-list">${lineRows(earningsLines)}</ul>
                <div class="line-row line-total"><span>Total earnings</span><span class="line-amount">${escapeHtml(money(item.total_earnings, { currency: false }))}</span></div>
              </div>
              <div class="detail-block">
                <h4>Deductions</h4>
                <ul class="line-list">${lineRows(deductionsLines)}</ul>
                <div class="line-row line-total"><span>Total deductions</span><span class="line-amount">${escapeHtml(money(item.total_deductions, { currency: false }))}</span></div>
              </div>
            </div>

            ${canPrepare && period.status === 'calculated' ? `
            <div class="detail-block">
              <h4>Add manual adjustment</h4>
              <form class="form-inline-grid" data-adjust-form="${escapeHtml(item.id)}">
                <div class="field" style="grid-column: span 2"><label>Description</label><input class="input input-sm" name="description" placeholder="Overtime, unpaid leave" required></div>
                <div class="field"><label>Direction</label><select class="select input-sm" name="line_type"><option value="earning">Earning</option><option value="deduction">Deduction</option></select></div>
                <div class="field"><label>Category</label><select class="select input-sm" name="category">${optionsHtml(categoryOptions, 'other')}</select></div>
                <div class="field"><label>Amount</label><input class="input input-sm input-num" name="amount" type="number" step="0.01" min="0.01" required></div>
                <div class="field"><label>Reason</label><input class="input input-sm" name="reason" required></div>
                <div class="field" style="grid-column: span 5"><span class="hint">Manual lines are kept on recalculation and lock when the payroll is finalized.</span></div>
                <div class="field"><button type="submit" class="btn btn-sm">Add adjustment</button></div>
              </form>
            </div>` : ''}

            <div class="detail-block">
              <h4>Advance allocation</h4>
              ${advancesHtml}
              ${editableAllocations ? '<p class="hint mt-sm">Open advances are deducted automatically when you calculate payroll. To deduct a different amount, change it and click Save. To skip an advance, click Release. Allocations lock when the period is finalized.</p>' : ''}
            </div>
            ${paymentsHtml}
          </div>
        </td>
      </tr>`;
  }).join('');

  container.innerHTML = `
    <a class="crumb" href="#/payroll">All payroll runs</a>
    <div class="page-head">
      <div>
        <div class="row" style="gap:10px; margin-bottom:4px">
          <h1>${escapeHtml(period.name)}</h1>
          ${statusBadge(period.status)}
        </div>
        <p class="page-sub"><span class="code">${escapeHtml(period.period_code)}</span>, ${escapeHtml(formatDate(period.start_date))} to ${escapeHtml(formatDate(period.end_date))}${period.notes ? `, ${escapeHtml(period.notes)}` : ''}</p>
      </div>
      <div class="page-actions">${actionButtons.join('')}</div>
    </div>

    ${period.status === 'calculated' ? alertBox('Check the totals, excluded employees and flags. Open advances are already deducted. When the figures are correct, click Finalize payroll to confirm and lock them.', 'info') : ''}
    ${period.status === 'finalized' ? alertBox(allPaid ? 'All salaries are paid. You can close the period.' : 'Figures are locked. Click Pay all salaries to pay every employee in one step, or open Details to pay one employee.', 'info') : ''}
    ${period.status === 'closed' ? alertBox('This run is done and locked. To change it, click Reopen run. You can still print payslips and open payments.', 'info') : ''}

    <div class="summary-strip">
      <div class="summary-item"><div class="summary-label">Employees</div><div class="summary-value is-plain">${escapeHtml(String(activeItems.length))}</div></div>
      <div class="summary-item"><div class="summary-label">Total earnings</div><div class="summary-value">${escapeHtml(money(totalEarnings))}</div></div>
      <div class="summary-item"><div class="summary-label">Deductions</div><div class="summary-value">${escapeHtml(money(totalDeductions))}</div></div>
      <div class="summary-item"><div class="summary-label">Advance allocations</div><div class="summary-value">${escapeHtml(money(totalAdvances))}</div></div>
      <div class="summary-item"><div class="summary-label">Net payable</div><div class="summary-value">${escapeHtml(money(totalNet))}</div></div>
      <div class="summary-item"><div class="summary-label">Paid</div><div class="summary-value">${escapeHtml(money(totalPaid))}</div></div>
      <div class="summary-item"><div class="summary-label">Outstanding</div><div class="summary-value">${escapeHtml(money(totalOutstanding))}</div></div>
    </div>

    ${excluded.length ? `
      <div class="inline-note is-warn" style="margin-bottom:14px">
        <strong>Excluded from calculation (${escapeHtml(String(excluded.length))}):</strong>
        ${escapeHtml(excluded.map((entry) => `${entry.employee_code} ${entry.full_name || ''} (${humanStatus(entry.reason)})`).join('; '))}
      </div>` : ''}
    ${flaggedItems.length ? `<p class="hint" style="margin-bottom:12px">${escapeHtml(String(flaggedItems.length))} item(s) have review flags. Expand a row to inspect and adjust.</p>` : ''}

    ${activeItems.length ? `
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Employee</th><th class="num">Basic</th><th class="num">Earnings</th><th class="num">Deductions</th><th class="num">Advances</th><th class="num">Net payable</th><th>Payment status</th><th></th></tr></thead>
          <tbody>${buildItemRows()}</tbody>
        </table>
      </div>` : emptyState(
    period.status === 'draft' ? 'No calculations yet' : 'No active salary items',
    period.status === 'draft' ? 'Click Calculate payroll to include eligible active employees with a salary revision effective on the period end date.' : 'Check employee status, joining dates and salary revisions, then recalculate if allowed.',
    canPrepare && ['draft', 'calculated'].includes(period.status) ? `<button type="button" class="btn btn-primary" id="btn-calculate-empty">${period.status === 'draft' ? 'Calculate payroll' : 'Recalculate payroll'}</button>` : '',
  )}
  `;

  // Expand / collapse rows
  container.querySelectorAll('[data-expand]').forEach((button) => {
    button.addEventListener('click', () => {
      const detail = container.querySelector(`[data-detail="${button.dataset.expand}"]`);
      if (!detail) return;
      const open = detail.hidden;
      detail.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? 'Hide details' : 'Details';
    });
  });

  const runAction = async (button, action, successMessage) => {
    if (button) {
      button.disabled = true;
      const original = button.textContent;
      button.textContent = 'Working...';
      try {
        await action();
        if (successMessage) toast(successMessage, 'success');
        reload();
      } catch (error) {
        toast(error.message || 'Request failed.', 'error');
        button.disabled = false;
        button.textContent = original;
      }
    }
  };

  const calculate = () => runAction(
    container.querySelector('#btn-calculate') || container.querySelector('#btn-calculate-empty'),
    async () => {
      const result = await rpc('calculate_payroll_period', { p_period_id: period.id });
      toast(`Payroll calculated: ${result.item_count} employee(s), net ${money(result.total_net)}${result.excluded?.length ? `, ${result.excluded.length} excluded` : ''}.`, 'success');
      reload();
    },
    null,
  );
  container.querySelector('#btn-calculate')?.addEventListener('click', calculate);
  container.querySelector('#btn-calculate-empty')?.addEventListener('click', calculate);

  container.querySelector('#btn-finalize')?.addEventListener('click', () => {
    const body = `
      <div class="inline-note">
        <strong>${escapeHtml(String(activeItems.length))} employee(s)</strong>, net payable <strong>${escapeHtml(money(totalNet))}</strong>.
      </div>
      ${excluded.length ? `<p class="hint">Excluded employees will not be paid in this period: ${escapeHtml(excluded.map((entry) => `${entry.employee_code} ${entry.full_name || ''} (${humanStatus(entry.reason)})`).join('; '))}.</p>` : ''}
      ${flaggedItems.length ? `<p class="hint">${escapeHtml(String(flaggedItems.length))} item(s) have review flags. Expand the rows and check them before you continue.</p>` : ''}
      <label class="check-row"><input type="checkbox" id="confirm-final" name="confirm_final" required> I checked the totals, excluded employees and flags.</label>
      <p class="hint">After finalization the figures and advance allocations lock. You can then record salary payments and create payslips. To change a finalized period later, reopen it first.</p>`;
    openModal({
      title: 'Confirm and finalize payroll',
      body,
      submitLabel: 'Finalize payroll',
      onSubmit: async (form) => {
        if (!form.get('confirm_final')) throw new Error('Confirm that you checked the worksheet first.');
        await rpc('finalize_payroll_period', { p_period_id: period.id, p_request_id: newRequestId() });
        toast('Payroll finalized. Figures and allocations are locked.', 'success');
        reload();
        return true;
      },
    });
  });

  container.querySelector('#btn-pay-all')?.addEventListener('click', () => {
    openPayAllModal(period, activeItems, accounts, reload);
  });

  container.querySelector('#btn-close')?.addEventListener('click', async () => {
    const result = await confirmAction({
      title: 'Close this payroll period?',
      message: `All items are paid (${money(totalPaid)}). Closing locks the period. No payment, void, allocation or payroll changes are allowed after closing.`,
      confirmLabel: 'Close period',
      danger: true,
    });
    if (!result.confirmed) return;
    runAction(container.querySelector('#btn-close'), async () => {
      await rpc('close_payroll_period', { p_period_id: period.id });
    }, 'Payroll period closed.');
  });

  container.querySelector('#btn-reopen')?.addEventListener('click', async () => {
    const result = await confirmAction({
      title: 'Reopen this payroll run?',
      message: 'All posted salary payments will be voided and reversed in the cash ledger. All active salary advance allocations will be released and become outstanding again. The run returns to calculated so you can edit salary, adjustments or advances, then run payroll again.',
      confirmLabel: 'Reopen run',
      danger: true,
      requireReason: true,
    });
    if (!result.confirmed) return;
    runAction(container.querySelector('#btn-reopen'), async () => {
      await rpc('reopen_payroll_period', { p_period_id: period.id, p_reason: result.reason });
    }, 'Payroll reopened. Payments were voided and advances were released.');
  });

  container.querySelector('#delete-period')?.addEventListener('click', async () => {
    const result = await confirmAction({
      title: 'Delete this payroll period permanently?',
      message: `This removes ${period.name} (${period.period_code}) and all linked records: ${activeItems.length} salary item(s), payslips, salary payments, advance allocations and linked cash entries. Advance balances are updated. This cannot be undone.`,
      confirmLabel: 'Delete period',
      danger: true,
      requireReason: true,
      reasonLabel: 'Reason for deletion',
    });
    if (!result.confirmed) return;
    try {
      await rpc('delete_payroll_period', { p_period_id: period.id, p_reason: result.reason });
      toast('Payroll period deleted.', 'success');
      window.location.hash = '#/payroll';
    } catch (error) {
      toast(error.message || 'Could not delete the payroll period.', 'error');
    }
  });

  // Manual adjustment forms
  container.querySelectorAll('[data-adjust-form]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const itemId = form.dataset.adjustForm;
      const values = Object.fromEntries(new FormData(form).entries());
      if (!values.description.trim()) return toast('Enter a description for the adjustment.', 'error');
      if (!values.reason.trim()) return toast('Enter a reason for the adjustment.', 'error');
      if (!Number.isFinite(Number(values.amount)) || Number(values.amount) <= 0) return toast('Enter an amount greater than zero.', 'error');
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Adding...';
      try {
        await rpc('add_payroll_adjustment', {
          p_salary_item_id: itemId,
          p_line_type: values.line_type,
          p_description: values.description.trim(),
          p_category: values.category || 'other',
          p_amount: Number(values.amount),
          p_reason: values.reason.trim(),
        });
        toast('Manual adjustment added.', 'success');
        reload();
      } catch (error) {
        toast(error.message, 'error');
        button.disabled = false;
        button.textContent = 'Add adjustment';
      }
    });
  });

  // Remove manual adjustment
  container.querySelectorAll('[data-remove-adjustment]').forEach((button) => {
    button.addEventListener('click', async () => {
      const result = await confirmAction({ title: 'Remove this adjustment?', message: 'The salary item totals will be recalculated.', confirmLabel: 'Remove adjustment', danger: true, requireReason: true });
      if (!result.confirmed) return;
      try {
        await rpc('remove_payroll_adjustment', { p_line_id: button.dataset.removeAdjustment, p_reason: result.reason });
        toast('Adjustment removed.', 'success');
        reload();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });

  // Advance allocation save / release
  container.querySelectorAll('[data-alloc-save]').forEach((button) => {
    button.addEventListener('click', async () => {
      const advanceId = button.dataset.allocSave;
      const detailRow = button.closest('tr');
      const input = detailRow.querySelector(`[data-alloc-input="${advanceId}"]`);
      const amount = Number(input?.value);
      if (!Number.isFinite(amount) || amount <= 0) return toast('Enter an allocation amount greater than zero.', 'error');
      const finalItemId = button.closest('tr.detail-row')?.dataset.detail;
      if (!finalItemId) return toast('Could not identify the salary item. Reload the page.', 'error');
      button.disabled = true;
      try {
        await rpc('set_salary_advance_allocation', { p_advance_id: advanceId, p_salary_item_id: finalItemId, p_amount: amount });
        toast('Advance allocation saved.', 'success');
        reload();
      } catch (error) {
        toast(error.message, 'error');
        button.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-alloc-release]').forEach((button) => {
    button.addEventListener('click', async () => {
      const result = await confirmAction({ title: 'Release this advance allocation?', message: 'The allocated amount becomes outstanding again and can be allocated in another period.', confirmLabel: 'Release allocation', requireReason: true });
      if (!result.confirmed) return;
      try {
        await rpc('reverse_advance_allocation', { p_allocation_id: button.dataset.allocRelease, p_reason: result.reason });
        toast('Allocation released.', 'success');
        reload();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });

  // Payments
  container.querySelectorAll('[data-add-payment]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = activeItems.find((entry) => entry.id === button.dataset.addPayment);
      if (item) openPaymentModal(ctx, item, period, accounts, reload);
    });
  });
  container.querySelectorAll('[data-void-payment]').forEach((button) => {
    button.addEventListener('click', async () => {
      const result = await confirmAction({ title: 'Void this salary payment?', message: 'This posts a cash-in reversal and returns the amount to outstanding salary. The payment stays in history as voided.', confirmLabel: 'Void payment', danger: true, requireReason: true });
      if (!result.confirmed) return;
      try {
        await rpc('void_salary_payment', { p_payment_id: button.dataset.voidPayment, p_reason: result.reason });
        toast('Payment voided and reversed in the cash ledger.', 'success');
        reload();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });
}
