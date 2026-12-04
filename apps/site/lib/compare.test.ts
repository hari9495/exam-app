import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greytHrLikeForLike, greytHrRecruit, hireRows, hrRows, hroneBasic } from './compare.ts';

test('greytHR Growth charges for 50 people below 50', () => {
  assert.equal(greytHrLikeForLike(10), 4495 + 10 * 105);
  assert.equal(greytHrLikeForLike(50), 4495 + 50 * 105);
});

test('greytHR Growth adds ₹85 a person above 50', () => {
  assert.equal(greytHrLikeForLike(100), 4495 + 50 * 85 + 100 * 105);
});

test('Recruit is per recruiter; HROne Basic has a 50-person base', () => {
  assert.equal(greytHrRecruit(2), 5000);
  assert.equal(hroneBasic(10), 4950);
  assert.equal(hroneBasic(60), 4950 + 10 * 99);
});

test('YukthiX is cheaper in every row shown', () => {
  for (const r of [...hrRows(), ...hireRows()]) assert.ok(r.yukthix < r.greythr, `size ${r.n}`);
});
