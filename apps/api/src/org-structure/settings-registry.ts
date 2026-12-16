import { MODULES, MODULE_IDS, MODULES_OFF_KEY, MODULES_ORDER_KEY, SWITCHABLE_IDS, ownerKey } from './modules';
import { TERM_SETTINGS } from './terms';

// P01 §4.6 scoped settings. Every key is registered here with its allowed scopes, whether it is dated, its
// values and its product default (a starter value, spec D17). Modules add their keys as they are built.

/** Most specific first (YX-ORG-18). */
export const SCOPE_ORDER = ['employee', 'designation', 'grade', 'employment_type', 'department', 'location', 'pay_group', 'legal_entity', 'tenant'] as const;
export type ScopeType = (typeof SCOPE_ORDER)[number];

export interface SettingDef {
  label: string;
  scopes: readonly ScopeType[];
  /** Dated settings carry valid_from and resolve as of the date processed, never "today" (YX-ORG-18). */
  dated: boolean;
  values: readonly string[];
  default: string;
  /**
   * A second key needed to change it, on top of org.settings.manage: settings that loosen an access or fraud
   * guard belong to whoever manages access (P02 §4.2; YX-SEC-02 least privilege).
   */
  guard?: 'access.role.manage';
  /** The value is a comma list of any of `values` (none: empty), e.g. which fields are required. */
  multi?: true;
  /** The value is short text HR writes (one thing a line), up to this many characters; `values` is empty. */
  text?: { maxLength: number };
  /** The values come from a platform list (besides `values`), read when the settings are listed and checked on save. */
  oneOf?: 'policy_industries' | 'company_users';
  /** Labels of the values, when the list is not fixed in code. */
  labels?: Record<string, string>;
  /** Careers answer 442: only YukthiX staff change it (console › Company settings), and only when the plan includes this feature. */
  platform?: { feature: string };
}

/** Half-hour times for the visitor hours settings (05:00 to 23:30). */
const HOURS = Array.from({ length: 38 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
// Answer 791: visitor hours over the whole day; "until" may be midnight (kept as 24:00, shown 00:00).
const DAY_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

/**
 * Answer 1485: the settings on the leave pages (Settings 3.6 Leave types, 3.8 Holiday calendars, 3.9 Leave year) may also
 * be changed by HR's leave admins (leave.settings.manage); attendance and roster limits stay with org.settings.manage.
 */
export const LEAVE_PAGE_KEYS: ReadonlySet<string> = new Set([
  'leave.notice_days.default', 'leave.on_behalf.approval', 'leave.send_back', 'leave.encashment.window', 'leave.year_end.encash_excess',
  'leave.liability.divisor', 'leave.probation.leave', 'leave.comp_off.claim_within_days', 'leave.comp_off.expiry_days', 'leave.comp_off.auto_from_roster', 'leave.overview.no_leave_days', 'leave.calendar_feed', 'leave.block_leave.days', 'leave.block_leave.next_year_days',
  'leave.optional_holiday.prorate_on_move', 'leave.year_start_month', 'leave.block_dates.mode', 'leave.team_compare',
  'leave.bradford', 'leave.bradford.warn_at', 'leave.bradford.period_days', 'leave.earned_law', 'leave.backdated_days', 'leave.joiner_cutoff_day', 'leave.absent_to_leave', 'leave.deduct_order', 'leave.approve_from_email',
]);

/** The module key that may change a setting besides HR's settings key (answer 1485; S-8, answer 1323), or null. */
export function moduleSettingKey(key: string): string | null {
  if (LEAVE_PAGE_KEYS.has(key)) return 'leave.settings.manage';
  if (key.startsWith('expense.')) return 'expense.policy.manage';
  if (key.startsWith('perf.')) return 'perf.setup.manage';
  // B8/E5 (answer 2406): the flexible benefit settings on Settings 4.11.
  if (key.startsWith('benefits.')) return 'benefits.settings.manage';
  // Assessments AS-2 (Settings 6.5): test owners and System admins with the assessments settings key.
  if (key.startsWith('asmt.')) return 'assessments.settings.manage';
  return null;
}

/** Answer 1325: on (the default), a change to a payroll setting waits for a second person with HR's settings key. */
export const SECOND_PERSON_KEY = 'payroll.settings.second_person';
/** Answer 1523: a waiting payroll setting change lapses after this many days (the nightly sweep). */
export const LAPSE_DAYS_KEY = 'payroll.settings.lapse_days';
/**
 * Answer 1325: the settings on the Payroll & Statutory pages built in Settings S-3 (4.3 Payroll policies, 4.4 Payslip
 * layout, 4.5 Tax), whose changes wait for a second person while SECOND_PERSON_KEY is on. Payroll rules (Company rules
 * registry page) joins when its settings move to 4.6 in S-7.
 */
export const PAYROLL_APPROVAL_KEYS: ReadonlySet<string> = new Set([
  'payroll.variance_threshold_pct', 'payroll.protected_net_percent', 'payroll.net_rounding', 'payroll.leave_encashment_basis', 'payroll.notice_shortfall',
  'payroll.standard_daily_hours', 'payroll.one_time_review_above', 'payroll.mid_period.join', 'payroll.mid_period.exit', 'payroll.mid_period.revision',
  'payroll.mid_period.cutoff_day', 'payroll.payslip_email', 'payroll.document_retention_years', 'tax.regime_cutoff', 'tax.proof_window_opens',
  'tax.proof_cutoff', SECOND_PERSON_KEY, LAPSE_DAYS_KEY,
  // Settings S-7 (answer 1521): Payroll rules' bonus, loan and reports-access settings, now on 4.6, wait for a second person too.
  'payroll.bonus.eligibility_rate_on', 'payroll.bonus.eligibility_wage', 'payroll.bonus.calculation_ceiling', 'payroll.bonus.min_rate', 'payroll.bonus.max_rate',
  'payroll.bonus.min_working_days', 'payroll.bonus.min_amount', 'payroll.bonus.allocable_percent', 'payroll.bonus.carry_years', 'payroll.bonus.year_start_month',
  'payroll.bonus.due_months', 'payroll.loan.max_gross_months', 'payroll.loan.after_probation', 'payroll.loan.interest_rate.advance', 'payroll.loan.interest_rate.loan',
  'payroll.reports_access.days',
  'payroll.wage_deadline_day', 'payroll.bonus.rate_lock',
]);

export const SETTINGS: Readonly<Record<string, SettingDef>> = {
  // T2-G 84a (answer 2743): the company's own words for department, grade and the rest (Settings 1.1 › Language and region).
  ...TERM_SETTINGS,
  // T2-G 41 (answer 2746): modules switched off (People, Payroll and Compliance cannot be) and the rail's order (empty:
  // the designed order). Changed on Settings › Modules (org.settings.manage); the module list is in modules.ts.
  [MODULES_OFF_KEY]: { label: 'Modules switched off', scopes: ['tenant'], dated: false, values: SWITCHABLE_IDS, default: '', multi: true, labels: Object.fromEntries(MODULES.map((m) => [m.id, m.label])) },
  // T2-G 44 (answer 2745): a named owner per module (Settings › Modules): shown on Home and the set-up hub, and who answers
  // helpdesk questions in that module's categories. Not a permission.
  ...Object.fromEntries(MODULES.map((m): [string, SettingDef] => [ownerKey(m.id), { label: `${m.label}: owner`, scopes: ['tenant'], dated: false, values: ['none'], default: 'none', labels: { none: 'Nobody named' }, oneOf: 'company_users' }])),
  [MODULES_ORDER_KEY]: { label: 'Order of the modules', scopes: ['tenant'], dated: false, values: MODULE_IDS, default: '', multi: true, labels: Object.fromEntries(MODULES.map((m) => [m.id, m.label])) },
  // Batch B item 3 (answer 2368): how long the recycle bin keeps deleted items; shortening applies from the next nightly run.
  'recycle_bin.keep_days': { label: 'Keep deleted items in the recycle bin for (days)', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '180', '365'], default: '180' },
  // Answer 1325: payroll setting changes wait for a second person (turning it off loosens a control: the access key too).
  // Answer 1523: days a waiting payroll setting change may wait before it lapses.
  [LAPSE_DAYS_KEY]: { label: 'A payroll setting change nobody decides lapses after (days)', scopes: ['tenant'], dated: false, values: ['7', '14', '21', '30'], default: '14' },
  [SECOND_PERSON_KEY]: { label: 'Payroll setting changes need a second person', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on', guard: 'access.role.manage' },
  // Assessments AS-1 (answers 2009, 2010): question languages besides English (each translation reviewed by a person),
  // collections whose questions need a second approver, how similar a question must be to count as a possible duplicate,
  // and how many answers item statistics need before they stop being provisional. The Settings 6.5 page comes with AS-2.
  'asmt.languages': { label: 'Questions: languages besides English', scopes: ['tenant'], dated: false, values: ['hi', 'ta', 'te'], default: '', multi: true, labels: { hi: 'Hindi', ta: 'Tamil', te: 'Telugu' } },
  'asmt.bank.second_approver_collections': { label: 'Questions: collections that need a second approver (comma list)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 500 }, default: '' },
  'asmt.bank.duplicate_percent': { label: 'Questions: flag a possible duplicate at this similarity (%)', scopes: ['tenant'], dated: false, values: ['80', '85', '90', '95'], default: '90' },
  // Answer 2017: which YukthiX starter packs the company uses (the packs themselves are content YukthiX writes).
  'asmt.packs': { label: 'Questions: YukthiX starter packs', scopes: ['tenant'], dated: false, values: ['aptitude', 'english', 'core_it'], default: 'aptitude,english,core_it', multi: true, labels: { aptitude: 'Aptitude', english: 'English', core_it: 'Core IT skills' } },
  // Answer 2001: assessments in Hire (the menu group), on by default; answer 2129: the daily note to bank writers when
  // questions wait for their review, on by default.
  'assessments.enabled': { label: 'Assessments in Hire', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on', labels: { on: 'Shown', off: 'Hidden' } },
  'asmt.bank.review_reminders': { label: 'Questions: tell bank writers once a day when questions wait for review', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // Assessments AS-4a (PRC-26, Settings 6.5 defaults): how long a candidate keeps answering offline (answers kept on the
  // device), and the most time given back automatically for a lost connection in one attempt.
  'asmt.offline_minutes': { label: 'Tests: keep answering offline for up to (minutes)', scopes: ['tenant'], dated: false, values: ['0', '2', '5', '10', '15', '20', '30'], default: '5' },
  // Proctoring part 6 (PRC-14, Q2): candidates one of the company's proctors watches in an online slot.
  'asmt.proctor_ratio': { label: 'Tests: candidates per proctor in an online slot', scopes: ['tenant'], dated: false, values: ['5', '8', '10', '12', '15', '20', '25', '30'], default: '12' },
  'asmt.time_credit_cap': { label: 'Tests: automatic time credit cap (minutes per attempt)', scopes: ['tenant'], dated: false, values: ['0', '5', '10', '15', '20', '30'], default: '10' },
  // AS-3 (answer 2013, PRC-32): a candidate may use an earlier result on the same test within this many months (0: never).
  'asmt.result_reuse_months': { label: 'Tests: an earlier result may be used again for (months; 0 = never)', scopes: ['tenant'], dated: false, values: ['0', '3', '6', '12'], default: '6', labels: { '0': 'Never', '3': '3 months', '6': '6 months', '12': '12 months' } },
  // Proctoring part 4 (PRC-21, PRC-08): how often a candidate may change a booked slot, and until how long before it.
  'asmt.slot_changes': { label: 'Tests: a candidate may change their slot (times)', scopes: ['tenant'], dated: false, values: ['0', '1', '2', '3'], default: '2' },
  'asmt.slot_change_hours': { label: 'Tests: slot changes close before the slot (hours)', scopes: ['tenant'], dated: false, values: ['0', '12', '24', '48', '72'], default: '24' },
  // Answers 2121, 2151: AI drafts questions and tests (always drafts a person reviews); a company may switch it off.
  // Answer 3219: a test added to a drive is listed on the public walk-in page only when the company says so.
  'asmt.walkin_auto_list': { label: 'List new drive tests on the walk-in page automatically', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off' },
  'asmt.ai_generation': { label: 'Tests: AI drafts questions and tests from a job description', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // AS-6 (PRC-19, answer 2019): marking and fairness.
  'asmt.blind_marking': { label: 'Tests: markers do not see who wrote the answer', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'asmt.second_marker': { label: 'Tests: a second marker marks each written answer blind', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // AS-6 part 2 (answer 2272): questions a candidate may ask the approved assistant in one AI-allowed attempt.
  'asmt.assistant_turns': { label: 'Tests: questions a candidate may ask the assistant in an AI-allowed test', scopes: ['tenant'], dated: false, values: ['10', '20', '40', '60'], default: '20' },
  'asmt.moderation_gap': { label: 'Tests: two marks further apart than this share of the marks go to a moderator (%)', scopes: ['tenant'], dated: false, values: ['10', '20', '25', '33', '50'], default: '25', labels: { '10': '10 %', '20': '20 %', '25': '25 %', '33': '33 %', '50': '50 %' } },
  'asmt.fairness_min_group': { label: 'Tests: fairness checks show a group only from this many answers', scopes: ['tenant'], dated: false, values: ['5', '10', '20', '30', '50', '100'], default: '30' },
  'asmt.item_stats.provisional_answers': { label: 'Item statistics are provisional under this many answers', scopes: ['tenant'], dated: false, values: ['50', '100', '200', '500'], default: '200' },
  // Assessments AS-2 (answers 2007, 2008; Settings 6.5): a new test's proctoring mode (Open, AI-only or Record & review
  // over the test's switches; live proctoring waits for certification), how long recordings, clips and face data are kept
  // (30 to 365 days; evidence of a held result is kept until it is released), and above how many expected candidates a
  // test needs a second person to approve it before publishing.
  'asmt.proctor_mode': { label: 'Tests: default proctoring mode', scopes: ['tenant'], dated: false, values: ['open', 'ai', 'record'], default: 'ai', labels: { open: 'Open', ai: 'AI-only', record: 'Record & review' } },
  'asmt.retention': { label: 'Keep recordings, clips and face data for (days)', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '180', '365'], default: '30' },
  'asmt.high_stakes': { label: 'A test for more people than this needs an approver (expected candidates)', scopes: ['tenant'], dated: false, values: ['50', '100', '200', '500', '1000', '2000'], default: '500' },
  // AS-5 (answer 2012): a candidate may appeal an integrity verdict for this many days after it is given.
  // W-022b: who may excuse one candidate from proctoring in the live console (people who manage tests always may).
  // Answer 3221: the phone check-in's ID check for tests that do not choose their own: none, checked by a person, or
  // required (approved) before the test starts.
  'asmt.id_check': { label: 'Tests: ID check by phone', scopes: ['tenant'], dated: false, values: ['off', 'person', 'required'], default: 'off', labels: { off: 'No ID check', person: 'Checked by a person', required: 'Required before start' } },
  'asmt.bypass_who': { label: 'Who may excuse a candidate from proctoring', scopes: ['tenant'], dated: false, values: ['managers', 'proctors'], default: 'managers', labels: { managers: 'People who manage tests', proctors: 'Proctors too' } },
  'asmt.appeal_days': { label: 'Candidates may appeal an integrity decision for (days)', scopes: ['tenant'], dated: false, values: Array.from({ length: 30 }, (_, i) => String(i + 1)), default: '7' },
  // HLP-04 (founder 3 Nov 2026): how often a published help article is checked again (YX-GRO-07). Desk set-up › Settings.
  // Help H-1 (answer 942): the Help drawer's "This page" tab (help articles tagged with the page).
  'help.page_help': { label: 'Help: show page help in the Help drawer', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on', labels: { on: 'Shown', off: 'Hidden' } },
  // Helpdesk ITSM-1, answer 1936: when IT changes may run (weekdays from-to overnight, and weekends) and the freeze days
  // (the first and last days of the month and these dates). An emergency change may go into a freeze only with a reason.
  'itsm.window.weekday_from': { label: 'IT changes: weekday window starts at', scopes: ['tenant'], dated: false, values: DAY_HOURS, default: '20:00' },
  'itsm.window.weekday_to': { label: 'IT changes: weekday window ends at (next morning)', scopes: ['tenant'], dated: false, values: DAY_HOURS, default: '06:00' },
  'itsm.window.weekends': { label: 'IT changes: allowed all weekend', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'itsm.freeze.first_days': { label: 'IT changes: freeze in the first days of the month', scopes: ['tenant'], dated: false, values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], default: '7' },
  'itsm.freeze.last_days': { label: 'IT changes: freeze in the last days of the month', scopes: ['tenant'], dated: false, values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], default: '3' },
  'itsm.freeze.dates': { label: 'IT changes: also freeze on these dates of the month (comma list)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 60 }, default: '7,15,20' },
  // Answer 3310 (2): making a knowledge space public waits for a second space manager (off: it goes public at once, as before).
  'desk.kb.public_second_approver': { label: 'Help: a second approver before a space goes public', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off', labels: { on: 'Needed', off: 'Not needed' } },
  // Answer 3310 (7): the editor offers an AI-drafted summary that the author checks and saves (off: no AI button).
  'desk.kb.ai_summary': { label: 'Help: offer an AI-drafted article summary (the author checks it)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off', labels: { on: 'Offered', off: 'Not offered' } },
  // Answer 3310 (1): share one published article or policy outside with an expiring link and a password or email code.
  'desk.kb.outside_share': { label: 'Help: share an article or policy outside the company by link', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off', labels: { on: 'Allowed', off: 'Not allowed' } },
  'desk.kb.outside_share_max_days': { label: 'Help: longest an outside link may work (days)', scopes: ['tenant'], dated: false, values: ['1', '7', '30'], default: '30' },
  'desk.kb.review_months': { label: 'Check help articles again every (months)', scopes: ['tenant'], dated: false, values: ['3', '6', '12', '24'], default: '12' },
  // HLP-10 / HLP-11 company policies (docs/yukthix/helpdesk-design-map.md 4d): when acknowledgements fall due, reminders,
  // re-acknowledging a new version, typing one's name, and the second person who publishes (loosening that is access).
  'policy.ack.due_days': { label: 'Policies: days to acknowledge a policy', scopes: ['tenant'], dated: false, values: ['7', '14', '15', '30', '45', '60'], default: '14' },
  'policy.reminder.every_days': { label: 'Policies: remind people who have not acknowledged every (days)', scopes: ['tenant'], dated: false, values: ['off', '1', '2', '3', '7'], default: '3' },
  'policy.reminder.manager_after_days': { label: 'Policies: tell the manager when someone is this many days overdue', scopes: ['tenant'], dated: false, values: ['off', '3', '7', '14', '30'], default: '7' },
  // Help H-4, answer 943: What's new in the Help drawer (YukthiX writes the entries).
  // Help H-5, answer 944: first-run tours (each person can also stop them for themselves).
  'help.tours.show': { label: 'Help: first-run tours', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'help.whats_new.show': { label: "Help: show What's new", scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // Answer 974: Not found references (who asked for which address) are deleted after this period, like the platform logs.
  'help.not_found.keep_days': { label: 'Keep Not found references for (days)', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '180', '365'], default: '90', guard: 'access.role.manage' },
  'policy.reack.default': { label: 'Policies: a new version asks everyone to acknowledge again', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'policy.ack.typed_name': { label: 'Policies: people type their name to acknowledge', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // HLP-14: draft policies with the company's own AI (founder decision 1); off offers the YukthiX starters instead.
  // Settings S-6, 2.4 (answer 1330): approval steps a company set itself remind and escalate after these hours.
  'approval.remind_hours': { label: 'Approvals: remind the approver after (hours)', scopes: ['tenant'], dated: false, values: ['4', '8', '12', '24', '48'], default: '24' },
  'approval.escalate_hours': { label: 'Approvals: escalate to the approver\u2019s manager after (hours)', scopes: ['tenant'], dated: false, values: ['24', '48', '72', '96', '120'], default: '48' },
  // Workflow runner part 5 (PLT-62): admins may ask the company's AI to draft a workflow (a person still publishes it).
  'workflow.ai_build': { label: 'Workflows: draft workflows with the company\u2019s AI', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // Answer 3332: custom buttons on record pages start a chosen manual workflow; off until a System Admin switches it on.
  'workflow.custom_buttons': { label: 'Workflows: show custom buttons on record pages', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 3332 (2): public web forms (a link or a website embed) that send entries for HR to review; off until switched on.
  'custom.webforms.enabled': { label: 'Web forms: public links and website embeds that send entries for HR to review', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 3318 (1): letters waiting for acceptance get an accept-by date and reminders (off by default; offers keep hiring.offer.expiry_days).
  'letters.accept.reminders': { label: 'Letters: an accept-by date and reminders for letters waiting for acceptance', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'letters.accept.within_days': { label: 'Letters: accept by (days after the letter is issued)', scopes: ['tenant'], dated: false, values: ['3', '5', '7', '10', '14', '21', '30'], default: '14' },
  // Answer 3318 (2): the one-time code for accepting a letter by text message to the verified mobile (same OTP limits).
  'letters.accept.code_channel': { label: 'Letters: send the one-time code for accepting a letter by', scopes: ['tenant'], dated: false, values: ['email', 'sms'], default: 'email', labels: { email: 'Email', sms: 'Text message to the verified mobile (email when there is none)' } },
  // Answer 3325: recall a letter before it is accepted, extend its accept-by date, keep a paper-signed copy (each audited).
  'letters.recall.enabled': { label: 'Letters: HR may recall an issued letter before it is accepted', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'letters.extend.enabled': { label: 'Letters: HR may extend the accept-by date of a letter waiting for acceptance', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'letters.paper_copy.enabled': { label: 'Letters: HR may keep a scanned paper-signed copy of an issued letter', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 3327: up to 2 extra signers set per template, after the person accepts (each with an email link and code).
  'letters.cosigners.enabled': { label: 'Letters: templates may name up to 2 extra signers after the person accepts', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'letters.accept.remind_every_days': { label: 'Letters: remind the person every (days) until they accept', scopes: ['tenant'], dated: false, values: ['1', '2', '3', '5', '7'], default: '3' },
  // Copilot part 1 (answers 3091, 3094, 3096, 3104): off until a System Admin switches it on; the turns per person;
  // how long conversations stay; and "India only" (no copilot until an India-hosted provider is on YukthiX's list).
  'copilot.enabled': { label: 'Ask YukthiX: answers about a person’s own leave, attendance, requests and policies, and prepares actions', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off', guard: 'access.role.manage' },
  'copilot.turns_per_hour': { label: 'Ask YukthiX: questions per person per hour', scopes: ['tenant'], dated: false, values: ['10', '20', '30', '45', '60'], default: '30' },
  'copilot.turns_per_day': { label: 'Ask YukthiX: questions per person per day', scopes: ['tenant'], dated: false, values: ['50', '100', '150', '200', '300'], default: '150' },
  'copilot.keep_days': { label: 'Ask YukthiX: keep conversations for (days after the last message)', scopes: ['tenant'], dated: false, values: ['7', '14', '30', '60', '90'], default: '30' },
  // Answer 3300 (12): the company's own instructions (tone and house rules, never above the fixed rules) and who may use it.
  'copilot.instructions': { label: 'Ask YukthiX: company instructions (tone and house rules)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 1000 }, default: '', guard: 'access.role.manage' },
  'copilot.allowed_roles': { label: 'Ask YukthiX: who may use it (everyone, managers, or chosen roles)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 2000 }, default: 'everyone', guard: 'access.role.manage' },
  'copilot.india_only': { label: 'Ask YukthiX: only AI providers that process in India', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off', guard: 'access.role.manage' },
  // Report builder part 1 (answer 3074): metrics show no number for a group of fewer people than this; never below 5.
  'analytics.min_group': { label: 'Reports: hide groups smaller than (people)', scopes: ['tenant'], dated: false, values: ['5', '6', '7', '8', '9', '10'], default: '5' },
  // Answer 3315 (1), (3): the months that make an exit early turnover, and the age and length-of-service bands of splits.
  'analytics.early_turnover_months': { label: 'Reports: early turnover means leaving within the first (months)', scopes: ['tenant'], dated: false, values: ['3', '6', '9', '12'], default: '6' },
  'analytics.age_bands': { label: 'Reports: age bands start at (years)', scopes: ['tenant'], dated: false, values: ['25,35,45,55', '20,30,40,50,60', '30,40,50', '25,30,35,40,45,50,55,60'], default: '25,35,45,55', labels: { '25,35,45,55': 'Under 25, 25–34, 35–44, 45–54, 55 and over', '20,30,40,50,60': 'Under 20, 20–29, 30–39, 40–49, 50–59, 60 and over', '30,40,50': 'Under 30, 30–39, 40–49, 50 and over', '25,30,35,40,45,50,55,60': 'Five-year bands from 25 to 60' } },
  'analytics.service_bands': { label: 'Reports: length-of-service bands start at (years)', scopes: ['tenant'], dated: false, values: ['1,3,5,10', '1,2,5,10', '0.5,1,2,5', '1,5,10,20'], default: '1,3,5,10', labels: { '1,3,5,10': 'Under 1 year, 1–3, 3–5, 5–10, 10 years and over', '1,2,5,10': 'Under 1 year, 1–2, 2–5, 5–10, 10 years and over', '0.5,1,2,5': 'Under 6 months, 6 months–1 year, 1–2, 2–5, 5 years and over', '1,5,10,20': 'Under 1 year, 1–5, 5–10, 10–20, 20 years and over' } },
  'analytics.alerts': { label: 'Reports: metric alerts (HR sets a level; each subscriber is checked with their own access)', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'hiring.idle_job_days': { label: 'Reports: an open job is idle after this many days with no candidate activity', scopes: ['tenant'], dated: false, values: ['7', '14', '21', '30'], default: '14' },
  'policy.ai_writer': { label: 'Policies: write policy drafts with the company’s AI', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // HLP-14 (answer 106): unapproved policy drafts are discarded by the daily clean-up after this many days untouched.
  'policy.ai_draft.discard_days': { label: 'Policies: discard unapproved AI drafts after (days untouched)', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '180', '365'], default: '90' },
  // HLP-14 answer 132: the company's industry (the policy_industries list; none until HR chooses). Write policies with AI
  // starts from it; a draft can still choose another.
  'company.industry': { label: 'Industry of the company', scopes: ['tenant'], dated: false, values: ['none'], default: 'none', oneOf: 'policy_industries', labels: { none: 'Not chosen' } },
  'policy.publish.second_person': { label: 'Policies: a second person publishes each version', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on', guard: 'access.role.manage' },
  // HLP-06 speak-up (docs/yukthix/helpdesk-design-map.md 4e): who may report without a name, the days to acknowledge,
  // and the topics people choose from. Legal clocks (POSH, GRC) come from the rule sets IN.POSH and IN.GRC, not from here.
  // Batch G2 item 100 (M09 Q2): the feed's blocked words (one a line, matched as whole words) and how many reports hide a post.
  'engage.blocked_words': { label: 'Engage: blocked words that hold a post or comment for a moderator (one a line)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 2000 }, default: 'idiot\nstupid\nbastard\nchutiya\nsaala\nkamina' },
  // Batch G2 item 73 (M09 Q4, answer 2603): the company values a kudos names, and its badges (badges only, no points).
  'engage.values': { label: 'Engage: company values people thank each other for (one a line)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Customer first\nOwn it\nWin together\nDo the right thing' },
  'engage.badges': { label: 'Engage: badges a kudos may carry (one a line)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Above and beyond\nTeam player\nProblem solver\nGreat mentor' },
  // Batch G2 item 74 (answer 2604): survey results show only for groups of this many responses or more.
  'engage.survey.min_group': { label: 'Engage: smallest group whose survey results are shown', scopes: ['tenant'], dated: false, values: ['3', '4', '5', '6', '7', '8', '9', '10'], default: '5' },
  // Batch G2 item 76 (M09 Q5, answer 2605): which celebrations the feed shows (each person can still opt out).
  'engage.celebrate.birthdays': { label: 'Engage: show birthdays on the feed (without the year)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'engage.celebrate.anniversaries': { label: 'Engage: show work anniversaries on the feed', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'engage.celebrate.new_joiners': { label: 'Engage: welcome new joiners on the feed (their first week)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // Learning (M07): the default attendance share for new classroom and virtual courses, the manager's later check
  // (LRN-12), and who hears about an overdue mandatory course when (answer 2609).
  'learning.attendance_share': { label: 'Learning: share of the session slots someone must attend to complete it, for new courses (%)', scopes: ['tenant'], dated: false, values: ['50', '60', '75', '80', '90', '100'], default: '75' },
  // Answer 2781: limits on a SCORM zip L&D uploads (the platform caps the zip at 200 MB).
  'learning.scorm.max_zip_mb': { label: 'Learning: largest SCORM zip L&D may upload (MB)', scopes: ['tenant'], dated: false, values: ['25', '50', '100', '200'], default: '100' },
  'learning.scorm.max_unzipped_mb': { label: 'Learning: largest size a SCORM package may unzip to (MB)', scopes: ['tenant'], dated: false, values: ['100', '250', '500', '1000'], default: '250' },
  'learning.scorm.max_files': { label: 'Learning: most files in one SCORM package', scopes: ['tenant'], dated: false, values: ['500', '1000', '2000', '5000'], default: '2000' },
  'learning.scorm.max_ratio': { label: 'Learning: most a SCORM package may grow when unzipped (times its zip size)', scopes: ['tenant'], dated: false, values: ['20', '50', '100', '200'], default: '100' },
  'learning.managers_assign': { label: 'Learning: managers may assign a published course to their own team, with a due date', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'learning.not_started_days': { label: 'Learning: remind people who have not started an assigned course this many days after it was assigned', scopes: ['tenant'], dated: false, values: ['off', '3', '7', '14'], default: 'off' },
  'learning.certificate_logo': { label: 'Learning: the company logo on course certificates', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'learning.course_rating': { label: 'Learning: people rate a course once after finishing it', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'learning.manager_rating': { label: 'Learning: managers rate how each person uses a course they finished', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'learning.manager_rating_days': { label: 'Learning: days after a course is finished that the manager is asked to rate it', scopes: ['tenant'], dated: false, values: ['14', '30', '60', '90'], default: '30' },
  'learning.check_after_days': { label: 'Learning: days after a session that managers are asked if the skill is applied', scopes: ['tenant'], dated: false, values: ['30', '45', '60', '90'], default: '60' },
  'learning.overdue.manager_days': { label: 'Learning: days past the due date before the manager is told', scopes: ['tenant'], dated: false, values: ['1', '3', '7', '14'], default: '7' },
  'company_docs.expiry_reminder_days': { label: 'Company documents: days before expiry that the uploader and document managers are told', scopes: ['tenant'], dated: false, values: ['7', '14', '30', '60', '90'], default: '30' },
  'learning.overdue.hr_days': { label: 'Learning: days past the due date before training reports (HR) are told', scopes: ['tenant'], dated: false, values: ['7', '14', '21', '30'], default: '14' },
  'engage.ideas_anonymous': { label: 'Engage: people may share an idea anonymously (no name is kept)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off' },
  'engage.questions_anonymous': { label: 'Engage: people may ask leadership a question anonymously (no name is kept)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off' },
  'engage.interest_groups': { label: 'Engage: people may ask for interest groups (HR approves each one)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off' },
  'engage.hide_after_reports': { label: 'Engage: reports that hide a post or comment until a moderator reviews it', scopes: ['tenant'], dated: false, values: ['2', '3', '5', '10'], default: '3' },
  'speakup.anonymous': { label: 'Speak-up: who may report without a name', scopes: ['tenant'], dated: false, values: ['all', 'ethics_only', 'off'], default: 'all' },
  'speakup.ack_days': { label: 'Speak-up: days for the case team to acknowledge a report', scopes: ['tenant'], dated: false, values: ['1', '2', '3', '5', '7'], default: '2' },
  'speakup.categories.grievance': { label: 'Speak-up: topics of a grievance (one a line)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Pay and benefits\nWorking conditions\nA manager\nTransport\nSafety\nOther' },
  // HLP-12 accident cases (map 4g): the injury types people choose from, and how often the safety team is reminded while a
  // contractor has not filed a contract worker's ESIC report. Legal deadlines come from IN.ESI.ACCIDENT and IN.EC.CLAIM.
  'accident.injury_types': { label: 'Accidents: injury types people choose from (one a line)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Crush\nCut\nBurn\nFall\nSprain or strain\nOther' },
  // Founder answer 43: injury leave recorded on a case becomes a leave request of this type (its code in Time › Leave types).
  'accident.injury_leave_type': { label: 'Accidents: the leave type code for injury leave', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 30 }, default: 'INJURY' },
  'accident.contractor_reminder_days': { label: 'Accidents: remind the safety team while a contractor has not filed, every (days)', scopes: ['tenant'], dated: false, values: ['off', '1', '2', '3', '7'], default: '1' },
  // HLP-13 collective disputes (map 4h): whether an outside lawyer on the industrial relations team may be the second
  // person who approves a settlement. Legal clocks come from IN.IR.DISPUTE.
  'dispute.lawyer_may_approve': { label: 'Disputes: an outside lawyer on the IR team may approve a settlement', scopes: ['tenant'], dated: false, values: ['no', 'yes'], default: 'no' },
  // HLP-07/08/09 (map 4f): days a respondent has to reply to a grievance or ethics notice. POSH days come from the rule
  // set IN.POSH.INQUIRY, never from here.
  'cases.reply_days': { label: 'Cases: days a respondent has to reply to a grievance or ethics notice', scopes: ['tenant'], dated: false, values: ['5', '7', '10', '15'], default: '7' },
  // HLP-08 disciplinary (answer 34): days to reply to a show-cause notice, per legal entity from its certified standing
  // orders; 'rule_set' takes the model standing orders figure from IN.SO.MODEL (verify with counsel), never a number in code.
  'cases.disciplinary.reply_days': { label: 'Cases: days to reply to a show-cause notice (from the standing orders)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['rule_set', '3', '5', '7', '10', '14', '15'], default: 'rule_set' },
  'speakup.categories.ethics': { label: 'Speak-up: topics of a fraud or ethics concern (one a line)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Fraud or theft\nBribery or corruption\nConflict of interest\nMisuse of data\nOther' },
  // YX-ORG-16: employee codes unique per legal entity (default) or across the company.
  'employee_code.scope': { label: 'Employee codes are unique', scopes: ['tenant'], dated: false, values: ['legal_entity', 'tenant'], default: 'legal_entity' },
  // Answer 3300 (2): a new code's running number width and, when on, the work location's code after the entity's prefix (E-BLR-0001); each location then runs its own series.
  'employee_code.number_width': { label: 'New employee codes: running number digits', scopes: ['tenant', 'legal_entity'], dated: false, values: ['3', '4', '5', '6', '7'], default: '4' },
  'employee_code.location_code': { label: 'New employee codes: add the work location code after the prefix', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], default: 'off' },
  // YX-ORG-15: whether a new structure master starts shared or entity-only.
  'org.master.default_ownership': { label: 'New masters are', scopes: ['tenant'], dated: false, values: ['shared', 'entity_only'], default: 'shared' },
  // Enterprise E1 (answer 2341): positions are off by default; the switch-on plan turns them on (answer 2642).
  'org.positions.enabled': { label: 'Use positions (seats)', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // G1 (gap pass C1): a full-time week; a job's FTE is its hours over this. Starter: the country pack's value.
  'work.normal_week_hours': { label: 'Normal working week (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['pack', '35', '37.5', '38', '40', '42', '44', '45', '48'], default: 'pack' },
  // G1 (gap pass G1): the company value is the language its own words are typed in; an entity or a person may differ.
  'people.language': { label: 'Language', scopes: ['tenant', 'legal_entity', 'employee'], dated: false, values: ['en', 'hi', 'ta', 'te'], default: 'en' },
  // T2-G 84b (answer 2743): people who choose Hindi see the self-service screens, notifications and emails in Hindi.
  'people.language.hindi_screens': { label: 'Show the self-service screens in Hindi to people who choose Hindi', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // P06 YX-HIS-12: how far back a past-dated change may go without a System Admin override (Q5:
  // default the start of the current financial year; the company may widen it).
  // Widening it loosens a control (YX-HIS-12), so it is the access admin's (P02 §4.2, YX-SEC-02).
  'employee_change.retro_limit': { label: 'Past-dated changes may go back to', scopes: ['tenant'], dated: false, values: ['current_fy', 'previous_fy'], default: 'current_fy', guard: 'access.role.manage' },
  // M01 §3.4 / Q3 probation policy (starter values, D17): length per employment type / grade, the review
  // reminder lead, the most it may run with extensions, and auto-confirmation (off unless the company opts in).
  'probation.default_months': { label: 'Probation lasts (months)', scopes: ['tenant', 'legal_entity', 'employment_type', 'grade'], dated: false, values: ['3', '6', '9', '12'], default: '6' },
  'probation.review_lead_days': { label: 'Probation review reminder (days before the end)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['7', '15', '30'], default: '15' },
  // PPL-06 (founder 20 Oct 2026): when a raise takes someone above their grade's pay range maximum (Structure › Grades),
  // the company decides: warn and let the approver decide, cap the new pay at the maximum, or refuse until it is changed.
  'pay.band.above_max': { label: 'A raise above the pay range maximum', scopes: ['tenant', 'legal_entity'], dated: false, values: ['warn', 'cap', 'block'], default: 'warn' },
  // Founder queue 28 Oct 2026: what a promotion must move. 'either' (a new designation or grade) is the starting rule.
  'promotion.must_change': { label: 'A promotion must change', scopes: ['tenant', 'legal_entity'], dated: false, values: ['either', 'both', 'grade', 'designation'], default: 'either' },
  'probation.max_total_months': { label: 'Probation with extensions lasts at most (months)', scopes: ['tenant', 'legal_entity', 'employment_type'], dated: false, values: ['6', '9', '12', '18', '24'], default: '12' },
  // Auto-confirmation is a system change with no approver (YX-SEC-11), so turning it on is the access admin's.
  'probation.auto_confirm_after_days': { label: 'Confirm automatically after the end date', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', '0', '7', '15', '30'], default: 'off', guard: 'access.role.manage' },
  // M01 §10.2 / D7 (decided 9 Oct 2026): the notice period, in calendar days (d) or months (m), dated so a resignation
  // uses the policy in force on the day it is submitted (YX-LC-04). Starter values: probation 15 days, confirmed 30.
  'exit.notice.probation': { label: 'Notice period during probation', scopes: ['tenant', 'legal_entity', 'employment_type', 'grade'], dated: true, values: ['0d', '7d', '15d', '30d', '45d', '60d', '90d', '1m', '2m', '3m'], default: '15d' },
  'exit.notice.confirmed': { label: 'Notice period once confirmed', scopes: ['tenant', 'legal_entity', 'employment_type', 'grade'], dated: true, values: ['0d', '7d', '15d', '30d', '45d', '60d', '90d', '1m', '2m', '3m'], default: '30d' },
  // Answer 3308 (1): a second HR person confirms a death record before the login closes and dues go to the nominees.
  'exit.death.confirm': { label: 'Another HR person confirms a death in service', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off' },
  // Answer 3308 (6): HR records a resignation received by email or on paper (the letter attached); the employee can dispute it.
  'exit.resignation.hr_recorded': { label: 'HR can record a resignation received by email or on paper', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off' },
  // Answer 3308 (4): the company clearance list: item, owner team, due day from the last working day.
  'exit.clearance.items': { label: 'Clearance items (item, owner team, due days from the last working day)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 3000 }, default: 'Work and files handed over:Manager:0,Accounts closed; devices and data handed back:IT:0,Access card; keys and seat handed back:Admin:0,Advances; loans and expense claims settled:Finance:0,Documents and exit formalities done:HR:0' },
  // Answer 3308 (7): "clearance complete" to the leaver, manager and HR, and the last-day alumni sign-in notice.
  // Answer 3246: the experience letter (the legal service certificate) is never held; it is issued this many days after
  // the last day, whatever the clearance or HR's hold on the other letters.
  'exit.experience_letter_days': { label: 'Exit: issue the experience letter this many days after the last day (never held)', scopes: ['tenant'], dated: false, values: Array.from({ length: 30 }, (_, i) => String(i + 1)), default: '10' },
  'exit.notices': { label: 'Exit notices (clearance complete; staff login closes, use the alumni sign-in)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // Answer 3308 (2): the company's exit reasons, each voluntary or involuntary (attrition splits by it); order as listed.
  // Answer 3317 (1): reports split exits by HR's regrettable tick (HR-only facts, never shown to the leaver); off until turned on.
  'exit.regrettable': { label: 'Reports: split exits by regrettable or not (HR’s tick on the exit, HR-only)', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'exit.reasons': { label: 'Exit reasons (reason and voluntary or involuntary)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 1500 }, default: 'A better opportunity:voluntary,Higher studies:voluntary,Moving to another city:voluntary,Family reasons:voluntary,Health:voluntary,A change of career:voluntary,My manager:voluntary,The work or the team:voluntary,Pay and benefits:voluntary,Something else:voluntary' },
  // Answer 3323 (2): a standard last working day on a weekend or holiday (the person's calendar) moves; HR can still edit it.
  'exit.lwd.non_working': { label: 'If the last working day by notice falls on a weekend or holiday (HR can still edit the date)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['keep', 'previous', 'next'], labels: { keep: 'Keep as is', previous: 'Previous working day', next: 'Next working day' }, default: 'previous' },
  // IT assets part 1 (answer 2712, Settings 2.8): how a person confirms an asset they receive ("E-sign" waits for the
  // e-sign partner), and the F&F recovery of an asset not returned. "Written-down value" is the net book value on the
  // leaver's last working day (answers 2713, 2820, from the category's depreciation; without one HR decides).
  'asset.ack_method': { label: 'Acknowledgement', scopes: ['tenant'], dated: false, values: ['click', 'none'], default: 'click', labels: { click: 'Click to accept', none: 'None' } },
  'asset.recovery_to_fnf': { label: 'Add unreturned-asset recovery to F&F', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // IT assets answer 2714: how many days before a warranty ends its asset managers are told (once); off tells nobody.
  'asset.warranty_alert_days': { label: 'Warranty alert', scopes: ['tenant'], dated: false, values: ['off', '7', '15', '30', '60', '90'], default: '30', labels: { off: 'Off', '7': '7 days before', '15': '15 days before', '30': '30 days before', '60': '60 days before', '90': '90 days before' } },
  // IT assets answer 2714 (contracts): how long before a contract's notice date (end date less its notice period) its
  // owners are told (once); 0 is on the notice date; off tells nobody.
  'asset.contract_alert_days': { label: 'Contract notice alert', scopes: ['tenant'], dated: false, values: ['off', '0', '7', '15', '30'], default: '0', labels: { off: 'Off', '0': 'On the notice date', '7': '7 days before the notice date', '15': '15 days before the notice date', '30': '30 days before the notice date' } },
  // IT assets answer 2718: how many days before a software licence expires its asset managers are told (once); off tells nobody.
  'asset.licence_alert_days': { label: 'Licence expiry alert', scopes: ['tenant'], dated: false, values: ['off', '7', '15', '30', '60', '90'], default: '30', labels: { off: 'Off', '7': '7 days before', '15': '15 days before', '30': '30 days before', '60': '60 days before', '90': '90 days before' } },
  // IT assets answer 2715: the longest booking of a bookable asset (days), and whether IT approves each booking.
  'asset.booking_max_days': { label: 'Longest booking', scopes: ['tenant'], dated: false, values: ['1', '3', '7', '14', '30'], default: '14', labels: { '1': '1 day', '3': '3 days', '7': '7 days', '14': '14 days', '30': '30 days' } },
  'asset.booking_approval': { label: 'IT approves each booking', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'off' },
  'asset.recovery_basis': { label: 'Recovery amount', scopes: ['tenant'], dated: false, values: ['category_default', 'written_down', 'hr_decides'], default: 'category_default', labels: { category_default: 'Category default', written_down: 'Written-down value', hr_decides: 'Decided by HR each time' } },
  // P05 Q6 (decided): alumni read their own letters and documents for this many years after the last day.
  // M05 §13 (expenses E1): capture supplier GSTIN, invoice and tax split on GST-eligible lines, per entity (off by default, Q5).
  // M05 E2 (§9): when finance checks claims, how old a bill may be before it needs that check, and above what claim
  // total the cost-centre owner approves too.
  'expense.finance_audit': { label: 'Expenses: finance check of claims', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'flagged_only', 'all', 'sample_10pct'], default: 'flagged_only' },
  // Answer 3303 (4): 'refuse_N' refuses a bill older than N days instead (keeps GST input credit inside the return window).
  'expense.claim_window_days': { label: 'Expenses: bills older than this many days need the finance check', scopes: ['tenant', 'legal_entity'], dated: false, values: ['30', '60', '90', '180', 'refuse_30', 'refuse_60', 'refuse_90', 'refuse_180'], labels: { '30': '30 days: finance check', '60': '60 days: finance check', '90': '90 days: finance check', '180': '180 days: finance check', refuse_30: '30 days: refused', refuse_60: '60 days: refused', refuse_90: '90 days: refused', refuse_180: '180 days: refused' }, default: '60' },
  // Answer 3305 (6): finance may add a claim for someone without a login (off: everyone claims for themselves).
  'expense.claim.on_behalf': { label: 'Expenses: finance adds claims for people without a login', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'no_login'], default: 'off' },
  // Answer 3303 (1): whether the employee may still withdraw a claim once an approver has approved it (allowed: today's behaviour).
  'expense.claim.withdraw_after_approval': { label: 'Expenses: an employee may withdraw a claim after an approver has approved it', scopes: ['tenant', 'legal_entity'], dated: false, values: ['allowed', 'blocked'], labels: { allowed: 'Allowed', blocked: 'Not after the first approval' }, default: 'allowed' },
  // Answer 3303 (10): a claim as one PDF with its bills and the GST split, for the person claiming, the approvers and finance (off by default).
  'expense.claim.pdf': { label: 'Expenses: download a claim as one PDF with its bills, for the audit file', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], labels: { off: 'Off', on: 'On' }, default: 'off' },
  // Answer 3313 (2): split one bill across categories; each part its own GST and policy check, the parts adding up to the bill (off by default).
  'expense.itemize': { label: 'Expenses: split one bill into parts across categories', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], labels: { off: 'Off', on: 'On' }, default: 'off' },
  // Answer 3313 (3): add several lines from a grid; each row checked as if added alone (off by default).
  'expense.bulk_add': { label: 'Expenses: add several lines at once from a grid', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], labels: { off: 'Off', on: 'On' }, default: 'off' },
  // Answer 3303 (5): remind people weekly of saved spends not yet on a claim (off by default).
  'expense.saved_items.reminder': { label: 'Expenses: remind people of saved spends not yet on a claim', scopes: ['tenant'], dated: false, values: ['off', 'weekly'], labels: { off: 'Off', weekly: 'Every week' }, default: 'off' },
  // Answer 3303 (7): petty cash boxes with a named holder, top-ups, spends with bills and a monthly reconcile (off by default).
  'expense.petty_cash': { label: 'Expenses: petty cash boxes', scopes: ['tenant'], dated: false, values: ['off', 'on'], labels: { off: 'Off', on: 'On' }, default: 'off' },
  // Answer 3303 (13): WhatsApp messages when a claim is approved, rejected or paid, to people who said yes (off by default; needs the company WhatsApp channel).
  'expense.whatsapp': { label: 'Expenses: WhatsApp messages when a claim is approved, rejected or paid (each person chooses)', scopes: ['tenant'], dated: false, values: ['off', 'on'], labels: { off: 'Off', on: 'On' }, default: 'off' },
  // Answer 3313 (1): budgets per category, department, cost centre or person; warn (a flag for the approver) by default, or refuse claims over the budget.
  'expense.budget.check': { label: 'Expenses: budgets: flag claims that near or pass a budget, or refuse claims over it', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'warn', 'block'], labels: { off: 'Off', warn: 'Flag for the approver', block: 'Refuse over the budget' }, default: 'warn' },
  // Answer 3313 (1): how full a budget is (percent) when the approver is warned.
  'expense.budget.warn_pct': { label: 'Expenses: budgets: warn when a budget is this full (percent)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['50', '60', '70', '75', '80', '85', '90', '95', '100'], default: '80' },
  'expense.cc_owner_above': { label: 'Expenses: the cost-centre owner also approves claims above', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', '10000', '25000', '50000', '100000'], default: 'off' },
  // Batch E3 (M05 §10.1 – §10.2, §11.3): how approved claims are paid, the payroll cut-off, and recovering overdue advances.
  'expense.route.default': { label: 'Expenses: approved claims are paid', scopes: ['tenant', 'legal_entity'], dated: false, values: ['payroll', 'payout'], default: 'payroll' },
  'expense.route.payout_above': { label: 'Expenses: pay by bank transfer instead of payroll when a claim is above', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', '5000', '10000', '25000', '50000', '100000'], default: 'off' },
  'expense.payroll_cutoff_day': { label: 'Expenses: claims approved after this day of the month go to the next payroll', scopes: ['tenant', 'legal_entity'], dated: false, values: ['15', '20', '23', '25', '28'], default: '23' },
  'expense.advance.recovery_instalments': { label: 'Expenses: an overdue advance is recovered from salary in this many instalments', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '2', '3', '6'], default: '3' },
  // T2-B 67 (Expenses A6): advances on or off, and the most one advance can be (per grade if HR wants), in the pay currency.
  'expense.advance.enabled': { label: 'Expenses: employees can ask for advances', scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on', labels: { on: 'Allowed', off: 'Switched off' } },
  'expense.advance.cap': { label: 'Expenses: the most one advance can be', scopes: ['tenant', 'legal_entity', 'grade'], dated: false, values: ['off', '5000', '10000', '25000', '50000', '100000', '200000'], default: 'off', labels: { off: 'No limit' } },
  'expense.advance.settle_days': { label: 'Expenses: a trip advance is settled within this many days of the trip ending', scopes: ['tenant', 'legal_entity'], dated: false, values: ['7', '15', '30', '45'], default: '15' },
  // Answer 3303 (2): flag a trip claim's line dated outside the trip by more than these days (off: not checked).
  'expense.trip.date_grace_days': { label: 'Expenses: flag trip claim lines dated outside the trip, allowing this many days either side', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', '0', '1', '2', '3', '7'], labels: { off: 'Not checked' }, default: 'off' },
  // Answer 3303 (6): trips sent with less notice are flagged to the approver (off: not checked).
  'expense.trip.notice_days_domestic': { label: 'Expenses: days of notice asked for a domestic trip (a later trip is flagged, not blocked)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', '3', '7', '14', '21', '30'], labels: { off: 'Not checked' }, default: 'off' },
  // Answer 3303 (6): trips sent with less notice are flagged to the approver (off: not checked).
  'expense.trip.notice_days_international': { label: 'Expenses: days of notice asked for an international trip (a later trip is flagged, not blocked)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', '3', '7', '14', '21', '30'], labels: { off: 'Not checked' }, default: 'off' },
  // Answer 3303 (3): a trip claim gets its per diem lines from the trip's legs and city tiers (off: typed by hand).
  'expense.trip.per_diem_auto': { label: 'Expenses: add the per diem to a trip claim from the trip legs and city tiers', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 3303 (12): for categories the per diem covers (e.g. meals): per diem only on trip claims (default), or either the per diem or the bills, day by day.
  'expense.trip.per_diem_or_actuals': { label: 'Expenses: for categories the per diem covers, allow per diem only, or either per diem or actual bills for a day', scopes: ['tenant', 'legal_entity'], dated: false, values: ['per_diem_only', 'either'], labels: { per_diem_only: 'Per diem only', either: 'Per diem or the bills, per day' }, default: 'per_diem_only' },
  // Expenses round 2 (founder 3 Nov 2026): a rate the employee typed is flagged for the approver when it is further than
  // this from the company rate (was FX_TOLERANCE_PCT = 3 in code).
  'expense.fx_tolerance_pct': { label: 'Expenses: flag a typed exchange rate this far (%) from the company rate', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '2', '3', '5', '10'], default: '3' },
  // Answer 3303 (11): the forex mark-up (bank mark-up plus GST, %) added to a foreign bill the employee paid, converted at the company rate. Off: none.
  'expense.fx.markup_pct': { label: 'Expenses: forex mark-up (bank mark-up plus GST, %) added to foreign bills paid by the employee at the company rate', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', '1', '1.5', '2', '2.5', '3', '3.5', '4', '5'], labels: { off: 'None' }, default: 'off' },
  'expense.gst.capture': { label: 'Expenses: capture GST for input credit', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], default: 'off' },
  // EXP-08 card statements (founder answer 3 Nov 2026): how close a claim line must be to a card line to be suggested,
  // how often an employee is reminded about a card line to explain, and how personal spend is recovered from salary.
  'expense.card.match_amount_within': { label: 'Card statements: suggest a claim line when the amount is within (₹)', scopes: ['tenant'], dated: false, values: ['0', '0.50', '1', '5', '10'], default: '1' },
  'expense.card.match_days': { label: 'Card statements: suggest a claim line dated within this many days of the card line', scopes: ['tenant'], dated: false, values: ['0', '1', '2', '3', '5', '7'], default: '3' },
  'expense.card.reminder_days': { label: 'Card statements: remind the employee about a card line to explain after these days', scopes: ['tenant'], dated: false, values: ['3,7,14', '7,14', '7', '14', 'off'], default: '3,7,14' },
  'expense.card.recovery_instalments': { label: 'Card statements: personal spend is recovered from salary in this many instalments', scopes: ['tenant'], dated: false, values: ['1', '2', '3', '6'], default: '3' },
  // M06 performance PM2 (§6.1, D2): whether the manager approves a person's goals; how often check-ins are expected.
  // Batch F item 30 (answer 2575): a goal with no check-in for this many days shows as "not updated" to the manager.
  'perf.goal.stale_days': { label: 'Performance: a goal shows as not updated after this many days without a check-in', scopes: ['tenant'], dated: false, values: ['14', '30', '45', '60'], default: '30' },
  'perf.goal.approval': { label: 'Performance: the manager approves a person’s goals', scopes: ['tenant'], dated: false, values: ['manager', 'none'], default: 'manager' },
  // 3306 (1): goal weight rule, checked when goals go to the manager
  'perf.goal.weight_rule': { label: 'Performance: goal weights when goals go to the manager', scopes: ['tenant'], dated: false, values: ['none', 'max_100', 'exact_100'], labels: { none: 'No rule', max_100: 'At most 100', exact_100: 'Exactly 100' }, default: 'none' },
  // 3306 (7): supporting files on goal check-ins and self-review answers
  'perf.review.attachments': { label: 'Performance: supporting files on check-ins and self reviews', scopes: ['tenant'], dated: false, values: ['off', 'on'], labels: { off: 'No', on: 'Yes, up to 5 per check-in or answer' }, default: 'off' },
  // 3306 (8): one daily email per reviewer listing the reviews waiting
  'perf.notify.reviewer_digest': { label: 'Performance: a daily email to each reviewer with every review waiting for them', scopes: ['tenant'], dated: false, values: ['off', 'on'], labels: { off: 'No', on: 'Yes, one email a day' }, default: 'off' },
  'perf.self_review.visible_to_manager': { label: 'Performance: the manager reads the self review', scopes: ['tenant'], dated: false, values: ['after_manager_draft', 'immediately'], default: 'after_manager_draft' },
  'perf.disagreement.days': { label: 'Performance: days after release to disagree with a review', scopes: ['tenant'], dated: false, values: ['7', '15', '30'], default: '15' },
  'perf.anonymity.min_responses': { label: 'Performance: fewest answers before anonymous feedback is shown (never below 3)', scopes: ['tenant'], dated: false, values: ['3', '4', '5'], default: '3' },
  'perf.report.min_cell': { label: 'Performance: smallest group shown in distributions and reports', scopes: ['tenant'], dated: false, values: ['5', '10'], default: '5' },
  // Batch T2-C item 72 (answer 2845): a company bell-curve guide that fills a new calibration session's guide (still changeable
  // per session; a guide only, it never blocks sign-off). Off by default. Shares are 'Rating:share' pairs adding up to 100.
  'perf.calibration.default_guide': { label: 'Performance: fill a new calibration session with the company guide', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'perf.calibration.guide_shares': { label: 'Performance: the company calibration guide (rating and share)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 400 }, default: 'Outstanding:10,Exceeds:20,Meets:55,Partly meets:10,Needs improvement:5' },
  'perf.calibration.guide_tolerance': { label: 'Performance: the company guide allows a band to differ by (points)', scopes: ['tenant'], dated: false, values: ['5', '10', '15', '20'], default: '10' },
  'perf.comp.budget_overrun': { label: 'Performance: a comp proposal over budget', scopes: ['tenant', 'legal_entity'], dated: false, values: ['extra_approval', 'block'], default: 'extra_approval' },
  // 3306 (9): a hike entered as an amount, turned into a %
  'perf.comp.entry': { label: 'Performance: how a merit increase is entered', scopes: ['tenant'], dated: false, values: ['pct', 'pct_or_amount'], labels: { pct: 'As a % only', pct_or_amount: 'As a % or an amount' }, default: 'pct' },
  'perf.pay_band.visible': { label: 'Performance: employees see their own pay band', scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on' },
  'perf.pay_equity.flag_pct': { label: 'Performance: flag pay below the grade-and-role median by more than (%)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['5', '10', '15'], default: '10' },
  // PRF-08 / PRF-11 / PRF-12 (performance designs, builder 2): the choice each form starts with.
  'perf.feedback.default_visibility': { label: 'Performance: new feedback is shown to', scopes: ['tenant'], dated: false, values: ['private', 'recipient_only', 'with_hr'], default: 'private' },
  // 3306 (3): company feedback categories
  'perf.feedback.kinds': { label: 'Performance: feedback categories (comma list)', scopes: ['tenant'], dated: false, values: [], default: 'Praise,Suggestion', text: { maxLength: 400 } },
  // 3306 (2): anonymous quick feedback
  'perf.feedback.anonymous': { label: 'Performance: people may give quick feedback anonymously', scopes: ['tenant'], dated: false, values: ['off', 'on'], labels: { off: 'Off', on: 'On' }, default: 'off' },
  // 3306 (2): anonymous items show only once enough different people gave within this many days of each other
  'perf.feedback.anonymous_window_days': { label: 'Performance: anonymous feedback shows once enough people gave within (days)', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '180', '365'], default: '90' },
  'perf.one_on_one.cadence_days': { label: 'Performance: a new 1:1 repeats every (days)', scopes: ['tenant'], dated: false, values: ['7', '14', '30'], default: '14' },
  // 3306 (5): reason and file for a skill level raise
  'perf.skill.raise_evidence': { label: 'Performance: a higher skill level needs', scopes: ['tenant'], dated: false, values: ['off', 'reason', 'reason_file'], labels: { off: 'Nothing extra', reason: 'A reason', reason_file: 'A reason and a file' }, default: 'off' },
  // 3306 (6): tell the person when calibration changed their rating
  'perf.calibration.tell_employee': { label: 'Performance: tell the person when calibration changes their rating', scopes: ['tenant'], dated: false, values: ['off', 'on'], labels: { off: 'No', on: 'Yes, with the reason' }, default: 'off' },
  // 3306 (10): the company names of the 9 boxes
  'perf.nine_box.labels': { label: 'Performance: the names of the 9 boxes (nine, high performance first)', scopes: ['tenant'], dated: false, values: [], default: 'Future leader,High performer,Trusted professional,Growth talent,Core player,Effective,Rough diamond,Inconsistent,Under-performer', text: { maxLength: 400 } },
  // PRF-10 market data (founder answer 12): a salary survey older than this shows as stale on the comp sheet.
  'perf.comp.market_stale_months': { label: 'Performance: market data is out of date after (months)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['6', '12', '18', '24'], default: '12' },
  'perf.pip.extend_days': { label: 'Performance: an improvement plan is extended by (days)', scopes: ['tenant'], dated: false, values: ['15', '30', '45', '60'], default: '30' },
  // Founder answer (a), 3 Nov 2026: after "not met", HR may extend a plan once more, by this many days.
  'perf.pip.after_not_met_days': { label: 'Performance: after "not met", an improvement plan may be extended once more by (days)', scopes: ['tenant'], dated: false, values: ['15', '30', '45', '60'], default: '30' },
  // Performance builder 3 (PRF-15, PRF-16, PRF-17): how long after HR's answer a dispute may be escalated; how often the
  // manager coach writes nudges (each manager may still turn them off); whether managers get the AI review assistant.
  'perf.dispute.escalate_days': { label: 'Performance: days after HR answers a disagreement to escalate it', scopes: ['tenant'], dated: false, values: ['7', '15', '30'], default: '15' },
  'perf.coach.frequency': { label: 'Performance: manager coach nudges', scopes: ['tenant'], dated: false, values: ['weekly', 'fortnightly', 'off'], default: 'weekly' },
  'perf.ai.review_assistant': { label: 'Performance: AI review summaries (Help me draft) for managers', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'perf.pip.lengths': { label: 'Performance: improvement plans run for (days)', scopes: ['tenant'], dated: false, values: ['30,60,90', '30,60', '60,90', '90'], default: '30,60,90' },
  // M10 AT2 (D5): requisitions against the headcount plan: not used, shown (outside-plan needs the extra approver), or required.
  'ats.headcount_plan': { label: 'Hiring: requisitions and the headcount plan', scopes: ['tenant'], dated: false, values: ['off', 'advisory', 'required'], default: 'advisory' },
  // HIR-01 (founder decision 11, 9 Nov 2026): hiring managers see their own department's approved plan, read-only.
  'ats.headcount_plan.manager_view': { label: 'Hiring: hiring managers see their department’s headcount plan', scopes: ['tenant'], dated: false, values: ['own_department', 'off'], default: 'own_department' },
  // M10 AT4 (Q6, YX-ATS-53): months without activity before a non-hired candidate is anonymised.
  'ats.retention_months': { label: 'Hiring: keep candidate details for (months without activity)', scopes: ['tenant'], dated: false, values: ['6', '9', '12', '18', '24', '36'], default: '12' },
  // HIR-12 referrals (YX-ATS-12): the bonus for a hire someone referred, and the days the hire must complete before it is
  // due. The amount is kept on each referral when it is made, so a later change never alters a promise already made.
  'ats.referral.bonus_inr': { label: 'Hiring: referral bonus (₹) for a referred hire', scopes: ['tenant'], dated: false, values: ['0', '5000', '10000', '15000', '20000', '25000', '50000', '100000'], default: '25000' },
  'ats.referral.qualify_days': { label: 'Hiring: days a referred hire must complete before the bonus is due', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '180'], default: '90' },
  // Founder answer 201: no credit when the person applied for the job on their own this many days before (0 = always credit).
  'ats.referral.self_apply_days': { label: 'Hiring: no referral credit if the person applied themselves within (days)', scopes: ['tenant'], dated: false, values: ['0', '30', '60', '90', '180'], default: '90' },
  // HIR-23 (founder decision 2, question 7): the company uses an automated tool for New York City jobs, so it needs a
  // yearly independent bias audit (Hiring › Bias audits); off = not applicable.
  'hiring.bias_audit.nyc': { label: 'Hiring: we use an automated tool for jobs in New York City', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // HIR-25 interview notetaker (founder decision 2): off by default; consent from every participant first; the AI draft
  // scorecard is a separate switch (also off) and needs the company's AI; transcripts and drafts are kept for N days.
  'hiring.notetaker.enabled': { label: 'Hiring: interview notetaker (transcript with everyone’s consent)', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'hiring.notetaker.ai_draft': { label: 'Hiring: AI drafts a scorecard from the transcript', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // HIR-20 campaigns: steps go out only inside the send window (IST hours, the design's quiet hours 9 pm to 9 am) and at
  // most the daily cap of campaign messages a day for the whole company.
  'hiring.crm.send_window': { label: 'Hiring: campaign messages go out between (IST)', scopes: ['tenant'], dated: false, values: ['09-21', '10-18', '08-20', '00-24'], default: '09-21', labels: { '09-21': '9 am to 9 pm', '10-18': '10 am to 6 pm', '08-20': '8 am to 8 pm', '00-24': 'Any time' } },
  'hiring.crm.daily_cap': { label: 'Hiring: most campaign messages a day', scopes: ['tenant'], dated: false, values: ['50', '100', '200', '500', '1000'], default: '200' },
  // HIR-20 sourced profiles (DPDP): a person added from outside YukthiX is erased this many days after the consent email
  // unless they consent first.
  'hiring.sourced.keep_days': { label: 'Hiring: erase a sourced profile without consent after (days)', scopes: ['tenant'], dated: false, values: ['7', '15', '30'], default: '30' },
  'hiring.notetaker.keep_days': { label: 'Hiring: keep interview transcripts and drafts for (days)', scopes: ['tenant'], dated: false, values: ['30', '90', '180', '365'], default: '90' },
  // HIR-13 internal jobs (founder decision 6): who may apply, and when; the current manager is told, never asked.
  'hiring.internal.after_probation': { label: 'Hiring: only people past probation can apply for internal jobs', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'hiring.internal.months_in_role': { label: 'Hiring: months in their current role before someone can apply for internal jobs', scopes: ['tenant'], dated: false, values: ['0', '3', '6', '9', '12', '18', '24'], default: '12' },
  'hiring.internal.tell_manager': { label: 'Hiring: the current manager is told about an internal application', scopes: ['tenant'], dated: false, values: ['on_apply', 'at_offer'], default: 'on_apply' },
  // Answer 2761: off = the manager is told (above); on = the manager is asked to release the person before any offer, through
  // the approvals engine; no answer in 5 working days goes to HR.
  'hiring.internal.manager_release': { label: 'Hiring: the current manager approves releasing someone who applies for an internal job', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'perf.goal.checkin_days': { label: 'Performance: remind about goal check-ins after (days)', scopes: ['tenant'], dated: false, values: ['14', '30', '90'], default: '30' },
  // Settings S-8, 5.4 Notifications (answer 1323): the company switches for the channels that exist (in-app and email).
  // Notification emails can be turned off company-wide (the in-app bell always works); the daily digest goes out at
  // this time (India time) to those who chose it.
  'notify.email.enabled': { label: 'Notifications: also send them by email (the in-app bell always shows them)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  // Answer 1826: what new people start with (each changes their own on Me › Notifications); applied when the account is made.
  'notify.email.default_cadence': { label: 'Notifications: new people get', scopes: ['tenant'], dated: false, values: ['immediate', 'daily'], labels: { immediate: 'An email per notice', daily: 'One daily digest' }, default: 'immediate' },
  // T2-E 52 (answer 2877): push through the installable web app; the company can switch it off (it also needs the
  // server's push keys).
  'notify.push.enabled': { label: 'Notifications: also push them to people who allow it on their device', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'notify.digest.time': { label: 'Notifications: the daily digest email goes out at (India time)', scopes: ['tenant'], dated: false, values: ['06:00', '07:00', '08:00', '09:00', '10:00', '18:00'], default: '07:00' },
  // T2-E 51 (answer 2874): the Home cards for a window that is closing, each kind a company switch (on by default).
  'home.reminders.tax_declarations': { label: 'Home reminders: tax declarations closing (7 days before)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'home.reminders.tax_proofs': { label: 'Home reminders: tax proofs due (7 days before)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'home.reminders.tax_regime': { label: 'Home reminders: the tax regime choice closing (7 days before)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'home.reminders.review': { label: 'Home reminders: a self-review or manager review due (3 days before)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'home.reminders.survey': { label: 'Home reminders: a survey closing (2 days before)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'home.reminders.sent_back': { label: 'Home reminders: a request of mine sent back to me', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'alumni.access_years': { label: 'Alumni can read their documents for (years after leaving)', scopes: ['tenant'], dated: false, values: ['3', '5', '7', '10'], default: '7' },
  // M01 YX-LC-18 (lifecycle 6e): the rehire policy. Starter template "fresh start, same record, code and UAN"; HR may
  // change any option for one rehire with a reason.
  'rehire.code': { label: 'Rehire: employee code', scopes: ['tenant', 'legal_entity'], dated: false, values: ['reuse', 'new'], default: 'reuse' },
  'rehire.pf': { label: 'Rehire: PF membership (the UAN is always kept)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['continue', 'transfer', 'fresh'], default: 'continue' },
  'rehire.same_fy_tax': { label: 'Rehire in the same financial year: tax', scopes: ['tenant', 'legal_entity'], dated: false, values: ['combine', 'previous_employer'], default: 'combine' },
  'rehire.service': { label: 'Rehire: service', scopes: ['tenant', 'legal_entity'], dated: false, values: ['fresh', 'continuous', 'break_counted'], default: 'fresh' },
  'rehire.gratuity': { label: 'Rehire: gratuity service', scopes: ['tenant', 'legal_entity'], dated: false, values: ['fresh', 'add_prior'], default: 'fresh' },
  'rehire.leave': { label: 'Rehire: leave balance', scopes: ['tenant', 'legal_entity'], dated: false, values: ['fresh', 'carry'], default: 'fresh' },
  'rehire.probation': { label: 'Rehire: probation', scopes: ['tenant', 'legal_entity'], dated: false, values: ['normal', 'skip_if_break_lt_6m', 'never'], default: 'normal' },
  'rehire.prior_records': { label: 'Rehire: earlier warnings and PIPs', scopes: ['tenant', 'legal_entity'], dated: false, values: ['hr_only', 'manager', 'hidden'], default: 'hr_only' },
  // YX-LC-17: the absconding timeline, days of unauthorised absence for the salary hold, notice 1, notice 2, abandonment.
  'absconding.days': { label: 'Absconding timeline (days: hold, notice 1, notice 2, abandonment)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['3,7,14,21', '3,7,14,30', '5,10,20,30'], default: '3,7,14,21' },
  // YX-LC-20: retirement age (the last day is the end of that month) and how early the retirement exit opens.
  'retirement.age': { label: 'Retirement age', scopes: ['tenant', 'legal_entity', 'employment_type', 'grade'], dated: false, values: ['58', '60', '62', '65'], default: '58' },
  // PPL-40: the VRS scheme benefit's days of basic + DA per completed year in the employee's estimate (Rule 2BA allows up to 90; 45 is common).
  'vrs.benefit_days': { label: 'VRS benefit: days of basic + DA per completed year', scopes: ['tenant', 'legal_entity'], dated: false, values: ['30', '45', '60', '90'], default: '45' },
  'retirement.alert_months': { label: 'Open the retirement exit this many months before', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '3', '6'], default: '6' },
  // YX-LC-19: at the end of a fixed-term contract: remind HR and the manager (30 and 7 days before), or also exit on the day.
  'contract_end.action': { label: 'When a fixed-term contract ends', scopes: ['tenant', 'legal_entity', 'employment_type'], dated: false, values: ['alert', 'auto_exit'], default: 'alert' },
  // PPL-49 (founder Q4, 30 Oct 2026): the longest a fixed-term contract may run from the joining day; setting or extending
  // an end past it is refused. Default 3 years; HR may change it per entity or employment type.
  'contract.max_years': { label: 'A fixed-term contract lasts at most (years from joining)', scopes: ['tenant', 'legal_entity', 'employment_type'], dated: false, values: ['1', '2', '3', '4', '5', 'none'], default: '3' },
  // T9-01 (joiner portal): the time a joiner reports on the first day, shown in "Your first day". HR may change it per entity.
  'joining.reporting_time': { label: 'Joiners report on their first day at', scopes: ['tenant', 'legal_entity', 'employment_type'], dated: false, values: ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00'], default: '09:30' },
  // Founder 2 Nov 2026 (T9-01 answer 5): what joiners bring on day one, short text HR writes (one thing a line), shown on
  // the joining portal. Per company or legal entity.
  'joining.bring_on_day_one': { label: 'Joiners bring on their first day', scopes: ['tenant', 'legal_entity'], dated: false, values: [], text: { maxLength: 500 }, default: 'Original PAN and Aadhaar (to be seen, not kept)\nTwo passport photos\nBank passbook or cancelled cheque' },
  // P02 Q2 (decided): managers view their whole reporting subtree by default; the company may narrow it.
  'access.manager.view_scope': { label: 'Managers can view', scopes: ['tenant'], dated: false, values: ['all_reports', 'direct_reports'], default: 'all_reports', guard: 'access.role.manage' },
  // Founder 28 Oct 2026: a manager's access to their team's pay lasts this long, and covers the whole team or the one person
  // asked about, unless the approving HR person changes it on the request. HR decides (org.settings.manage).
  'pay_access.days': { label: 'Team pay access lasts (days)', scopes: ['tenant'], dated: false, values: ['7', '15', '30', '60', '90'], default: '30' },
  'pay_access.scope': { label: 'Team pay access covers', scopes: ['tenant'], dated: false, values: ['team', 'person'], default: 'team' },
  // P02 YX-SEC-18 (a): a role grant giving Confidential / Special access over more people than this warns first.
  // Answer 946 (11 Nov 2026): anyone on a "You don't have access" page may ask for access, for up to this many days; a
  // System Admin decides in Roles & access. Off hides Request access everywhere.
  // Answer 952 (11 Nov 2026): the set-up hub shows these areas only when the company uses them (a company without payroll
  // or time in YukthiX would otherwise never look complete).
  'setup.hub.time': { label: 'Set-up hub shows Time & Leave', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'setup.hub.payroll': { label: 'Set-up hub shows Payroll', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'access.request.allowed': { label: 'Allow access requests', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on', guard: 'access.role.manage' },
  'access.request.max_days': { label: 'Longest access (days)', scopes: ['tenant'], dated: false, values: ['7', '14', '30', '60', '90'], default: '30', guard: 'access.role.manage' },
  'access.risk.confidential_threshold': { label: 'Warn when a grant opens Confidential data of more than (people)', scopes: ['tenant'], dated: false, values: ['5', '10', '25', '50', '100', '250'], default: '25', guard: 'access.role.manage' },
  // P02 §7 / P08: employees see who viewed their Confidential and Special data (every view is recorded either way).
  'privacy.who_accessed': { label: 'Show "Who accessed my data" to employees', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on', guard: 'access.role.manage' },
  // PPL-33 (people small gaps): how long each data class is kept after the person leaves, shown to employees on Privacy
  // (Confidential follows payroll.document_retention_years). Shortening a period is the access admin's.
  'privacy.retention.internal_years': { label: 'Keep employment records after someone leaves (years)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['3', '5', '8', '10'], default: '8', guard: 'access.role.manage' },
  'privacy.retention.personal_years': { label: 'Keep personal details after someone leaves (years)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '3', '5', '8'], default: '3', guard: 'access.role.manage' },
  'privacy.retention.special_years': { label: 'Keep Special data (Aadhaar, background checks) after someone leaves (years)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '1', '3'], default: '1', guard: 'access.role.manage' },
  // Founder 30 Oct 2026 (item 12): the nightly job deletes Special data past privacy.retention.special_years. Off until HR
  // has read the dry run (Settings › Access and privacy); pay records keep their own period.
  'privacy.erasure.enabled': { label: 'Delete Special data when its period ends', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // DSAR part 1 (answers 3164, 3165, 3166, 3170): the data request tracker is off until the System Admin switches it on
  // (Me › Privacy "Download my data" works either way). Days to answer count from when identity is verified; the
  // grievance limit stays within the DPDP Rules' outer limit (lawyer to confirm). The officer's contact is published on
  // the careers site and portals for anyone with no signed-in channel; the processing summary goes into the access answer.
  'privacy.dsar.enabled': { label: 'Data requests: track requests about personal data', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off', guard: 'access.role.manage' },
  'privacy.dsar.due_days': { label: 'Data requests: days to answer access, correction, erasure and consent requests', scopes: ['tenant'], dated: false, values: ['7', '15', '30'], default: '30' },
  'privacy.dsar.grievance_days': { label: 'Data requests: days to answer a grievance', scopes: ['tenant'], dated: false, values: ['7', '15', '30', '60', '90'], default: '30' },
  'privacy.dsar.officer_contact': { label: 'Data requests: the privacy officer contact people write to', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 300 }, default: '' },
  'privacy.dsar.processing_summary': { label: 'Data requests: how we use your data (sent with every access answer)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 2000 }, default: '' },
  // PLT-02 / settings 2.2 Home page (19 Oct 2026): employees see their own latest net pay on Home, hidden until they ask.
  // HIR-24 (founder decision 7, 9 Nov 2026): where no law requires it (India), showing a new job's pay range on the careers
  // page and job boards is the company's choice (starter off: today's behaviour, founder question 221); asking applicants about their current or past pay
  // is off unless the company switches it on, and never where the location's law bans it (HIR.PAY_TRANSPARENCY).
  'hiring.pay_range.show': { label: 'Hiring: show the pay range on new jobs', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', 'on'], default: 'off' },
  'hiring.pay_history.ask': { label: 'Hiring: ask applicants about their current or past pay on new jobs', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', 'on'], default: 'off' },
  // HIR-26 (founder decision 2): the company's AI writes a short advisory note per suggested past candidate; off = plain text search.
  'hiring.rediscovery.ai': { label: 'Hiring: AI notes on past candidates suggested for a requisition', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // HIR-04: rejecting on the pipeline board tells the candidate nothing unless the company switches this on; then the
  // Rejected stage's email template goes after 24 hours (the rejection can be undone until then).
  'hiring.reject.email_candidate': { label: 'Hiring: email the candidate when they are rejected on the board', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // HIR-05 founder answer 272: an ex-employee HR marked not eligible for rehire cannot move past the first stage (into
  // Screening or later) until HR clears the flag with a reason. Off by default: the banner only tells.
  'hiring.rehire_flag.blocks_screening': { label: 'Hiring: "not eligible for rehire" stops an ex-employee at the first stage', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // HIR-09 founder decision 4: an offer above the grade pay range adds one approval step; who approves it is the
  // company's choice (starter: the HR head, the head of the department coded HR; without one, the people who see offer pay).
  // Founder answer 332: or a named person of the company who holds the offer-pay key (the value is their user id).
  'hiring.offer.band_approver': { label: 'Hiring: who approves an offer above the grade pay range', scopes: ['tenant'], dated: false, values: ['hr_head', 'hiring_manager'], default: 'hr_head', labels: { hr_head: 'The HR head', hiring_manager: 'The hiring manager' }, oneOf: 'company_users' },
  // Founder answer 334: a joiner who leaves within the offer's clawback months repays the joining bonus in the final
  // settlement: all of it (starter), or the part for the months not served.
  'hiring.offer.clawback_basis': { label: 'Hiring: joining bonus repaid when the person leaves within the clawback months', scopes: ['tenant'], dated: false, values: ['full', 'pro_rata'], default: 'full', labels: { full: 'All of it', pro_rata: 'The part for the months not served' } },
  // HIR-29: the conditions a new offer starts with when the recruiter ticks "Add conditions" (one a line; due on the joining day).
  'hiring.offer.default_conditions': { label: 'Hiring: conditions a new offer starts with (one a line)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Background check clear\nDegree certificate uploaded\nRelieving letter from current employer' },
  // HIR-06: an interviewer's scorecard shows as overdue this many hours after the interview ended (reminders still go
  // at 24 and 48 hours).
  // HIR-10 (founder decision 3): a BGV discrepancy goes to a person. On: that person must be someone other than whoever
  // recorded the discrepancy (maker and checker). Off: the same HR person may record and decide.
  'hiring.bgv.decider_other_person': { label: 'Hiring: a BGV discrepancy is decided by someone other than who recorded it', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'on' },
  // HIR-27 bulk interview day: how long each interview lasts, and how Auto-assign fills the day (by_slot: the earliest
  // slots first across every panel, as drawn; by_panel: one panel's slots before the next panel's).
  'hiring.interview_day.slot_minutes': { label: 'Hiring: each interview on an interview day lasts (minutes)', scopes: ['tenant'], dated: false, values: ['30', '45', '60', '90'], default: '45' },
  'hiring.interview_day.assign': { label: 'Hiring: Auto-assign on an interview day fills', scopes: ['tenant'], dated: false, values: ['by_slot', 'by_panel'], default: 'by_slot' },
  // Answers 2423 and 2510 (retiring /v2 Business hours): the hours and days a candidate may book an interview themselves,
  // in India time; holidays come from the company's holiday calendars (the job's location, else the company-wide one).
  'hiring.interview_hours.from': { label: 'Hiring: candidates may book interviews from', scopes: ['tenant'], dated: false, values: DAY_HOURS, default: '09:30' },
  'hiring.interview_hours.to': { label: 'Hiring: candidates may book interviews until', scopes: ['tenant'], dated: false, values: DAY_HOURS, default: '18:30' },
  'hiring.interview_hours.days': { label: 'Hiring: days candidates may book interviews', scopes: ['tenant'], dated: false, values: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], multi: true, default: 'mon,tue,wed,thu,fri' },
  // Staffing desk (slice 1; Settings 6.2). Off by default: the staffing area shows only to a company that turns it on.
  'staffing.desk.enabled': { label: 'Staffing desk: place people with client companies', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Projects P-1 (answers 1401, 1404, 1405): the Projects menu, who may book time, and the burn alerts.
  'projects.enabled': { label: 'Projects: client and internal projects with budgets, team, tasks and milestones', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 1442: 'approval' lets unallocated hours through, each line waiting for the project manager (never in bulk).
  'projects.booking.allocated_only': { label: 'Projects: only people allocated to a project book time to it', scopes: ['tenant'], dated: false, values: ['on', 'off', 'approval'], default: 'on' },
  // T2-D 56 (answer 2865): up to 3 task stages of the company's own, between In progress and Done (names, comma between).
  'projects.task.extra_stages': { label: 'Projects: task stages of your own (up to 3, comma between)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 80 }, default: '' },
  // Answer 1407: bulk approve only weeks within the person's allocation.
  // Answer 1411: the billable utilisation target and the small-team limit (fewer people: per-person figures hidden from the PM).
  'projects.utilisation.target_pct': { label: 'Projects: billable utilisation target (%)', scopes: ['tenant'], dated: false, values: ['50', '60', '65', '70', '75', '80', '85', '90'], default: '75' },
  'projects.small_team.limit': { label: 'Projects: hide per-person figures from the PM for teams smaller than', scopes: ['tenant'], dated: false, values: ['2', '3', '4', '5', '6', '8', '10'], default: '5' },
  // Answer 1412: a project manager sees no cost for a month with fewer people than this on the project.
  'projects.cost.min_people': { label: 'Projects: show cost to the project manager only for months with at least this many people', scopes: ['tenant'], dated: false, values: ['1', '2', '3', '4', '5'], default: '2' },
  // Answer 1419: expense lines may name a project (and whether it is re-billed to the client).
  'projects.expenses.enabled': { label: 'Projects: expense lines can name a project', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 1415: an account manager approves a project invoice before finance issues it (off by default, as today).
  'projects.billing.am_approval': { label: 'Projects: the account manager approves project invoices before finance issues them', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 1416: recover pay from the employee when invoiced hours are corrected down (none by default).
  'projects.correction.pay_recovery': { label: 'Projects: pay recovery when invoiced hours are corrected down', scopes: ['tenant'], dated: false, values: ['none', 'next_payroll'], default: 'none' },
  'projects.bulk.within_allocation': { label: 'Projects: bulk approve only hours within the allocation', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'projects.burn.warn_pct': { label: 'Projects: first burn alert when a budget reaches (%)', scopes: ['tenant'], dated: false, values: ['50', '60', '70', '75', '80', '85', '90'], default: '80' },
  // Answer 1444: the billing model a new project starts with (a client is needed only for a billable model).
  'projects.default_billing_model': { label: 'Projects: billing model for new projects', scopes: ['tenant'], dated: false, values: ['time_material', 'fixed_fee', 'retainer', 'non_billable'], default: 'time_material' },
  'projects.burn.over_pct': { label: 'Projects: second burn alert when a budget reaches (%)', scopes: ['tenant'], dated: false, values: ['90', '95', '100', '110', '120'], default: '100' },
  // Rate-card defaults for a new line (each line keeps its own), the client's payment terms when a client has none, and
  // how far back a rate change may start (0: today or later, so billed timesheets keep their rate).
  'staffing.ot_multiplier': { label: 'Staffing desk: overtime bill multiplier for new rate-card lines', scopes: ['tenant'], dated: false, values: ['1', '1.25', '1.5', '1.75', '2', '2.5', '3'], default: '1.5' },
  'staffing.holiday_multiplier': { label: 'Staffing desk: holiday bill multiplier for new rate-card lines', scopes: ['tenant'], dated: false, values: ['1', '1.25', '1.5', '1.75', '2', '2.5', '3'], default: '2' },
  'staffing.payment_terms_days': { label: 'Staffing desk: default payment terms (days)', scopes: ['tenant'], dated: false, values: ['0', '7', '15', '30', '45', '60', '90', '120'], default: '30' },
  'staffing.rate_change.backdate_days': { label: 'Staffing desk: a rate change may start up to (days back)', scopes: ['tenant'], dated: false, values: ['0', '7', '30', '90'], default: '0' },
  // Staffing slice 2 (Settings 6.2). Vendors: the margin the suggested rate cap keeps, and how long the first submitter
  // holds a candidate for a job (later ones are duplicates). Submissions: hide the candidate's phone and email from the
  // client until shortlisted. Placements: when one counts as ending soon; the statutory cost (employer PF, ESI…) taken
  // from own-payroll margin as a share of pay. Bench: pay while between placements, how long, and what follows.
  // Contract labour CL-1 (answer 627, Settings 4.9): days before a contractor licence ends that the compliance owners are told.
  'clra.licence_alerts': { label: 'Contract labour: licence expiry alerts (days before)', scopes: ['tenant'], dated: false, multi: true, values: ['90', '60', '30', '15', '7'], default: '60,30,7' },
  // CL-2 (answer 632): a recorded site safety induction before the first gate pass, and how long it lasts.
  'clra.induction_required': { label: 'Contract labour: safety induction before the gate pass', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'clra.induction_months': { label: 'Contract labour: a safety induction lasts (months)', scopes: ['tenant'], dated: false, values: ['6', '12', '24'], default: '12' },
  // CL-4 (answer 634): when a month's proofs are due, and whether a contractor's bill is held while they are overdue or disputed.
  'clra.doc_cutoff': { label: 'Contract labour: monthly proofs due by (day of the following month)', scopes: ['tenant'], dated: false, values: Array.from({ length: 25 }, (_, i) => String(i + 1)), default: '15' },
  'clra.payment_hold': { label: 'Contract labour: contractor bill while proofs are overdue or disputed', scopes: ['tenant'], dated: false, values: ['hold', 'alert'], default: 'hold' },
  // CL-5 (answers 622, 625): warn as a site nears the registration threshold; where contract workers' attendance comes from.
  // Answer 741: the proofs a contractor uploads each month for a site; only these decide the pack's status and the hold.
  'clra.required_proofs': { label: 'Contract labour: the monthly proofs a contractor must give', scopes: ['tenant'], dated: false, multi: true, values: ['pf_challan', 'esi_challan', 'wage_register', 'bank_proof', 'muster_roll'], default: 'pf_challan,esi_challan,wage_register,bank_proof,muster_roll', labels: { pf_challan: 'PF ECR and challan', esi_challan: 'ESI challan', wage_register: 'Wage register', bank_proof: 'Wage payment proof', muster_roll: 'Muster roll' } },
  'clra.threshold_warn': { label: 'Contract labour: warn at this share of the registration threshold (%)', scopes: ['tenant'], dated: false, values: ['50', '60', '70', '80', '90'], default: '80' },
  'clra.attendance_source': { label: 'Contract labour: where contract workers’ attendance comes from', scopes: ['tenant'], dated: false, values: ['kiosk_else_contractor', 'contractor'], default: 'kiosk_else_contractor' },
  'staffing.vendor.target_margin_pct': { label: 'Staffing desk: target margin for a vendor rate cap (%)', scopes: ['tenant'], dated: false, values: ['10', '15', '20', '25', '30', '35', '40'], default: '25' },
  'staffing.vendor.ownership_days': { label: 'Staffing desk: a vendor holds a submitted candidate for (days)', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '180'], default: '90' },
  'staffing.submission.mask_contact': { label: 'Staffing desk: hide candidate phone and email from clients until shortlisted', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'on' },
  'staffing.placement.ending_soon_days': { label: 'Staffing desk: a placement is ending soon within (days)', scopes: ['tenant'], dated: false, values: ['15', '30', '45', '60'], default: '30' },
  'staffing.statutory_cost_pct': { label: 'Staffing desk: statutory cost on own-payroll pay (%)', scopes: ['tenant'], dated: false, values: ['0', '5', '10', '13', '15', '20'], default: '0' },
  'staffing.bench.pay_pct': { label: 'Staffing desk: bench pay (% of fixed pay)', scopes: ['tenant'], dated: false, values: ['0', '25', '50', '60', '75', '100'], default: '50' },
  'staffing.bench.max_days': { label: 'Staffing desk: maximum bench days', scopes: ['tenant'], dated: false, values: ['15', '30', '45', '60', '90'], default: '30' },
  // Staffing slice 3 (Settings 6.2 collections and e-invoicing).
  'staffing.dunning.schedule': { label: 'Staffing desk: payment reminders to client billing contacts', scopes: ['tenant'], dated: false, values: ['standard', 'gentle', 'off'], default: 'standard' },
  // Staffing answer 522 (Settings 6.2 Accounting export): ledger names, the GST split, TDS and round-off.
  // Answer 491: where client portal tickets go: the client's account manager (default) or a Helpdesk team (its id).
  'staffing.portal.tickets_team': { label: 'Staffing desk: client portal tickets go to', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 40 }, default: 'account_manager' },
  'staffing.export.ledger.sales': { label: 'Staffing desk export: sales ledger', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 100 }, default: 'Sales - Staffing Services' },
  'staffing.export.ledger.cgst': { label: 'Staffing desk export: CGST ledger', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 100 }, default: 'Output CGST' },
  'staffing.export.ledger.sgst': { label: 'Staffing desk export: SGST ledger', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 100 }, default: 'Output SGST' },
  'staffing.export.ledger.igst': { label: 'Staffing desk export: IGST ledger', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 100 }, default: 'Output IGST' },
  'staffing.export.ledger.gst': { label: 'Staffing desk export: GST ledger (one ledger for all GST)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 100 }, default: 'Output GST' },
  'staffing.export.ledger.tds': { label: 'Staffing desk export: TDS receivable ledger', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 100 }, default: 'TDS Receivable' },
  // Answer 574: receipts in the export debit this bank ledger.
  'staffing.export.ledger.bank': { label: 'Staffing desk export: bank ledger (receipts)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 100 }, default: 'Bank Account' },
  'staffing.export.ledger.round_off': { label: 'Staffing desk export: round-off ledger', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 100 }, default: 'Round Off' },
  'staffing.export.gst_split': { label: 'Staffing desk export: GST in separate CGST, SGST and IGST ledgers or one', scopes: ['tenant'], dated: false, values: ['separate', 'combined'], default: 'separate' },
  'staffing.export.tds': { label: 'Staffing desk export: show the TDS the client is expected to deduct', scopes: ['tenant'], dated: false, values: ['none', 'expected'], default: 'none' },
  'staffing.export.round_off': { label: 'Staffing desk export: round each total to the rupee', scopes: ['tenant'], dated: false, values: ['none', 'rupee'], default: 'rupee' },
  // Answer 495: per legal entity (a company may have entities on both sides of the e-invoicing limit).
  'staffing.einvoice.applies': { label: 'Staffing desk: our invoices need an IRN (e-invoicing applies)', scopes: ['legal_entity', 'tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'staffing.bench.after': { label: 'Staffing desk: after the maximum bench days', scopes: ['tenant'], dated: false, values: ['review', 'unpaid'], default: 'review' },
  'hiring.scorecard.overdue_hours': { label: 'Hiring: a scorecard is overdue this many hours after the interview', scopes: ['tenant'], dated: false, values: ['12', '24', '48', '72'], default: '24' },
  // HIR-02 founder answer 291 (Settings 6.1): a hiring manager's request starts with this recruiter, or with none until
  // recruiting assigns one; never the manager themselves. The value is a person of the company (or none).
  'hiring.requisition.default_recruiter': { label: 'Hiring: default recruiter for new requisitions', scopes: ['tenant'], dated: false, values: ['none'], default: 'none', oneOf: 'company_users' },
  // HIR-28 bulk offers: an offer beyond the free places on the job's headcount-plan line is held (not made) until the plan
  // is revised (starter), or the check is off. A bulk offer expires this many days after it is sent (never after joining).
  'hiring.bulk_offer.plan_check': { label: 'Hiring: bulk offers beyond the free places on the plan line', scopes: ['tenant'], dated: false, values: ['hold', 'off'], default: 'hold', labels: { hold: 'Are held until the plan is revised', off: 'Are not checked against the plan' } },
  'hiring.offer.expiry_days': { label: 'Hiring: an offer expires after (days)', scopes: ['tenant'], dated: false, values: ['3', '5', '7', '10', '14', '30'], default: '7' },
  // Answer 421: a new interview day's WhatsApp reminder switch starts on (sent only to candidates who opted in).
  'hiring.interview_day.whatsapp_reminders': { label: 'Hiring: WhatsApp reminders 2 hours before each interview-day slot', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on', labels: { on: 'On for a new interview day', off: 'Off for a new interview day' } },
  // Careers answer 352: when an applicant's résumé file fails the safety check, they are emailed a link to their
  // candidate page to upload another (starter on).
  'hiring.resume_quarantine.tell_applicant': { label: 'Hiring: tell applicants when their résumé file could not be accepted', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'on' },
  // Careers answer 356 (D15: white-label is in every plan): hide "Powered by YukthiX" on the careers site and the candidate
  // pages. Starter off.
  // Visitors slice 1 (M02 §B11; founder answers 602-610): Settings 3.12, per location where the founder said so.
  'visitors.host_timeout_minutes': { label: 'Visitors: the host approves a walk-in within (minutes)', scopes: ['tenant', 'location'], dated: false, values: ['2', '5', '10', '15', '30', '60'], default: '10' },
  // Answer 603: off by default; per location the ID type and last 4, or also a photo of the ID (deleted after the ID retention).
  'visitors.id_capture': { label: 'Visitors: capture ID proof (type and last 4 only)', scopes: ['tenant', 'location'], dated: false, values: ['off', 'on', 'with_image'], default: 'off', labels: { off: 'Off', on: 'ID type and last 4', with_image: 'ID type, last 4 and a photo of the ID' } },
  'visitors.photo': { label: 'Visitors: capture a photo', scopes: ['tenant', 'location'], dated: false, values: ['on', 'off'], default: 'on' },
  'visitors.hours_from': { label: 'Visitors: allowed from', scopes: ['tenant', 'location'], dated: false, values: DAY_HOURS, default: '09:00' },
  'visitors.hours_to': { label: 'Visitors: allowed until', scopes: ['tenant', 'location'], dated: false, values: [...DAY_HOURS.slice(1), '24:00'], labels: { '24:00': '00:00 (midnight)' }, default: '18:30' },
  'visitors.all_day': { label: 'Visitors: allowed all day', scopes: ['tenant', 'location'], dated: false, values: ['off', 'on'], default: 'off' },
  'visitors.notice': { label: 'Visitors: notice shown before entry', scopes: ['tenant', 'location'], dated: false, values: [], default: 'Please wear your visitor badge at all times, follow the safety signs and your host, and hand in your badge when you leave. In an emergency, go to the assembly point and stay with your host.', text: { maxLength: 1000 } },
  'visitors.badge': { label: 'Visitors: badge', scopes: ['tenant', 'location'], dated: false, values: ['name_qr', 'photo_qr', 'phone_only'], default: 'name_qr', labels: { name_qr: 'Name badge with QR', photo_qr: 'Photo badge with QR', phone_only: 'Pass on the phone only' } },
  'visitors.retention_days': { label: 'Visitors: keep visit records for (days)', scopes: ['tenant', 'location'], dated: false, values: ['30', '60', '90', '180', '365', '730'], default: '90' },
  // Answer 601: visitors sign themselves in on a kiosk in visitor mode at this location (off: reception only).
  'visitors.kiosk': { label: 'Visitors: self check-in on a visitor kiosk', scopes: ['tenant', 'location'], dated: false, values: ['off', 'on'], default: 'off' },
  'visitors.id_retention_days': { label: 'Visitors: keep ID details for (days)', scopes: ['tenant', 'location'], dated: false, values: ['7', '15', '30', '60', '90'], default: '30' },
  // Answer 605: a watch-list entry is reviewed within this many days or it lapses (company-wide: the list is).
  'visitors.watchlist_review_days': { label: 'Visitors: review each watch-list entry every (days)', scopes: ['tenant'], dated: false, values: ['90', '180', '365'], default: '365' },
  'brand.white_label': { label: 'Hide "Powered by YukthiX" on the careers site and candidate pages', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off', platform: { feature: 'white_label' } },
  'home.pay_on_employee_home': { label: 'Show net pay on the employee home', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // T2-F 79 (answer 2884; the drawn 2.2 Home page setting): roles that may personalise their own Home. Off for everyone.
  'home.personalise_roles': { label: 'Roles that may personalise their own home', scopes: ['tenant'], dated: false, multi: true, values: ['employee', 'manager', 'hr', 'finance', 'recruiter'], default: '', labels: { employee: 'Employee', manager: 'Manager', hr: 'HR', finance: 'Finance', recruiter: 'Recruiter' } },
  // T2-G 45 (answer 2744): how often the company's data goes to its own storage (once a System Admin connects one).
  'account.scheduled_export.frequency': { label: 'Send the company data export to your storage', scopes: ['tenant'], dated: false, values: ['daily', 'weekly', 'monthly', 'off'], default: 'weekly', labels: { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', off: 'Off' } },
  // P02 §4.5 fraud guard: a new bank account is used for payouts only after this cooling period (starter, D17).
  'employee.bank_change.cooling_hours': { label: 'New bank accounts are used for pay after (hours)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '24', '48', '72'], default: '48', guard: 'access.role.manage' },
  // PPL-43: the day each financial year's BFSI declarations are due (designated persons).
  'bfsi.declaration_due': { label: 'Annual BFSI declarations are due on', scopes: ['tenant', 'legal_entity'], dated: false, values: ['04-30', '06-30', '09-30', '10-15', '12-31'], default: '10-15' },
  // PPL-44: trading pre-clearance for designated persons: the quarterly value that needs it, how long an approval
  // lasts (trading days) and how soon the compliance officer decides.
  'bfsi.preclearance_threshold': { label: 'Pre-clearance is needed for trades in a quarter above (₹)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['500000', '1000000', '2500000'], default: '1000000' },
  'bfsi.preclearance_valid_days': { label: 'A pre-clearance is valid for (trading days)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['5', '7', '10'], default: '7' },
  'bfsi.preclearance_decide_days': { label: 'The compliance officer decides within (working days)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '2', '3'], default: '2' },
  // PPL-45: reminders before a visa, permit or national ID expires (days before; the person is told each time).
  'work_auth.reminder_days': { label: 'Remind before a work permit or visa expires (days)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['90,60,30', '60,30', '30', 'off'], default: '90,60,30' },
  // PPL-04 / PPL-09 (P01 YX-ORG-17): where a move between legal entities starts (restructure plans and one-person moves);
  // HR may change any of them for one plan or one person.
  'transfer.leave': { label: 'Leave balance', scopes: ['tenant'], dated: false, values: ['carry', 'lapse'], default: 'carry' },
  'transfer.service': { label: 'Service continuity', scopes: ['tenant'], dated: false, values: ['keep', 'restart'], default: 'keep' },
  'transfer.code': { label: 'Employee code', scopes: ['tenant'], dated: false, values: ['keep', 'new'], default: 'keep' },
  'transfer.salary': { label: 'Salary structure', scopes: ['tenant'], dated: false, values: ['keep', 'new'], default: 'keep' },
  // PPL-03 (founder 28 Oct 2026): the personal details every record must have; the form and the server require them.
  'employee.personal.required': { label: 'Personal details everyone must have', scopes: ['tenant'], dated: false, multi: true, values: ['dateOfBirth', 'gender', 'maritalStatus', 'personalEmail', 'personalPhone', 'addressLine1', 'addressLine2', 'city', 'stateCode', 'postalCode'], default: 'dateOfBirth,gender,personalPhone,addressLine1,city,stateCode' },
  // PPL-32: an employee's own identity or bank change carries proof (a cancelled cheque, the PAN card, a gazette notice).
  'employee.profile_change.proof': { label: 'Proof with an identity or bank change', scopes: ['tenant', 'legal_entity'], dated: false, values: ['required', 'optional'], default: 'required', guard: 'access.role.manage' },
  // P01 §4.6 / D1 (M02): attendance mode and the missing-punch effect, both dated.
  'attendance.mode': {
    label: 'Attendance mode',
    // Answer 3301 (2): a grade may differ too; named people are attendance.assumed_present_people.
    scopes: ['tenant', 'legal_entity', 'location', 'department', 'employment_type', 'grade'],
    dated: true,
    values: ['punch', 'assumed_present', 'timesheet'],
    default: 'punch',
  },
  // Answer 3301 (2): named people paid as present (no punches needed) whatever their group's mode, by employee code.
  'attendance.assumed_present_people': { label: 'People always paid as present (employee codes)', scopes: ['tenant', 'legal_entity'], dated: false, values: [], text: { maxLength: 2000 }, default: '' },
  // M02 L1: the leave year starts in this month (1 = calendar year, 4 = financial year), per company or legal entity.
  // Answer 3233: the earned-leave law. OSH Code 2020 s.32 (180 days worked, refused leave carries over uncapped) by
  // default; the old Factories Act 1948 s.79 (240 days) only when HR chooses it, with a warning on the settings page.
  'leave.earned_law': { label: 'Earned leave follows', scopes: ['tenant'], dated: false, values: ['osh', 'factories'], labels: { osh: 'OSH Code 2020 (180 days worked)', factories: 'Factories Act 1948 (240 days worked, old rule)' }, default: 'osh' },
  'leave.year_start_month': { label: 'Leave year starts in', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], default: '1' },
  // Leave v2 (29 Oct 2026). Company choices with a default; HR overrides per company, entity or location.
  // Leave during the notice period: allowed with no change to the last day, allowed and the last day moves by the
  // leave days, or only sick and unpaid leave.
  'leave.notice_period.leave': { label: 'Leave during the notice period', scopes: ['tenant', 'legal_entity'], dated: false, values: ['no_change', 'extends_last_day', 'sick_and_unpaid_only', 'unpaid', 'blocked'], default: 'no_change' },
  // Leave while on probation: every type, casual / sick / unpaid only, or unpaid only.
  'leave.probation.leave': { label: 'Leave while on probation', scopes: ['tenant', 'legal_entity', 'employment_type'], dated: false, values: ['all', 'casual_sick_unpaid', 'unpaid_only'], default: 'all' },
  // Company block dates: planned leave on them is refused, or allowed with a warning to the approver.
  'leave.block_dates.mode': { label: 'Planned leave on company block dates', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['block', 'warn'], default: 'block' },
  // TIM-22: comp-off for work on a weekly off or holiday is claimed within N days and used within N days of the work.
  'leave.comp_off.claim_within_days': { label: 'Claim comp-off within (days of the work)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['7', '15', '30', '45', '60'], default: '30' },
  // Answer 2757: off by default; the claim and the manager's approval stay either way.
  'leave.comp_off.auto_from_roster': { label: 'Credit comp-off automatically when the roster puts someone to work on a weekly off or holiday and they work it', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 2759: the manager's "No leave taken" card counts people with no approved leave in this many days.
  'leave.overview.no_leave_days': { label: 'Team leave: "no leave taken" means none approved in the last (days)', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '120', '180'], default: '90' },
  // Tier 3 item 90 (answer 2748): each person's private calendar feed link (leave, holidays, 1:1s, sessions); on by default.
  'leave.calendar_feed': { label: 'People may add their leave, holidays, 1:1s and training to their own calendar app (a private link)', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'on' },
  'leave.comp_off.expiry_days': { label: 'Comp-off must be used within (days of the work)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['30', '45', '60', '90', '180', '365', 'never'], default: '60' },
  // TIM-24: encashment while in service: the month the window is open (off: only at exit), the most days a year and
  // the days that must stay after encashing. The daily rate follows payroll.leave_encashment_basis.
  'leave.encashment.window': { label: 'Leave can be cashed in while working', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'any_month', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], default: 'off' },
  'leave.encashment.max_days': { label: 'Most days cashed in a year', scopes: ['tenant', 'legal_entity'], dated: false, values: ['5', '7', '10', '15', '20', '30'], default: '7' },
  'leave.encashment.min_left': { label: 'Days that must stay after cashing in', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '5', '7', '10', '15', '30'], default: '7' },
  // TIM-29 (Nov 2026): at year end, encashable leave over the carry-forward limit is paid out up to the type's yearly
  // cash-in limit instead of lapsing; the rest lapses.
  'leave.year_end.encash_excess': { label: 'At year end, pay out cash-in leave over the carry-forward limit', scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on' },
  'leave.encashment.divisor': { label: 'Daily rate for cashing in: monthly pay divided by', scopes: ['tenant', 'legal_entity'], dated: false, values: ['26', '30'], default: '26' },
  // Founder decision 2 (29 Oct 2026): a leave type with no notice of its own asks for this many days (sick leave: 0 unless
  // the type sets its own); when HR applies for someone the notice is skipped (audited) unless the company says it applies.
  'leave.notice_days.default': { label: 'Apply leave at least this many days ahead (types without their own number)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['0', '1', '2', '3', '5', '7', '10', '14', '15', '21', '30'], default: '0' },
  'leave.notice.on_behalf': { label: 'Notice when HR applies leave for someone', scopes: ['tenant', 'legal_entity'], dated: false, values: ['skip', 'apply'], default: 'skip' },
  // Founder answer B (29 Oct 2026): leave HR applies for someone goes to the person's normal approvers with an "Applied by
  // HR" note; a company may have it approved at once instead (only when that HR person also holds leave.approve over them).
  'leave.on_behalf.approval': { label: 'Leave HR applies for someone', scopes: ['tenant', 'legal_entity'], dated: false, values: ['chain', 'approved'], default: 'chain' },
  // Founder decision 3: the leave liability is unused encashable days x daily pay; daily pay = monthly pay (basis:
  // payroll.leave_encashment_basis) divided by 26, 30 or the days in the month.
  'leave.liability.divisor': { label: 'Daily pay for the leave liability: monthly pay divided by', scopes: ['tenant', 'legal_entity'], dated: false, values: ['26', '30', 'calendar'], default: '26' },
  // TIM-25: sabbatical and long unpaid leave earn leave or not (maternity always counts as service: Maternity Benefit Act).
  'leave.long_absence.accrues': { label: 'Leave is earned during a sabbatical or long unpaid leave', scopes: ['tenant', 'legal_entity'], dated: false, values: ['no', 'yes'], default: 'no' },
  // TIM-23: optional holidays are prorated by the months left after a move to another calendar.
  'leave.optional_holiday.prorate_on_move': { label: 'Prorate optional holidays after a move to another office', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['yes', 'no'], default: 'yes' },
  // TIM-39: people in these designations or departments take a block of consecutive working days off each leave year.
  // Founder (30 Oct 2026): a manager may send a leave request back for changes (with what to change) instead of rejecting it.
  // Answers 3252, 3254, 3256, 3259 (14 Dec 2026).
  'leave.backdated_days': { label: 'People can apply for leave up to this many days back (more needs HR)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['7', '15', '30', '45', '60', '90'], default: '30' },
  'leave.joiner_cutoff_day': { label: 'Joiners after this day of the month get no credit for that month', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', '10', '15', '20', '25'], labels: { off: 'Off: share by days worked' }, default: 'off' },
  'leave.absent_to_leave': { label: 'Absent days at the month lock', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['lop', 'leave_first'], labels: { lop: 'Stay loss of pay', leave_first: 'Taken from leave balance first, then loss of pay' }, default: 'lop' },
  'leave.deduct_order': { label: 'When leave is taken for absent days or late marks, take it from', scopes: ['tenant', 'legal_entity'], dated: false, values: ['casual_first', 'earned_first'], labels: { casual_first: 'Casual leave first, then earned leave', earned_first: 'Earned leave first, then casual leave' }, default: 'casual_first' },
  // Answer 3299 (a): the Bradford absence score, a report and a warning to the approver only, never a penalty.
  'leave.bradford': { label: 'Absence score (Bradford) in leave reports and to approvers', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 3311 (2): the period the score looks back over.
  'leave.bradford.period_days': { label: 'Absence score looks back over', scopes: ['tenant'], dated: false, values: ['90', '180', '365'], labels: { '90': 'The last 3 months', '180': 'The last 6 months', '365': 'The last 12 months' }, default: '365' },
  'leave.bradford.warn_at': { label: 'Warn approvers when the absence score reaches', scopes: ['tenant'], dated: false, values: ['125', '250', '400', '650'], default: '250' },
  'leave.approve_from_email': { label: 'Approvers can approve leave from the email (single-use link)', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'leave.send_back': { label: 'Approvers can send leave back for changes', scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on' },
  // Tier 3 item 88: a quiet strip on My attendance and My leave with the team's average beside one's own (never another
  // person's numbers; hidden when fewer than 3 others).
  'leave.team_compare': { label: "People see their team's average beside their own (hours a day, leave taken)", scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on' },
  'leave.block_leave.required': { label: 'Block leave is required', scopes: ['tenant', 'legal_entity', 'location', 'department', 'designation'], dated: false, values: ['no', 'yes'], default: 'no' },
  'leave.block_leave.days': { label: 'Block leave length (working days in a row)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['5', '10', '15'], default: '10' },
  // Answer 2629: a block may run into the next leave year when it starts within this many days.
  'leave.block_leave.next_year_days': { label: 'A block may run into the next leave year if it starts within (days)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '30', '60', '90'], default: '60' },
  // TIM-42: public-holiday feeds (provider: to decide; dev-fake until then).
  'holiday.feeds': { label: 'Use public-holiday feeds', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  // M02 Q5: regularisations a month with manager approval; beyond that HR approves too.
  'attendance.regularise_monthly_limit': { label: 'Fixes a month with manager approval only', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '2', '3', '4', '5', '6', '8', '10'], default: '4' },
  // TIM-07 / settings 3.5 (19 Oct 2026): work-from-home days a month with manager approval only; beyond that HR approves too.
  'attendance.wfh_monthly_limit': { label: 'Work from home days a month with manager approval only', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '1', '2', '3', '4', '5', '6', '8', '10', '15', '22'], default: '4' },
  // TIM-07 Ot (Nov 2026): overtime asked for ahead of the work. A claim without an approved plan is refused, flagged to
  // the approver ("Not pre-approved"), or allowed; and how far ahead a plan can be asked.
  'attendance.overtime.pre_approval': { label: 'Overtime claimed without pre-approval', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['flag', 'refuse', 'allow'], default: 'flag' },
  'attendance.overtime.plan_ahead_days': { label: 'Overtime can be pre-approved this many days ahead', scopes: ['tenant', 'legal_entity'], dated: false, values: ['7', '15', '30', '60'], default: '30' },
  // TIM-03 / TIM-07 OnDuty (Nov 2026): how far ahead and back on duty can be asked, and whether the manager may send it
  // back for changes instead of turning it down.
  'attendance.on_duty.ahead_days': { label: 'On duty can be asked this many days ahead', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '7', '15', '30', '60', '90'], default: '30' },
  'attendance.on_duty.back_days': { label: 'On duty can be asked this many days back', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '3', '7', '15', '30', '60'], default: '60' },
  // Batch A item 7 (attendance-leave B4, answer 2310): hourly permission, a few hours off on a working day that never uses
  // leave. How many a month and how long each may be; past either limit the request is refused with the reason.
  'attendance.permission.monthly_limit': { label: 'Hourly permissions a month', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '1', '2', '3', '4', '5', '6'], default: '2' },
  'attendance.permission.max_minutes': { label: 'Longest hourly permission (minutes)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['30', '60', '90', '120', '180', '240'], default: '120' },
  'attendance.on_duty.send_back': { label: 'Managers can send on duty back for changes', scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on' },
  // Extra · My attendance today, ChoseWfh (30 Oct 2026): someone outside the office may clock in as work from home on the
  // day; the request goes to their manager as usual, and if it is not approved those punches no longer count.
  // Batch A A9 (answer 2312): each punch is office, remote or unknown; a day with both counts as office (default), remote,
  // or whichever came first.
  'attendance.day_place_rule': { label: 'A day with both office and remote punches counts as', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['office_wins', 'remote_wins', 'first_punch', 'last_punch', 'most_hours', 'office_hours'], labels: { office_wins: 'Office (any office punch)', remote_wins: 'Remote (any remote punch)', first_punch: 'Where the first punch was', last_punch: 'Where the last punch was', most_hours: 'Where most hours were worked', office_hours: 'Office once its hours reach the number below' }, default: 'office_wins' },
  // Answer 3299 (e): with the rule "office hours reach", a mixed day is office when its office hours reach this many.
  'attendance.day_place_office_hours': { label: 'With "office hours reach", a mixed day is office from (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['2', '3', '4', '5', '6'], default: '4' },
  // Answer 3299 (f): late-night hours tracked separately for pay, per location (off: not tracked).
  // Answer 3300 (3): a night shift counts for the shift allowance only after this many hours worked that day (off: any present day).
  'attendance.shift_allowance.min_hours': { label: 'Shift allowance: counted only after this many hours worked on the shift', scopes: ['tenant', 'legal_entity', 'location', 'department'], dated: false, values: ['off', '4', '5', '6', '7', '8'], labels: { off: 'Any day worked' }, default: 'off' },
  // Answer 3300 (4): on the day's first check-in, the shift starting nearest it (within the window) becomes that day's shift; a published roster day is never changed.
  'attendance.auto_shift': { label: 'Shift picked from the check-in time (that day only)', scopes: ['tenant', 'legal_entity', 'location', 'department'], dated: false, values: ['off', '30', '60', '90', '120'], labels: { off: 'Off', '30': 'Within 30 minutes of a shift start', '60': 'Within 1 hour of a shift start', '90': 'Within 1.5 hours of a shift start', '120': 'Within 2 hours of a shift start' }, default: 'off' },
  'attendance.night_hours': { label: 'Late-night hours tracked for pay', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', '21-06', '22-06', '22-05', '23-06'], labels: { off: 'Not tracked', '21-06': '9 pm to 6 am', '22-06': '10 pm to 6 am', '22-05': '10 pm to 5 am', '23-06': '11 pm to 6 am' }, default: 'off' },
  'attendance.wfh_same_day': { label: 'Clock in as work from home on the day (sent for approval)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on' },
  // Extra · My attendance today, ShiftNotStarted: check-in opens this long before the shift starts (any: no limit).
  'attendance.check_in_opens_minutes': { label: 'Check-in opens before the shift starts (minutes)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['any', '15', '30', '60', '90', '120', '180'], default: 'any' },
  // Answers 3301 (1) / 3320 (1): a reminder this long after the shift starts with no check-in, or ends with no check-out (in-app and push, once a shift).
  'attendance.punch_reminder_minutes': { label: 'Remind people who have not checked in or out (minutes after the shift starts or ends)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', '10', '15', '30', '60'], labels: { off: 'Off', '10': '10 minutes', '15': '15 minutes', '30': '30 minutes', '60': '1 hour' }, default: 'off' },
  // Answers 3301 (1) / 3320 (1): the manager hears this much later if the person still has not punched.
  'attendance.punch_reminder_manager_minutes': { label: 'Then tell the manager after a further (minutes)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['15', '30', '60', '120'], default: '30' },
  // Answer 3320 (4): no check-out this many hours after the shift ends clocks the person out at the shift end, flagged to the manager (never overtime by itself).
  'attendance.auto_clock_out_hours': { label: 'Clock people out automatically if they have not, hours after the shift ends', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', '2', '4', '6', '8'], labels: { off: 'Off', '2': '2 hours', '4': '4 hours', '6': '6 hours', '8': '8 hours' }, default: 'off' },
  // Answer 3311 (1) / 3335: absent this many working days in a row (no leave or fix) alerts the manager and HR, who may start the absconding process; the system never starts it.
  'attendance.absence_alert_days': { label: 'Tell the manager and HR when someone is absent this many working days in a row', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', '2', '3', '5', '7'], labels: { off: 'Off', '2': '2 days', '3': '3 days', '5': '5 days', '7': '7 days' }, default: 'off' },
  // M02 §B2 / YX-AT-07: the least rest between two shifts of one person; the roster flags anything shorter. Founder
  // decision 9 Oct 2026: 11 hours by default, company-configurable.
  'attendance.min_rest_hours': { label: 'Least rest between shifts (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['0', '8', '9', '10', '11', '12'], default: '11' },
  // TIM-06 flexi and split shifts (founder 2 Nov 2026): company choices, off by default; existing fixed shifts never change.
  'attendance.shift_types.flexi': { label: 'Flexi shifts (core hours) can be set up', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'attendance.shift_types.split': { label: 'Split shifts (two parts a day) can be set up', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'attendance.flexi.late_from': { label: 'On a flexi shift, late is', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['core_start', 'never'], default: 'core_start' },
  'attendance.flexi.short_by': { label: 'On a flexi shift, the day is short when', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['shift_hours', 'core_hours'], default: 'shift_hours' },
  'attendance.split.min_gap_minutes': { label: 'Shortest gap between the two parts of a split shift (minutes)', scopes: ['tenant'], dated: false, values: ['30', '60', '90', '120', '180'], default: '60' },
  // TIM-05 (founder decision 29 Oct 2026): employees see their team's published roster read-only; off: their own shifts only.
  'roster.staff_see_team': { label: "Employees can see their team's published roster", scopes: ['tenant', 'legal_entity', 'location', 'department'], dated: false, values: ['off', 'on'], default: 'off' },
  // Working-hours limits the roster checks (Factories Act 1948 s.51 / 54 / 56, OSH Code 2020 s.25; a state's shops act
  // may be stricter, so each is per location): hours a day and a week, and the spread-over from start to end of a day.
  'roster.max_daily_hours': { label: 'Most hours of shifts in a day', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['8', '9', '10', '11', '12'], default: '9' },
  'roster.max_weekly_hours': { label: 'Most hours of shifts in a week', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['40', '45', '48', '54', '60'], default: '48' },
  'roster.max_spread_over_hours': { label: 'Longest working day from start to end, breaks included (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['10.5', '12', '13'], default: '10.5' },
  // Factories Act s.52 / shops acts: a weekly off in every week (Monday to Sunday) of the roster.
  'roster.min_weekly_offs': { label: 'Weekly offs each week at least', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['0', '1', '2'], default: '1' },
  // YX-AT-07: a published day that starts within this many hours changes only with a reason, and the person is told at once.
  'roster.change_notice_hours': { label: 'Notice before a published shift changes (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['0', '12', '24', '48', '72'], default: '24' },
  // TIM-35: how an open shift is given: the manager picks from the bids (fair order suggested), or the first eligible claim wins.
  'roster.open_shift_rule': { label: 'Open shifts go to', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['manager_picks', 'first_come'], default: 'manager_picks' },
  // Answer 3320 (2): staff availability; people change the days they cannot work at least this many days ahead (off: not used).
  'roster.availability_notice_days': { label: 'Staff availability: people change the days they cannot work at least (days ahead)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', '0', '3', '7', '14'], labels: { off: 'Not used', '0': 'Any time', '3': '3 days ahead', '7': '7 days ahead', '14': '14 days ahead' }, default: 'off' },
  // Answer 3320 (3): people may give a shift to a teammate (who agrees) or drop it, the manager approving like a swap.
  'roster.giveaway': { label: 'Let people give away a shift (to a teammate, or drop it)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 3320 (3): a shift is dropped (with no teammate taking it) at least this many hours before it starts.
  'roster.giveaway_notice_hours': { label: 'A shift can be dropped up to (hours before it starts)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['12', '24', '48', '72'], default: '24' },
  // TIM-38: a call-out is paid at least this long, however short the work.
  'standby.call_out_minimum_hours': { label: 'A call-out is paid for at least (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['0', '1', '2', '3', '4'], default: '2' },
  // TIM-41: office days a week (0: no hybrid rule), the days everyone is in, and what counts as being in the office.
  'hybrid.office_days': { label: 'Office days a week', scopes: ['tenant', 'legal_entity', 'location', 'department'], dated: false, values: ['0', '1', '2', '3', '4', '5'], default: '0' },
  'hybrid.anchor_days': { label: 'Days everyone is in the office', scopes: ['tenant', 'legal_entity', 'location', 'department'], dated: false, multi: true, values: ['mon', 'tue', 'wed', 'thu', 'fri'], default: '' },
  'hybrid.evidence': { label: 'An office day counts with', scopes: ['tenant', 'legal_entity', 'location', 'department'], dated: false, multi: true, values: ['geofence', 'network', 'kiosk'], default: 'geofence,network,kiosk' },
  // TIM-12 / TIM-14: phone check-in only from the one phone HR approved for the person.
  'attendance.phone_binding': { label: 'Phone check-in only from an approved phone', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', 'on'], default: 'off', guard: 'access.role.manage' },
  // Answer 3347 (b): how long the phone app may hold a punch taken offline before it is too old to sync (the person
  // asks for a regularisation after that). Up to 72 hours (the server's limit for any device).
  'attendance.offline_max_hours': { label: 'A phone may sync a punch taken offline up to (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['12', '24', '48', '72'], default: '72' },
  // Answer 3347: the store app opens locked (fingerprint or face, checked on the phone) and locks again after this long away.
  'attendance.app_biometric': { label: 'The phone app opens with fingerprint or face unlock', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on', guard: 'access.role.manage' },
  'attendance.app_lock_minutes': { label: 'The phone app locks again after (minutes away)', scopes: ['tenant'], dated: false, values: ['1', '5', '15', '30'], default: '5' },
  // Answer 3347 (MASVS-RESILIENCE): a phone the app reports as rooted, jailbroken, an emulator, debugged or hooked: its
  // check-ins are flagged for HR (default) or refused.
  'attendance.device_integrity': { label: 'A check-in from a rooted or tampered phone is', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['flag', 'refuse'], default: 'flag', guard: 'access.role.manage' },
  // Extra · My attendance today · DeviceNotApproved: web clock-in only from a computer HR approved for the person.
  'attendance.web_device_approval': { label: 'Web clock-in only from an approved computer', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', 'on'], default: 'off', guard: 'access.role.manage' },
  // TIM-13: how people identify themselves at a kiosk, and wrong PIN tries before a 15-minute lock.
  'kiosk.methods': { label: 'At a kiosk people sign in with', scopes: ['tenant', 'legal_entity', 'location'], dated: false, multi: true, values: ['pin', 'qr', 'face'], default: 'pin,qr' },
  // TIM-13 (30 Oct 2026): what the kiosk offers besides check-in. Founder: an unknown employee code is refused as unknown
  // (codes are printed on ID cards; the kiosk secret and the rate limit stop probing); a company may hide it again.
  'kiosk.tell_unknown_code': { label: 'Kiosk says when an employee code is unknown', scopes: ['tenant'], dated: false, values: ['yes', 'no'], default: 'yes', guard: 'access.role.manage' },
  'kiosk.leave': { label: 'People can apply leave at a kiosk', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['on', 'off'], default: 'on' },
  'kiosk.training_opens_minutes': { label: 'Training check-in at a kiosk opens this many minutes before the start', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['0', '5', '10', '15', '30', '60'], default: '15' },
  'kiosk.pin_tries': { label: 'Wrong kiosk PIN tries before a 15-minute lock', scopes: ['tenant'], dated: false, values: ['3', '5', '10'], default: '5', guard: 'access.role.manage' },
  // TIM-32 (DPDP Act 2023): location tracking of field staff, only on duty and with consent; how long the trail is kept,
  // how often a moving phone reports, and the least accurate fix kept on the trail.
  'field.tracking': { label: 'Track field staff on duty (with their consent)', scopes: ['tenant', 'legal_entity', 'location', 'department'], dated: false, values: ['off', 'on'], default: 'off' },
  'field.trail_retention_days': { label: 'Keep the location trail for (days)', scopes: ['tenant'], dated: false, values: ['7', '15', '30', '45', '90', '180'], default: '30' },
  'field.ping_minutes': { label: 'A moving phone reports its place every (minutes)', scopes: ['tenant', 'legal_entity', 'location', 'department'], dated: false, values: ['1', '2', '5', '10', '15'], default: '5' },
  'field.max_accuracy_m': { label: 'Ignore places less accurate than (metres)', scopes: ['tenant'], dated: false, values: ['50', '100', '200', '500'], default: '100' },
  // TIM-43: people may connect their calendar or work tools so the timesheet suggests lines (each person opts in).
  // Answers 1732, 1733: a note on every timesheet row with hours, of at least N words, before the week is submitted.
  'timesheet.note.required': { label: 'Timesheet comment: required on every day with hours', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'on' },
  // Answer 1787 (founder change, 13 Nov 2026): the minimum is per day with hours.
  'timesheet.note.min_words_per_day': { label: 'Timesheet comment: at least this many words per day with hours', scopes: ['tenant'], dated: false, values: ['5', '10', '15', '20', '25', '30', '50', '100'], default: '20' },
  // Batch D A14 (answer 2536): the Home nudge when today has no hours, and one reminder the day before the weekly cut-off.
  'timesheet.nudge.daily_from': { label: 'Timesheet: Home nudge when today has no hours, from (off: none)', scopes: ['tenant'], dated: false, values: ['off', '14:00', '15:00', '16:00', '17:00', '18:00'], default: '16:00' },
  'timesheet.reminder.cutoff_day': { label: 'Timesheet: the week is due on (a reminder goes the day before; off: none)', scopes: ['tenant'], dated: false, values: ['off', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], default: 'fri' },
  'timesheet.reminder.time': { label: 'Timesheet: the reminder before the cut-off goes at', scopes: ['tenant'], dated: false, values: ['08:00', '09:00', '10:00', '11:00', '12:00'], default: '10:00' },
  // Answer 3301 (3): at the cut-off (the due day, at the reminder time) a week still in draft with hours is sent for approval.
  // Answer 3300 (6): hours on a holiday or a full day of leave: the approver is told (warn), the week is refused (block) or nothing is said (allow).
  'timesheet.off_day_hours': { label: 'Timesheet: hours on a holiday or a full day of leave', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['warn', 'block', 'allow'], default: 'warn', labels: { warn: 'Allow, and tell the approver', block: 'Refuse the week', allow: 'Allow' } },
  // Answer 3300 (5): a week's hours under the minimum or over the maximum: off (default), told to the approver, or refused; per location.
  'timesheet.week_hours.check': { label: 'Timesheet: a week under the minimum or over the maximum hours', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['off', 'warn', 'block'], default: 'off', labels: { off: 'Not checked', warn: 'Allow, and tell the approver', block: 'Refuse the week' } },
  'timesheet.week_hours.min': { label: 'Timesheet: minimum hours a week (a fifth less for each weekday on holiday or leave)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['none', '20', '25', '30', '35', '37.5', '40', '45'], default: 'none', labels: { none: 'No minimum' } },
  'timesheet.week_hours.max': { label: 'Timesheet: maximum hours a week', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['none', '40', '45', '48', '50', '55', '60', '70'], default: 'none', labels: { none: 'No maximum' } },
  'timesheet.auto_submit': { label: 'Timesheet: send a draft week with hours automatically at the cut-off', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'timesheet.tool_suggestions': { label: 'People may connect calendars and work tools for timesheet suggestions', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], default: 'off' },
  // Founder decision 9 Oct 2026: where the Factories Act / OSH Code covers the place (a factory), approved overtime of the
  // employment categories P07 IN.FACTORIES counts as workers is always paid at the legal rate, never comp-off. Dated.
  // P08 Q4 / YX-LOCK-02: how late an employee may still ask to correct a day of a frozen or locked month (then only HR).
  'payroll.late_request_max_days': { label: 'Late corrections may be asked for up to (days)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['30', '45', '60', '90', '120', '180'], default: '60' },
  // YX-AUD-08: audit is kept at least 8 years (the list never offers less), the last 13 months online.
  // W-013 F-2: ended sessions and the sign-in log; YukthiX keeps them at least a year (the list never offers less, and the
  // database purge refuses under 365 days).
  'auth.sign_in_history.keep_days': { label: 'Keep sign-in history (ended sessions and the sign-in log) for (days)', scopes: ['tenant'], dated: false, values: ['365', '730', '1095', '1825', '2555'], default: '365', guard: 'access.role.manage' },
  'audit.retention_years': { label: 'Keep the audit log for (years)', scopes: ['tenant'], dated: false, values: ['8', '9', '10', '12', '15', '20'], default: '8', guard: 'access.role.manage' },
  // YX-DOC-13: issued pay documents are kept this long, then the file is deleted (a legal hold keeps it).
  // M03 §7.6 / YX-HIS-13 (PAY-2.05): how a change in the middle of a pay period is paid, per change type. Statutory
  // items always follow the legal basis whatever is chosen here.
  // M03 batch 5c (PAY-3.08, 3.12, §9.4): variance threshold, protected net, net rounding, standard hours, one-time review.
  // Enterprise E4 (O20-O22, answers 2653-2655): accounting and costing, on Settings 4.12.
  // Enterprise E3 (answer 2651): a back-dated salary change or joining date drafts arrears worksheets by itself.
  'payroll.arrears.auto_draft': { label: 'Draft arrears by themselves after a back-dated salary change or joining date', scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on', labels: { on: 'On: draft them; payroll still checks and approves each one', off: 'Off: payroll drafts them by hand' } },
  // Answer 3314: a stricter wage-payment day than the law's (rule set IN.WAGEDUE); the run and the payroll home warn past it, never block.
  'payroll.wage_deadline_day': { label: "Warn when a month's wages are not paid by", scopes: ['tenant', 'legal_entity'], dated: false, values: ['law', '1', '3', '5'], labels: { law: "The law's day", '1': 'The 1st of the next month', '3': 'The 3rd of the next month', '5': 'The 5th of the next month' }, default: 'law' },
  'payroll.journal.suspense': { label: 'Pay lines with no ledger account go to the suspense account', scopes: ['tenant', 'legal_entity'], dated: false, values: ['on', 'off'], default: 'on', labels: { on: 'On: park them there and let the journal go to the books', off: 'Off: refuse the export until every line is mapped' } },
  'payroll.costing.split': { label: 'Split each person\'s payroll cost by', scopes: ['tenant', 'legal_entity'], dated: false, values: ['cost_centre', 'project_hours'], default: 'cost_centre', labels: { cost_centre: 'Cost centre (from the job)', project_hours: 'Project hours (approved timesheets, else allocations)' } },
  'payroll.journal.format': { label: 'Journal export format', scopes: ['tenant', 'legal_entity'], dated: false, values: ['csv', 'tally', 'zoho', 'sap', 'oracle'], default: 'csv', labels: { csv: 'CSV', tally: 'Tally (XML)', zoho: 'Zoho Books (CSV)', sap: 'SAP (flat file)', oracle: 'Oracle GL (interface CSV)' } },
  'payroll.variance_threshold_pct': { label: 'Ask to confirm a net pay change above (%)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['5', '10', '15', '20', '25'], default: '10' },
  // Founder answer 2 (2 Nov 2026): approving PAY-25 "Request access" gives read-only payroll reports for this many days.
  'payroll.reports_access.days': { label: 'Payroll reports access given on request lasts (days)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['7', '30', '60', '90', '180', '365'], default: '90' },
  'payroll.protected_net_percent': { label: 'Recoveries leave at least this share of gross pay (%)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '10', '20', '25', '30', '40', '50'], default: '0' },
  // Answer 3300 (7): people may be paid in another currency (pay is always worked out in rupees; the payslip adds the net in that currency).
  // Answer 3300 (1) / 3247: Pause, a status with a company reason; what pay, leave credits and sign-in do during it.
  'people.pause.enabled': { label: 'HR can pause an employee (sabbatical, suspension and similar)', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off', labels: { off: 'Off', on: 'On' } },
  'people.pause.reasons': { label: 'Reasons for a pause (comma list)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Sabbatical,Long absence,Suspension,Career break' },
  'people.pause.pay': { label: 'Days on pause are', scopes: ['tenant'], dated: false, values: ['unpaid', 'paid'], default: 'unpaid', labels: { unpaid: 'Unpaid', paid: 'Paid as usual' } },
  'people.pause.accrues': { label: 'Leave is earned during a pause', scopes: ['tenant'], dated: false, values: ['no', 'yes'], default: 'no', labels: { no: 'No', yes: 'Yes' } },
  'people.pause.access': { label: 'Sign-in during a pause', scopes: ['tenant'], dated: false, values: ['keep', 'pause'], default: 'keep', labels: { keep: 'Keeps working', pause: 'Stopped until the day back' } },
  // Answer 3300 (11): the company's course categories (a comma list HR edits).
  'learning.categories': { label: 'Course categories (comma list)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Compliance,Technical,Leadership,Soft skills,Safety,Onboarding' },
  // Answer 3300 (10): a private locker for each person's own files (HR sees only the count), and its size cap.
  'documents.locker.enabled': { label: 'Private locker for personal files', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off', labels: { off: 'Off', on: 'On' } },
  'documents.locker.max_mb': { label: 'Private locker: space for each person (MB)', scopes: ['tenant'], dated: false, values: ['10', '25', '50', '100'], default: '25' },
  'payroll.pay_currency.enabled': { label: 'Pay some people in another currency', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], default: 'off' },
  // Answer 3300 (8): the kinds of pay change HR picks from (a comma list; HR edits it).
  'payroll.revision.reasons': { label: 'Kinds of pay change (comma list)', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 600 }, default: 'Annual hike,Promotion,Mid-year revision,Adjustment,Correction' },
  'payroll.net_rounding': { label: 'Round net pay', scopes: ['tenant', 'legal_entity'], dated: false, values: ['none', 'rupee'], default: 'rupee' },
  // Founder decisions 5g-D4 / 5g-D5 (M03 §19.9): the daily rate leave encashment is paid at, and whether an unserved
  // resignation notice is recovered in the F&F (HR can still waive it for one person, with a reason).
  'payroll.leave_encashment_basis': { label: 'Leave encashment is paid on', scopes: ['tenant', 'legal_entity'], dated: false, values: ['basic_da', 'gross'], default: 'basic_da' },
  'payroll.notice_shortfall': { label: 'An unserved notice period is', scopes: ['tenant', 'legal_entity'], dated: false, values: ['recover', 'waive'], default: 'recover' },
  'payroll.standard_daily_hours': { label: 'Standard hours a day (for hourly rates and cost rates)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['8', '8.5', '9'], default: '8' },
  // PAY-4.05 (YX-NTF-15): payslips by email as a password-protected PDF (no amounts in the email); off unless the company turns it on.
  // Batch 5e (§8.5, §8.6): the employee picks the regime until this day of the tax year; proofs are sent between the
  // window's opening and the proof cut-off (after it only verified amounts count).
  'tax.regime_cutoff': { label: 'Employees choose their tax regime until (day of the tax year)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['04-30', '05-31', '06-30', '07-31'], default: '05-31' },
  'tax.proof_window_opens': { label: 'Tax proof window opens', scopes: ['tenant', 'legal_entity'], dated: false, values: ['10-01', '11-01', '12-01', '01-01', '01-15'], default: '01-01' },
  'tax.proof_cutoff': { label: 'Tax proof cut-off', scopes: ['tenant', 'legal_entity'], dated: false, values: ['01-31', '02-15', '02-28', '03-15'], default: '02-28' },
  'payroll.payslip_email': { label: 'Email payslips as password-protected PDFs', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], default: 'off' },
  'payroll.one_time_review_above': { label: 'One-time pay above this amount needs approval', scopes: ['tenant', 'legal_entity'], dated: false, values: ['none', '10000', '25000', '50000', '100000'], default: '50000' },
  // Founder decision 8 (29 Oct 2026): a loan or advance is capped at months of gross pay, and only after probation by default.
  // B8/E5 (founder answer 2406): what happens to a flexible benefit balance left unclaimed at the end of the tax year: paid
  // as taxable salary in March (the default) or carried into the next year. At exit it is always paid.
  'benefits.fbp.unclaimed': { label: 'Unclaimed flexible benefit balance at year end', scopes: ['tenant'], dated: false, values: ['pay', 'carry'], default: 'pay' },
  'payroll.loan.max_gross_months': { label: 'A loan or advance may be at most (months of gross pay)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['none', '1', '2', '3', '4', '6', '12'], default: '2' },
  'payroll.loan.after_probation': { label: 'Who may ask for a loan or advance', scopes: ['tenant', 'legal_entity'], dated: false, values: ['confirmed', 'everyone'], default: 'confirmed' },
  // Founder answer 1 (30 Oct 2026): the yearly interest rate is the company's, per loan type; employees never type it.
  // Interest-free by default (no perquisite question); the rate in force on the day of the request is kept on the loan.
  'payroll.loan.interest_rate.advance': { label: 'Interest on a salary advance (% a year)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '4', '5', '6', '7', '7.5', '8', '8.5', '9', '10', '12'], default: '0' },
  'payroll.loan.interest_rate.loan': { label: 'Interest on a personal loan (% a year)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['0', '4', '5', '6', '7', '7.5', '8', '8.5', '9', '10', '12'], default: '0' },
  // PAY-24 statutory bonus (Payment of Bonus Act, 1965; founder rule: policy is configurable). Defaults are the Act's
  // values; a company may only be more generous (a higher limit or ceiling, fewer days), never below the Act.
  'payroll.bonus.year_start_month': { label: 'The bonus accounting year starts in (month number)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], default: '4' },
  'payroll.bonus.eligibility_wage': { label: 'Bonus is paid to people whose wage a month is at most (₹)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['21000', '25000', '30000', '35000', '40000', '50000'], default: '21000' },
  'payroll.bonus.calculation_ceiling': { label: 'Bonus is worked out on the wage up to (₹ a month, or the minimum wage if higher)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['7000', '10000', '15000', '21000'], default: '7000' },
  'payroll.bonus.min_rate': { label: 'Lowest bonus rate (%)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['8.33', '10', '12', '15', '20'], default: '8.33' },
  'payroll.bonus.max_rate': { label: 'Highest bonus rate (%)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['8.33', '10', '12', '15', '20'], default: '20' },
  // Answer 3305 (13): a change to the bonus rates applies at once (default), or from the next bonus year (the year's rates are kept).
  'payroll.bonus.rate_lock': { label: 'A change to the bonus rates applies', scopes: ['tenant', 'legal_entity'], dated: false, values: ['now', 'year'], labels: { now: 'At once, to bonuses not yet approved', year: 'From the next bonus year' }, default: 'now' },
  'payroll.bonus.min_working_days': { label: 'Working days in the year needed for bonus', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '15', '30'], default: '30' },
  'payroll.bonus.min_amount': { label: 'Least bonus for a whole year (₹)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['100', '500', '1000'], default: '100' },
  'payroll.bonus.allocable_percent': { label: 'Allocable surplus is this share of the available surplus (%)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['60', '67'], default: '60' },
  'payroll.bonus.carry_years': { label: 'Set-on and set-off are carried for (years)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['4'], default: '4' },
  // Founder 30 Oct 2026 (last 10, item 1): which day's salary rate the s.2(13) eligibility test uses each month.
  'payroll.bonus.eligibility_rate_on': { label: 'Bonus eligibility uses the salary rate on', scopes: ['tenant', 'legal_entity'], dated: false, values: ['last_day', 'first_day', 'highest_in_month'], default: 'last_day' },
  'payroll.bonus.due_months': { label: 'Bonus is paid within (months after the year end)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['1', '2', '3', '4', '5', '6', '7', '8'], default: '8' },
  'payroll.mid_period.join': { label: 'Joining in the middle of a month is paid', scopes: ['tenant', 'legal_entity'], dated: false, values: ['segments', 'cutoff', 'next_month_arrears'], default: 'segments' },
  'payroll.mid_period.exit': { label: 'Leaving in the middle of a month is paid', scopes: ['tenant', 'legal_entity'], dated: false, values: ['segments', 'cutoff'], default: 'segments' },
  'payroll.mid_period.revision': { label: 'A pay change in the middle of a month is paid', scopes: ['tenant', 'legal_entity'], dated: false, values: ['segments', 'cutoff', 'next_month_arrears'], default: 'segments' },
  'payroll.mid_period.cutoff_day': { label: 'Whole-month cut-off day (changes after it are paid next month)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['10', '15', '20', '25'], default: '15' },
  'payroll.document_retention_years': { label: 'Keep issued pay documents for (years)', scopes: ['tenant', 'legal_entity'], dated: false, values: ['8', '10', '12', '15'], default: '8', guard: 'access.role.manage' },
  // Time ops (29 Oct 2026, TIM-11): who closes an attendance month. one_step: whoever holds attendance.lock locks it.
  // two_step: HR (attendance.lock) sends it, then payroll (attendance.lock.approve) approves the lock; never the same person.
  'attendance.lock_flow': { label: 'Locking an attendance month', scopes: ['tenant', 'legal_entity'], dated: false, values: ['one_step', 'two_step'], default: 'one_step' },
  // TIM-03 / §B6: late marks a month that cost nothing, and what each late mark over them costs in unpaid days.
  // Batch A B6 (answer 2316): the roster's bulk change sets these per person from the 1st of a month (employee rows carry
  // valid_from and apply from that month only).
  'attendance.late_marks_free': { label: 'Late marks a month without a deduction', scopes: ['employee', 'tenant', 'legal_entity', 'location'], dated: false, values: ['0', '1', '2', '3', '4', '5', '6'], default: '3' },
  // Answer 3251: the late-mark penalty takes leave first, then pay (HR chooses).
  'attendance.late_penalty_takes': { label: 'The late-mark penalty is taken from', scopes: ['employee', 'tenant', 'legal_entity', 'location'], dated: false, values: ['leave_first', 'pay'], labels: { leave_first: 'Leave balance first, then pay', pay: 'Pay only' }, default: 'leave_first' },
  'attendance.late_mark_penalty': { label: 'Each late mark over the free ones costs (days of pay)', scopes: ['employee', 'tenant', 'legal_entity', 'location'], dated: false, values: ['0', '0.5', '1'], default: '0' },
  // Batch C item 16 (answers 2507, 2508): the Short hours and Breaks reports. Bands of worked time on days short of
  // the shift (default under 4 h, 4-6 h, 6-8 h), and what counts as frequent breaks (more than 3, or 60+ minutes a day).
  'attendance.short_hours.band1': { label: 'Short day: the shortest band is worked time under (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['2', '3', '4', '5'], default: '4' },
  'attendance.short_hours.band2': { label: 'Short day: the middle band ends at (hours)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['5', '6', '7'], default: '6' },
  'attendance.short_hours.band3': { label: 'Short day: the longest band ends at (hours; a full day from here)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['7', '8', '9'], default: '8' },
  'attendance.frequent_breaks.count': { label: 'Frequent breaks: more breaks than this in a day', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['2', '3', '4', '5', '6'], default: '3' },
  'attendance.frequent_breaks.minutes': { label: 'Frequent breaks: or breaks adding up to at least (minutes a day)', scopes: ['tenant', 'legal_entity', 'location'], dated: false, values: ['30', '45', '60', '90', '120'], default: '60' },
  // TIM-36: presence-based attendance on work-from-home days (desktop app / Teams presence), only with each person's consent.
  // Roll-call fix (coordinator, 9 Dec 2026): someone whose latest punch is a check-in counts as on site, across midnight,
  // for at most this long (a forgotten check-out does not keep a person on the fire roll-call for ever).
  'attendance.rollcall_hours': { label: 'Fire roll-call: a check-in with no check-out counts as on site for (hours)', scopes: ['tenant', 'location'], dated: false, values: ['8', '12', '16', '24', '36', '48'], default: '24' },
  'attendance.presence': { label: 'Presence-based attendance on work-from-home days', scopes: ['tenant', 'legal_entity'], dated: false, values: ['off', 'on'], default: 'off' },
  'attendance.factories_act': {
    label: 'Factories Act (overtime is paid at the legal rate)',
    scopes: ['tenant', 'legal_entity', 'location', 'department', 'employment_type'],
    dated: true,
    values: ['covered', 'not_covered'],
    default: 'not_covered',
  },
  'attendance.missing_punch_effect': {
    label: 'Missing punches',
    scopes: ['tenant', 'legal_entity', 'location', 'department', 'employment_type'],
    dated: true,
    values: ['block_payroll_approval', 'warning_only'],
    default: 'block_payroll_approval',
  },
};

export interface SettingRow {
  id: string;
  scopeType: string;
  scopeId: string;
  value: unknown;
  /** YYYY-MM-DD, dated keys only. */
  validFrom: string | null;
}

export type ScopeContext = Partial<Record<ScopeType, string>>;

export interface Resolved {
  value: unknown;
  /** Where the value comes from (YX-ORG-12): the override row, or the product default. */
  source: { scopeType: ScopeType; scopeId: string; validFrom: string | null; settingId: string } | { scopeType: 'default' };
}

/**
 * The most specific override for `context` (YX-ORG-18). For a dated key, only rows in force on `asOf`
 * count, the latest valid_from winning within a scope.
 */
/**
 * Founder answer 151: each location's own attendance.factories_act value in force on `today` (dated: the latest from on
 * or before it), so the pages can say "mark it as a registered factory" or "no longer needed".
 */
export function locationValuesInForce(rows: readonly { scopeType: string; scopeId: string; value: unknown; validFrom: string | null }[], today: string): Map<string, string> {
  const best = new Map<string, { value: string; validFrom: string }>();
  for (const r of rows)
    if (r.scopeType === 'location' && r.validFrom !== null && r.validFrom <= today && (!best.has(r.scopeId) || best.get(r.scopeId)!.validFrom < r.validFrom)) best.set(r.scopeId, { value: String(r.value), validFrom: r.validFrom });
  return new Map([...best].map(([k, v]) => [k, v.value]));
}

export function resolveSetting(def: SettingDef, rows: readonly SettingRow[], context: ScopeContext, asOf: string | null): Resolved {
  for (const scopeType of SCOPE_ORDER) {
    const scopeId = context[scopeType];
    if (!scopeId || !def.scopes.includes(scopeType)) continue;
    // An undated setting's row may still carry valid_from (B6's per-person penalty policy): it applies from that date only.
    const candidates = rows.filter((r) => r.scopeType === scopeType && r.scopeId === scopeId && (def.dated ? r.validFrom !== null && asOf !== null && r.validFrom <= asOf : r.validFrom === null || asOf === null || r.validFrom <= asOf));
    if (candidates.length === 0) continue;
    const row = candidates.reduce((a, b) => ((a.validFrom ?? '') >= (b.validFrom ?? '') ? a : b));
    return { value: row.value, source: { scopeType, scopeId, validFrom: row.validFrom, settingId: row.id } };
  }
  return { value: def.default, source: { scopeType: 'default' } };
}
