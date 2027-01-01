import { escapeHtml } from './dom.js';
import { humanStatus } from './format.js';

const badgeVariants = {
  active: 'badge-success',
  on_leave: 'badge-warn',
  suspended: 'badge-warn',
  resigned: 'badge',
  terminated: 'badge',
  archived: 'badge',
  draft: 'badge',
  calculated: 'badge-info',
  finalized: 'badge-settled',
  closed: 'badge-success',
  open: 'badge-info',
  partially_allocated: 'badge-warn',
  closed_advance: 'badge-settled',
  voided: 'badge-neutral',
  unpaid: 'badge',
  partially_paid: 'badge-warn',
  paid: 'badge-settled',
  posted: 'badge-success',
  reversed: 'badge',
  superseded: 'badge',
};

export function badge(text, variant = 'badge') {
  return `<span class="badge ${variant}">${escapeHtml(text)}</span>`;
}

export function statusBadge(status) {
  const variant = badgeVariants[status] || 'badge';
  return `<span class="badge ${variant}">${escapeHtml(humanStatus(status))}</span>`;
}

// Payroll runs have one state only: paid. Anything else is shown as is.
export function payrollStatusBadge(status) {
  if (status === 'finalized' || status === 'closed') return badge('Paid', 'badge-success');
  return statusBadge(status);
}

const flagLabels = {
  mid_month_join: 'Mid-month join',
  mid_month_leave: 'Mid-month leave',
  salary_changed_in_period: 'Salary changed in period',
  review_adjustments: 'Review adjustments',
  negative_net: 'Negative net',
  missing_salary: 'Missing salary',
};

const warningFlags = new Set(['mid_month_join', 'mid_month_leave', 'salary_changed_in_period', 'review_adjustments', 'missing_salary']);
const dangerFlags = new Set(['negative_net']);

export function flagBadges(flags = []) {
  if (!flags || !flags.length) return '';
  return `<span class="badge-row">${flags.map((flag) => {
    const cls = dangerFlags.has(flag) ? 'flag flag-danger' : warningFlags.has(flag) ? 'flag flag-warn' : 'flag';
    return `<span class="${cls}">${escapeHtml(flagLabels[flag] || humanStatus(flag))}</span>`;
  }).join('')}</span>`;
}

export function paymentMethodLabel(method) {
  const labels = { cash: 'Cash', cheque: 'Cheque', bank_transfer: 'Bank transfer' };
  return labels[method] || humanStatus(method || '');
}

export function alertBox(text, variant = 'info') {
  return `<div class="inline-note${variant === 'warn' ? ' is-warn' : variant === 'danger' ? ' is-danger' : variant === 'info' ? ' is-info' : ''}">${escapeHtml(text)}</div>`;
}
