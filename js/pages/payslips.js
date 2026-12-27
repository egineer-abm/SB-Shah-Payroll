import { rpc, fetchRows, fetchOne } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, openModal, toast } from '../lib/dom.js';
import { money, formatDate, formatDateTime, humanStatus, amountToWords } from '../lib/format.js';
import { statusBadge, paymentMethodLabel } from '../lib/ui.js';

export async function renderPayslipList(container, params, query, ctx) {
  if (!ctx.access.can('payroll.slips.view')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view payslips.');
    return;
  }
  container.innerHTML = loadingHtml('Loading payslips...');
  let items;
  try {
    items = await fetchRows('salary_items', {
      select: 'id, period_id, employee_code_snapshot, employee_name_snapshot, net_payable, total_paid, payment_status, salary_periods(period_code, name, status, end_date), salary_slips(slip_no, version, status)',
      orderBy: 'employee_code_snapshot', ascending: true,
    });
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load payslips</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }
  const finalized = items.filter((item) => ['finalized', 'closed'].includes(item.salary_periods?.status));
  const grouped = new Map();
  for (const item of finalized) {
    const code = item.salary_periods?.period_code || 'unknown';
    if (!grouped.has(code)) grouped.set(code, { period: item.salary_periods, items: [] });
    grouped.get(code).items.push(item);
  }
  const groups = [...grouped.values()].sort((a, b) => String(b.period.period_code).localeCompare(String(a.period.period_code)));

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Payslips</h1>
        <p class="page-sub">Payslips come from finalized salary items. Regenerating a slip keeps the old version as superseded.</p>
      </div>
    </div>
    ${groups.length ? groups.map((group) => `
      <section style="margin-bottom:22px">
        <div class="row-between" style="margin-bottom:8px">
          <div>
            <h2 class="section-title" style="margin:0">${escapeHtml(group.period.name)}</h2>
            <p class="small muted"><span class="code">${escapeHtml(group.period.period_code)}</span> · period ends ${escapeHtml(formatDate(group.period.end_date))}</p>
          </div>
          ${statusBadge(group.period.status)}
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Code</th><th>Employee</th><th class="num">Net payable</th><th class="num">Paid</th><th>Payment status</th><th>Slip</th><th></th></tr></thead>
            <tbody>${group.items.map((item) => {
    const activeSlip = (item.salary_slips || []).find((slip) => slip.status === 'active');
    return `<tr>
                <td><span class="code">${escapeHtml(item.employee_code_snapshot)}</span></td>
                <td><div class="cell-main">${escapeHtml(item.employee_name_snapshot)}</div></td>
                <td class="num">${escapeHtml(money(item.net_payable))}</td>
                <td class="num">${escapeHtml(money(item.total_paid))}</td>
                <td>${statusBadge(item.payment_status)}</td>
                <td>${activeSlip ? `<span class="code">${escapeHtml(activeSlip.slip_no)}</span>` : '<span class="muted small">Not generated</span>'}</td>
                <td class="actions"><a class="btn btn-sm" href="#/payslips/${escapeHtml(item.id)}">${activeSlip ? 'Open payslip' : 'Generate payslip'}</a></td>
              </tr>`;
  }).join('')}</tbody>
          </table>
        </div>
      </section>`).join('') : emptyState('No finalized payroll yet', 'Finalize a payroll period to make payslips available.')}`;
}

function slipLines(lines, type) {
  return lines.filter((line) => (type === 'earning' ? ['basic', 'earning'].includes(line.line_type) : line.line_type === 'deduction'));
}

export async function renderPayslip(container, params, query, ctx) {
  if (!ctx.access.can('payroll.slips.view')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view payslips.');
    return;
  }
  container.innerHTML = loadingHtml('Preparing payslip...');
  const itemId = params.id;

  const loadItem = () => fetchOne('salary_items', {
    select: '*, salary_item_lines(*), salary_payments(*), advance_allocations(*, employee_advances(advance_no, advance_date)), salary_slips(*), salary_periods(*)',
    filters: { id: itemId },
  });

  let item;
  let settingsRows = [];
  try {
    item = await loadItem();
    if (!item) throw new Error('Salary item not found or you do not have access.');
    if (!['finalized', 'closed'].includes(item.salary_periods?.status)) throw new Error('Payslips are available only after payroll is finalized.');
    settingsRows = await fetchRows('app_settings', { filters: { key: ['company_name', 'company_address'] } }).catch(() => []);
    const hasActiveSlip = (item.salary_slips || []).some((slip) => slip.status === 'active');
    if (!hasActiveSlip) {
      await rpc('generate_salary_slip', { p_salary_item_id: itemId, p_reason: null });
      item = await loadItem();
      if (!item) throw new Error('Salary item not found after generating the payslip.');
    }
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not prepare payslip</strong><span>${escapeHtml(error.message)}</span></div><p class="row" style="justify-content:center"><a class="btn" href="#/payslips">Back to payslips</a></p>`;
    return;
  }

  const settings = Object.fromEntries(settingsRows.map((row) => [row.key, row.value]));
  const companyName = settings.company_name || 'SB Shah Construction';
  const companyAddress = settings.company_address || 'Sujawal Head Office, Sindh, Pakistan';
  const period = item.salary_periods || {};
  const lines = [...(item.salary_item_lines || [])].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  const earningLines = slipLines(lines, 'earning');
  const deductionLines = slipLines(lines, 'deduction');
  const allocations = (item.advance_allocations || []).filter((allocation) => allocation.allocation_type === 'salary' && allocation.status === 'active');
  const postedPayments = (item.salary_payments || []).filter((payment) => payment.status === 'posted')
    .sort((a, b) => `${a.payment_date} ${a.created_at}`.localeCompare(`${b.payment_date} ${b.created_at}`));
  const activeSlip = (item.salary_slips || []).find((slip) => slip.status === 'active');
  const outstanding = Number(item.net_payable) - Number(item.total_paid);
  const totalAllocations = allocations.reduce((sum, allocation) => sum + Number(allocation.amount), 0);

  const rowHtml = (label, amount) => `<tr><td>${escapeHtml(label)}</td><td class="num">${escapeHtml(money(amount, { currency: false }))}</td></tr>`;

  container.innerHTML = `
    <div class="payslip-toolbar no-print">
      <a class="crumb" style="margin:0" href="#/payslips">&larr; All payslips</a>
      <div class="page-actions">
        <button type="button" class="btn" id="regenerate-slip">Regenerate payslip</button>
        <button type="button" class="btn btn-primary" id="print-slip">Print or save PDF</button>
      </div>
    </div>
    <article class="payslip-sheet" aria-label="Salary slip">
      <header class="payslip-head">
        <div class="payslip-brand">
          <img src="assets/logo-mark.png" alt="SB Shah logo">
          <div>
            <h2>${escapeHtml(companyName)}</h2>
            <p>${escapeHtml(companyAddress)}</p>
          </div>
        </div>
        <div class="payslip-title">
          <h1>Salary Slip</h1>
          <p>${escapeHtml(activeSlip?.slip_no || '')}</p>
          <p>${escapeHtml(period.name || '')} · ${escapeHtml(period.period_code || '')}</p>
        </div>
      </header>

      <div class="payslip-meta">
        <div class="def-item"><div class="def-label">Employee code</div><div class="def-value code">${escapeHtml(item.employee_code_snapshot)}</div></div>
        <div class="def-item"><div class="def-label">Employee name</div><div class="def-value">${escapeHtml(item.employee_name_snapshot)}</div></div>
        <div class="def-item"><div class="def-label">Designation</div><div class="def-value">${escapeHtml(item.designation_snapshot)}</div></div>
        <div class="def-item"><div class="def-label">Department</div><div class="def-value">${escapeHtml(item.department_snapshot)}</div></div>
        <div class="def-item"><div class="def-label">Site or project</div><div class="def-value">${escapeHtml(item.site_snapshot || '—')}</div></div>
        <div class="def-item"><div class="def-label">Period dates</div><div class="def-value">${escapeHtml(formatDate(period.start_date))} to ${escapeHtml(formatDate(period.end_date))}</div></div>
        <div class="def-item"><div class="def-label">Slip version</div><div class="def-value">${escapeHtml(activeSlip ? `Version ${activeSlip.version}` : 'Draft')}</div></div>
        <div class="def-item"><div class="def-label">Payment status</div><div class="def-value">${escapeHtml(humanStatus(item.payment_status))}</div></div>
      </div>

      <div class="payslip-cols">
        <div>
          <h3>Earnings</h3>
          <table class="slip-table">
            <thead><tr><th>Description</th><th class="num">Amount (PKR)</th></tr></thead>
            <tbody>
              ${earningLines.map((line) => rowHtml(line.description, line.amount)).join('')}
              <tr class="total-row"><td>Total earnings</td><td class="num">${escapeHtml(money(item.total_earnings, { currency: false }))}</td></tr>
            </tbody>
          </table>
        </div>
        <div>
          <h3>Deductions</h3>
          <table class="slip-table">
            <thead><tr><th>Description</th><th class="num">Amount (PKR)</th></tr></thead>
            <tbody>
              ${deductionLines.length ? deductionLines.map((line) => rowHtml(line.description, line.amount)).join('') : '<tr><td>None</td><td class="num">0.00</td></tr>'}
              <tr class="total-row"><td>Total deductions</td><td class="num">${escapeHtml(money(item.total_deductions, { currency: false }))}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="payslip-payments">
        <h3 style="font-size:var(--text-sm);font-weight:600;margin-bottom:6px">Advance allocation</h3>
        <table class="slip-table">
          <thead><tr><th>Advance</th><th>Advance date</th><th class="num">Allocated (PKR)</th></tr></thead>
          <tbody>
            ${allocations.length ? allocations.map((allocation) => `<tr><td><span class="code">${escapeHtml(allocation.employee_advances?.advance_no || '')}</span></td><td>${escapeHtml(formatDate(allocation.employee_advances?.advance_date))}</td><td class="num">${escapeHtml(money(allocation.amount, { currency: false }))}</td></tr>`).join('') : '<tr><td>None</td><td>—</td><td class="num">0.00</td></tr>'}
            <tr class="total-row"><td colspan="2">Total advance allocation</td><td class="num">${escapeHtml(money(totalAllocations, { currency: false }))}</td></tr>
          </tbody>
        </table>
      </div>

      <div class="payslip-summary">
        <div>
          <div class="line-row"><span>Gross earnings</span><span class="line-amount">${escapeHtml(money(item.total_earnings))}</span></div>
          <div class="line-row"><span>Total deductions</span><span class="line-amount">${escapeHtml(money(item.total_deductions))}</span></div>
          <div class="line-row"><span>Advance allocation</span><span class="line-amount">${escapeHtml(money(item.total_advance_allocation))}</span></div>
          <div class="line-row net"><span>Net payable</span><span class="line-amount">${escapeHtml(money(item.net_payable))}</span></div>
        </div>
        <div>
          <div class="line-row"><span>Amount paid</span><span class="line-amount">${escapeHtml(money(item.total_paid))}</span></div>
          <div class="line-row"><span>Outstanding salary</span><span class="line-amount">${escapeHtml(money(outstanding))}</span></div>
          <div class="line-row"><span>Payment status</span><span class="line-amount">${escapeHtml(humanStatus(item.payment_status))}</span></div>
        </div>
      </div>
      <p class="payslip-words"><strong>Net payable in words:</strong> ${escapeHtml(amountToWords(item.net_payable))}</p>

      <div class="payslip-payments">
        <h3 style="font-size:var(--text-sm);font-weight:600;margin-bottom:6px">Payment history</h3>
        <table class="slip-table">
          <thead><tr><th>Date</th><th>Payment no</th><th>Method</th><th>Reference</th><th class="num">Amount (PKR)</th></tr></thead>
          <tbody>
            ${postedPayments.length ? postedPayments.map((payment) => `<tr><td>${escapeHtml(formatDate(payment.payment_date))}</td><td><span class="code">${escapeHtml(payment.payment_no)}</span></td><td>${escapeHtml(paymentMethodLabel(payment.payment_method))}</td><td>${escapeHtml(payment.reference_no || '—')}</td><td class="num">${escapeHtml(money(payment.amount, { currency: false }))}</td></tr>`).join('') : '<tr><td colspan="5">No payments posted yet.</td></tr>'}
          </tbody>
        </table>
      </div>

      <footer class="payslip-foot">
        <span>Computer-generated payslip from SB Shah Payroll. Figures come from the finalized salary item and do not change with later salary revisions.</span>
        <span>Generated ${escapeHtml(formatDateTime(activeSlip?.generated_at))} · Asia/Karachi</span>
      </footer>
    </article>`;

  container.querySelector('#print-slip').addEventListener('click', () => window.print());
  container.querySelector('#regenerate-slip')?.addEventListener('click', () => {
    openModal({
      title: 'Regenerate payslip',
      body: `
        <p class="small">A new version is created and the current slip becomes superseded. The old version stays in the audit history.</p>
        <div class="field"><label for="regen-reason">Reason <span class="req">*</span></label><textarea class="textarea" id="regen-reason" name="reason" required></textarea></div>`,
      submitLabel: 'Generate new version',
      onSubmit: async (form) => {
        const reason = String(form.get('reason') || '').trim();
        if (!reason) throw new Error('Enter a reason to regenerate the payslip.');
        await rpc('generate_salary_slip', { p_salary_item_id: itemId, p_reason: reason });
        toast('New payslip version generated.', 'success');
        ctx.reload();
        return true;
      },
    });
  });
}
