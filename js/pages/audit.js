import { fetchRows } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, optionsHtml } from '../lib/dom.js';
import { formatDateTime } from '../lib/format.js';

const moduleOptions = [
  { value: 'payroll', label: 'Payroll' },
  { value: 'employees', label: 'Employees' },
  { value: 'users', label: 'Users' },
];

export async function renderAudit(container, params, query, ctx) {
  if (!ctx.access.can('payroll.audit.view')) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot view the audit log.');
    return;
  }
  container.innerHTML = loadingHtml('Loading audit log...');
  let logs;
  try {
    logs = await fetchRows('audit_logs', { orderBy: 'occurred_at', ascending: false, limit: 300 });
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load the audit log</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }

  const state = { search: query.search || '', module: query.module || '' };

  const render = () => {
    const term = state.search.trim().toLowerCase();
    const filtered = logs.filter((log) => {
      if (state.module && log.module !== state.module) return false;
      if (!term) return true;
      return [log.action, log.module, log.actor_email, log.record_reference, log.reason, log.table_name]
        .some((value) => String(value || '').toLowerCase().includes(term));
    });
    const rows = filtered.map((log) => `
      <tr>
        <td>${escapeHtml(formatDateTime(log.occurred_at))}</td>
        <td>${escapeHtml(log.actor_email || 'System')}</td>
        <td><span class="code">${escapeHtml(log.action)}</span></td>
        <td>${escapeHtml(log.module)}</td>
        <td>${escapeHtml(log.record_reference || log.record_id || '—')}${log.table_name ? `<div class="cell-sub">${escapeHtml(log.table_name)}</div>` : ''}</td>
        <td>${escapeHtml(log.reason || '—')}</td>
        <td>${log.details && Object.keys(log.details).length ? `<details><summary class="small">View</summary><pre class="small" style="white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0 0">${escapeHtml(JSON.stringify(log.details, null, 2))}</pre></details>` : '—'}</td>
      </tr>`).join('');

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Audit log</h1>
          <p class="page-sub">Append-only record of employee, salary, advance, payroll, payment, user and setting actions. Values are masked where personal data is involved.</p>
        </div>
      </div>
      <div class="filter-bar">
        <div class="field grow"><label for="audit-search">Search</label><input class="input" id="audit-search" type="search" placeholder="Action, actor, reference, reason" value="${escapeHtml(state.search)}"></div>
        <div class="field"><label for="audit-module">Module</label><select class="select" id="audit-module">${optionsHtml(moduleOptions, state.module, 'All modules')}</select></div>
      </div>
      ${logs.length ? `
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Module</th><th>Record</th><th>Reason</th><th>Details</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="7" class="empty-cell">No audit events match these filters.</td></tr>'}</tbody>
          </table>
        </div>
        <p class="hint mt-sm">Showing up to 300 latest events. Filter to find a specific record.</p>` : emptyState('No audit events yet', 'Actions taken in the app will appear here.')}`;

    const search = container.querySelector('#audit-search');
    search.addEventListener('input', () => {
      state.search = search.value;
      render();
      const next = container.querySelector('#audit-search');
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    });
    container.querySelector('#audit-module').addEventListener('change', (event) => {
      state.module = event.target.value;
      render();
    });
  };
  render();
}
