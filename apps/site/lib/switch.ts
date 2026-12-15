// "Switch from …" pages. Facts only, each from the vendor's own page or a named news report, dated by CHECKED_ON in
// compare.ts. No logos, no judgements about the other product: say what it charges and how it is sold, then what moves.
import { CHECKED_ON, FRESHTEAM_NEWS, GREYTHR, greytHrLikeForLike, KEKA_URL, ZOHO, zohoRows } from './compare.ts';
import { productMonthly } from './price.ts';

// What every move brings across, from the app's own import tools (shown on the switch pages and the home page).
export const SWITCH_STEPS = [
  'Export your employees from your current HR software as CSV or Excel.',
  'Upload the file and match your columns. Every row is checked before anything is saved. Up to 500 people per file, and you can save and finish later.',
  'Add payroll history: year-to-date balances, past payslip lines and previous-employer Form 12B. There is a check before your first payroll run.',
  'Set opening leave balances in the balance grid. Each entry is recorded with a reason.',
];

export type PriceRow = { n: number; yukthix: number; them: number };
export type SwitchPage = {
  slug: string;
  vendor: string;
  title: string;
  intro: string;
  facts: { title: string; body: string }[];
  prices?: { caption: string; them: string; rows: PriceRow[]; note: string };
  sources: { label: string; url: string }[];
};

const greytRows = [10, 25, 50, 100, 200].map((n) => ({ n, yukthix: productMonthly('hr', n, 'INR'), them: greytHrLikeForLike(n) }));

export const SWITCH_PAGES: SwitchPage[] = [
  {
    slug: 'greythr',
    vendor: 'greytHR',
    title: 'Switch from greytHR to YukthiX',
    intro: 'Bring your employees, salary history and leave across, and pay for the people you have, with performance, expenses and timesheets included.',
    facts: [
      { title: 'No 50-employee base', body: `greytHR Essential and Growth each start with a base price that covers 50 employees, even if you have fewer. YukthiX is ₹96 for each employee, with a ₹499 monthly minimum.` },
      { title: 'Nothing sold as an add-on', body: 'On greytHR’s pricing page, performance, expenses, timesheets and SSO are add-ons. In YukthiX HR they are part of the ₹96. Recruiting is YukthiX Hire, ₹96 a recruiter seat.' },
      { title: 'A 30-day trial', body: 'greytHR’s trial is 7 days. Ours is 30 days, with no card.' },
    ],
    prices: {
      caption: 'HR and payroll with attendance, performance, expenses and timesheets, per month before GST',
      them: 'greytHR Growth with add-ons',
      rows: greytRows,
      note: `greytHR Growth is ₹${GREYTHR.growth.base.toLocaleString('en-IN')} for up to ${GREYTHR.growth.included} employees and ₹${GREYTHR.growth.perExtra} for each one after, plus performance, expenses and timesheets at their lowest listed price, ₹${GREYTHR.addOnsPerPerson} a person in all.`,
    },
    sources: [{ label: 'greytHR pricing', url: GREYTHR.url }],
  },
  {
    slug: 'keka',
    vendor: 'Keka',
    title: 'Switch from Keka to YukthiX',
    intro: 'One published price for every feature, so you know your bill before you talk to anyone.',
    facts: [
      { title: 'A price you can see', body: 'Keka’s pricing page lists its levels without prices; you ask for a quote. YukthiX is ₹96 for each employee a month, on this site, for every company.' },
      { title: 'Performance at the same price', body: 'On Keka’s pricing page, performance reviews are in its Growth level. In YukthiX, performance reviews and goals come with the ₹96.' },
      { title: 'No add-ons', body: 'Keka lists multiple legal entities and helpdesk as add-ons, and sells hiring as a separate product. In YukthiX HR, legal entities and the employee help desk are included, and YukthiX Hire is ₹96 a recruiter seat.' },
    ],
    sources: [{ label: 'Keka pricing', url: KEKA_URL }],
  },
  {
    slug: 'zoho-people',
    vendor: 'Zoho People',
    title: 'Switch from Zoho People to YukthiX',
    intro: 'HR and payroll as one product with one bill, instead of Zoho People plus Zoho Payroll.',
    facts: [
      { title: 'Payroll in the same product', body: 'Zoho People and Zoho Payroll are separate products with separate prices. In YukthiX, payroll, PF, ESI, professional tax and TDS are part of YukthiX HR.' },
      { title: 'Hiring on the same record', body: 'With Zoho, recruiting is a third product, Zoho Recruit. YukthiX Hire uses the same employee record, so an accepted offer appears in YukthiX HR, ready to onboard, without retyping.' },
    ],
    prices: {
      caption: 'HR and payroll, per month before GST',
      them: 'Zoho People + Zoho Payroll',
      rows: zohoRows(),
      note: `Zoho People Professional at ₹${ZOHO.peopleProfessional} a person, plus Zoho Payroll Standard at ₹${ZOHO.payrollStandard.base.toLocaleString('en-IN')} for up to ${ZOHO.payrollStandard.included} employees and ₹${ZOHO.payrollStandard.perExtra} for each one after, both billed yearly. Up to ${ZOHO.payrollFreeUpTo} employees, Zoho Payroll has a no-cost edition and the totals are the same.`,
    },
    sources: [
      { label: 'Zoho People pricing', url: ZOHO.peopleUrl },
      { label: 'Zoho Payroll pricing', url: ZOHO.payrollUrl },
    ],
  },
  {
    slug: 'freshteam',
    vendor: 'Freshteam',
    title: 'Switch from Freshteam to YukthiX',
    intro: 'Hiring, onboarding, employee records and leave in one place, with payroll included.',
    facts: [
      { title: 'Freshteam is closing', body: 'Freshworks stopped Freshteam renewals from 7 March 2026. Customers keep access until their term ends, at the latest in April 2027, as People Matters reported.' },
      { title: 'Freshteam’s work, in two products', body: 'YukthiX Hire covers applicant tracking and interviews. YukthiX HR covers onboarding, employee records and leave, and adds payroll and statutory work for India.' },
      { title: 'Priced per person', body: '₹96 for each employee and ₹96 for each recruiter seat, every feature included.' },
    ],
    sources: [{ label: 'People Matters: Freshworks to end Freshteam', url: FRESHTEAM_NEWS }],
  },
];

export const CHECKED = CHECKED_ON;
export const findSwitch = (slug: string) => SWITCH_PAGES.find((p) => p.slug === slug);
