import { rpc, fetchRows, fetchOne } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, confirmAction, toast, optionsHtml } from '../lib/dom.js';
import { money, formatDate, todayKarachi, monthRange, humanStatus } from '../lib/format.js';
import { statusBadge, flagBadges, paymentMethodLabel, payrollStatusBadge, alertBox } from '../lib/ui.js';

const methodOptions = [
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'bank_transfer', label: 'Bank transfer' },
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
  const canDelete = ctx.access.can('payroll.prepare') || ctx.access.can('payroll.finalize');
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
        <td>${payrollStatusBadge(period.status)}</td>
        <td class="num">${escapeHtml(String(items.length))}</td>
        <td class="num">${escapeHtml(money(advances))}</td>
        <td class="num">${escapeHtml(money(net))}</td>
        <td class="num">${escapeHtml(money(paid))}</td>
        <td class="actions">
          <a class="btn btn-sm" href="#/payroll/${escapeHtml(period.id)}">Open</a>
          ${canDelete ? `<button type="button" class="btn btn-sm btn-danger" data-delete-run="${escapeHtml(period.id)}">Delete</button>` : ''}
        </td>
      </tr>`;
  }).join('');

  const defaultMonth = todayKarachi().slice(0, 7);
  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Payroll</h1>
        <p class="page-sub">Each employee salary is saved once at registration. Run payroll for a month. One action creates the month, deducts open advances, pays every active employee from the account you choose and posts the payments.</p>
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
      message: `All active employees with salary will be paid on ${formatDate(values.payment_date)} from ${account ? account.name : 'the selected account'}. Open advances are deducted automatically. Salary payments are posted to the account. If this month already has a run, delete it first.`,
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

export async function renderPayrollPeriod(container, params, query, ctx) {
  if (!canAccessPayroll(ctx.access)) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot open payroll runs.');
    return;
  }
  container.innerHTML = loadingHtml('Loading payroll run...');
  const canDeletePeriod = ctx.access.can('payroll.prepare') || ctx.access.can('payroll.finalize');
  const canSlips = ctx.access.can('payroll.slips.view');

  let period;
  let items = [];
  let advances = [];
  try {
    period = await fetchOne('salary_periods', { filters: { id: params.id } });
    if (!period) throw new Error('Payroll run not found or you do not have access.');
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
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load payroll run</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const activeItems = items.filter((item) => item.status === 'active');
  const totalEarnings = activeItems.reduce((sum, item) => sum + Number(item.total_earnings), 0);
  const totalDeductions = activeItems.reduce((sum, item) => sum + Number(item.total_deductions), 0);
  const totalAdvances = activeItems.reduce((sum, item) => sum + Number(item.total_advance_allocation), 0);
  const totalNet = activeItems.reduce((sum, item) => sum + Number(item.net_payable), 0);
  const totalPaid = activeItems.reduce((sum, item) => sum + Number(item.total_paid), 0);
  const totalOutstanding = totalNet - totalPaid;
  const flaggedItems = activeItems.filter((item) => (item.flags || []).length > 0);
  const excluded = period.last_calculation?.excluded || [];
  const isDone = ['finalized', 'closed'].includes(period.status);

  const buildItemRows = () => activeItems.map((item) => {
    const lines = [...(item.salary_item_lines || [])].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
    const earningsLines = lines.filter((line) => ['basic', 'earning'].includes(line.line_type));
    const deductionsLines = lines.filter((line) => line.line_type === 'deduction');
    const employeeAdvances = advances.filter((advance) => advance.employee_id === item.employee_id);

    const lineRows = (list) => list.length
      ? list.map((line) => `
          <div class="line-row">
            <span>${escapeHtml(line.description)}${line.source === 'manual' ? ' <span class="flag">manual</span>' : ''}</span>
            <span class="line-amount">${escapeHtml(money(line.amount, { currency: false }))}</span>
          </div>`).join('')
      : '<p class="hint">None.</p>';

    const advancesHtml = employeeAdvances.length ? employeeAdvances.map((advance) => {
      const allAllocations = advance.advance_allocations || [];
      const existing = allAllocations.find((allocation) => allocation.salary_item_id === item.id && allocation.allocation_type === 'salary' && allocation.status === 'active');
      const outstandingCurrent = Math.max(0, Number(advance.amount) - allAllocations
        .filter((allocation) => allocation.status === 'active')
        .reduce((sum, allocation) => sum + Number(allocation.amount), 0));
      return `<div class="allocation-row">
        <div class="adv-meta"><span class="code">${escapeHtml(advance.advance_no)}</span>, outstanding ${escapeHtml(money(outstandingCurrent))}</div>
        <div class="num">${existing ? escapeHtml(money(existing.amount)) : '—'}</div>
      </div>`;
    }).join('') : '<p class="hint">No open advances for this employee.</p>';

    const payments = [...(item.salary_payments || [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const paymentsHtml = payments.length ? `
      <div class="detail-block">
        <h4>Payments</h4>
        <ul class="line-list">${payments.map((payment) => `
          <li class="line-row${payment.status === 'voided' ? ' is-voided' : ''}">
            <span>
              <span class="code">${escapeHtml(payment.payment_no)}</span>, ${escapeHtml(formatDate(payment.payment_date))}, ${escapeHtml(paymentMethodLabel(payment.payment_method))}${payment.reference_no ? `, ${escapeHtml(payment.reference_no)}` : ''}
              ${payment.status === 'voided' ? '<span class="badge">Voided</span>' : ''}
              <span class="line-amount">${escapeHtml(money(payment.amount))}</span>
            </span>
          </li>`).join('')}</ul>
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
          ${canSlips && isDone ? `<a class="btn btn-sm" href="#/payslips/${escapeHtml(item.id)}">Payslip</a>` : ''}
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

            <div class="detail-block">
              <h4>Advance allocation</h4>
              ${advancesHtml}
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
          ${payrollStatusBadge(period.status)}
        </div>
        <p class="page-sub"><span class="code">${escapeHtml(period.period_code)}</span>, ${escapeHtml(formatDate(period.start_date))} to ${escapeHtml(formatDate(period.end_date))}${period.notes ? `, ${escapeHtml(period.notes)}` : ''}</p>
      </div>
      <div class="page-actions">
        ${canDeletePeriod ? '<button type="button" class="btn btn-danger" id="delete-period">Delete run</button>' : ''}
      </div>
    </div>

    ${isDone ? alertBox('This payroll run is complete. Salaries are paid and cash entries are posted. To correct it, delete this run and run payroll again for the month.', 'info') : ''}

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
    ${flaggedItems.length ? `<p class="hint" style="margin-bottom:12px">${escapeHtml(String(flaggedItems.length))} item(s) have review flags.</p>` : ''}

    ${activeItems.length ? `
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Employee</th><th class="num">Basic</th><th class="num">Earnings</th><th class="num">Deductions</th><th class="num">Advances</th><th class="num">Net payable</th><th>Payment status</th><th></th></tr></thead>
          <tbody>${buildItemRows()}</tbody>
        </table>
      </div>` : emptyState('No salary items', 'This run has no active salary items. Delete it and run payroll again after you add salary to active employees.', '')}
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

  container.querySelector('#delete-period')?.addEventListener('click', async () => {
    const result = await confirmAction({
      title: 'Delete this payroll run permanently?',
      message: `This removes ${period.name} (${period.period_code}) and all linked records: ${activeItems.length} salary item(s), payslips, salary payments, advance allocations and linked cash entries. Advance balances are updated. This cannot be undone.`,
      confirmLabel: 'Delete run',
      danger: true,
      requireReason: true,
      reasonLabel: 'Reason for deletion',
    });
    if (!result.confirmed) return;
    try {
      await rpc('delete_payroll_period', { p_period_id: period.id, p_reason: result.reason });
      toast('Payroll run deleted.', 'success');
      window.location.hash = '#/payroll';
    } catch (error) {
      toast(error.message || 'Could not delete the payroll run.', 'error');
    }
  });
}
