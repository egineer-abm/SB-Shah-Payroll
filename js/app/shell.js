import { escapeHtml, qs } from '../lib/dom.js';
import { initials, roleLabel } from '../lib/format.js';
import { supabase, configInfo } from '../lib/supabase.js';

const icons = {
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
  employees: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5"/><path d="M16 5.2a3 3 0 010 5.6M18.5 20c0-2.3-.9-4.1-2.5-5.2"/></svg>',
  advances: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
  payroll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2.5v3M16 2.5v3M3 9h18M8 13h3M8 17h6"/></svg>',
  payments: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16v10H4z"/><path d="M8 11h8M12 7v10"/></svg>',
  payslips: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  audit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 4.4-3.2 7.7-8 9-4.8-1.3-8-4.6-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  moon: '<svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 15.5A8.5 8.5 0 018.5 4 8.5 8.5 0 1020 15.5z"/></svg>',
  sun: '<svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
};

const THEME_KEY = 'sb-payroll-theme';

function preferredTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Storage can be blocked in private windows; fall back to the system setting.
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function initTheme() {
  const theme = document.documentElement.dataset.theme || preferredTheme();
  document.documentElement.dataset.theme = theme;
  return theme;
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The theme still applies for this session when storage is blocked.
  }
}

function themeToggleLabel(theme) {
  return theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
}

function navGroups(access) {
  const can = access.can;
  const canAny = access.canAny;
  const groups = [];
  if (canAny('payroll.reports.view', 'payroll.prepare')) {
    groups.push({ label: 'Overview', items: [{ href: '#/', path: '/', label: 'Dashboard', icon: 'dashboard' }] });
  }
  const people = [];
  if (can('employees.view')) people.push({ href: '#/employees', path: '/employees', label: 'Employees', icon: 'employees' });
  if (can('payroll.advances.view')) people.push({ href: '#/advances', path: '/advances', label: 'Advances', icon: 'advances' });
  if (people.length) groups.push({ label: 'People', items: people });

  const payroll = [];
  if (canAny('payroll.prepare', 'payroll.approve', 'payroll.finalize', 'payroll.pay', 'payroll.close', 'payroll.reopen', 'payroll.reports.view')) {
    payroll.push({ href: '#/payroll', path: '/payroll', label: 'Payroll runs', icon: 'payroll' });
  }
  if (canAny('payroll.pay', 'payroll.reports.view', 'payroll.salary.view')) payroll.push({ href: '#/payments', path: '/payments', label: 'Payments', icon: 'payments' });
  if (can('payroll.slips.view')) payroll.push({ href: '#/payslips', path: '/payslips', label: 'Payslips', icon: 'payslips' });
  if (payroll.length) groups.push({ label: 'Payroll', items: payroll });

  const records = [];
  if (can('payroll.reports.view')) records.push({ href: '#/reports', path: '/reports', label: 'Reports', icon: 'reports' });
  if (can('payroll.audit.view')) records.push({ href: '#/audit', path: '/audit', label: 'Audit log', icon: 'audit' });
  if (records.length) groups.push({ label: 'Records', items: records });

  if (canAny('payroll.settings', 'users.manage')) {
    groups.push({ label: 'System', items: [{ href: '#/settings', path: '/settings', label: 'Settings', icon: 'settings' }] });
  }
  return groups;
}

export function renderShell(container, access) {
  const profile = access.profile || {};
  const name = profile.full_name || profile.email || 'User';
  const roles = (access.roles || []).map(roleLabel).join(', ') || 'No role';
  const groupsHtml = navGroups(access).map((group) => `
    <div class="nav-group">
      <span class="nav-label">${escapeHtml(group.label)}</span>
      ${group.items.map((item) => `<a class="nav-link" href="${item.href}" data-path="${item.path}">${icons[item.icon] || ''}<span>${escapeHtml(item.label)}</span></a>`).join('')}
    </div>`).join('');

  container.innerHTML = `
    <div class="shell">
      <aside class="sidebar" id="sidebar" aria-label="Main navigation">
        <div class="brand">
          <img src="assets/logo-mark.png" alt="SB Shah logo">
          <div>
            <div class="brand-name">SB Shah</div>
            <div class="brand-sub">Payroll management</div>
          </div>
        </div>
        <nav class="nav">${groupsHtml}</nav>
        <div class="sidebar-foot">
          <strong>${escapeHtml(configInfo.companyName || 'SB Shah Construction')}</strong><br>
          Sujawal Head Office<br>
          PKR and Asia/Karachi time
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <div class="topbar-left">
            <button type="button" class="icon-btn menu-toggle" id="menu-toggle" aria-label="Open navigation" aria-expanded="false">${icons.menu}</button>
            <span class="topbar-title" id="topbar-title">Payroll</span>
          </div>
          <div class="topbar-right">
            <div class="user-block">
              <div class="user-avatar" aria-hidden="true">${escapeHtml(initials(name))}</div>
              <div>
                <div class="user-name">${escapeHtml(name)}</div>
                <div class="user-role">${escapeHtml(roles)}</div>
              </div>
            </div>
            <button type="button" class="btn btn-sm" id="sign-out">Sign out</button>
            <button type="button" class="icon-btn theme-toggle" id="theme-toggle" aria-label="Switch to dark theme" title="Switch to dark theme">${icons.moon}${icons.sun}</button>
          </div>
        </header>
        <main class="page" id="view" tabindex="-1"></main>
      </div>
    </div>`;

  const sidebar = qs('#sidebar', container);
  const toggle = qs('#menu-toggle', container);
  const main = qs('.main', container);
  const setOpen = (open) => {
    sidebar.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('is-open')));
  main.addEventListener('click', (event) => {
    if (sidebar.classList.contains('is-open') && !toggle.contains(event.target)) setOpen(false);
  });
  qs('.nav', container).addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });
  qs('#sign-out', container).addEventListener('click', async () => {
    await supabase.auth.signOut();
    window.location.hash = '';
    window.location.reload();
  });
  const themeButton = qs('#theme-toggle', container);
  const syncThemeButton = () => {
    const label = themeToggleLabel(document.documentElement.dataset.theme || 'light');
    themeButton.setAttribute('aria-label', label);
    themeButton.setAttribute('title', label);
  };
  syncThemeButton();
  themeButton.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    syncThemeButton();
  });
}

export function setActiveNav(path) {
  const links = document.querySelectorAll('.nav-link');
  let best = null;
  for (const link of links) {
    const linkPath = link.dataset.path;
    const matches = linkPath === '/' ? path === '/' : path === linkPath || path.startsWith(`${linkPath}/`);
    link.removeAttribute('aria-current');
    if (matches && (!best || linkPath.length > best.dataset.path.length)) best = link;
  }
  if (best) best.setAttribute('aria-current', 'page');
}

export function setTopbarTitle(title) {
  const node = document.getElementById('topbar-title');
  if (node) node.textContent = title;
}
