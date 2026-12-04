// Competitor list prices, copied from their own pricing pages. Recheck every figure before changing CHECKED_ON:
// comparative claims must be true and dated.
import { productMonthly } from './price.ts';

export const CHECKED_ON = '4 December 2026';

export const GREYTHR = {
  url: 'https://www.greythr.com/pricing/',
  // Growth: the greytHR level with attendance, and the only one where performance and timesheets can be added.
  growth: { base: 4495, included: 50, perExtra: 85 },
  essential: { base: 2495, included: 50, perExtra: 45 },
  // Add-ons per person a month, at their lowest listed price: performance ₹35–45, expenses ₹35, timesheets ₹35.
  addOnsPerPerson: 35 + 35 + 35,
  recruitPerRecruiter: 2500,
};

export const HRONE = { url: 'https://hrone.cloud/pricing/', basic: { base: 4950, included: 50, perExtra: 99 } };

const seats = (n: number, p: { base: number; included: number; perExtra: number }) => p.base + Math.max(0, n - p.included) * p.perExtra;

/** greytHR Growth with performance, expenses and timesheets for every employee: what YukthiX HR includes. */
export const greytHrLikeForLike = (employees: number) => seats(employees, GREYTHR.growth) + employees * GREYTHR.addOnsPerPerson;
export const greytHrRecruit = (recruiters: number) => recruiters * GREYTHR.recruitPerRecruiter;
export const hroneBasic = (employees: number) => seats(employees, HRONE.basic);

export const HR_SIZES = [10, 25, 50, 100, 200];
export const RECRUITER_SIZES = [1, 2, 5, 10];

export const hrRows = () => HR_SIZES.map((n) => ({ n, yukthix: productMonthly('hr', n, 'INR'), greythr: greytHrLikeForLike(n) }));
export const hireRows = () => RECRUITER_SIZES.map((n) => ({ n, yukthix: productMonthly('hire', n, 'INR'), greythr: greytHrRecruit(n) }));
