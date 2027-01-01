import { fetchRows } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, optionsHtml } from '../lib/dom.js';
import { money, formatDate, todayKarachi, toCsv, downloadCsv, humanStatus, round2 } from '../lib/format.js';
import { outstandingAdvance } from '../lib/validation.js';
import { statusBadge, paymentMethodLabel } from '../lib/ui.js';

const reportTypes = [
  { value: 'payroll', label: 'Payroll register' },
  { value: 'cost', label: 'Payroll cost summary' },
  { value: 'unpaid', label: 'Unpaid salary' },
  { value: 'statutory', label: 'Statutory deductions' },
  { value: 'advances', label: 'Outstanding advances' },
  { value: 'payments', label: 'Salary payments register' },
  { value: 'cash', label: 'Cash account statement' },
  { value: 'revisions', label: 'Salary revision history' },
  { value: 'employees', label: 'Employee directory' },
];

function exportCsv(name, headers, rows) {
  downloadCsv(`${name}-${todayKarachi()}.csv`, toCsv(headers, rows));
}

export async function renderReports(container, params, query, ctx) {
  if (!ctx.access.can('payroll.reports.view')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view reports.');
    return;
  }
  const report = reportTypes.some((type) => type.value === query.report) ? query.report : 'payroll';
  const canExport = ctx.access.can('payroll.export');
  container.innerHTML = loadingHtml('Building report...');

  const baseHead = `
    <div class="page-head">
      <div>
        <h1>Reports</h1>
        <p class="page-sub">Reports read database records directly. Totals are computed from the same rows you see below.</p>
      </div>
      <div class="page-actions" id="report-actions"></div>
    </div>
    <div class="filter-bar">
      <div class="field">
        <label for="report-type">Report</label>
        <select class="select" id="report-type">${optionsHtml(reportTypes, report)}</select>
      </div>
      <div class="field grow" id="report-filters"></div>
    </div>`;

  const wireReportType = () => {
    container.querySelector('#report-type')?.addEventListener('change', (event) => {
      window.location.hash = `#/reports?report=${encodeURIComponent(event.target.value)}`;
    });
  };

  const renderTable = ({ title, headers, tableHeadHtml, rowsHtml, totalsHtml, emptyText, exportHeaders, exportRows, exportName, meta }) => {
    container.innerHTML = `
      ${baseHead}
      <div id="report-body">
        <div class="row-between" style="margin-bottom:10px">
          <h2 class="section-title" style="margin:0">${escapeHtml(title)}</h2>
          <span class="hint">Generated ${escapeHtml(formatDate(todayKarachi()))}</span>
        </div>
        ${rowsHtml
    ? `<div class="table-wrap"><table class="data"><thead><tr>${tableHeadHtml}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`
    : emptyState(emptyText, '')}
        <div class="mt-md">${totalsHtml}</div>
      </div>`;
    wireReportType();
    container.querySelector('#report-actions').innerHTML = canExport ? '<button type="button" class="btn btn-primary" id="export-report">Export CSV</button>' : '';
    container.querySelector('#export-report')?.addEventListener('click', () => exportCsv(exportName, exportHeaders, exportRows, meta));
  };

  try {
    if (report === 'payroll') {
      const periods = await fetchRows('salary_periods', { orderBy: 'start_date', ascending: false });
      if (!periods.length) {
        container.innerHTML = `${baseHead}${emptyState('No payroll periods yet', 'Create a payroll period first.')}`;
        wireReportType();
        return;
      }
      const selected = periods.find((period) => period.id === query.period) || periods[0];
      const items = (await fetchRows('salary_items', {
        select: '*', orderBy: 'employee_code_snapshot', ascending: true, filters: { period_id: selected.id },
      })).filter((item) => item.status === 'active');
      const totals = items.reduce((acc, item) => {
        acc.basic += Number(item.basic_salary);
        acc.earnings += Number(item.total_earnings);
        acc.deductions += Number(item.total_deductions);
        acc.advances += Number(item.total_advance_allocation);
        acc.net += Number(item.net_payable);
        acc.paid += Number(item.total_paid);
        return acc;
      }, { basic: 0, earnings: 0, deductions: 0, advances: 0, net: 0, paid: 0 });
      const outstanding = totals.net - totals.paid;

      const selectHtml = `<div class="field"><label for="report-period">Payroll period</label><select class="select" id="report-period" name="period" style="min-width:220px">${optionsHtml(periods.map((period) => ({ value: period.id, label: `${period.name} (${['finalized', 'closed'].includes(period.status) ? 'Paid' : humanStatus(period.status)})` })), selected.id)}</select></div><button class="btn" type="submit">Apply</button>`;
      const tableHeadHtml = '<th>Employee</th><th>Code</th><th>Department</th><th class="num">Basic</th><th class="num">Earnings</th><th class="num">Deductions</th><th class="num">Advances</th><th class="num">Net payable</th><th class="num">Paid</th><th class="num">Outstanding</th><th>Payment status</th>';
      const rowsHtml = items.map((item) => `
        <tr>
          <td><div class="cell-main">${escapeHtml(item.employee_name_snapshot)}</div><div class="cell-sub">${escapeHtml(item.designation_snapshot)}${item.site_snapshot ? `, ${escapeHtml(item.site_snapshot)}` : ''}</div></td>
          <td><span class="code">${escapeHtml(item.employee_code_snapshot)}</span></td>
          <td>${escapeHtml(item.department_snapshot)}</td>
          <td class="num">${escapeHtml(money(item.basic_salary, { currency: false }))}</td>
          <td class="num">${escapeHtml(money(item.total_earnings, { currency: false }))}</td>
          <td class="num">${escapeHtml(money(item.total_deductions, { currency: false }))}</td>
          <td class="num">${escapeHtml(money(item.total_advance_allocation, { currency: false }))}</td>
          <td class="num"><strong>${escapeHtml(money(item.net_payable, { currency: false }))}</strong></td>
          <td class="num">${escapeHtml(money(item.total_paid, { currency: false }))}</td>
          <td class="num">${escapeHtml(money(Number(item.net_payable) - Number(item.total_paid), { currency: false }))}</td>
          <td>${statusBadge(item.payment_status)}</td>
        </tr>`).join('');
      const totalsHtml = `
        <div class="summary-strip" style="margin-bottom:0">
          <div class="summary-item"><div class="summary-label">Employees</div><div class="summary-value is-plain">${escapeHtml(String(items.length))}</div></div>
          <div class="summary-item"><div class="summary-label">Total earnings</div><div class="summary-value">${escapeHtml(money(totals.earnings))}</div></div>
          <div class="summary-item"><div class="summary-label">Deductions</div><div class="summary-value">${escapeHtml(money(totals.deductions))}</div></div>
          <div class="summary-item"><div class="summary-label">Advance allocations</div><div class="summary-value">${escapeHtml(money(totals.advances))}</div></div>
          <div class="summary-item"><div class="summary-label">Net payable</div><div class="summary-value">${escapeHtml(money(totals.net))}</div></div>
          <div class="summary-item"><div class="summary-label">Paid</div><div class="summary-value">${escapeHtml(money(totals.paid))}</div></div>
          <div class="summary-item"><div class="summary-label">Outstanding</div><div class="summary-value">${escapeHtml(money(outstanding))}</div></div>
        </div>`;

      renderTable({
        title: `Payroll register, ${selected.name} (${selected.period_code})`,
        headers: null,
        tableHeadHtml,
        rowsHtml,
        totalsHtml,
        emptyText: 'No active salary items in this period.',
        exportHeaders: ['Employee', 'Code', 'Designation', 'Department', 'Site', 'Basic', 'Earnings', 'Deductions', 'Advances', 'Net payable', 'Paid', 'Outstanding', 'Payment status'],
        exportRows: items.map((item) => [
          item.employee_name_snapshot, item.employee_code_snapshot, item.designation_snapshot, item.department_snapshot, item.site_snapshot || '',
          Number(item.basic_salary).toFixed(2), Number(item.total_earnings).toFixed(2), Number(item.total_deductions).toFixed(2),
          Number(item.total_advance_allocation).toFixed(2), Number(item.net_payable).toFixed(2), Number(item.total_paid).toFixed(2),
          (Number(item.net_payable) - Number(item.total_paid)).toFixed(2), humanStatus(item.payment_status),
        ]),
        exportName: `payroll-register-${selected.period_code}`,
        meta: { period_code: selected.period_code },
      });
      // Replace filter field with select markup kept in a form
      const filters = container.querySelector('#report-filters');
      filters.innerHTML = `<form id="report-period-form" class="row" style="gap:8px; align-items:end">${selectHtml}</form>`;
      container.querySelector('#report-period-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const value = container.querySelector('#report-period').value;
        window.location.hash = `#/reports?report=payroll&period=${encodeURIComponent(value)}`;
      });
      return;
    }

    if (report === 'advances') {
      const advances = (await fetchRows('employee_advances', {
        select: '*, employees(full_name, employee_code), advance_allocations(id, amount, status, allocation_type)',
        orderBy: 'advance_date', ascending: false,
      })).filter((advance) => advance.status !== 'voided');
      const today = todayKarachi();
      const rows = advances.map((advance) => {
        const outstanding = outstandingAdvance(advance.amount, advance.advance_allocations || []);
        const days = Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${advance.advance_date}T00:00:00Z`)) / 86400000));
        return { advance, outstanding, days };
      }).filter((row) => row.outstanding > 0);
      const totalOutstanding = rows.reduce((sum, row) => sum + row.outstanding, 0);
      const totalPrincipal = rows.reduce((sum, row) => sum + Number(row.advance.amount), 0);
      renderTable({
        title: 'Outstanding advances',
        tableHeadHtml: '<th>Employee</th><th>Code</th><th>Advance</th><th>Date</th><th class="num">Principal</th><th class="num">Outstanding</th><th class="num">Days open</th><th>Status</th>',
        rowsHtml: rows.map(({ advance, outstanding, days }) => `
          <tr>
            <td><div class="cell-main">${escapeHtml(advance.employees?.full_name || 'Employee')}</div></td>
            <td><span class="code">${escapeHtml(advance.employees?.employee_code || '')}</span></td>
            <td><span class="code">${escapeHtml(advance.advance_no)}</span></td>
            <td>${escapeHtml(formatDate(advance.advance_date))}</td>
            <td class="num">${escapeHtml(money(advance.amount, { currency: false }))}</td>
            <td class="num"><strong>${escapeHtml(money(outstanding, { currency: false }))}</strong></td>
            <td class="num">${escapeHtml(String(days))}</td>
            <td>${statusBadge(advance.status)}</td>
          </tr>`).join(''),
        totalsHtml: `<div class="summary-strip" style="margin-bottom:0"><div class="summary-item"><div class="summary-label">Open advances</div><div class="summary-value is-plain">${escapeHtml(String(rows.length))}</div></div><div class="summary-item"><div class="summary-label">Principal</div><div class="summary-value">${escapeHtml(money(totalPrincipal))}</div></div><div class="summary-item"><div class="summary-label">Outstanding</div><div class="summary-value">${escapeHtml(money(totalOutstanding))}</div></div></div>`,
        emptyText: 'No outstanding advances.',
        exportHeaders: ['Employee', 'Code', 'Advance', 'Date', 'Principal', 'Outstanding', 'Days open', 'Status'],
        exportRows: rows.map(({ advance, outstanding, days }) => [
          advance.employees?.full_name || '', advance.employees?.employee_code || '', advance.advance_no, advance.advance_date,
          Number(advance.amount).toFixed(2), outstanding.toFixed(2), days, humanStatus(advance.status),
        ]),
        exportName: 'outstanding-advances',
        meta: { as_of: today },
      });
      return;
    }

    if (report === 'payments') {
      const from = query.from || '';
      const to = query.to || '';
      const payments = (await fetchRows('salary_payments', {
        select: '*, employees(full_name, employee_code), salary_periods(period_code, name), cash_accounts(name)',
        orderBy: 'payment_date', ascending: false,
      })).filter((payment) => {
        if (from && payment.payment_date < from) return false;
        if (to && payment.payment_date > to) return false;
        return true;
      });
      const posted = payments.filter((payment) => payment.status === 'posted').reduce((sum, payment) => sum + Number(payment.amount), 0);
      const voided = payments.filter((payment) => payment.status === 'voided').reduce((sum, payment) => sum + Number(payment.amount), 0);
      const filterHtml = `
        <form id="report-payments-form" class="row" style="gap:8px; align-items:end">
          <div class="field"><label for="report-from">From</label><input class="input" id="report-from" name="from" type="date" value="${escapeHtml(from)}"></div>
          <div class="field"><label for="report-to">To</label><input class="input" id="report-to" name="to" type="date" value="${escapeHtml(to)}"></div>
          <button class="btn" type="submit">Apply</button>
        </form>`;
      renderTable({
        title: 'Salary payments register',
        tableHeadHtml: '<th>Payment</th><th>Date</th><th>Employee</th><th>Period</th><th class="num">Amount</th><th>Method</th><th>Account</th><th>Reference</th><th>Status</th>',
        rowsHtml: payments.map((payment) => `
          <tr class="${payment.status === 'voided' ? 'is-voided' : ''}">
            <td><span class="code">${escapeHtml(payment.payment_no)}</span></td>
            <td>${escapeHtml(formatDate(payment.payment_date))}</td>
            <td><div class="cell-main">${escapeHtml(payment.employees?.full_name || 'Employee')}</div><div class="cell-sub code">${escapeHtml(payment.employees?.employee_code || '')}</div></td>
            <td>${escapeHtml(payment.salary_periods?.period_code || '')}</td>
            <td class="num">${escapeHtml(money(payment.amount, { currency: false }))}</td>
            <td>${escapeHtml(paymentMethodLabel(payment.payment_method))}</td>
            <td>${escapeHtml(payment.cash_accounts?.name || '')}</td>
            <td>${escapeHtml(payment.reference_no || '—')}</td>
            <td>${statusBadge(payment.status)}</td>
          </tr>`).join(''),
        totalsHtml: `<div class="summary-strip" style="margin-bottom:0"><div class="summary-item"><div class="summary-label">Payments</div><div class="summary-value is-plain">${escapeHtml(String(payments.length))}</div></div><div class="summary-item"><div class="summary-label">Posted</div><div class="summary-value">${escapeHtml(money(posted))}</div></div><div class="summary-item"><div class="summary-label">Voided</div><div class="summary-value">${escapeHtml(money(voided))}</div></div></div>`,
        emptyText: 'No payments in this date range.',
        exportHeaders: ['Payment no', 'Date', 'Employee code', 'Employee', 'Period', 'Amount', 'Method', 'Account', 'Reference', 'Status'],
        exportRows: payments.map((payment) => [
          payment.payment_no, payment.payment_date, payment.employees?.employee_code || '', payment.employees?.full_name || '',
          payment.salary_periods?.period_code || '', Number(payment.amount).toFixed(2), paymentMethodLabel(payment.payment_method),
          payment.cash_accounts?.name || '', payment.reference_no || '', payment.status,
        ]),
        exportName: 'salary-payments-register',
        meta: { from, to },
      });
      container.querySelector('#report-filters').innerHTML = filterHtml;
      container.querySelector('#report-payments-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const params = new URLSearchParams({ report: 'payments' });
        const fromValue = container.querySelector('#report-from').value;
        const toValue = container.querySelector('#report-to').value;
        if (fromValue) params.set('from', fromValue);
        if (toValue) params.set('to', toValue);
        window.location.hash = `#/reports?${params.toString()}`;
      });
      return;
    }

    if (report === 'cost') {
      const periods = await fetchRows('salary_periods', { orderBy: 'start_date', ascending: false });
      if (!periods.length) {
        container.innerHTML = `${baseHead}${emptyState('No payroll periods yet', 'Create a payroll period first.')}`;
        wireReportType();
        return;
      }
      const selected = periods.find((period) => period.id === query.period) || periods[0];
      const groupBy = query.group === 'site' ? 'site' : 'department';
      const items = (await fetchRows('salary_items', {
        select: '*', filters: { period_id: selected.id },
      })).filter((item) => item.status === 'active');
      const groups = new Map();
      for (const item of items) {
        const key = (groupBy === 'site' ? item.site_snapshot : item.department_snapshot) || 'Not set';
        if (!groups.has(key)) {
          groups.set(key, { key, count: 0, basic: 0, earnings: 0, deductions: 0, advances: 0, net: 0, paid: 0 });
        }
        const group = groups.get(key);
        group.count += 1;
        group.basic += Number(item.basic_salary);
        group.earnings += Number(item.total_earnings);
        group.deductions += Number(item.total_deductions);
        group.advances += Number(item.total_advance_allocation);
        group.net += Number(item.net_payable);
        group.paid += Number(item.total_paid);
      }
      const groupRows = [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
      const totals = groupRows.reduce((acc, group) => {
        acc.count += group.count;
        acc.basic += group.basic;
        acc.earnings += group.earnings;
        acc.deductions += group.deductions;
        acc.advances += group.advances;
        acc.net += group.net;
        acc.paid += group.paid;
        return acc;
      }, { count: 0, basic: 0, earnings: 0, deductions: 0, advances: 0, net: 0, paid: 0 });
      const outstanding = totals.net - totals.paid;
      renderTable({
        title: `Payroll cost summary, ${selected.name} (${selected.period_code})`,
        tableHeadHtml: `<th>${groupBy === 'site' ? 'Site or project' : 'Department'}</th><th class="num">Employees</th><th class="num">Basic</th><th class="num">Earnings</th><th class="num">Deductions</th><th class="num">Advances</th><th class="num">Net payable</th><th class="num">Paid</th><th class="num">Outstanding</th>`,
        rowsHtml: groupRows.map((group) => `
          <tr>
            <td>${escapeHtml(group.key)}</td>
            <td class="num">${escapeHtml(String(group.count))}</td>
            <td class="num">${escapeHtml(money(group.basic, { currency: false }))}</td>
            <td class="num">${escapeHtml(money(group.earnings, { currency: false }))}</td>
            <td class="num">${escapeHtml(money(group.deductions, { currency: false }))}</td>
            <td class="num">${escapeHtml(money(group.advances, { currency: false }))}</td>
            <td class="num"><strong>${escapeHtml(money(group.net, { currency: false }))}</strong></td>
            <td class="num">${escapeHtml(money(group.paid, { currency: false }))}</td>
            <td class="num">${escapeHtml(money(group.net - group.paid, { currency: false }))}</td>
          </tr>`).join(''),
        totalsHtml: `<div class="summary-strip" style="margin-bottom:0">
          <div class="summary-item"><div class="summary-label">Employees</div><div class="summary-value is-plain">${escapeHtml(String(totals.count))}</div></div>
          <div class="summary-item"><div class="summary-label">Total earnings</div><div class="summary-value">${escapeHtml(money(totals.earnings))}</div></div>
          <div class="summary-item"><div class="summary-label">Deductions</div><div class="summary-value">${escapeHtml(money(totals.deductions))}</div></div>
          <div class="summary-item"><div class="summary-label">Advance allocations</div><div class="summary-value">${escapeHtml(money(totals.advances))}</div></div>
          <div class="summary-item"><div class="summary-label">Net payable</div><div class="summary-value">${escapeHtml(money(totals.net))}</div></div>
          <div class="summary-item"><div class="summary-label">Paid</div><div class="summary-value">${escapeHtml(money(totals.paid))}</div></div>
          <div class="summary-item"><div class="summary-label">Outstanding</div><div class="summary-value">${escapeHtml(money(outstanding))}</div></div>
        </div>`,
        emptyText: 'No active salary items in this period.',
        exportHeaders: [groupBy === 'site' ? 'Site or project' : 'Department', 'Employees', 'Basic', 'Earnings', 'Deductions', 'Advances', 'Net payable', 'Paid', 'Outstanding'],
        exportRows: groupRows.map((group) => [
          group.key, group.count, group.basic.toFixed(2), group.earnings.toFixed(2), group.deductions.toFixed(2),
          group.advances.toFixed(2), group.net.toFixed(2), group.paid.toFixed(2), (group.net - group.paid).toFixed(2),
        ]),
        exportName: `payroll-cost-${selected.period_code}`,
        meta: { period_code: selected.period_code, group_by: groupBy },
      });
      container.querySelector('#report-filters').innerHTML = `
        <form id="report-cost-form" class="row" style="gap:8px; align-items:end">
          <div class="field"><label for="report-period">Payroll period</label><select class="select" id="report-period" name="period" style="min-width:220px">${optionsHtml(periods.map((period) => ({ value: period.id, label: `${period.name} (${['finalized', 'closed'].includes(period.status) ? 'Paid' : humanStatus(period.status)})` })), selected.id)}</select></div>
          <div class="field"><label for="report-group">Group by</label><select class="select" id="report-group" name="group">${optionsHtml([{ value: 'department', label: 'Department' }, { value: 'site', label: 'Site or project' }], groupBy)}</select></div>
          <button class="btn" type="submit">Apply</button>
        </form>`;
      container.querySelector('#report-cost-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const params = new URLSearchParams({ report: 'cost', period: container.querySelector('#report-period').value, group: container.querySelector('#report-group').value });
        window.location.hash = `#/reports?${params.toString()}`;
      });
      return;
    }

    if (report === 'unpaid') {
      const periods = (await fetchRows('salary_periods', { orderBy: 'start_date', ascending: false }))
        .filter((period) => ['finalized', 'closed'].includes(period.status));
      if (!periods.length) {
        container.innerHTML = `${baseHead}${emptyState('No payroll runs yet', 'Run payroll for a month to see unpaid salary.')}`;
        wireReportType();
        return;
      }
      const periodMap = new Map(periods.map((period) => [period.id, period]));
      const onlyPeriod = periods.find((period) => period.id === query.period) || null;
      const periodIds = onlyPeriod ? [onlyPeriod.id] : periods.map((period) => period.id);
      const items = (await fetchRows('salary_items', {
        select: '*', filters: { period_id: periodIds },
      })).filter((item) => item.status === 'active' && Number(item.net_payable) - Number(item.total_paid) > 0)
        .sort((a, b) => String(periodMap.get(b.period_id)?.period_code || '').localeCompare(String(periodMap.get(a.period_id)?.period_code || ''))
          || String(a.employee_code_snapshot).localeCompare(String(b.employee_code_snapshot)));
      const totals = items.reduce((acc, item) => {
        acc.net += Number(item.net_payable);
        acc.paid += Number(item.total_paid);
        return acc;
      }, { net: 0, paid: 0 });
      const outstanding = totals.net - totals.paid;
      renderTable({
        title: 'Unpaid salary',
        tableHeadHtml: '<th>Period</th><th>Employee</th><th>Code</th><th>Department</th><th class="num">Net payable</th><th class="num">Paid</th><th class="num">Outstanding</th><th>Payment status</th>',
        rowsHtml: items.map((item) => {
          const period = periodMap.get(item.period_id) || {};
          return `
            <tr>
              <td><div class="cell-main">${escapeHtml(period.name || 'Period')}</div><div class="cell-sub code">${escapeHtml(period.period_code || '')}</div></td>
              <td><div class="cell-main">${escapeHtml(item.employee_name_snapshot)}</div></td>
              <td><span class="code">${escapeHtml(item.employee_code_snapshot)}</span></td>
              <td>${escapeHtml(item.department_snapshot)}</td>
              <td class="num">${escapeHtml(money(item.net_payable, { currency: false }))}</td>
              <td class="num">${escapeHtml(money(item.total_paid, { currency: false }))}</td>
              <td class="num"><strong>${escapeHtml(money(Number(item.net_payable) - Number(item.total_paid), { currency: false }))}</strong></td>
              <td>${statusBadge(item.payment_status)}</td>
            </tr>`;
        }).join(''),
        totalsHtml: `<div class="summary-strip" style="margin-bottom:0"><div class="summary-item"><div class="summary-label">Unpaid items</div><div class="summary-value is-plain">${escapeHtml(String(items.length))}</div></div><div class="summary-item"><div class="summary-label">Net payable</div><div class="summary-value">${escapeHtml(money(totals.net))}</div></div><div class="summary-item"><div class="summary-label">Paid</div><div class="summary-value">${escapeHtml(money(totals.paid))}</div></div><div class="summary-item"><div class="summary-label">Outstanding</div><div class="summary-value">${escapeHtml(money(outstanding))}</div></div></div>`,
        emptyText: 'No unpaid salary in the selected periods.',
        exportHeaders: ['Period', 'Employee', 'Code', 'Department', 'Net payable', 'Paid', 'Outstanding', 'Payment status'],
        exportRows: items.map((item) => [
          periodMap.get(item.period_id)?.period_code || '', item.employee_name_snapshot, item.employee_code_snapshot, item.department_snapshot,
          Number(item.net_payable).toFixed(2), Number(item.total_paid).toFixed(2),
          (Number(item.net_payable) - Number(item.total_paid)).toFixed(2), humanStatus(item.payment_status),
        ]),
        exportName: 'unpaid-salary',
        meta: { period_code: onlyPeriod?.period_code || 'all' },
      });
      container.querySelector('#report-filters').innerHTML = `
        <form id="report-unpaid-form" class="row" style="gap:8px; align-items:end">
          <div class="field"><label for="report-period">Payroll period</label><select class="select" id="report-period" name="period" style="min-width:220px">${optionsHtml(periods.map((period) => ({ value: period.id, label: `${period.name} (${['finalized', 'closed'].includes(period.status) ? 'Paid' : humanStatus(period.status)})` })), onlyPeriod?.id || '', 'All payroll periods')}</select></div>
          <button class="btn" type="submit">Apply</button>
        </form>`;
      container.querySelector('#report-unpaid-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const params = new URLSearchParams({ report: 'unpaid' });
        const value = container.querySelector('#report-period').value;
        if (value) params.set('period', value);
        window.location.hash = `#/reports?${params.toString()}`;
      });
      return;
    }

    if (report === 'statutory') {
      const periods = await fetchRows('salary_periods', { orderBy: 'start_date', ascending: false });
      if (!periods.length) {
        container.innerHTML = `${baseHead}${emptyState('No payroll periods yet', 'Create a payroll period first.')}`;
        wireReportType();
        return;
      }
      const selected = periods.find((period) => period.id === query.period) || periods[0];
      const components = (await fetchRows('salary_components', { orderBy: 'display_order' })).filter((component) => component.is_statutory);
      const statutoryIds = new Set(components.map((component) => component.id));
      const items = (await fetchRows('salary_items', {
        select: 'id, employee_name_snapshot, employee_code_snapshot, department_snapshot, status', filters: { period_id: selected.id },
      })).filter((item) => item.status === 'active');
      const itemMap = new Map(items.map((item) => [item.id, item]));
      const lines = items.length
        ? (await fetchRows('salary_item_lines', {
          select: '*', filters: { salary_item_id: items.map((item) => item.id) },
        })).filter((line) => line.component_id && statutoryIds.has(line.component_id) && itemMap.has(line.salary_item_id))
        : [];
      lines.sort((a, b) => String(itemMap.get(a.salary_item_id)?.employee_code_snapshot || '').localeCompare(String(itemMap.get(b.salary_item_id)?.employee_code_snapshot || ''))
        || String(a.description).localeCompare(String(b.description)));
      const total = lines.reduce((sum, line) => sum + Number(line.amount), 0);
      const byComponent = new Map();
      for (const line of lines) {
        byComponent.set(line.description, round2((byComponent.get(line.description) || 0) + Number(line.amount)));
      }
      renderTable({
        title: `Statutory deductions, ${selected.name} (${selected.period_code})`,
        tableHeadHtml: '<th>Employee</th><th>Code</th><th>Department</th><th>Deduction component</th><th class="num">Amount</th>',
        rowsHtml: lines.map((line) => {
          const item = itemMap.get(line.salary_item_id);
          return `
            <tr>
              <td><div class="cell-main">${escapeHtml(item.employee_name_snapshot)}</div></td>
              <td><span class="code">${escapeHtml(item.employee_code_snapshot)}</span></td>
              <td>${escapeHtml(item.department_snapshot)}</td>
              <td>${escapeHtml(line.description)}</td>
              <td class="num">${escapeHtml(money(line.amount, { currency: false }))}</td>
            </tr>`;
        }).join(''),
        totalsHtml: `<div class="summary-strip" style="margin-bottom:0"><div class="summary-item"><div class="summary-label">Deduction lines</div><div class="summary-value is-plain">${escapeHtml(String(lines.length))}</div></div>${[...byComponent.entries()].map(([name, amount]) => `<div class="summary-item"><div class="summary-label">${escapeHtml(name)}</div><div class="summary-value">${escapeHtml(money(amount))}</div></div>`).join('')}<div class="summary-item"><div class="summary-label">Total statutory</div><div class="summary-value">${escapeHtml(money(total))}</div></div></div>`,
        emptyText: components.length ? 'No statutory deduction lines in this period.' : 'No statutory components are configured in Settings.',
        exportHeaders: ['Employee', 'Code', 'Department', 'Deduction component', 'Amount'],
        exportRows: lines.map((line) => {
          const item = itemMap.get(line.salary_item_id);
          return [item.employee_name_snapshot, item.employee_code_snapshot, item.department_snapshot, line.description, Number(line.amount).toFixed(2)];
        }),
        exportName: `statutory-deductions-${selected.period_code}`,
        meta: { period_code: selected.period_code },
      });
      container.querySelector('#report-filters').innerHTML = `
        <form id="report-statutory-form" class="row" style="gap:8px; align-items:end">
          <div class="field"><label for="report-period">Payroll period</label><select class="select" id="report-period" name="period" style="min-width:220px">${optionsHtml(periods.map((period) => ({ value: period.id, label: `${period.name} (${['finalized', 'closed'].includes(period.status) ? 'Paid' : humanStatus(period.status)})` })), selected.id)}</select></div>
          <button class="btn" type="submit">Apply</button>
        </form>`;
      container.querySelector('#report-statutory-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const params = new URLSearchParams({ report: 'statutory', period: container.querySelector('#report-period').value });
        window.location.hash = `#/reports?${params.toString()}`;
      });
      return;
    }

    if (report === 'cash') {
      const accounts = await fetchRows('cash_accounts', { orderBy: 'name' });
      if (!accounts.length) {
        container.innerHTML = `${baseHead}${emptyState('No cash or bank accounts', 'Seed accounts were not created. Run migration 0004.')}`;
        wireReportType();
        return;
      }
      const selected = accounts.find((account) => account.id === query.account) || accounts[0];
      const from = query.from || '';
      const to = query.to || '';
      const transactions = await fetchRows('cash_transactions', {
        select: '*', filters: { cash_account_id: selected.id }, orderBy: 'transaction_date', ascending: true,
      });
      transactions.sort((a, b) => `${a.transaction_date} ${a.created_at}`.localeCompare(`${b.transaction_date} ${b.created_at}`));
      const before = from ? transactions.filter((txn) => txn.transaction_date < from) : [];
      const inRange = transactions.filter((txn) => (!from || txn.transaction_date >= from) && (!to || txn.transaction_date <= to));
      const opening = round2(Number(selected.opening_balance) + before.reduce((sum, txn) => sum + (txn.direction === 'in' ? Number(txn.amount) : -Number(txn.amount)), 0));
      let running = opening;
      const rows = inRange.map((txn) => {
        running = round2(running + (txn.direction === 'in' ? Number(txn.amount) : -Number(txn.amount)));
        return { txn, running };
      });
      const inflow = round2(inRange.filter((txn) => txn.direction === 'in').reduce((sum, txn) => sum + Number(txn.amount), 0));
      const outflow = round2(inRange.filter((txn) => txn.direction === 'out').reduce((sum, txn) => sum + Number(txn.amount), 0));
      const closing = round2(opening + inflow - outflow);
      const refLabel = (txn) => humanStatus(txn.reference_type || txn.category || '');
      renderTable({
        title: `Cash account statement, ${selected.name}`,
        tableHeadHtml: '<th>Date</th><th>Description</th><th>Category</th><th>Reference</th><th class="num">In</th><th class="num">Out</th><th class="num">Balance</th>',
        rowsHtml: rows.map(({ txn, running: balance }) => `
          <tr>
            <td>${escapeHtml(formatDate(txn.transaction_date))}</td>
            <td>${escapeHtml(txn.description || '—')}</td>
            <td>${escapeHtml(humanStatus(txn.category))}</td>
            <td>${escapeHtml(refLabel(txn))}</td>
            <td class="num">${txn.direction === 'in' ? escapeHtml(money(txn.amount, { currency: false })) : '—'}</td>
            <td class="num">${txn.direction === 'out' ? escapeHtml(money(txn.amount, { currency: false })) : '—'}</td>
            <td class="num"><strong>${escapeHtml(money(balance, { currency: false }))}</strong></td>
          </tr>`).join(''),
        totalsHtml: `<div class="summary-strip" style="margin-bottom:0"><div class="summary-item"><div class="summary-label">Opening balance</div><div class="summary-value">${escapeHtml(money(opening))}</div></div><div class="summary-item"><div class="summary-label">Total in</div><div class="summary-value">${escapeHtml(money(inflow))}</div></div><div class="summary-item"><div class="summary-label">Total out</div><div class="summary-value">${escapeHtml(money(outflow))}</div></div><div class="summary-item"><div class="summary-label">Closing balance</div><div class="summary-value">${escapeHtml(money(closing))}</div></div></div>`,
        emptyText: 'No cash transactions in this date range.',
        exportHeaders: ['Date', 'Description', 'Category', 'Reference', 'In', 'Out', 'Balance'],
        exportRows: rows.map(({ txn, running: balance }) => [
          txn.transaction_date, txn.description || '', humanStatus(txn.category), refLabel(txn),
          txn.direction === 'in' ? Number(txn.amount).toFixed(2) : '',
          txn.direction === 'out' ? Number(txn.amount).toFixed(2) : '', balance.toFixed(2),
        ]),
        exportName: `cash-statement-${selected.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        meta: { account_id: selected.id, from, to },
      });
      container.querySelector('#report-filters').innerHTML = `
        <form id="report-cash-form" class="row" style="gap:8px; align-items:end">
          <div class="field"><label for="report-account">Account</label><select class="select" id="report-account" name="account" style="min-width:180px">${optionsHtml(accounts.map((account) => ({ value: account.id, label: account.name })), selected.id)}</select></div>
          <div class="field"><label for="report-from">From</label><input class="input" id="report-from" name="from" type="date" value="${escapeHtml(from)}"></div>
          <div class="field"><label for="report-to">To</label><input class="input" id="report-to" name="to" type="date" value="${escapeHtml(to)}"></div>
          <button class="btn" type="submit">Apply</button>
        </form>`;
      container.querySelector('#report-cash-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const params = new URLSearchParams({ report: 'cash', account: container.querySelector('#report-account').value });
        const fromValue = container.querySelector('#report-from').value;
        const toValue = container.querySelector('#report-to').value;
        if (fromValue) params.set('from', fromValue);
        if (toValue) params.set('to', toValue);
        window.location.hash = `#/reports?${params.toString()}`;
      });
      return;
    }

    if (report === 'revisions') {
      if (!ctx.access.can('payroll.salary.view')) {
        container.innerHTML = `${baseHead}${emptyState('Salary data is restricted', 'Your role cannot view salary revisions.')}`;
        wireReportType();
        return;
      }
      const employees = await fetchRows('employees', { orderBy: 'full_name' });
      const employeeId = query.employee || '';
      const from = query.from || '';
      const to = query.to || '';
      const history = await fetchRows('salary_history', {
        select: '*, employees(full_name, employee_code), salary_structure_lines(*)', orderBy: 'effective_from', ascending: false,
      });
      const rows = history.filter((revision) => {
        if (employeeId && revision.employee_id !== employeeId) return false;
        if (from && revision.effective_from < from) return false;
        if (to && revision.effective_from > to) return false;
        return true;
      }).map((revision) => {
        const lines = revision.salary_structure_lines || [];
        const earnings = lines.filter((line) => line.component_type_snapshot === 'earning').reduce((sum, line) => sum + Number(line.amount), 0);
        const deductions = lines.filter((line) => line.component_type_snapshot === 'deduction').reduce((sum, line) => sum + Number(line.amount), 0);
        const basic = Number(revision.basic_salary);
        return { revision, lines, basic, earnings, deductions, net: basic + earnings - deductions };
      });
      const covered = new Set(rows.map((row) => row.revision.employee_id)).size;
      renderTable({
        title: 'Salary revision history',
        tableHeadHtml: '<th>Employee</th><th>Code</th><th>Effective from</th><th>Effective to</th><th class="num">Basic</th><th>Components</th><th class="num">Gross</th><th class="num">Deductions</th><th class="num">Net before advances</th><th>Reason</th>',
        rowsHtml: rows.map(({ revision, lines, basic, earnings, deductions, net }) => `
          <tr>
            <td><div class="cell-main">${escapeHtml(revision.employees?.full_name || 'Employee')}</div></td>
            <td><span class="code">${escapeHtml(revision.employees?.employee_code || '')}</span></td>
            <td>${escapeHtml(formatDate(revision.effective_from))}</td>
            <td>${escapeHtml(revision.effective_to ? formatDate(revision.effective_to) : 'Until changed')}</td>
            <td class="num">${escapeHtml(money(basic, { currency: false }))}</td>
            <td><div class="cell-sub">${escapeHtml(lines.length ? lines.map((line) => `${line.component_name_snapshot} ${money(line.amount, { currency: false })}`).join(', ') : '—')}</div></td>
            <td class="num">${escapeHtml(money(basic + earnings, { currency: false }))}</td>
            <td class="num">${escapeHtml(money(deductions, { currency: false }))}</td>
            <td class="num"><strong>${escapeHtml(money(net, { currency: false }))}</strong></td>
            <td>${escapeHtml(revision.revision_reason || '—')}</td>
          </tr>`).join(''),
        totalsHtml: `<div class="summary-strip" style="margin-bottom:0"><div class="summary-item"><div class="summary-label">Revisions shown</div><div class="summary-value is-plain">${escapeHtml(String(rows.length))}</div></div><div class="summary-item"><div class="summary-label">Employees covered</div><div class="summary-value is-plain">${escapeHtml(String(covered))}</div></div></div>`,
        emptyText: 'No salary revisions in this filter.',
        exportHeaders: ['Employee', 'Code', 'Effective from', 'Effective to', 'Basic', 'Components', 'Gross', 'Deductions', 'Net before advances', 'Reason'],
        exportRows: rows.map(({ revision, lines, basic, earnings, deductions, net }) => [
          revision.employees?.full_name || '', revision.employees?.employee_code || '', revision.effective_from, revision.effective_to || '',
          basic.toFixed(2), lines.map((line) => `${line.component_name_snapshot}: ${Number(line.amount).toFixed(2)}`).join('; '),
          (basic + earnings).toFixed(2), deductions.toFixed(2), net.toFixed(2), revision.revision_reason || '',
        ]),
        exportName: 'salary-revision-history',
        meta: { employee_id: employeeId, from, to },
      });
      container.querySelector('#report-filters').innerHTML = `
        <form id="report-revisions-form" class="row" style="gap:8px; align-items:end">
          <div class="field"><label for="report-employee">Employee</label><select class="select" id="report-employee" name="employee" style="min-width:200px">${optionsHtml(employees.map((employee) => ({ value: employee.id, label: `${employee.employee_code}, ${employee.full_name}` })), employeeId, 'All employees')}</select></div>
          <div class="field"><label for="report-from">Effective from</label><input class="input" id="report-from" name="from" type="date" value="${escapeHtml(from)}"></div>
          <div class="field"><label for="report-to">Effective to</label><input class="input" id="report-to" name="to" type="date" value="${escapeHtml(to)}"></div>
          <button class="btn" type="submit">Apply</button>
        </form>`;
      container.querySelector('#report-revisions-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const params = new URLSearchParams({ report: 'revisions' });
        const employeeValue = container.querySelector('#report-employee').value;
        const fromValue = container.querySelector('#report-from').value;
        const toValue = container.querySelector('#report-to').value;
        if (employeeValue) params.set('employee', employeeValue);
        if (fromValue) params.set('from', fromValue);
        if (toValue) params.set('to', toValue);
        window.location.hash = `#/reports?${params.toString()}`;
      });
      return;
    }

    if (report === 'employees') {
      const employees = await fetchRows('employees', { orderBy: 'full_name' });
      renderTable({
        title: 'Employee directory',
        tableHeadHtml: '<th>Code</th><th>Employee</th><th>Designation</th><th>Department</th><th>Site</th><th>Type</th><th>Joined</th><th>Status</th>',
        rowsHtml: employees.map((employee) => `
          <tr>
            <td><span class="code">${escapeHtml(employee.employee_code)}</span></td>
            <td><div class="cell-main">${escapeHtml(employee.full_name)}</div></td>
            <td>${escapeHtml(employee.designation)}</td>
            <td>${escapeHtml(employee.department)}</td>
            <td>${escapeHtml(employee.site || '—')}</td>
            <td>${escapeHtml(humanStatus(employee.employment_type))}</td>
            <td>${escapeHtml(formatDate(employee.joining_date))}</td>
            <td>${statusBadge(employee.status)}</td>
          </tr>`).join(''),
        totalsHtml: `<div class="summary-strip" style="margin-bottom:0"><div class="summary-item"><div class="summary-label">Employees</div><div class="summary-value is-plain">${escapeHtml(String(employees.length))}</div></div><div class="summary-item"><div class="summary-label">Active</div><div class="summary-value is-plain">${escapeHtml(String(employees.filter((employee) => employee.status === 'active').length))}</div></div></div>`,
        emptyText: 'No employees registered yet.',
        exportHeaders: ['Code', 'Name', 'Designation', 'Department', 'Site', 'Employment type', 'Joining date', 'Status', 'Phone'],
        exportRows: employees.map((employee) => [
          employee.employee_code, employee.full_name, employee.designation, employee.department, employee.site || '',
          humanStatus(employee.employment_type), employee.joining_date, humanStatus(employee.status), employee.phone,
        ]),
        exportName: 'employee-directory',
        meta: {},
      });
      return;
    }
  } catch (error) {
    container.innerHTML = `${baseHead}<div class="state state-error"><strong>Could not build report</strong><span>${escapeHtml(error.message)}</span></div>`;
    wireReportType();
  }
}
