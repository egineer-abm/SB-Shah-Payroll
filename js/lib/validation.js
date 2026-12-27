import { round2 } from './format.js';

export const EMPLOYMENT_TYPES = ['permanent', 'contract', 'probation'];
export const PAYMENT_METHODS = ['cash', 'cheque', 'bank_transfer'];
export const EMPLOYEE_STATUSES = ['active', 'on_leave', 'suspended', 'resigned', 'terminated', 'archived'];

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cnicPattern = /^\d{5}-\d{7}-\d$/;

export function isValidCnic(value) {
  return !value || cnicPattern.test(String(value).trim());
}

export function validateEmployee(data) {
  const errors = {};
  const fullName = String(data.full_name || '').trim();
  const phone = String(data.phone || '').trim();
  if (fullName.length < 2) errors.full_name = 'Enter the full name (at least 2 characters).';
  if (phone.replace(/\D/g, '').length < 7) errors.phone = 'Enter a phone number with at least 7 digits.';
  if (!String(data.designation || '').trim()) errors.designation = 'Designation is required.';
  if (!String(data.department || '').trim()) errors.department = 'Department is required.';
  if (!data.joining_date) errors.joining_date = 'Joining date is required.';
  if (data.joining_date && data.probation_end_date && data.probation_end_date < data.joining_date) {
    errors.probation_end_date = 'Probation end date cannot be before the joining date.';
  }
  if (data.email && !emailPattern.test(String(data.email).trim())) errors.email = 'Enter a valid email address.';
  if (data.cnic && !cnicPattern.test(String(data.cnic).trim())) errors.cnic = 'Use the CNIC format 00000-0000000-0.';
  if (data.employment_type && !EMPLOYMENT_TYPES.includes(data.employment_type)) errors.employment_type = 'Choose an employment type.';
  if (data.payment_preference && !PAYMENT_METHODS.includes(data.payment_preference)) errors.payment_preference = 'Choose a payment preference.';
  if (data.status && !EMPLOYEE_STATUSES.includes(data.status)) errors.status = 'Choose a valid status.';
  return errors;
}

export function resolveComponentLine(basicSalary, component, input = {}) {
  const basic = Number(basicSalary) || 0;
  if (component.calculation_method === 'percentage_of_basic') {
    const raw = input.percentage_rate;
    const percentage = raw === '' || raw === null || raw === undefined
      ? Number(component.default_percentage || 0)
      : Number(raw);
    const rate = Number.isFinite(percentage) ? percentage : 0;
    return { percentage_rate: rate, amount: round2((basic * rate) / 100) };
  }
  const raw = input.amount;
  const amount = raw === '' || raw === null || raw === undefined
    ? Number(component.default_amount || 0)
    : Number(raw);
  return { percentage_rate: null, amount: round2(Number.isFinite(amount) ? amount : 0) };
}

export function buildSalaryPreview(basicSalary, components, inputs = {}) {
  const basic = round2(Number(basicSalary) || 0);
  const rows = [];
  let earningComponents = 0;
  let deductionComponents = 0;
  for (const component of components) {
    if (!component.active && !(component.id in inputs)) continue;
    const resolved = resolveComponentLine(basic, component, inputs[component.id] || {});
    rows.push({
      component_id: component.id,
      name: component.name,
      component_type: component.component_type,
      calculation_method: component.calculation_method,
      amount: resolved.amount,
      percentage_rate: resolved.percentage_rate,
    });
    if (component.component_type === 'earning') earningComponents += resolved.amount;
    else deductionComponents += resolved.amount;
  }
  const totalEarnings = round2(basic + earningComponents);
  const totalDeductions = round2(deductionComponents);
  return { basic_salary: basic, rows, total_earnings: totalEarnings, total_deductions: totalDeductions, net_before_advances: round2(totalEarnings - totalDeductions) };
}

export function activeApplied(allocations = []) {
  return round2(allocations.filter((item) => item.status === 'active').reduce((sum, item) => sum + Number(item.amount || 0), 0));
}

export function outstandingAdvance(principal, allocations = []) {
  return round2(Number(principal || 0) - activeApplied(allocations));
}

export function paymentStatus(netPayable, totalPaid) {
  const net = round2(netPayable);
  const paid = round2(totalPaid);
  if (paid <= 0) return 'unpaid';
  if (paid >= net) return 'paid';
  return 'partially_paid';
}

export function calcNetPayable(earnings, deductions, advanceAllocation) {
  return round2(Number(earnings || 0) - Number(deductions || 0) - Number(advanceAllocation || 0));
}

export function maxAllocatable(principal, allocations = [], currentAllocationId = null) {
  const otherActive = allocations
    .filter((item) => item.status === 'active' && item.id !== currentAllocationId)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  return round2(Number(principal || 0) - otherActive);
}
