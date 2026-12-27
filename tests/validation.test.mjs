import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateEmployee, resolveComponentLine, buildSalaryPreview, outstandingAdvance, paymentStatus,
  calcNetPayable, maxAllocatable,
} from '../js/lib/validation.js';

const houseRent = { id: 'rent', name: 'House Rent', component_type: 'earning', calculation_method: 'fixed', default_amount: 5000, default_percentage: null, active: true };
const conveyance = { id: 'conv', name: 'Conveyance', component_type: 'earning', calculation_method: 'fixed', default_amount: 2000, active: true };
const tax = { id: 'tax', name: 'Income Tax', component_type: 'deduction', calculation_method: 'fixed', default_amount: 0, active: true };
const percent = { id: 'pct', name: 'Bonus', component_type: 'earning', calculation_method: 'percentage_of_basic', default_amount: null, default_percentage: 10, active: true };

test('salary tracer example: basic 40,000 plus 5,000 and 2,000 rent/conveyance', () => {
  const preview = buildSalaryPreview(40000, [houseRent, conveyance, tax], {});
  assert.equal(preview.total_earnings, 47000);
  assert.equal(preview.total_deductions, 0);
  assert.equal(preview.net_before_advances, 47000);
});

test('net payable after advance allocations matches 47,000 - 8,000 = 39,000', () => {
  assert.equal(calcNetPayable(47000, 0, 8000), 39000);
});

test('percentage components round half up to two decimals', () => {
  const resolved = resolveComponentLine(45555, percent, {});
  assert.equal(resolved.percentage_rate, 10);
  assert.equal(resolved.amount, 4555.5);
  assert.equal(resolveComponentLine(40000, percent, { percentage_rate: 12.5 }).amount, 5000);
});

test('fixed component uses explicit amount over default', () => {
  assert.equal(resolveComponentLine(40000, houseRent, { amount: 6000 }).amount, 6000);
  assert.equal(resolveComponentLine(40000, houseRent, { amount: 0 }).amount, 0);
});

test('advance outstanding uses only active allocations', () => {
  const allocations = [
    { amount: 5000, status: 'active' },
    { amount: 1000, status: 'reversed' },
    { amount: 1000, status: 'active' },
  ];
  assert.equal(outstandingAdvance(8000, allocations), 2000);
  assert.equal(outstandingAdvance(5000, [{ amount: 5000, status: 'active' }]), 0);
});

test('maxAllocatable excludes the existing allocation on the same item', () => {
  const allocations = [
    { id: 'a1', salary_item_id: 'item1', allocation_type: 'salary', amount: 1000, status: 'active' },
    { id: 'a2', salary_item_id: 'item2', allocation_type: 'salary', amount: 2000, status: 'active' },
    { id: 'a3', salary_item_id: null, allocation_type: 'direct_repayment', amount: 500, status: 'active' },
  ];
  assert.equal(maxAllocatable(4000, allocations, 'a1'), 1500);
  assert.equal(maxAllocatable(4000, allocations, null), 500);
});

test('payment status derives from net and paid amounts', () => {
  assert.equal(paymentStatus(39000, 0), 'unpaid');
  assert.equal(paymentStatus(39000, 20000), 'partially_paid');
  assert.equal(paymentStatus(39000, 39000), 'paid');
});

test('employee validation catches required and format errors', () => {
  const errors = validateEmployee({ full_name: 'A', phone: '12', designation: '', department: '', joining_date: '', email: 'bad', cnic: '123' });
  assert.ok(errors.full_name);
  assert.ok(errors.phone);
  assert.ok(errors.designation);
  assert.ok(errors.department);
  assert.ok(errors.joining_date);
  assert.ok(errors.email);
  assert.ok(errors.cnic);
  const valid = validateEmployee({
    full_name: 'Ali Raza', phone: '0300-1234567', designation: 'Mason', department: 'Operations',
    joining_date: '2026-01-01', email: 'ali@example.com', cnic: '42101-1234567-3', employment_type: 'permanent', status: 'active',
  });
  assert.deepEqual(valid, {});
});
