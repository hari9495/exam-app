import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney, monthlyTotal, productMonthly } from './price.ts';

test('per unit above the minimum', () => {
  assert.equal(productMonthly('hr', 48, 'INR'), 4608);
  assert.equal(productMonthly('hr', 48, 'USD'), 48);
});

test('minimum applies to small counts, nothing when unused', () => {
  assert.equal(productMonthly('hr', 3, 'INR'), 499);
  assert.equal(productMonthly('hire', 2, 'INR'), 999);
  assert.equal(productMonthly('assess', 0, 'INR'), 0);
  assert.equal(productMonthly('assess', 1, 'USD'), 10);
});

test('bad input is treated as zero, fractions round down', () => {
  assert.equal(productMonthly('hr', -5, 'INR'), 0);
  assert.equal(productMonthly('hr', Number.NaN, 'INR'), 0);
  assert.equal(productMonthly('hr', 10.9, 'INR'), 960);
});

test('total adds each product', () => {
  assert.equal(monthlyTotal({ hr: 48, hire: 3, assess: 0 }, 'INR'), 4608 + 999);
});

test('Indian number format', () => {
  assert.equal(formatMoney(100000, 'INR'), '₹1,00,000');
});
