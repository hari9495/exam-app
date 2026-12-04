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

// Zoho People and Zoho Payroll are separate products, both billed yearly. Zoho Payroll has a no-cost edition up to 10
// employees; its Standard edition is ₹1,000 a month for 25 employees and ₹40 for each one after.
export const ZOHO = {
  peopleUrl: 'https://www.zoho.com/people/zohopeople-pricing.html',
  payrollUrl: 'https://www.zoho.com/in/payroll/pricing/',
  peopleProfessional: 96,
  payrollFreeUpTo: 10,
  payrollStandard: { base: 1000, included: 25, perExtra: 40 },
};
export const zohoPeoplePlusPayroll = (employees: number) =>
  employees * ZOHO.peopleProfessional + (employees <= ZOHO.payrollFreeUpTo ? 0 : seats(employees, ZOHO.payrollStandard));
export const ZOHO_SIZES = [10, 25, 50, 100, 200];
export const zohoRows = () => ZOHO_SIZES.map((n) => ({ n, yukthix: productMonthly('hr', n, 'INR'), them: zohoPeoplePlusPayroll(n) }));

export const KEKA_URL = 'https://www.keka.com/pricing';
export const FRESHTEAM_NEWS = 'https://www.peoplematters.in/news/business/freshworks-to-end-freshteam-hr-product-stop-renewals-from-march-2026-47939';
