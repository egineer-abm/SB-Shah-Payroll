import { escapeHtml, emptyState, loadingHtml } from '../lib/dom.js';
import { renderDashboard } from '../pages/dashboard.js';
import { renderEmployeeList, renderEmployeeForm, renderEmployeeDetail } from '../pages/employees.js';
import { renderAdvancesList, renderAdvanceDetail } from '../pages/advances.js';
import { renderPayrollList, renderPayrollPeriod } from '../pages/payroll.js';
import { renderPayments } from '../pages/payments.js';
import { renderPayslipList, renderPayslip } from '../pages/payslips.js';
import { renderReports } from '../pages/reports.js';
import { renderSettings } from '../pages/settings.js';
import { renderAudit } from '../pages/audit.js';
import { setActiveNav, setTopbarTitle } from './shell.js';

const uuid = '[0-9a-fA-F-]{36}';
const payrollOps = ['payroll.prepare', 'payroll.approve', 'payroll.finalize', 'payroll.pay', 'payroll.close', 'payroll.reopen', 'payroll.reports.view'];

const routes = [
  { pattern: /^\/$/, title: 'Dashboard', perms: ['payroll.reports.view', 'payroll.prepare'], render: renderDashboard },
  { pattern: /^\/employees$/, title: 'Employees', perms: ['employees.view'], render: renderEmployeeList },
  { pattern: /^\/employees\/new$/, title: 'Register employee', perms: ['employees.manage'], render: renderEmployeeForm },
  { pattern: new RegExp(`^/employees/(?<id>${uuid})/edit$`), title: 'Edit employee', perms: ['employees.manage'], render: renderEmployeeForm },
  { pattern: new RegExp(`^/employees/(?<id>${uuid})$`), title: 'Employee profile', perms: ['employees.view'], render: renderEmployeeDetail },
  { pattern: /^\/advances$/, title: 'Advances', perms: ['payroll.advances.view'], render: renderAdvancesList },
  { pattern: new RegExp(`^/advances/(?<id>${uuid})$`), title: 'Advance details', perms: ['payroll.advances.view', 'payroll.salary.view', 'payroll.prepare', 'payroll.pay'], render: renderAdvanceDetail },
  { pattern: /^\/payroll$/, title: 'Payroll runs', perms: payrollOps, render: renderPayrollList },
  { pattern: new RegExp(`^/payroll/(?<id>${uuid})$`), title: 'Payroll worksheet', perms: payrollOps, render: renderPayrollPeriod },
  { pattern: /^\/payments$/, title: 'Salary payments', perms: ['payroll.pay', 'payroll.reports.view', 'payroll.salary.view'], render: renderPayments },
  { pattern: /^\/payslips$/, title: 'Payslips', perms: ['payroll.slips.view'], render: renderPayslipList },
  { pattern: new RegExp(`^/payslips/(?<id>${uuid})$`), title: 'Salary slip', perms: ['payroll.slips.view'], render: renderPayslip },
  { pattern: /^\/reports$/, title: 'Reports', perms: ['payroll.reports.view'], render: renderReports },
  { pattern: /^\/settings$/, title: 'Settings', perms: ['payroll.settings', 'users.manage'], render: renderSettings },
  { pattern: /^\/audit$/, title: 'Audit log', perms: ['payroll.audit.view'], render: renderAudit },
];

let context = null;

function parseHash() {
  const raw = (window.location.hash || '#/').slice(1);
  const [pathPart, queryPart] = (raw || '/').split('?');
  const path = pathPart.length > 1 ? pathPart.replace(/\/+$/, '') : (pathPart || '/');
  const query = Object.fromEntries(new URLSearchParams(queryPart || '').entries());
  return { path: path.startsWith('/') ? path : `/${path}`, query };
}

async function renderRoute() {
  const view = document.getElementById('view');
  if (!view || !context) return;
  const { path, query } = parseHash();
  setActiveNav(path);
  let matched = null;
  let params = {};
  for (const route of routes) {
    const result = route.pattern.exec(path);
    if (result) {
      matched = route;
      params = result.groups || {};
      break;
    }
  }
  if (!matched) {
    setTopbarTitle('Not found');
    document.title = 'Not found · SB Shah Payroll';
    view.innerHTML = emptyState('Page not found', 'Check the address or use the navigation menu.');
    return;
  }
  setTopbarTitle(matched.title);
  document.title = `${matched.title} · SB Shah Payroll`;
  if (matched.perms && !context.access.canAny(...matched.perms)) {
    view.innerHTML = emptyState('Access denied', 'Your role does not have permission for this page.');
    return;
  }
  view.innerHTML = loadingHtml();
  try {
    await matched.render(view, params, query, context);
  } catch (error) {
    view.innerHTML = `<div class="state state-error"><strong>Something went wrong</strong><span>${escapeHtml(error.message || String(error))}</span><div><button type="button" class="btn btn-sm" id="route-retry">Try again</button></div></div>`;
    view.querySelector('#route-retry')?.addEventListener('click', () => renderRoute());
  }
}

export function startRouter(access) {
  const reload = () => renderRoute();
  context = {
    access,
    can: access.can,
    canAny: access.canAny,
    navigate: (hash) => { window.location.hash = hash; },
    reload,
  };
  window.addEventListener('hashchange', renderRoute);
  if (!window.location.hash) {
    let landing = '#/';
    if (!access.canAny('payroll.reports.view', 'payroll.prepare')) {
      if (access.canAny('payroll.settings', 'users.manage')) landing = '#/settings';
      else if (access.can('payroll.audit.view')) landing = '#/audit';
    }
    window.history.replaceState(null, '', landing);
  }
  renderRoute();
}
