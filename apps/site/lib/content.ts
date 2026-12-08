// Site copy. Voice: BRAND-GUIDELINES §2 (plain, specific numbers, sentence case; never "users", "tiers", "plans", "free").
// Every feature named here is built in apps/api + apps/web. Claims still to confirm before launch are listed in README.md.

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:3001/api/v1';
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3200';

export const SIGN_IN_URL = `${APP_URL}/yx/sign-in`;
// Self-serve 30-day trial of YukthiX HR in the app (POST /signup), no card.
export const TRIAL_URL = `${APP_URL}/yx/trial`;
// The app's product codes (organization_products); the trial page pre-selects the product from ?product=.
const TRIAL_PRODUCT = { hr: 'hrms', hire: 'hire', assess: 'assess' } as const;
export const trialUrl = (slug: keyof typeof TRIAL_PRODUCT) => `${TRIAL_URL}?product=${TRIAL_PRODUCT[slug]}`;
export const legalUrl = (doc: 'privacy' | 'terms' | 'accessibility' | 'grievance' | 'open-source') => `${APP_URL}/yx/legal/${doc}`;

export type FeatureGroup = { title: string; items: string[]; art?: string };
export type Product = {
  slug: 'hr' | 'hire' | 'assess';
  name: string;
  descriptor: string;
  headline: string;
  intro: string;
  unit: string;
  groups: FeatureGroup[];
  proof: { title: string; body: string }[];
  // Illustration from the Juice launch design (public/art).
  art: string;
  // A design screen with demo data from the Kaveri Foods sample company.
  screen: { src: string; alt: string; caption: string };
};

export const PRODUCTS: Product[] = [
  {
    slug: 'hr',
    art: '/art/payroll.jpg',
    name: 'YukthiX HR',
    descriptor: 'People, leave, attendance, payroll and statutory, all included',
    headline: 'Run people and payroll in one place, with every feature switched on.',
    intro: 'From the offer letter to the final settlement. Indian payroll and statutory work is built in, and every policy is yours to set.',
    unit: 'employee',
    groups: [
      { art: '/art/id-badge.jpg', title: 'People', items: ['Employee records with full history', 'Departments, locations and legal entities', 'Onboarding, confirmation, transfers and exits', 'Letters and documents in your own brand'] },
      { art: '/art/calendar.jpg', title: 'Time and leave', items: ['Check-in on phone, kiosk or biometric device', 'Shifts, rosters and weekly offs', 'Leave types with your own rules', 'Regularisation and overtime'] },
      { art: '/art/payroll.jpg', title: 'Payroll', items: ['CTC-based salary structures', 'PF, ESI, professional tax and TDS', 'Arrears, bonus and full and final settlement', 'Form 16 and bank transfer files'] },
      { art: '/art/checklist.jpg', title: 'Everything around it', items: ['Expenses and advances', 'Performance reviews and goals', 'Learning and compliance training', 'Projects and timesheets', 'Contract labour', 'Employee help desk and surveys'] },
    ],
    proof: [
      { title: 'Checks before every payroll run', body: 'Missing bank details, unusual changes and unresolved attendance are flagged before you approve, not after salaries go out.' },
      { title: 'Your rules, not ours', body: 'Leave, attendance and pay policies are settings you change, with a starter template to begin from. The law is the floor.' },
      { title: 'A trail you can show an auditor', body: 'Every payroll change is recorded in a log that cannot be edited afterwards.' },
    ],
    screen: { src: '/screens/pay-variance.webp', alt: 'YukthiX HR payroll run for September in review: six employees whose net pay changed by more than 10% since August, each with the cause and an Acknowledge button.', caption: 'Before you approve a payroll run, every big change in net pay is listed with its cause, and someone has to acknowledge it.' },
  },
  {
    slug: 'hire',
    art: '/art/hiring.jpg',
    name: 'YukthiX Hire',
    descriptor: 'Recruiting, staffing desk, client and vendor portals',
    headline: 'Hire from the first requisition to the joining day.',
    intro: 'Requisitions, pipelines, interviews and offers for in-house teams. Requirements, submissions and client portals for staffing firms.',
    unit: 'recruiter seat',
    groups: [
      { art: '/art/hiring.jpg', title: 'Recruiting', items: ['Requisitions with approvals', 'Pipelines you set up per role', 'Careers page with your brand', 'Job boards and employee referrals'] },
      { art: '/art/onboarding.jpg', title: 'Interviews and offers', items: ['Interview scheduling with calendar sync', 'Scorecards for every panel', 'Offers with approvals', 'Offer to employee record in YukthiX HR'] },
      { art: '/art/conversation.jpg', title: 'Reaching candidates', items: ['Email, SMS and WhatsApp', 'Walk-in and campus drives', 'Talent pool and search', 'Candidate portal with clear status'] },
      { art: '/art/career.jpg', title: 'Staffing firms', items: ['Client requirements and submissions', 'Vendor and agency portals', 'Client portal for feedback'] },
    ],
    proof: [
      { title: 'Candidates always know where they stand', body: 'Every application has a status the candidate can see, and every rejection is a person’s decision.' },
      { title: 'One record from candidate to employee', body: 'When an offer is accepted, the details carry into YukthiX HR. Nobody types them in twice.' },
      { title: 'Priced per recruiter seat', body: 'Open as many jobs as you need. Hiring managers and interviewers are included.' },
    ],
    screen: { src: '/screens/hire-pipeline.webp', alt: 'YukthiX Hire pipeline for a Senior QA Engineer role: candidate cards in Applied, Screening, Assessment, AI round and Panel columns, each with test scores and the next step.', caption: 'One pipeline per role. Test results and panel scores sit on each card, and the next step is always written down.' },
  },
  {
    slug: 'assess',
    art: '/art/monitor-alert.jpg',
    name: 'YukthiX Assess',
    descriptor: 'Tests, proctoring, interviews and evaluation',
    headline: 'Tests that are fair to candidates and clear for reviewers.',
    intro: 'Build tests from your own question bank, run them with the level of proctoring each role needs, and review results with the evidence beside them.',
    unit: 'test attempt',
    groups: [
      { art: '/art/review-star.jpg', title: 'Building tests', items: ['Question bank with versions', 'AI drafts that a person reviews before use', 'Coding questions in 8 languages, run in a sandbox', 'Sections, timers and retake rules'] },
      { art: '/art/monitor-alert.jpg', title: 'Running tests', items: ['Scheduled windows or slot booking', 'Webcam proctoring with live or recorded review', 'ID and face check before the test', 'Walk-in and campus drives'] },
      { art: '/art/id-verified.jpg', title: 'Results', items: ['Flags for review, never automatic failure', 'Two reviewers before a result is cancelled', 'You decide what candidates see', 'Results sent to YukthiX Hire'] },
    ],
    proof: [
      { title: 'A person decides every flag', body: 'Proctoring raises a flag with the evidence. A person reviews it, and the candidate can appeal.' },
      { title: 'Pay for the tests you plan', body: 'Choose how many test attempts a month you need, at ₹96 each. Buy more before a big hiring drive.' },
      { title: 'Your invigilators, our tools', body: 'Your own staff watch live sessions in a console built for it.' },
    ],
    screen: { src: '/screens/assess-incident.webp', alt: 'YukthiX Assess integrity review for one test attempt: camera, screen and phone recordings, a timeline of flags with times, and a decision form a reviewer must fill in with a reason.', caption: 'A flagged attempt, with the recordings and timeline beside it. The score is a review aid; a reviewer records the decision and the reason.' },
  },
];

export const VALUES = [
  { title: 'Everything included', body: 'No tiers, no hidden fees, no "contact sales". Every feature of a product is in its one price.' },
  { title: 'Your rules, not ours', body: 'Every policy is a setting your company controls. The law is the floor.' },
  { title: 'Fair by design', body: 'No automatic failures. Evidence-based reviews and appeals.' },
  { title: 'Correct on payroll day', body: 'Checks before every run, and a person to talk to on payroll day.' },
  { title: 'Leave when you like', body: 'Export all your data at any time.' },
  { title: 'Plain words', body: 'Every result explains itself. No jargon, no fine print.' },
];

export const PAID_EXTRAS = [
  'Storage beyond fair use',
  'AI use beyond fair use, or bring your own AI key',
  'SMS and WhatsApp messages, at cost',
  'Partner services: salary payouts, verification, filing, background checks, eSign',
  'Custom connections and customisation work',
  'Priority Support',
];

// Privacy points for the home and security pages. Each matches built code; see README "To confirm before launch".
export const PRIVACY = [
  { icon: 'database', title: 'Every company’s data kept apart', body: 'The database itself checks which company each record belongs to, on every read and write.' },
  { icon: 'support', title: 'Support only when you say so', body: 'Our support staff can view your workspace read-only, for one session, only after your admin approves.' },
  { icon: 'consent', title: 'Consent you can prove', body: 'Each consent is saved with the exact wording the person agreed to, and its version.' },
  { icon: 'retention', title: 'Kept only as long as you decide', body: 'Your company sets how long data is kept. It is removed on schedule, except records under legal hold.' },
  { icon: 'ai', title: 'AI only with agreement', body: 'Candidates are told which AI provider and country before a test. No webcam or screen images go to AI without their consent.' },
  { icon: 'log', title: 'Every look at evidence is logged', body: 'Each view of webcam pictures or screenshots is recorded with who looked and when.' },
] as const;
