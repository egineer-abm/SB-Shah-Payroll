export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function debounce(callback, delay = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...args), delay);
  };
}

export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const node = document.createElement('div');
  node.className = `toast${type === 'error' ? ' is-error' : type === 'success' ? ' is-success' : ''}`;
  node.textContent = message;
  root.appendChild(node);
  setTimeout(() => node.remove(), 4200);
}

export function loadingHtml(label = 'Loading...') {
  return `<div class="state state-loading" role="status">${escapeHtml(label)}</div>`;
}

export function emptyState(title, text = '', actionHtml = '') {
  return `<div class="state"><strong>${escapeHtml(title)}</strong>${text ? `<span>${escapeHtml(text)}</span>` : ''}${actionHtml}</div>`;
}

export function errorState(message) {
  return `<div class="state state-error"><strong>Could not load this screen</strong><span>${escapeHtml(message)}</span></div>`;
}

export function optionsHtml(items, selected, placeholder = null) {
  const parts = [];
  if (placeholder !== null) parts.push(`<option value="">${escapeHtml(placeholder)}</option>`);
  for (const item of items) {
    const value = typeof item === 'object' ? item.value : item;
    const label = typeof item === 'object' ? item.label : item;
    parts.push(`<option value="${escapeHtml(value)}"${String(value) === String(selected) ? ' selected' : ''}>${escapeHtml(label)}</option>`);
  }
  return parts.join('');
}

export function openModal({
  title, body, submitLabel = 'Save', cancelLabel = 'Cancel', danger = false,
  size = 'md', onSubmit = null, onMount = null, submitId = 'modal-submit',
}) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = `modal${size === 'wide' ? ' modal-wide' : ''}`;
    dialog.innerHTML = `
      <form class="modal-card" novalidate>
        <header class="modal-head">
          <h2>${escapeHtml(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Close dialog">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </header>
        <div class="modal-body">${body}</div>
        <footer class="modal-foot">
          <p class="form-error" role="alert" hidden></p>
          <button type="button" class="btn" data-close>${escapeHtml(cancelLabel)}</button>
          <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="${submitId}">${escapeHtml(submitLabel)}</button>
        </footer>
      </form>`;
    document.body.appendChild(dialog);
    const form = dialog.querySelector('form');
    const errorBox = dialog.querySelector('.form-error');
    const submitButton = dialog.querySelector(`#${submitId}`);

    const close = (result) => {
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    qsa('[data-close]', dialog).forEach((button) => button.addEventListener('click', () => close(false)));
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      close(false);
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) close(false);
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox.hidden = true;
      if (!onSubmit) {
        close(new FormData(form));
        return;
      }
      const originalLabel = submitButton.textContent;
      submitButton.disabled = true;
      submitButton.textContent = 'Working...';
      try {
        const result = await onSubmit(new FormData(form), dialog);
        if (result === false) {
          submitButton.disabled = false;
          submitButton.textContent = originalLabel;
          return;
        }
        close(result === undefined ? true : result);
      } catch (error) {
        errorBox.textContent = error.message || 'Request failed.';
        errorBox.hidden = false;
        submitButton.disabled = false;
        submitButton.textContent = originalLabel;
      }
    });
    if (onMount) onMount(dialog, form);
    dialog.showModal();
    const firstField = dialog.querySelector('input:not([type="hidden"]):not([disabled]), select, textarea');
    if (firstField) firstField.focus();
  });
}

export async function confirmAction({ title, message, confirmLabel = 'Confirm', danger = false, requireReason = false, reasonLabel = 'Reason' }) {
  const body = `
    <p class="small">${escapeHtml(message)}</p>
    ${requireReason ? `<div class="field"><label for="confirm-reason">${escapeHtml(reasonLabel)} <span class="req">*</span></label><textarea class="textarea" id="confirm-reason" name="reason" required></textarea></div>` : ''}`;
  let reason = '';
  const result = await openModal({
    title, body, submitLabel: confirmLabel, danger,
    onSubmit: (form) => {
      reason = String(form.get('reason') || '').trim();
      if (requireReason && !reason) throw new Error('Enter a reason to continue.');
      return { confirmed: true, reason };
    },
  });
  if (!result) return { confirmed: false, reason: '' };
  return { confirmed: true, reason };
}

export async function runWithButton(button, action) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = 'Working...';
  try {
    await action();
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}
