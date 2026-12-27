import { rpc, fetchRows } from '../lib/api.js';
import { escapeHtml, emptyState, loadingHtml, openModal, toast, optionsHtml } from '../lib/dom.js';
import { formatDateTime, roleLabel, humanStatus } from '../lib/format.js';

const allRoles = ['ceo', 'super_admin', 'hr_officer', 'accounts_officer', 'manager', 'viewer'];

function componentModal(existing, reload) {
  const editing = Boolean(existing);
  const component = existing || {
    code: '', name: '', component_type: 'earning', calculation_method: 'fixed',
    default_amount: '', default_percentage: '', is_statutory: false, active: true, display_order: 0, notes: '',
  };
  const isPercentage = component.calculation_method === 'percentage_of_basic';
  const body = `
    <div class="form-grid">
      <div class="field"><label for="comp-code">Code ${editing ? '' : '<span class="req">*</span>'}</label><input class="input code" id="comp-code" name="code" value="${escapeHtml(component.code || '')}" ${editing ? 'disabled' : 'placeholder="HOUSE_RENT"'} required>${editing ? '<span class="hint">Code cannot change after creation.</span>' : '<span class="hint">Uppercase letters, digits and underscore.</span>'}</div>
      <div class="field"><label for="comp-name">Name <span class="req">*</span></label><input class="input" id="comp-name" name="name" value="${escapeHtml(component.name || '')}" required></div>
      <div class="field"><label for="comp-type">Type <span class="req">*</span></label><select class="select" id="comp-type" name="component_type">${optionsHtml([{ value: 'earning', label: 'Earning' }, { value: 'deduction', label: 'Deduction' }], component.component_type)}</select></div>
      <div class="field"><label for="comp-method">Calculation method <span class="req">*</span></label><select class="select" id="comp-method" name="calculation_method">${optionsHtml([{ value: 'fixed', label: 'Fixed amount' }, { value: 'percentage_of_basic', label: 'Percentage of basic' }], component.calculation_method)}</select></div>
      <div class="field"><label for="comp-default" id="comp-default-label">${isPercentage ? 'Default percentage' : 'Default amount (PKR)'}</label><input class="input input-num" id="comp-default" name="default_value" type="number" step="0.01" min="0" ${isPercentage ? 'max="100"' : ''} value="${escapeHtml(String(isPercentage ? (component.default_percentage ?? '') : (component.default_amount ?? '')))}"><span class="hint">Suggested value only. Changing it never changes existing salary revisions.</span></div>
      <div class="field"><label for="comp-order">Display order</label><input class="input input-num" id="comp-order" name="display_order" type="number" step="1" value="${escapeHtml(String(component.display_order ?? 0))}"></div>
      <div class="field span-2"><label class="check-row"><input type="checkbox" id="comp-statutory" name="is_statutory" ${component.is_statutory ? 'checked' : ''}> Statutory deduction (for example tax or EOBI, rate set by HR)</label></div>
      <div class="field span-2"><label class="check-row"><input type="checkbox" id="comp-active" name="active" ${component.active ? 'checked' : ''}> Active (inactive components stay on old revisions but cannot be added to new ones)</label></div>
      <div class="field span-2"><label for="comp-notes">Guidance note</label><textarea class="textarea" id="comp-notes" name="notes">${escapeHtml(component.notes || '')}</textarea></div>
    </div>`;

  openModal({
    title: editing ? 'Edit salary component' : 'Add salary component',
    body,
    submitLabel: editing ? 'Save component' : 'Add component',
    onMount: (dialog) => {
      const method = dialog.querySelector('#comp-method');
      const label = dialog.querySelector('#comp-default-label');
      const input = dialog.querySelector('#comp-default');
      const update = () => {
        const percentage = method.value === 'percentage_of_basic';
        label.textContent = percentage ? 'Default percentage' : 'Default amount (PKR)';
        if (percentage) input.setAttribute('max', '100'); else input.removeAttribute('max');
      };
      method.addEventListener('change', update);
      update();
    },
    onSubmit: async (form) => {
      const method = form.get('calculation_method');
      const rawDefault = String(form.get('default_value') || '').trim();
      const numericDefault = rawDefault === '' ? null : Number(rawDefault);
      if (numericDefault !== null && (!Number.isFinite(numericDefault) || numericDefault < 0)) throw new Error('Enter a valid default value.');
      if (method === 'percentage_of_basic' && numericDefault !== null && numericDefault > 100) throw new Error('Percentage cannot be more than 100.');
      const payload = {
        id: editing ? existing.id : null,
        code: editing ? existing.code : String(form.get('code') || '').trim().toUpperCase(),
        name: String(form.get('name') || '').trim(),
        component_type: form.get('component_type'),
        calculation_method: method,
        default_amount: method === 'fixed' ? numericDefault : null,
        default_percentage: method === 'percentage_of_basic' ? numericDefault : null,
        is_statutory: Boolean(form.get('is_statutory')),
        active: Boolean(form.get('active')),
        display_order: Number(form.get('display_order') || 0),
        notes: String(form.get('notes') || '').trim() || null,
      };
      if (!payload.name) throw new Error('Enter the component name.');
      if (!editing && !/^[A-Z0-9_]{2,30}$/.test(payload.code)) throw new Error('Code must be 2-30 characters: uppercase letters, digits or underscore.');
      await rpc('upsert_salary_component', { p_component: payload });
      toast(editing ? 'Salary component updated.' : 'Salary component added.', 'success');
      reload();
      return true;
    },
  });
}

function rolesModal(user, reload) {
  const currentRoles = user.roles || [];
  const body = `
    <p class="small muted">Account: <strong>${escapeHtml(user.email)}</strong>${user.full_name ? ` · ${escapeHtml(user.full_name)}` : ''}</p>
    <div class="stack" style="gap:8px">
      ${allRoles.map((code) => `<label class="check-row"><input type="checkbox" name="roles" value="${escapeHtml(code)}" ${currentRoles.includes(code) ? 'checked' : ''}> ${escapeHtml(roleLabel(code))}</label>`).join('')}
    </div>
    <p class="hint">Permissions are the union of selected roles. The last Super Admin cannot be removed. New users must create an account on the sign-in screen first.</p>`;
  openModal({
    title: 'Assign roles',
    body,
    submitLabel: 'Save roles',
    onSubmit: async (form) => {
      const selected = form.getAll('roles');
      await rpc('set_user_roles', { p_email: user.email, p_roles: selected });
      toast('User roles updated.', 'success');
      reload();
      return true;
    },
  });
}

export async function renderSettings(container, params, query, ctx) {
  const canSettings = ctx.access.can('payroll.settings');
  const canUsers = ctx.access.can('users.manage');
  if (!canSettings && !canUsers) {
    container.innerHTML = emptyState('Access denied', 'Your role cannot open settings.');
    return;
  }
  const tabs = [];
  if (canSettings) tabs.push({ key: 'components', label: 'Salary components' }, { key: 'company', label: 'Company details' });
  if (canUsers) tabs.push({ key: 'users', label: 'Users and roles' });
  const tab = tabs.some((item) => item.key === query.tab) ? query.tab : tabs[0].key;
  const reload = () => ctx.reload();

  const head = (subtitle) => `
    <div class="page-head">
      <div><h1>Settings</h1><p class="page-sub">${escapeHtml(subtitle)}</p></div>
    </div>
    <nav class="tabs" aria-label="Settings sections">
      ${tabs.map((item) => `<a class="tab${item.key === tab ? ' is-active' : ''}" href="#/settings?tab=${item.key}">${escapeHtml(item.label)}</a>`).join('')}
    </nav>`;

  if (tab === 'components') {
    container.innerHTML = loadingHtml('Loading salary components...');
    let components;
    try {
      components = await fetchRows('salary_components', { orderBy: 'display_order', ascending: true });
    } catch (error) {
      container.innerHTML = `<div class="state state-error"><strong>Could not load components</strong><span>${escapeHtml(error.message)}</span></div>`;
      return;
    }
    const rows = components.map((component) => `
      <tr>
        <td><span class="code">${escapeHtml(component.code)}</span></td>
        <td><div class="cell-main">${escapeHtml(component.name)}</div>${component.notes ? `<div class="cell-sub">${escapeHtml(component.notes)}</div>` : ''}</td>
        <td>${escapeHtml(humanStatus(component.component_type))}${component.is_statutory ? ' <span class="flag">statutory</span>' : ''}</td>
        <td>${escapeHtml(component.calculation_method === 'percentage_of_basic' ? '% of basic' : 'Fixed')}</td>
        <td class="num">${component.calculation_method === 'percentage_of_basic'
    ? (component.default_percentage === null ? '—' : `${escapeHtml(String(component.default_percentage))}%`)
    : (component.default_amount === null ? '—' : escapeHtml(String(component.default_amount)))}</td>
        <td class="num">${escapeHtml(String(component.display_order))}</td>
        <td>${component.active ? '<span class="badge badge-success">Active</span>' : '<span class="badge">Inactive</span>'}</td>
        <td class="actions"><button type="button" class="btn btn-sm" data-edit-component="${escapeHtml(component.id)}">Edit</button></td>
      </tr>`).join('');
    container.innerHTML = `
      ${head('Payroll components are configurable. No statutory rate is hard-coded; HR enters the amount or percentage for each salary revision.')}
      <div class="row-between" style="margin-bottom:12px">
        <p class="small muted">${escapeHtml(String(components.length))} component(s). Components are deactivated, not deleted, when used in salary history.</p>
        <button type="button" class="btn btn-primary" id="add-component">Add component</button>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Code</th><th>Name</th><th>Type</th><th>Method</th><th class="num">Default</th><th class="num">Order</th><th>Status</th><th></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="8" class="empty-cell">No salary components yet.</td></tr>'}</tbody>
        </table>
      </div>`;
    container.querySelector('#add-component')?.addEventListener('click', () => componentModal(null, reload));
    container.querySelectorAll('[data-edit-component]').forEach((button) => {
      button.addEventListener('click', () => {
        const component = components.find((item) => item.id === button.dataset.editComponent);
        if (component) componentModal(component, reload);
      });
    });
    return;
  }

  if (tab === 'company') {
    container.innerHTML = loadingHtml('Loading company details...');
    let rows;
    try {
      rows = await fetchRows('app_settings', { orderBy: 'key' });
    } catch (error) {
      container.innerHTML = `<div class="state state-error"><strong>Could not load settings</strong><span>${escapeHtml(error.message)}</span></div>`;
      return;
    }
    const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    container.innerHTML = `
      ${head('Company name and address appear on salary slips and printed reports.')}
      <form id="company-form" class="panel panel-pad" novalidate>
        <div class="form-grid">
          <div class="field"><label for="company-name">Company name <span class="req">*</span></label><input class="input" id="company-name" name="company_name" value="${escapeHtml(String(settings.company_name || ''))}" required></div>
          <div class="field"><label for="company-address">Company address</label><input class="input" id="company-address" name="company_address" value="${escapeHtml(String(settings.company_address || ''))}"></div>
        </div>
        <div class="form-actions"><button type="submit" class="btn btn-primary" id="save-company">Save company details</button></div>
      </form>`;
    container.querySelector('#company-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const name = container.querySelector('#company-name').value.trim();
      const address = container.querySelector('#company-address').value.trim();
      if (!name) return toast('Enter the company name.', 'error');
      const button = container.querySelector('#save-company');
      button.disabled = true;
      button.textContent = 'Saving...';
      try {
        await rpc('update_payroll_setting', { p_key: 'company_name', p_value: JSON.stringify(name) });
        await rpc('update_payroll_setting', { p_key: 'company_address', p_value: JSON.stringify(address) });
        toast('Company details saved.', 'success');
        reload();
      } catch (error) {
        toast(error.message, 'error');
        button.disabled = false;
        button.textContent = 'Save company details';
      }
    });
    return;
  }

  container.innerHTML = loadingHtml('Loading users...');
  let users;
  try {
    users = await rpc('list_users');
  } catch (error) {
    container.innerHTML = `<div class="state state-error"><strong>Could not load users</strong><span>${escapeHtml(error.message)}</span></div>`;
    return;
  }
  container.innerHTML = `
    ${head('Assign roles to accounts. HR prepares and submits payroll, the CEO approves, Accounts finalizes and pays.')}
    <div class="inline-note" style="margin-bottom:14px">
      New users create an account on the sign-in screen first. Their account appears here with no role until you assign one.
    </div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Email</th><th>Name</th><th>Roles</th><th>Created</th><th></th></tr></thead>
        <tbody>${(users || []).map((user) => `
          <tr>
            <td><div class="cell-main">${escapeHtml(user.email)}</div></td>
            <td>${escapeHtml(user.full_name || '—')}</td>
            <td>${(user.roles || []).length ? `<span class="badge-row">${user.roles.map((role) => `<span class="badge badge-info">${escapeHtml(roleLabel(role))}</span>`).join('')}</span>` : '<span class="muted small">No role</span>'}</td>
            <td>${escapeHtml(formatDateTime(user.created_at))}</td>
            <td class="actions"><button type="button" class="btn btn-sm" data-edit-user="${escapeHtml(user.email)}">Edit roles</button></td>
          </tr>`).join('') || '<tr><td colspan="5" class="empty-cell">No users found.</td></tr>'}</tbody>
      </table>
    </div>`;
  container.querySelectorAll('[data-edit-user]').forEach((button) => {
    button.addEventListener('click', () => {
      const user = users.find((item) => item.email === button.dataset.editUser);
      if (user) rolesModal(user, reload);
    });
  });
}
