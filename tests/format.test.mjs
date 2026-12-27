import test from 'node:test';
import assert from 'node:assert/strict';
import {
  round2, money, formatDate, monthRange, previousDay, amountToWords, maskCnic, maskAccount, csvCell, toCsv, humanStatus,
} from '../js/lib/format.js';

test('money formats PKR with negative sign and two decimals', () => {
  assert.equal(money(40000), 'PKR 40,000.00');
  assert.equal(money(-1234.5), '-PKR 1,234.50');
  assert.equal(money(0), 'PKR 0.00');
  assert.equal(money(1234.567), 'PKR 1,234.57');
  assert.equal(money(1234.5, { currency: false }), '1,234.50');
});

test('round2 rounds half up on positive money', () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(2.675), 2.68);
  assert.equal(round2(-1.005), -1);
});

test('formatDate handles date-only strings without timezone drift', () => {
  assert.equal(formatDate('2026-12-01'), '01 Dec 2026');
  assert.equal(formatDate(null), '—');
});

test('monthRange returns correct start and end dates', () => {
  assert.deepEqual(monthRange('2026-12'), {
    period_code: '2026-12', start_date: '2026-12-01', end_date: '2026-12-31', name: 'December 2026',
  });
  assert.equal(monthRange('2024-02').end_date, '2024-02-29');
  assert.equal(monthRange('2026-13'), null);
});

test('previousDay subtracts one day across month boundary', () => {
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
});

test('amountToWords uses Pakistani numbering and handles paisa', () => {
  assert.equal(amountToWords(39000), 'Rupees Thirty-Nine Thousand Only');
  assert.equal(amountToWords(125000), 'Rupees One Lakh Twenty-Five Thousand Only');
  assert.equal(amountToWords(1050.5), 'Rupees One Thousand Fifty and Fifty Paisa Only');
  assert.equal(amountToWords(0), 'Rupees Zero Only');
});

test('masking keeps only the last digit or four characters', () => {
  assert.equal(maskCnic('42101-1234567-3'), '*****-*******-3');
  assert.equal(maskAccount('PK36SCBL0000001123456702'), '****6702');
});

test('csvCell guards formulas and quotes values', () => {
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('hello, "world"'), '"hello, ""world"""');
  assert.equal(csvCell(null), '');
  assert.equal(toCsv(['A', 'B'], [[1, 2]]).startsWith('\uFEFFA,B'), true);
});

test('humanStatus turns snake case into sentence case', () => {
  assert.equal(humanStatus('partially_paid'), 'Partially paid');
});
