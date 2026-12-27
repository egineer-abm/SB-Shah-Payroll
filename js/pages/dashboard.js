import { rpc } from '../lib/api.js';
import { escapeHtml, errorState, emptyState, loadingHtml } from '../lib/dom.js';
import { money, formatDate } from '../lib/format.js';
import { statusBadge } from '../lib/ui.js';

export async function renderDashboard(container, params, query, ctx) {
  container.innerHTML = loadingHtml('Loading payroll overview...');
  let data;
  try {
    data = await rpc('get_payroll_dashboard');
  } catch (error) {
    container.innerHTML = errorState(error.message);
    return;
  }

  const latest = data.latest_finalized;
  const periods = data.recent_periods || [];
  const canPrepare = ctx.access.can('payroll.prepare');
  const actions = [];
  if (ctx.access.can('employees.manage')) actions.push('<a class="btn btn-primary" href="#/employees/new">Register employee</a>');
  if (canPrepare) actions.push('<a class="btn" href="#/payroll">Open payroll runs</a>');
  if (ctx.access.can('payroll.advances.manage')) actions.push('<a class="btn" href="#/advances">Record advance</a>');

  const rows = periods.map((period) => `
    <tr class="row-click" data-href="#/payroll/${escapeHtml(period.id)}">
      <td><div class="cell-main">${escapeHtml(period.name)}</div><div class="cell-sub code">${escapeHtml(period.period_code)}</div></td>
      <td>${escapeHtml(formatDate(period.start_date))} to ${escapeHtml(formatDate(period.end_date))}</td>
      <td>${statusBadge(period.status)}</td>
      <td class="num">${escapeHtml(String(period.employee_count))}</td>
      <td class="num">${escapeHtml(money(period.net_total))}</td>
    </tr>`).join('');

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Payroll overview</h1>
        <p class="page-sub">A live view of employees, payouts and advances. Figures below use posted and finalized records.</p>
      </div>
      <div class="page-actions">${actions.join('')}</div>
    </div>

    <div class="ledger-hero">
      <div class="ledger-hero-main">
        <span class="label">Latest finalized payroll cost</span>
        <span class="figure">${latest ? escapeHtml(money(latest.net_total)) : 'No finalized payroll yet'}</span>
        <span class="meta">${latest ? `${escapeHtml(latest.name)} · ${escapeHtml(String(latest.employee_count))} employee(s) · period ends ${escapeHtml(formatDate(latest.end_date))}` : 'Finalize a payroll period to record the liability here.'}</span>
      </div>
      <div class="ledger-hero-side">
        <div class="summary-item">
          <div class="summary-label">Active employees</div>
          <div class="summary-value">${escapeHtml(String(data.active_employees))}</div>
        </div>
        <div class="summary-item">
          <div class="summary-label">Unpaid salary</div>
          <div class="summary-value">${escapeHtml(money(data.unpaid_salary))}</div>
        </div>
        <div class="summary-item">
          <div class="summary-label">Paid this month</div>
          <div class="summary-value">${escapeHtml(money(data.paid_this_month))}</div>
        </div>
        <div class="summary-item">
          <div class="summary-label">Outstanding advances</div>
          <div class="summary-value">${escapeHtml(money(data.outstanding_advances))}</div>
        </div>
      </div>
    </div>

    ${data.pending_approval_count > 0 ? `
      <div class="inline-note is-warn" style="margin-bottom:18px">
        <strong>${escapeHtml(String(data.pending_approval_count))} payroll period(s) waiting for approval</strong> with net payable ${escapeHtml(money(data.pending_approval_net))}.
        <a class="link" href="#/payroll">Open payroll runs</a>
      </div>` : ''}

    <section>
      <div class="row-between" style="margin-bottom:10px">
        <h2 class="section-title" style="margin:0">Recent payroll periods</h2>
        <a class="link small" href="#/payroll">View all periods</a>
      </div>
      ${periods.length ? `
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Period</th><th>Dates</th><th>Status</th><th class="num">Employees</th><th class="num">Net payable</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>` : emptyState('No payroll periods yet', 'Create a monthly period after you register employees and set their salary.', canPrepare ? '<a class="btn btn-primary" href="#/payroll">Go to payroll runs</a>' : '')}
    </section>`;

  container.querySelectorAll('tr[data-href]').forEach((row) => {
    row.addEventListener('click', () => { window.location.hash = row.dataset.href; });
  });
}
