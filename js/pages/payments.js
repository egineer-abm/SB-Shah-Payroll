import { rpc, fetchRows, logExport } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, optionsHtml, confirmAction, toast } from '../lib/dom.js';
import { money, formatDate, todayKarachi, toCsv, downloadCsv } from '../lib/format.js';
import { statusBadge, paymentMethodLabel } from '../lib/ui.js';

const methodOptions = [
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'bank_transfer', label: 'Bank transfer' },
];
const statusOptions = [
  { value: 'posted', label: 'Posted' },
  { value: 'voided', label: 'Voided' },
];

export async function renderPayments(container, params, query, ctx) {
  if (!ctx.access.canAny('payroll.pay', 'payroll.reports.view', 'payroll.salary.view')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view salary payments.');
    return;
  }
  container.innerHTML = loadingHtml('Loading payments...');
  let payments;
  try {
    payments = await fetchRows('salary_payments', {
      select: '*, employees(full_name, employee_code), salary_periods(period_code, name, status), cash_accounts(name)',
      orderBy: 'payment_date', ascending: false,
    });
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load payments</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const state = { search: query.search || '', status: query.status || '', method: query.method || '' };
  const canExport = ctx.access.can('payroll.export');
  const canPay = ctx.access.can('payroll.pay');

  const render = () => {
    const term = state.search.trim().toLowerCase();
    const filtered = payments.filter((payment) => {
      if (state.status && payment.status !== state.status) return false;
      if (state.method && payment.payment_method !== state.method) return false;
      if (!term) return true;
      return [payment.payment_no, payment.reference_no, payment.employees?.full_name, payment.employees?.employee_code]
        .some((value) => String(value || '').toLowerCase().includes(term));
    });
    const posted = payments.filter((payment) => payment.status === 'posted').reduce((sum, payment) => sum + Number(payment.amount), 0);
    const voided = payments.filter((payment) => payment.status === 'voided').reduce((sum, payment) => sum + Number(payment.amount), 0);
    const rows = filtered.map((payment) => `
      <tr class="${payment.status === 'voided' ? 'is-voided' : ''}">
        <td><span class="code">${escapeHtml(payment.payment_no)}</span></td>
        <td>${escapeHtml(formatDate(payment.payment_date))}</td>
        <td><div class="cell-main">${escapeHtml(payment.employees?.full_name || 'Employee')}</div><div class="cell-sub code">${escapeHtml(payment.employees?.employee_code || '')}</div></td>
        <td>${escapeHtml(payment.salary_periods?.name || '')}<div class="cell-sub code">${escapeHtml(payment.salary_periods?.period_code || '')}</div></td>
        <td class="num">${escapeHtml(money(payment.amount))}</td>
        <td>${escapeHtml(paymentMethodLabel(payment.payment_method))}</td>
        <td>${escapeHtml(payment.cash_accounts?.name || '')}</td>
        <td>${escapeHtml(payment.reference_no || '—')}</td>
        <td>${statusBadge(payment.status)}</td>
        <td class="actions">${payment.status === 'posted' && canPay && payment.salary_periods?.status === 'finalized' ? `<button type="button" class="btn btn-sm btn-danger" data-void-payment="${escapeHtml(payment.id)}">Void</button>` : ''}</td>
      </tr>`).join('');

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Salary payments</h1>
          <p class="page-sub">Every posted payment links to one cash-out entry. Voided payments stay visible with their reversal.</p>
        </div>
        <div class="page-actions">
          ${canExport ? '<button type="button" class="btn" id="export-payments">Export CSV</button>' : ''}
        </div>
      </div>
      <div class="summary-strip">
        <div class="summary-item"><div class="summary-label">Posted payments</div><div class="summary-value">${escapeHtml(money(posted))}</div></div>
        <div class="summary-item"><div class="summary-label">Voided payments</div><div class="summary-value">${escapeHtml(money(voided))}</div></div>
        <div class="summary-item"><div class="summary-label">Records shown</div><div class="summary-value is-plain">${escapeHtml(String(filtered.length))}</div></div>
      </div>
      <div class="filter-bar">
        <div class="field grow"><label for="payment-search">Search</label><input class="input" id="payment-search" type="search" placeholder="Payment no, employee, reference" value="${escapeHtml(state.search)}"></div>
        <div class="field"><label for="payment-status">Status</label><select class="select" id="payment-status">${optionsHtml(statusOptions, state.status, 'All statuses')}</select></div>
        <div class="field"><label for="payment-method">Method</label><select class="select" id="payment-method">${optionsHtml(methodOptions, state.method, 'All methods')}</select></div>
      </div>
      ${payments.length ? `
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Payment</th><th>Date</th><th>Employee</th><th>Period</th><th class="num">Amount</th><th>Method</th><th>Account</th><th>Reference</th><th>Status</th><th></th></tr></thead>
            <tbody>${rows || '<tr><td colspan="10" class="empty-cell">No payments match these filters.</td></tr>'}</tbody>
          </table>
        </div>` : emptyState('No salary payments yet', 'Finalize a payroll period and record payments from the worksheet.')}`;

    const search = container.querySelector('#payment-search');
    search.addEventListener('input', () => {
      state.search = search.value;
      render();
      const next = container.querySelector('#payment-search');
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    });
    container.querySelector('#payment-status').addEventListener('change', (event) => {
      state.status = event.target.value;
      render();
    });
    container.querySelector('#payment-method').addEventListener('change', (event) => {
      state.method = event.target.value;
      render();
    });
    container.querySelector('#export-payments')?.addEventListener('click', () => {
      const headers = ['Payment no', 'Date', 'Employee code', 'Employee', 'Period', 'Amount', 'Method', 'Account', 'Reference', 'Status'];
      const csvRows = filtered.map((payment) => [
        payment.payment_no, payment.payment_date, payment.employees?.employee_code || '', payment.employees?.full_name || '',
        payment.salary_periods?.period_code || '', Number(payment.amount).toFixed(2), paymentMethodLabel(payment.payment_method),
        payment.cash_accounts?.name || '', payment.reference_no || '', payment.status,
      ]);
      downloadCsv(`salary-payments-${todayKarachi()}.csv`, toCsv(headers, csvRows));
      logExport('salary_payments_register', { status: state.status, method: state.method, search: state.search }, csvRows.length);
    });
    container.querySelectorAll('[data-void-payment]').forEach((button) => {
      button.addEventListener('click', async () => {
        const result = await confirmAction({
          title: 'Void this salary payment?',
          message: 'This posts a cash-in reversal and returns the amount to outstanding salary. The payment stays in history as voided.',
          confirmLabel: 'Void payment',
          danger: true,
          requireReason: true,
        });
        if (!result.confirmed) return;
        try {
          await rpc('void_salary_payment', { p_payment_id: button.dataset.voidPayment, p_reason: result.reason });
          toast('Payment voided and reversed in the cash ledger.', 'success');
          ctx.reload();
        } catch (error) {
          toast(error.message, 'error');
        }
      });
    });
  };
  render();
}
