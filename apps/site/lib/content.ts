// Site copy. Voice: BRAND-GUIDELINES §2 (plain, specific numbers, sentence case; never "users", "tiers", "plans", "free").
// Every feature named here is built in apps/api + apps/web. Claims still to confirm before launch are listed in README.md.

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:3001/api/v1';
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3200';

export const SIGN_IN_URL = `${APP_URL}/yx/sign-in`;
// Self-serve 30-day trial of YukthiX HR in the app (POST /signup), no card.
export const TRIAL_URL = `${APP_URL}/yx/trial`;
export const legalUrl = (doc: 'privacy' | 'terms' | 'accessibility' | 'grievance' | 'open-source') => `${APP_URL}/yx/legal/${doc}`;

export type FeatureGroup = { title: string; items: string[]; art?: string };
export type Product = {
  slug: 'hr' | 'hire' | 'assess';
  name: string;
  descriptor: string;
  // One line under the name in the header Products menu.
  menuLine: string;
  // One sentence for the product cards on the home page.
  cardLine: string;
  headline: string;
  intro: string;
  unit: string;
  // The self-serve trial (POST /signup) starts YukthiX HR only; other products start with a call.
  trial: boolean;
  groups: FeatureGroup[];
  proofTitle: string;
  proof: { title: string; body: string }[];
  faq: { q: string; a: string }[];
  // Illustration from the Juice launch design (public/art).
  art: string;
  // A design screen with demo data from the Kaveri Foods sample company.
  screen: { src: string; alt: string; caption: string };
};

export const PRODUCTS: Product[] = [
  {
    slug: 'hr',
    art: '/art/pt.jpg',
    name: 'YukthiX HR',
    menuLine: 'People, leave, attendance and payroll',
    descriptor: 'People, leave, attendance and Indian payroll',
    cardLine: 'Employee records, leave, attendance and Indian payroll, from the offer letter to the final settlement.',
    headline: 'HR and payroll, from the offer letter to the final settlement',
    intro: 'PF, ESI, professional tax and TDS are worked out in every payroll run. Leave, attendance and pay policies are settings you change, with a starter template to begin from.',
    unit: 'employee',
    trial: true,
    groups: [
      { art: '/art/id-badge.jpg', title: 'People', items: ['Employee records with full history', 'Departments, locations and legal entities', 'Onboarding, confirmation, transfers and exits', 'Letters from your own Word templates, with a QR code to check them'] },
      { art: '/art/calendar.jpg', title: 'Leave and attendance', items: ['Leave types with your own rules', 'Check-in on phone or kiosk, with location and network rules', 'Biometric punches brought in as a batch', 'Shifts, rosters, weekly offs, regularisation and overtime'] },
      { art: '/art/pf.jpg', title: 'Payroll', items: ['CTC-based salary structures', 'PF, ESI, professional tax and TDS, with both tax regimes', 'Arrears, bonus and full and final settlement', 'PF ECR and ESI files, Form 16 Part B and a NEFT/RTGS bank file'] },
      { art: '/art/checklist.jpg', title: 'Also included', items: ['Expenses and advances', 'Performance reviews and goals', 'Learning and compliance training', 'Projects and timesheets', 'Contract labour', 'Employee help desk and surveys'] },
    ],
    proofTitle: 'Built for payroll day',
    proof: [
      { title: 'Checks before every payroll run', body: 'Missing bank details, unusual changes and unresolved attendance are flagged, and the run cannot be submitted until each flag is looked at.' },
      { title: 'Nobody approves their own pay', body: 'A payroll run that pays the person approving it needs someone else to approve it.' },
      { title: 'A payroll log that shows any later edit', body: 'Each payroll change is chained to the one before it, so an edit to the history shows up.' },
    ],
    screen: { src: '/screens/pay-variance.webp', alt: 'YukthiX HR payroll run for September in review: six employees whose net pay changed by more than 10% since August, each with the cause and an Acknowledge button.', caption: 'Before you approve a payroll run, every big change in net pay is listed with its cause, and someone has to acknowledge it.' },
    faq: [
      { q: 'Which states does professional tax cover?', a: 'YukthiX HR has professional tax slabs for 11 states today. Tell us where your people work and we will tell you whether your states are covered.' },
      { q: 'Do you make the PF and ESI challans?', a: 'YukthiX HR makes the PF ECR file and the ESI contribution file from the payroll run. You pay on the government portal and record the challan in YukthiX.' },
      { q: 'How does Form 16 work?', a: 'YukthiX HR makes Form 16 Part B at the end of the year and joins it to the Part A you download from TRACES.' },
      { q: 'Can we run payroll alongside our old software first?', a: 'Yes. At go-live you can upload your old payroll register and compare it with YukthiX person by person. Someone other than the uploader signs it off.' },
    ],
  },
  {
    slug: 'hire',
    art: '/art/hiring.jpg',
    name: 'YukthiX Hire',
    menuLine: 'Recruiting, and a staffing desk for agencies',
    descriptor: 'Recruiting for in-house teams and staffing firms',
    cardLine: 'Requisitions, pipelines, interviews and offers for in-house teams. Client requirements and submissions for staffing firms.',
    headline: 'Hire from the first requisition to the joining day',
    intro: 'For in-house teams: requisitions, pipelines, interviews and offers. For staffing firms: client requirements, submissions and a client portal for feedback.',
    unit: 'recruiter seat',
    trial: false,
    groups: [
      { art: '/art/hiring.jpg', title: 'Recruiting', items: ['Requisitions with approvals', 'Pipelines you set up per role', 'Careers page with your brand', 'Posting to LinkedIn and Indeed from your own accounts, and employee referrals'] },
      { art: '/art/onboarding.jpg', title: 'Interviews and offers', items: ['Interview scheduling with Google or Microsoft calendar sync', 'Scorecards that panellists see from each other only after submitting their own', 'Offers with approvals', 'An accepted offer appears in YukthiX HR ready to onboard'] },
      { art: '/art/conversation.jpg', title: 'Reaching candidates', items: ['Email, and SMS and WhatsApp through your own provider', 'Walk-in and campus drives', 'Talent pool and search', 'A status page candidates can check'] },
      { art: '/art/career.jpg', title: 'Staffing firms', items: ['Client requirements and submissions', 'Client portal for feedback', 'Agency page for submissions, by secure link'] },
    ],
    proofTitle: 'Built for recruiters and candidates',
    proof: [
      { title: 'Candidates can see their status', body: 'Every application has a status the candidate can check, and every rejection is a person’s decision.' },
      { title: 'From offer to employee record', body: 'When an offer is accepted, the person appears in YukthiX HR ready to onboard, with their details filled in.' },
      { title: 'Priced per recruiter seat', body: 'Open as many jobs as you need. Hiring managers and interviewers do not need a seat.' },
    ],
    screen: { src: '/screens/hire-pipeline.webp', alt: 'YukthiX Hire pipeline for a Senior QA Engineer role: candidate cards in columns by stage, each with test scores and the next step.', caption: 'One pipeline per role. Test results sit on each card, and the next step is always written down.' },
    faq: [
      { q: 'Who needs a recruiter seat?', a: 'People who run hiring day to day. Hiring managers and interviewers do not need a seat.' },
      { q: 'Do SMS and WhatsApp cost extra?', a: 'YukthiX does not charge for them. Messages go through your own SMS or WhatsApp provider, which bills you for them.' },
      { q: 'Can we try YukthiX Hire on our own?', a: 'The self-serve trial covers YukthiX HR today. Book a 30-minute call and we will set up YukthiX Hire with you.' },
    ],
  },
  {
    slug: 'assess',
    art: '/art/review-star.jpg',
    name: 'YukthiX Assess',
    menuLine: 'Tests and proctoring',
    descriptor: 'Tests, proctoring and review',
    cardLine: 'Tests from your own question bank, with the level of proctoring each role needs. A person reviews every flag.',
    headline: 'Tests that are fair to candidates and clear for reviewers',
    intro: 'Build tests from your own question bank, run them with the level of proctoring each role needs, and review results with the evidence beside them.',
    unit: 'test attempt',
    trial: false,
    groups: [
      { art: '/art/review-star.jpg', title: 'Building tests', items: ['Question bank with versions', 'AI drafts that a person reviews before use', 'Coding questions in JavaScript, TypeScript, Python, Java, C#, C++, Go and Ruby, run in a sandbox', 'Sections, a timer, breaks and extra time'] },
      { art: '/art/id-check.jpg', title: 'Running tests', items: ['Scheduled test windows', 'Webcam and screen pictures, reviewed live or afterwards', 'A photo and liveness check before the test; your staff confirm identity', 'Walk-in and campus drives'] },
      { art: '/art/id-verified.jpg', title: 'Results', items: ['Flags go to a person and never change a score', 'Two different reviewers before an attempt is cancelled', 'You choose what candidates see of their results', 'Results sent to YukthiX Hire'] },
    ],
    proofTitle: 'Built for fair decisions',
    proof: [
      { title: 'A person decides every flag', body: 'Proctoring raises a flag with the evidence. A person reviews it, and the candidate can appeal to someone who gave no verdict on it.' },
      { title: 'Candidates are told first', body: 'Before a test, candidates see what is recorded and which AI provider and country check it. Nothing goes to AI without their agreement.' },
      { title: 'Live invigilation by your own staff', body: 'Your staff watch live sessions from an invigilator console.' },
    ],
    screen: { src: '/screens/assess-incident.webp', alt: 'YukthiX Assess integrity review for one test attempt: camera and screen pictures, a timeline of flags with times, and a decision form a reviewer must fill in with a reason.', caption: 'A flagged attempt, with the camera and screen pictures and the timeline beside it. A reviewer records the decision and the reason.' },
    faq: [
      { q: 'Can a test fail a candidate on its own?', a: 'No. Flags go to a person and never change a score. A test can lock after repeated warnings, and then your staff decide what happens.' },
      { q: 'Is the webcam a video recording?', a: 'No. YukthiX Assess takes still pictures from the webcam and the screen during the test.' },
      { q: 'How is a test attempt counted?', a: 'Each candidate taking a test once is one test attempt, at ₹96.' },
    ],
  },
];

export const VALUES = [
  { title: 'Everything included', body: 'No levels and no hidden fees. Every feature of a product is in its one price, and the price list is public.' },
  { title: 'Your rules, not ours', body: 'Leave, attendance and pay policies are settings your company controls.' },
  { title: 'Fair by design', body: 'Software never fails a candidate on its own. A person reviews the evidence, and the candidate can appeal.' },
  { title: 'Checked before payday', body: 'Every payroll run is checked before you approve it.' },
  { title: 'Leave when you like', body: 'A System Admin can export your company’s records at any time. No exit fee.' },
  { title: 'Plain words', body: 'Every payslip line shows how it was worked out.' },
];

export const PAID_EXTRAS = [
  'AI use beyond fair use, or bring your own AI key',
  'Custom connections and customisation work',
  'Priority Support',
];

// Privacy points for the home and security pages. Each matches built code (truth audit, 8 Dec 2026).
export const PRIVACY = [
  { icon: 'database', title: 'Every company’s data kept apart', body: 'The database itself checks which company each record belongs to, on every read and write.' },
  { icon: 'support', title: 'Support only when you say so', body: 'Our support staff can view your workspace read-only, for a time window your admin approves (72 hours at most), and your admin can end it at any time.' },
  { icon: 'consent', title: 'Consent you can prove', body: 'Each consent is saved with the version of the wording agreed to. For test candidates, the exact text is saved too.' },
  { icon: 'retention', title: 'Kept only as long as you decide', body: 'Your company sets how long candidate and test data is kept. It is removed on schedule, except records under legal hold.' },
  { icon: 'ai', title: 'AI only with agreement', body: 'Candidates are told which AI provider and country before a test. No webcam or screen pictures go to AI without their consent.' },
  { icon: 'log', title: 'Every look at evidence is logged', body: 'Each time someone opens a candidate’s pictures or proctoring log for review, it is recorded with who and when.' },
] as const;
