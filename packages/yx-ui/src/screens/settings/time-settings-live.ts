// Settings S-2 (founder answers 1323, 1324): the drawn Time & Leave pages made live with the company's settings. Every
// setting that worked with its starter value but had no screen now has a field on its drawn page, marked "Starter
// default" until HR changes it; a legal floor or ceiling comes from the country's rule set and blocks saving, naming the
// Act. The drawn links to the live editors (shifts, leave types, holidays...) stay; drawn fields with no setting behind
// them yet are left out until their slice. Values are read from GET /org/settings and saved with PUT /org/settings.
// 3.11's one hidden setting (timesheet.tool_suggestions) is on the Projects settings page (projects-live.ts).
import type { LastChange, SettingDef, SettingsPageDef, SettingValue } from './settings-types';

/** One registry entry as GET /org/settings sends it. */
export interface RegistryDef {
  label: string;
  values: readonly string[];
  default: string;
  labels?: Record<string, string>;
  multi?: true;
  guard?: string;
  /** Dated (S-4): a change applies from today; earlier days keep the old value. */
  dated?: boolean;
  /** Where it may have values of its own (registry scopes: tenant, legal_entity, location, employment_type, grade...). */
  scopes?: readonly string[];
  /** Short text HR writes (one thing a line), up to this many characters. */
  text?: { maxLength: number };
}

export interface TimeSettingsData {
  registry: Record<string, RegistryDef>;
  /** The company-wide value of each key that has one (others use the starter default). */
  company: Record<string, string>;
  /** Keys with values of their own somewhere below the company (a legal entity, a location...), as how many places. */
  elsewhere: Record<string, number>;
  limits: Record<string, { min?: number; max?: number; act: string }>;
  /** Viewer holds org.settings.manage (company-wide). */
  canEdit: boolean;
  /** Viewer also holds the access key a guarded setting needs (phone binding, kiosk PIN tries). */
  canGuard: boolean;
  lastChange: { by: string; at: string; what: string } | null;
  /**
   * Settings S-7 (answer 1484): "Different for" on the page. The places a value of its own may be set for (entities,
   * locations, employment types, grades), and the values of their own already set, by key.
   */
  scopes?: { label: string; type: string; id: string }[];
  byScope?: Record<string, { scope: string; value: string; validFrom: string | null; note?: string }[]>;
}

/**
 * `list` (answer 2123): a comma-list setting shown as a table, one row a value (the first column), with the drawn column
 * names; the page saves the rows back as the comma list (timeSettingsListChanges).
 */
type Place = { section: string; key: string; synonyms?: string[]; list?: { columns: string[]; addLabel: string; helper?: string }; /** A warning shown while the setting has this value (answer 3233). */ warn?: Record<string, string> };
/** Drawn page → the settings on it, in the drawn section they belong to (a section not drawn is added after). */
export const TIME_SETTINGS: Record<string, { links: string[]; settings: Place[] }> = {
  '3.2': {
    links: ['checkin.geofence', 'checkin.devices'],
    settings: [
      { section: 'Check-in methods', key: 'attendance.check_in_opens_minutes', synonyms: ['early check-in'] },
      // Answers 3301 (1) / 3320 (1): a reminder this long after the shift starts with no check-in, or ends with no check-out (in-app and push, once a shift).
      { section: 'Check-in methods', key: 'attendance.punch_reminder_minutes', synonyms: ['punch reminder', 'missed punch', 'forgot to check in'] },
      // Answers 3301 (1) / 3320 (1): the manager hears this much later if the person still has not punched.
      { section: 'Check-in methods', key: 'attendance.punch_reminder_manager_minutes', synonyms: ['manager alert'] },
      // Answer 3320 (4): no check-out this many hours after the shift ends clocks the person out at the shift end, flagged to the manager (never overtime by itself).
      { section: 'Check-in methods', key: 'attendance.auto_clock_out_hours', synonyms: ['auto clock-out', 'forgot to check out'] },
      { section: 'Device binding', key: 'attendance.phone_binding', synonyms: ['device binding', 'buddy punching'] },
      // Answer 3347 (b): how long the phone app may hold a punch taken offline.
      { section: 'Device binding', key: 'attendance.offline_max_hours', synonyms: ['offline punch', 'sync'] },
      // Answer 3347: a check-in from a rooted or tampered phone is flagged for HR or refused.
      { section: 'Device binding', key: 'attendance.device_integrity', synonyms: ['rooted', 'jailbreak', 'emulator'] },
      // Answer 3347: the phone app's fingerprint or face lock, and how soon it locks again.
      { section: 'Device binding', key: 'attendance.app_biometric', synonyms: ['fingerprint', 'face unlock', 'app lock'] },
      { section: 'Device binding', key: 'attendance.app_lock_minutes', synonyms: ['app lock', 'timeout'] },
      { section: 'Shared kiosk', key: 'kiosk.methods' },
      { section: 'Shared kiosk', key: 'kiosk.training_opens_minutes' },
      { section: 'Shared kiosk', key: 'kiosk.pin_tries' },
      { section: 'Field staff tracking', key: 'field.tracking', synonyms: ['gps', 'location trail'] },
      { section: 'Field staff tracking', key: 'field.ping_minutes' },
      { section: 'Field staff tracking', key: 'field.max_accuracy_m' },
      { section: 'Field staff tracking', key: 'field.trail_retention_days' },
    ],
  },
  '3.3': {
    links: ['shift.editor', 'roster.editor'],
    settings: [
      { section: 'Working-hour limits', key: 'roster.max_daily_hours', synonyms: ['daily hours'] },
      { section: 'Working-hour limits', key: 'roster.max_weekly_hours', synonyms: ['weekly hours', '48 hours'] },
      { section: 'Working-hour limits', key: 'roster.max_spread_over_hours', synonyms: ['spread-over'] },
      { section: 'Working-hour limits', key: 'attendance.min_rest_hours', synonyms: ['rest between shifts'] },
      { section: 'Overtime policy', key: 'attendance.overtime.pre_approval', synonyms: ['ot'] },
      { section: 'Overtime policy', key: 'standby.call_out_minimum_hours', synonyms: ['on call', 'standby'] },
      // Answer 3299 (f).
      { section: 'Overtime policy', key: 'attendance.night_hours', synonyms: ['night', 'late-night', 'night allowance'] },
      // Answer 3300 (3): a night shift counts for the shift allowance only after this many hours worked.
      { section: 'Overtime policy', key: 'attendance.shift_allowance.min_hours', synonyms: ['shift allowance', 'night shift allowance', 'minimum hours'] },
      { section: 'Patterns and roster', key: 'roster.change_notice_hours' },
      // Answer 3300 (4): the day's first check-in picks the nearest shift, that day only (a published roster day stays).
      { section: 'Patterns and roster', key: 'attendance.auto_shift', synonyms: ['automatic shift', 'auto shift', 'shift from check-in'] },
      { section: 'Patterns and roster', key: 'roster.open_shift_rule' },
      // Answer 3320 (2): staff availability; people change the days they cannot work at least this many days ahead (off: not used).
      { section: 'Patterns and roster', key: 'roster.availability_notice_days', synonyms: ['availability', 'unavailable', 'cannot work'] },
      // Answer 3320 (3): people may give a shift to a teammate (who agrees) or drop it, the manager approving like a swap.
      { section: 'Patterns and roster', key: 'roster.giveaway', synonyms: ['give away', 'drop shift', 'shift pool'] },
      // Answer 3320 (3): a shift is dropped (with no teammate taking it) at least this many hours before it starts.
      { section: 'Patterns and roster', key: 'roster.giveaway_notice_hours', synonyms: ['drop notice'] },
      // S-7 (answer 1321): from Company rules.
      { section: 'Flexi and split shifts', key: 'attendance.shift_types.flexi', synonyms: ['flexi'] },
      { section: 'Flexi and split shifts', key: 'attendance.shift_types.split', synonyms: ['split shift'] },
      { section: 'Flexi and split shifts', key: 'attendance.flexi.late_from' },
      { section: 'Flexi and split shifts', key: 'attendance.flexi.short_by' },
      { section: 'Flexi and split shifts', key: 'attendance.split.min_gap_minutes' },
    ],
  },
  // S-7 (answer 1321): 3.1 Attendance modes, from Company rules.
  '3.1': {
    links: [],
    settings: [
      { section: 'Attendance', key: 'attendance.mode', synonyms: ['attendance mode'] },
      // Answer 3301 (2).
      { section: 'Attendance', key: 'attendance.assumed_present_people', synonyms: ['assumed present', 'named people', 'no punch'], list: { columns: ['Employee code'], addLabel: 'Add person', helper: 'These people are paid as present without punches, whatever the attendance mode of their group. HR enters their unpaid days.' } },
      // Answer 3311 (1) / 3335: absent this many working days in a row (no leave or fix) alerts the manager and HR, who may start the absconding process; the system never starts it.
      { section: 'Attendance', key: 'attendance.absence_alert_days', synonyms: ['absent in a row', 'consecutive absence', 'absconding alert'] },
      { section: 'Attendance', key: 'attendance.missing_punch_effect', synonyms: ['missing punch'] },
      { section: 'Attendance', key: 'attendance.factories_act', synonyms: ['factories act'] },
      { section: 'Attendance', key: 'attendance.rollcall_hours', synonyms: ['roll-call', 'fire', 'evacuation', 'on site'] },
      // Answer 3300 (6): hours booked on a holiday or a full day of leave (per location).
      { section: 'Timesheets', key: 'timesheet.off_day_hours', synonyms: ['holiday hours', 'leave day hours', 'timesheet on leave'] },
      // Answer 3300 (5): the week's minimum and maximum hours, off by default (per location).
      { section: 'Timesheets', key: 'timesheet.week_hours.check', synonyms: ['minimum hours', 'maximum hours', 'weekly hours'] },
      { section: 'Timesheets', key: 'timesheet.week_hours.min', synonyms: ['minimum hours'] },
      { section: 'Timesheets', key: 'timesheet.week_hours.max', synonyms: ['maximum hours'] },
    ],
  },
  '3.4': { links: [], settings: [{ section: 'Location defaults', key: 'roster.min_weekly_offs', synonyms: ['weekly holiday', 'day off'] }] },
  '3.5': {
    links: [],
    settings: [
      { section: 'Late penalty', key: 'attendance.late_mark_penalty', synonyms: ['late coming', 'late marks'] },
      // Answer 3251: leave first by default, pay only when HR chooses.
      { section: 'Late penalty', key: 'attendance.late_penalty_takes', synonyms: ['late penalty leave', 'deduct leave'] },
      // Batch C item 16: the Short hours and Breaks reports.
      { section: 'Short hours and breaks', key: 'attendance.short_hours.band1', synonyms: ['short hours', 'negligence', 'under hours'] },
      { section: 'Short hours and breaks', key: 'attendance.short_hours.band2' },
      { section: 'Short hours and breaks', key: 'attendance.short_hours.band3' },
      { section: 'Short hours and breaks', key: 'attendance.frequent_breaks.count', synonyms: ['breaks', 'frequent breaks'] },
      { section: 'Short hours and breaks', key: 'attendance.frequent_breaks.minutes' },
      { section: 'Regularisation', key: 'attendance.regularise_monthly_limit', synonyms: ['missed punch', 'attendance fix'] },
      { section: 'WFH and on-duty', key: 'attendance.wfh_monthly_limit', synonyms: ['work from home'] },
      { section: 'WFH and on-duty', key: 'attendance.wfh_same_day' },
      { section: 'WFH and on-duty', key: 'attendance.day_place_rule', synonyms: ['office or remote', 'hybrid', 'remote'] },
      // Answer 3299 (e).
      { section: 'WFH and on-duty', key: 'attendance.day_place_office_hours', synonyms: ['office hours', 'office or remote'] },
      { section: 'WFH and on-duty', key: 'attendance.presence' },
      { section: 'WFH and on-duty', key: 'attendance.on_duty.ahead_days', synonyms: ['od'] },
      { section: 'WFH and on-duty', key: 'attendance.on_duty.back_days' },
      { section: 'WFH and on-duty', key: 'attendance.on_duty.send_back' },
      { section: 'Hourly permission', key: 'attendance.permission.monthly_limit', synonyms: ['permission', 'short leave', 'hours off'] },
      { section: 'Hourly permission', key: 'attendance.permission.max_minutes' },
    ],
  },
  '3.6': {
    links: ['leave.type_editor', 'leave.year_end_wizard'],
    settings: [
      // Answer 3233: the earned-leave law; the old Factories Act rule shows a warning.
      { section: 'Leave law', key: 'leave.earned_law', synonyms: ['osh code', 'factories act', 'earned leave law', '180 days', '240 days'], warn: { factories: 'The Factories Act 1948 was replaced by the OSH Code 2020 on 21 Nov 2025. The 240-day rule may not meet current law: under the OSH Code, 180 days worked earns leave and refused leave carries forward.' } },
      { section: 'Request rules', key: 'leave.notice_days.default', synonyms: ['notice', 'apply ahead'] },
      { section: 'Request rules', key: 'leave.on_behalf.approval' },
      { section: 'Request rules', key: 'leave.send_back' },
      // Answers 3254 and 3259.
      { section: 'Request rules', key: 'leave.backdated_days', synonyms: ['backdated', 'past leave', 'apply back'] },
      { section: 'Request rules', key: 'leave.approve_from_email', synonyms: ['email approval', 'approve by email'] },
      // Answers 3256 and 3252.
      { section: 'Crediting and absence', key: 'leave.joiner_cutoff_day', synonyms: ['joiner', 'new joiner', 'pro-rata', 'pro rata'] },
      { section: 'Crediting and absence', key: 'leave.absent_to_leave', synonyms: ['absent', 'loss of pay', 'lop', 'auto deduct'] },
      { section: 'Crediting and absence', key: 'leave.deduct_order', synonyms: ['deduct order'] },
      // Answer 3299 (a): off by default; a report and a warning, never a penalty.
      { section: 'Absence score', key: 'leave.bradford', synonyms: ['bradford', 'absence score', 'absenteeism'] },
      { section: 'Absence score', key: 'leave.bradford.warn_at', synonyms: ['bradford'] },
      // Answer 3311 (2).
      { section: 'Absence score', key: 'leave.bradford.period_days', synonyms: ['bradford', 'absence period'] },
      // Tier 3 item 88: the team's average beside one's own on My attendance and My leave.
      { section: 'What people see', key: 'leave.team_compare', synonyms: ['team average', 'me vs team', 'compare'] },
      { section: 'Year end', key: 'leave.encashment.window', synonyms: ['encashment', 'cash in'] },
      { section: 'Year end', key: 'leave.year_end.encash_excess' },
      { section: 'Year end', key: 'leave.liability.divisor', synonyms: ['leave liability'] },
      { section: 'Company choices', key: 'leave.probation.leave', synonyms: ['probation'] },
      { section: 'Company choices', key: 'leave.comp_off.claim_within_days', synonyms: ['comp-off', 'compensatory off'] },
      { section: 'Company choices', key: 'leave.comp_off.expiry_days', synonyms: ['comp-off'] },
      { section: 'Company choices', key: 'leave.comp_off.auto_from_roster', synonyms: ['comp-off', 'roster'] },
      { section: 'Company choices', key: 'leave.overview.no_leave_days', synonyms: ['no leave taken', 'team overview'] },
      // Tier 3 item 90 (answer 2748): each person's private calendar link (Me › Calendar link).
      { section: 'Company choices', key: 'leave.calendar_feed', synonyms: ['calendar', 'calendar sync', 'ics', 'google calendar', 'outlook'] },
      { section: 'Company choices', key: 'leave.block_leave.days' },
      { section: 'Company choices', key: 'leave.block_leave.next_year_days', synonyms: ['block leave', 'next year'] },
    ],
  },
  '3.8': { links: ['holiday.calendar_editor', 'holiday.feed'], settings: [{ section: 'Rules', key: 'leave.optional_holiday.prorate_on_move', synonyms: ['optional holiday', 'transfer'] }] },
  '3.9': {
    links: [],
    settings: [
      { section: 'Leave year', key: 'leave.year_start_month', synonyms: ['financial year', 'calendar year'] },
      { section: 'Blackout dates', key: 'leave.block_dates.mode', synonyms: ['blackout'] },
    ],
  },
};

/**
 * Settings S-3 (answers 1323 to 1325): the Payroll & Statutory pages built the same way. Their changes wait for a second
 * person while "Payroll setting changes need a second person" is on (the API decides; the page says so).
 */
export const PAY_SETTINGS: Record<string, { links: string[]; settings: Place[] }> = {
  '4.3': {
    links: [],
    settings: [
      { section: 'Calculation', key: 'payroll.variance_threshold_pct', synonyms: ['variance', 'net pay change'] },
      { section: 'Calculation', key: 'payroll.net_rounding', synonyms: ['rounding'] },
      { section: 'Calculation', key: 'payroll.standard_daily_hours', synonyms: ['hourly rate'] },
      { section: 'Calculation', key: 'payroll.leave_encashment_basis', synonyms: ['encashment'] },
      { section: 'Recoveries and protected net', key: 'payroll.protected_net_percent', synonyms: ['recovery', 'deduction cap'] },
      { section: 'Recoveries and protected net', key: 'payroll.notice_shortfall', synonyms: ['notice pay', 'notice recovery'] },
      { section: 'One-time pay and holds', key: 'payroll.one_time_review_above', synonyms: ['bonus approval', 'one-time pay'] },
      // Answer 3300 (7): some people paid in another currency (pay still worked out in rupees).
      { section: 'Pay in another currency', key: 'payroll.pay_currency.enabled', synonyms: ['foreign currency', 'USD salary', 'currency', 'expat'] },
      // Answer 3300 (8): the kinds of pay change HR picks from when changing pay.
      { section: 'Salary changes', key: 'payroll.revision.reasons', synonyms: ['revision reason', 'hike', 'increment type'], list: { columns: ['Kind of pay change'], addLabel: 'Add kind' } },
      { section: 'Mid-month changes', key: 'payroll.mid_period.join', synonyms: ['joiner', 'proration'] },
      { section: 'Mid-month changes', key: 'payroll.mid_period.exit', synonyms: ['leaver', 'proration'] },
      { section: 'Mid-month changes', key: 'payroll.mid_period.revision', synonyms: ['increment', 'arrears'] },
      { section: 'Mid-month changes', key: 'payroll.mid_period.cutoff_day', synonyms: ['cut-off'] },
      { section: 'Back-dated pay', key: 'payroll.arrears.auto_draft', synonyms: ['arrears', 'back-dated', 'retro pay'] },
      // Answer 3314: a stricter wage-payment day than the law's (rule set IN.WAGEDUE); the run and the payroll home warn past it, never block.
      { section: 'Paying wages on time', key: 'payroll.wage_deadline_day', synonyms: ['wage deadline', 'pay by', 'Code on Wages', 'late wages'] },
      { section: 'Changes to these settings', key: 'payroll.settings.second_person', synonyms: ['second approver', 'maker checker', 'four eyes'] },
      { section: 'Changes to these settings', key: 'payroll.settings.lapse_days', synonyms: ['expire', 'pending change'] },
    ],
  },
  '4.4': {
    links: ['payslip.editor'],
    settings: [
      { section: 'PDF protection', key: 'payroll.payslip_email', synonyms: ['payslip password'] },
      { section: 'Keeping pay documents', key: 'payroll.document_retention_years', synonyms: ['retention', 'records'] },
    ],
  },
  '4.5': {
    links: [],
    settings: [
      { section: 'Regime', key: 'tax.regime_cutoff', synonyms: ['old regime', 'new regime'] },
      { section: 'Declarations and proofs', key: 'tax.proof_window_opens', synonyms: ['investment proof'] },
      { section: 'Declarations and proofs', key: 'tax.proof_cutoff', synonyms: ['investment proof'] },
    ],
  },
  // S-7 (answers 1321, 1521): 4.6 with Payroll rules' bonus, loan and reports-access settings, under the second person.
  '4.6': {
    links: [],
    settings: [
      { section: 'Statutory bonus', key: 'payroll.bonus.eligibility_rate_on', synonyms: ['bonus'] },
      { section: 'Statutory bonus', key: 'payroll.bonus.eligibility_wage' },
      { section: 'Statutory bonus', key: 'payroll.bonus.calculation_ceiling' },
      { section: 'Statutory bonus', key: 'payroll.bonus.min_rate' },
      { section: 'Statutory bonus', key: 'payroll.bonus.max_rate' },
      // Answer 3305 (13): a change to the bonus rates applies at once (default), or from the next bonus year (the year's rates are kept).
      { section: 'Statutory bonus', key: 'payroll.bonus.rate_lock', synonyms: ['bonus rate lock', 'bonus year', 'rate change'] },
      { section: 'Statutory bonus', key: 'payroll.bonus.min_working_days' },
      { section: 'Statutory bonus', key: 'payroll.bonus.min_amount' },
      { section: 'Statutory bonus', key: 'payroll.bonus.allocable_percent' },
      { section: 'Statutory bonus', key: 'payroll.bonus.carry_years' },
      { section: 'Statutory bonus', key: 'payroll.bonus.year_start_month' },
      { section: 'Statutory bonus', key: 'payroll.bonus.due_months' },
      { section: 'Loans and advances', key: 'payroll.loan.max_gross_months', synonyms: ['loan', 'advance'] },
      { section: 'Loans and advances', key: 'payroll.loan.after_probation' },
      { section: 'Loans and advances', key: 'payroll.loan.interest_rate.advance' },
      { section: 'Loans and advances', key: 'payroll.loan.interest_rate.loan' },
      { section: 'Payroll reports access', key: 'payroll.reports_access.days', synonyms: ['reports access'] },
    ],
  },
  // Enterprise E4 (O19-O22, answers 2653-2655): the ledger mapping (its own screen), suspense, costing and the export format.
  '4.12': {
    links: ['ledger.mapping'],
    settings: [
      { section: 'Suspense', key: 'payroll.journal.suspense', synonyms: ['unmapped', 'suspense account'] },
      { section: 'Costing', key: 'payroll.costing.split', synonyms: ['cost allocation', 'project costing', 'cost centre split'] },
      { section: 'Export', key: 'payroll.journal.format', synonyms: ['SAP', 'Oracle', 'Tally', 'Zoho', 'journal file'] },
    ],
  },
};

/** Settings S-7 (answer 1321): the Organisation, Documents and Account pages that hold settings from Company rules. */
export const MORE_SETTINGS: Record<string, { links: string[]; settings: Place[]; related?: { label: string; screenId: string }[]; summary?: string }> = {
  '1.1': {
    links: [],
    settings: [
      { section: 'Working week and language', key: 'work.normal_week_hours', synonyms: ['full-time week'] },
      { section: 'Working week and language', key: 'people.language', synonyms: ['language'] },
      // T2-G 84b (answer 2743): Hindi self-service screens for people who choose Hindi (on by default).
      { section: 'Working week and language', key: 'people.language.hindi_screens', synonyms: ['Hindi', 'translation', 'language'] },
      // T2-G 84a (answer 2743): the company's own words for department, grade and the rest.
      { section: 'Our words', key: 'terms.department.one', synonyms: ['rename', 'department'] },
      { section: 'Our words', key: 'terms.department.many' },
      { section: 'Our words', key: 'terms.sub_department.one', synonyms: ['rename', 'sub-department'] },
      { section: 'Our words', key: 'terms.sub_department.many' },
      { section: 'Our words', key: 'terms.grade.one', synonyms: ['rename', 'grade'] },
      { section: 'Our words', key: 'terms.grade.many' },
      { section: 'Our words', key: 'terms.designation.one', synonyms: ['rename', 'designation'] },
      { section: 'Our words', key: 'terms.designation.many' },
      { section: 'Our words', key: 'terms.location.one', synonyms: ['rename', 'location'] },
      { section: 'Our words', key: 'terms.location.many' },
      { section: 'Our words', key: 'terms.legal_entity.one', synonyms: ['rename', 'legal entity'] },
      { section: 'Our words', key: 'terms.legal_entity.many' },
      { section: 'Our words', key: 'terms.employee.one', synonyms: ['rename', 'employee'] },
      { section: 'Our words', key: 'terms.employee.many' },
      // 3306 (11): Performance's words: Goals (KRA), 360° and Increment (hike).
      { section: 'Our words', key: 'terms.goal.one', synonyms: ['rename', 'goal', 'KRA', 'KPI', 'objective'] },
      { section: 'Our words', key: 'terms.goal.many' },
      { section: 'Our words', key: 'terms.review_360.one', synonyms: ['rename', '360', 'multi-rater'] },
      { section: 'Our words', key: 'terms.review_360.many' },
      { section: 'Our words', key: 'terms.increment.one', synonyms: ['rename', 'hike', 'increment', 'raise'] },
      { section: 'Our words', key: 'terms.increment.many' },
    ],
  },
  '1.5': {
    links: [],
    settings: [
      { section: 'Employee records', key: 'employee.personal.required', synonyms: ['required fields'] },
      // Answer 3300 (2): new codes' running number width and the location code after the entity's prefix (per legal entity).
      { section: 'Employee codes', key: 'employee_code.number_width', synonyms: ['employee ID', 'employee number', 'code format'] },
      { section: 'Employee codes', key: 'employee_code.location_code', synonyms: ['employee ID', 'location code', 'code format'] },
      { section: 'Work permits and visas', key: 'work_auth.reminder_days', synonyms: ['visa', 'work permit'] },
    ],
  },
  '1.6': { links: [], settings: [{ section: 'Set-up hub', key: 'setup.hub.time' }, { section: 'Set-up hub', key: 'setup.hub.payroll' }] },
  // Workflow runner part 5 (PLT-62): a company switches Draft with AI off here; the drawn links open the live rule and workflow pages.
  // Not linked (desk walk 4 Dec 2026): the rule catalogue (no live catalogue yet; Time's policies page is not one) and the
  // template gallery (opened from Workflows, not a menu page of its own).
  '1.8': {
    // The drawn summary also names rule approvals and limits, which have no live part here yet.
    summary: 'Lookup tables, validation rules, automations and Workflow Studio, and whether your company’s AI may draft workflows.',
    links: ['rules.lookup_tables', 'rules.validation', 'rules.automations', 'wfs.studio', 'wfs.custom_buttons', 'wfs.web_forms'],
    settings: [
      { section: 'Workflow Studio', key: 'workflow.ai_build', synonyms: ['AI assistant', 'AI draft', 'draft with AI'] },
      // Answer 3332: custom buttons on record pages, off by default.
      { section: 'Workflow Studio', key: 'workflow.custom_buttons', synonyms: ['custom button', 'record button'] },
      // Answer 3332 (2): public web forms, off by default.
      { section: 'Workflow Studio', key: 'custom.webforms.enabled', synonyms: ['web form', 'public form', 'embed'] },
    ],
  },
  // Answers 3318, 3325, 3327: how letters are accepted (accept-by date and reminders), each off until HR switches it on.
  '5.3': {
    summary: 'Who signs letters is set on Letter templates. Here: how long people have to accept a letter, and the reminders before that.',
    links: [],
    related: [{ label: 'Letter templates and who signs', screenId: 'PPL-29' }, { label: 'Issued letters register', screenId: 'PPL-28' }],
    settings: [
      { section: 'Employee acceptance', key: 'letters.accept.reminders', synonyms: ['accept by', 'reminder', 'overdue letter'] },
      { section: 'Employee acceptance', key: 'letters.accept.within_days', synonyms: ['accept by', 'deadline'] },
      { section: 'Employee acceptance', key: 'letters.accept.remind_every_days', synonyms: ['reminder'] },
      { section: 'Employee acceptance', key: 'letters.accept.code_channel', synonyms: ['OTP', 'SMS', 'text message', 'one-time code'] },
      { section: 'Changing a sent letter', key: 'letters.recall.enabled', synonyms: ['recall', 'withdraw a letter', 'cancel a letter'] },
      { section: 'Changing a sent letter', key: 'letters.extend.enabled', synonyms: ['extend', 'accept by', 'more time'] },
      { section: 'Changing a sent letter', key: 'letters.paper_copy.enabled', synonyms: ['paper', 'wet signature', 'scanned copy', 'signed copy'] },
      { section: 'Extra signers', key: 'letters.cosigners.enabled', synonyms: ['co-signer', 'witness', 'second signature', 'manager signs'] },
    ],
  },
  '5.7': {
    links: [],
    settings: [
      { section: 'Company policies', key: 'policy.ack.due_days', synonyms: ['acknowledge'] },
      { section: 'Company policies', key: 'policy.reminder.every_days' },
      { section: 'Company policies', key: 'policy.reminder.manager_after_days' },
      { section: 'Company policies', key: 'policy.reack.default' },
      { section: 'Company policies', key: 'policy.ack.typed_name' },
      { section: 'Company policies', key: 'policy.publish.second_person' },
      { section: 'Company policies', key: 'policy.ai_writer', synonyms: ['AI policy'] },
      { section: 'Company policies', key: 'company.industry', synonyms: ['industry'] },
      // Batch G2 item 100 (M09 Q2): the feed's moderation choices.
      { section: 'Engage feed', key: 'engage.blocked_words', synonyms: ['blocked words', 'moderation', 'feed'] },
      { section: 'Engage feed', key: 'engage.hide_after_reports', synonyms: ['reports', 'hide posts'] },
      { section: 'Engage feed', key: 'engage.ideas_anonymous', synonyms: ['ideas', 'anonymous', 'suggestions'] },
      { section: 'Engage feed', key: 'engage.questions_anonymous', synonyms: ['ask leadership', 'questions', 'anonymous', 'town hall'] },
      { section: 'Engage feed', key: 'engage.interest_groups', synonyms: ['groups', 'clubs', 'interest'] },
      // Batch G2 item 73: the company values and badges of kudos.
      { section: 'Engage feed', key: 'engage.values', synonyms: ['company values', 'kudos'] },
      { section: 'Engage feed', key: 'engage.badges', synonyms: ['badges', 'kudos'] },
      // Batch G2 item 74: survey results are shown only for groups this big or bigger.
      { section: 'Engage feed', key: 'engage.survey.min_group', synonyms: ['surveys', 'anonymous', 'smallest group'] },
      // Batch G2 item 76: which celebrations the feed shows.
      { section: 'Engage feed', key: 'engage.celebrate.birthdays', synonyms: ['birthdays', 'celebrations'] },
      { section: 'Engage feed', key: 'engage.celebrate.anniversaries', synonyms: ['work anniversary', 'celebrations'] },
      { section: 'Engage feed', key: 'engage.celebrate.new_joiners', synonyms: ['new joiners', 'welcome'] },
      // Learning (M07): the attendance share for new courses, the manager's training check, and overdue escalation (2609).
      { section: 'Learning', key: 'learning.attendance_share', synonyms: ['attendance', 'sessions', 'training'] },
      { section: 'Learning', key: 'learning.managers_assign', synonyms: ['assign course', 'manager assigns', 'team training', 'due date'] },
      { section: 'Learning', key: 'learning.not_started_days', synonyms: ['not started', 'reminder', 'nudge'] },
      { section: 'Learning', key: 'learning.certificate_logo', synonyms: ['certificate', 'logo', 'branding'] },
      { section: 'Learning', key: 'learning.course_rating', synonyms: ['rate a course', 'course feedback', 'stars'] },
      { section: 'Learning', key: 'learning.manager_rating', synonyms: ['manager rating', 'training impact', 'applying'] },
      { section: 'Learning', key: 'learning.manager_rating_days', synonyms: ['manager rating', 'days after completion'] },
      { section: 'Learning', key: 'learning.check_after_days', synonyms: ['training check', 'manager check'] },
      { section: 'Learning', key: 'learning.overdue.manager_days', synonyms: ['overdue', 'mandatory training', 'escalation'] },
      { section: 'Learning', key: 'learning.overdue.hr_days', synonyms: ['overdue', 'mandatory training', 'escalation'] },
      // Answer 3300 (11): the course categories HR edits (the catalogue filter and the course form).
      { section: 'Learning', key: 'learning.categories', synonyms: ['course category', 'catalogue', 'training category'], list: { columns: ['Category'], addLabel: 'Add category' } },
      // Answer 2781: SCORM upload limits.
      { section: 'Learning', key: 'learning.scorm.max_zip_mb', synonyms: ['scorm', 'package', 'upload size'] },
      { section: 'Learning', key: 'learning.scorm.max_unzipped_mb', synonyms: ['scorm', 'package', 'zip'] },
      { section: 'Learning', key: 'learning.scorm.max_files', synonyms: ['scorm', 'package', 'zip'] },
      { section: 'Learning', key: 'learning.scorm.max_ratio', synonyms: ['scorm', 'zip bomb', 'compression'] },
    ],
  },
  '8.6': { links: [], settings: [{ section: 'Help', key: 'help.whats_new.show', synonyms: ["what's new"] }, { section: 'Help', key: 'help.tours.show', synonyms: ['tours'] }] },
  // Settings S-8: 5.4 Notifications, the company switches for the channels that exist (in-app and email); the wording
  // stays on its editor (PLT-13, Emails).
  '5.4': {
    links: ['ntf.templates'],
    settings: [
      { section: 'Channels and defaults', key: 'notify.email.enabled', synonyms: ['notification channel', 'email notifications'] },
      // T2-E 52 (answer 2877): push through the installable web app.
      { section: 'Channels and defaults', key: 'notify.push.enabled', synonyms: ['push', 'push notifications', 'web app'] },
      { section: 'Digests and quiet hours', key: 'notify.email.default_cadence', synonyms: ['digest default', 'new people'] },
      { section: 'Digests and quiet hours', key: 'notify.digest.time', synonyms: ['summary email', 'digest'] },
      // T2-E 51 (answer 2874): the Home cards for a window that is closing, each kind on or off for the company.
      { section: 'Home reminders', key: 'home.reminders.tax_declarations', synonyms: ['tax declaration', 'reminder', 'nudge'] },
      { section: 'Home reminders', key: 'home.reminders.tax_proofs', synonyms: ['tax proof', 'investment proof', 'reminder'] },
      { section: 'Home reminders', key: 'home.reminders.tax_regime', synonyms: ['tax regime', 'reminder'] },
      { section: 'Home reminders', key: 'home.reminders.review', synonyms: ['self-review', 'manager review', 'reminder'] },
      { section: 'Home reminders', key: 'home.reminders.survey', synonyms: ['survey', 'pulse', 'reminder'] },
      { section: 'Home reminders', key: 'home.reminders.sent_back', synonyms: ['sent back', 'request', 'reminder'] },
    ],
  },
  // Settings S-8 (answer 1323): 4.8 Expenses & travel with the 14 company choices that had no screen; the policy matrix
  // stays on its own editor (EXP-07). Expense set-up (expense.policy.manage) changes them too.
  '4.8': {
    links: ['exp.policy_matrix_editor'],
    settings: [
      { section: 'Receipts, OCR and GST', key: 'expense.gst.capture', synonyms: ['GST', 'input tax credit', 'GSTIN'] },
      { section: 'Receipts, OCR and GST', key: 'expense.fx_tolerance_pct', synonyms: ['forex', 'currency', 'exchange rate'] },
      { section: 'Receipts, OCR and GST', key: 'expense.fx.markup_pct', synonyms: ['forex mark-up', 'bank charges'] },
      { section: 'Approval and finance check', key: 'expense.cc_owner_above', synonyms: ['cost centre owner'] },
      { section: 'Approval and finance check', key: 'expense.finance_audit', synonyms: ['finance check', 'audit'] },
      { section: 'Approval and finance check', key: 'expense.claim_window_days', synonyms: ['old bills'] },
      { section: 'Approval and finance check', key: 'expense.claim.on_behalf', synonyms: ['no login', 'claim for someone', 'on behalf', 'reimbursement'] },
      { section: 'Approval and finance check', key: 'expense.claim.withdraw_after_approval', synonyms: ['withdraw', 'recall'] },
      { section: 'Receipts, OCR and GST', key: 'expense.claim.pdf', synonyms: ['claim pdf', 'audit file', 'print claim'] },
      { section: 'Receipts, OCR and GST', key: 'expense.itemize', synonyms: ['itemize', 'split bill', 'itemized bill', 'hotel bill'] },
      { section: 'Receipts, OCR and GST', key: 'expense.bulk_add', synonyms: ['bulk add', 'grid', 'several lines', 'many bills'] },
      { section: 'Approval and finance check', key: 'expense.saved_items.reminder', synonyms: ['saved expenses', 'unclaimed', 'reminder'] },
      { section: 'Advances, travel and cards', key: 'expense.petty_cash', synonyms: ['petty cash', 'cash box', 'imprest', 'float'] },
      { section: 'Over-limit and payment', key: 'expense.whatsapp', synonyms: ['whatsapp', 'message', 'sms', 'claim status'] },
      { section: 'Over-limit and payment', key: 'expense.budget.check', synonyms: ['budget', 'budget vs actual', 'overspend'] },
      { section: 'Over-limit and payment', key: 'expense.budget.warn_pct', synonyms: ['budget warning', 'budget percent'] },
      { section: 'Over-limit and payment', key: 'expense.route.default', synonyms: ['reimbursement', 'pay claims'] },
      { section: 'Over-limit and payment', key: 'expense.route.payout_above', synonyms: ['direct payout'] },
      { section: 'Over-limit and payment', key: 'expense.payroll_cutoff_day', synonyms: ['payroll cut-off'] },
      { section: 'Advances, travel and cards', key: 'expense.advance.enabled', synonyms: ['advances on', 'advances off', 'imprest'] },
      { section: 'Advances, travel and cards', key: 'expense.advance.cap', synonyms: ['advance limit', 'advance cap', 'grade'] },
      { section: 'Advances, travel and cards', key: 'expense.advance.settle_days', synonyms: ['advance settlement', 'imprest'] },
      { section: 'Advances, travel and cards', key: 'expense.trip.date_grace_days', synonyms: ['trip dates', 'outside the trip'] },
      { section: 'Advances, travel and cards', key: 'expense.trip.notice_days_domestic', synonyms: ['notice', 'late trip'] },
      { section: 'Advances, travel and cards', key: 'expense.trip.notice_days_international', synonyms: ['notice', 'late trip'] },
      { section: 'Advances, travel and cards', key: 'expense.trip.per_diem_auto', synonyms: ['per diem', 'daily allowance', 'trip allowance'] },
      { section: 'Advances, travel and cards', key: 'expense.trip.per_diem_or_actuals', synonyms: ['per diem or actuals', 'meals on trips'] },
      { section: 'Advances, travel and cards', key: 'expense.advance.recovery_instalments' },
      { section: 'Advances, travel and cards', key: 'expense.card.match_amount_within', synonyms: ['corporate card', 'card statement'] },
      { section: 'Advances, travel and cards', key: 'expense.card.match_days' },
      { section: 'Advances, travel and cards', key: 'expense.card.reminder_days' },
      { section: 'Advances, travel and cards', key: 'expense.card.recovery_instalments' },
    ],
  },
  // S-8 (answer 1323): 6.3 Performance with its 19 company choices; scales, templates and competencies stay on their editors.
  // Performance set-up (perf.setup.manage) changes them too.
  '6.3': {
    links: ['perf.templates', 'perf.comp_matrix', 'perf.competencies'],
    settings: [
      { section: 'Goals and reviews', key: 'perf.goal.approval', synonyms: ['goal approval'] },
      { section: 'Goals and reviews', key: 'perf.goal.weight_rule', synonyms: ['weightage', 'kra weight'] },
      { section: 'Goals and reviews', key: 'perf.review.attachments', synonyms: ['evidence files', 'attachments'] },
      { section: 'Goals and reviews', key: 'perf.notify.reviewer_digest', synonyms: ['review digest', 'reviewer reminder'] },
      { section: 'Goals and reviews', key: 'perf.goal.checkin_days', synonyms: ['check-in'] },
      // Batch F item 30 (answer 2575): when a goal shows as not updated to the manager.
      { section: 'Goals and reviews', key: 'perf.goal.stale_days', synonyms: ['not updated', 'stale goals'] },
      { section: 'Goals and reviews', key: 'perf.self_review.visible_to_manager', synonyms: ['self review'] },
      { section: 'Goals and reviews', key: 'perf.disagreement.days', synonyms: ['disagree', 'appeal'] },
      { section: 'Goals and reviews', key: 'perf.dispute.escalate_days', synonyms: ['dispute'] },
      { section: '360° and calibration', key: 'perf.anonymity.min_responses', synonyms: ['360 anonymity'] },
      { section: '360° and calibration', key: 'perf.report.min_cell', synonyms: ['distribution'] },
      { section: '360° and calibration', key: 'perf.feedback.default_visibility', synonyms: ['feedback'] },
      { section: '360° and calibration', key: 'perf.feedback.kinds', synonyms: ['feedback type', 'feedback category'], list: { columns: ['Category'], addLabel: 'Add category', helper: 'People choose one when they give feedback. Praise counts towards the manager coach; renaming a category leaves earlier feedback as it was.' } },
      { section: '360° and calibration', key: 'perf.feedback.anonymous', synonyms: ['anonymous feedback'] },
      { section: '360° and calibration', key: 'perf.feedback.anonymous_window_days', synonyms: ['anonymous feedback window', 'anonymity'] },
      // Batch T2-C item 72 (answer 2845): the company bell-curve guide, off by default; the drawn Rating / Guide share table.
      { section: '360° and calibration', key: 'perf.calibration.default_guide', synonyms: ['bell curve', 'normalisation'] },
      { section: '360° and calibration', key: 'perf.calibration.guide_shares', synonyms: ['bell curve', 'calibration guide'], list: { columns: ['Rating', 'Guide share'], addLabel: 'Add rating', helper: 'A guide only: it fills a new calibration session, which can change it, and never blocks sign-off. Use the rating names of your scale.' } },
      { section: '360° and calibration', key: 'perf.calibration.guide_tolerance', synonyms: ['bell curve tolerance'] },
      { section: '360° and calibration', key: 'perf.calibration.tell_employee', synonyms: ['calibration notice', 'calibrated rating'] },
      { section: '360° and calibration', key: 'perf.nine_box.labels', synonyms: ['9-box', 'nine box', 'talent grid'], list: { columns: ['Box name'], addLabel: 'Add box name', helper: 'Nine names, in this order: high performance with high, medium and low potential; then medium performance; then low. They show on the calibration 9-box.' } },
      { section: 'Compensation review and PIP', key: 'perf.comp.budget_overrun', synonyms: ['comp budget', 'increment budget'] },
      { section: 'Compensation review and PIP', key: 'perf.comp.entry', synonyms: ['hike amount', 'increment amount'] },
      { section: 'Compensation review and PIP', key: 'perf.pay_band.visible', synonyms: ['pay band'] },
      { section: 'Compensation review and PIP', key: 'perf.pay_equity.flag_pct', synonyms: ['pay equity'] },
      { section: 'Compensation review and PIP', key: 'perf.comp.market_stale_months', synonyms: ['market data'] },
      { section: 'Compensation review and PIP', key: 'perf.pip.lengths', synonyms: ['pip', 'improvement plan'] },
      { section: 'Compensation review and PIP', key: 'perf.pip.extend_days' },
      { section: 'Compensation review and PIP', key: 'perf.pip.after_not_met_days' },
      { section: 'Competencies and 1:1s', key: 'perf.one_on_one.cadence_days', synonyms: ['one on one'] },
      { section: 'Competencies and 1:1s', key: 'perf.skill.raise_evidence', synonyms: ['skill upgrade', 'skill evidence'] },
      { section: 'Manager assistants', key: 'perf.coach.frequency', synonyms: ['manager coach', 'nudges'] },
      { section: 'Manager assistants', key: 'perf.ai.review_assistant', synonyms: ['help me draft'] },
    ],
  },
  // AS-2 (answers 2007, 2008, 2123; Settings 6.5): the company's assessment defaults the engine uses today. Test owners
  // with the assessments settings key change them too. The rest of the drawn page waits for the features behind it.
  '6.5': {
    links: [],
    settings: [
      { section: 'Question bank', key: 'asmt.languages', synonyms: ['translations', 'question languages'] },
      { section: 'Question bank', key: 'asmt.bank.second_approver_collections', synonyms: ['question review', 'second approver'], list: { columns: ['Collection'], addLabel: 'Add collection', helper: 'Questions in these collections need a second approver after the first review.' } },
      { section: 'Question bank', key: 'asmt.bank.duplicate_percent', synonyms: ['duplicate questions'] },
      { section: 'Question bank', key: 'asmt.packs', synonyms: ['question library', 'starter packs'] },
      { section: 'Question bank', key: 'asmt.item_stats.provisional_answers', synonyms: ['item analysis'] },
      { section: 'Test defaults', key: 'asmt.high_stakes', synonyms: ['approver', 'big test'] },
      // Answer 3219: whether a test added to a drive is listed on the public walk-in page straight away.
      { section: 'Delivery defaults', key: 'asmt.walkin_auto_list', synonyms: ['walk-in', 'drive', 'public page', 'listed'] },
      { section: 'Proctoring', key: 'asmt.proctor_mode', synonyms: ['proctoring', 'invigilation'] },
      // W-022b: who may excuse one candidate from proctoring in the live console.
      { section: 'Proctoring', key: 'asmt.bypass_who', synonyms: ['bypass proctoring', 'excuse', 'unblock'] },
      // Answer 3221: the phone check-in's ID check for tests that do not choose their own.
      { section: 'Proctoring', key: 'asmt.id_check', synonyms: ['id check', 'id verification', 'phone check-in', 'aadhaar'] },
      // Proctoring part 6: how many candidates one of the company's proctors watches in an online slot.
      { section: 'Proctoring', key: 'asmt.proctor_ratio', synonyms: ['proctor ratio', 'proctors needed', 'proctor planner'] },
      // AS-5 (answer 2012): how long a candidate may appeal an integrity decision.
      { section: 'Results & retention', key: 'asmt.appeal_days', synonyms: ['appeal', 'integrity appeal'] },
      { section: 'Results & retention', key: 'asmt.retention', synonyms: ['recording retention', 'delete recordings', 'dpdp'] },
    ],
  },
};

/**
 * Settings S-4 (answer 1323): the People pages with settings that had no screen: 2.7 Exit & lifecycle policies and 2.10
 * Audit & data retention. Their other settings stay on Company rules and Access and privacy until those move with
 * "Different for" (answers 1321, 1484, S-7); the page links there.
 */
export const PEOPLE_SETTINGS: Record<string, { links: string[]; settings: Place[]; related?: { label: string; screenId: string }[] }> = {
  '2.7': {
    links: [],
    settings: [
      { section: 'Notice and resignation', key: 'exit.notice.probation', synonyms: ['notice period', 'resignation'] },
      { section: 'Notice and resignation', key: 'exit.notice.confirmed', synonyms: ['notice period', 'resignation'] },
      { section: 'Notice and resignation', key: 'exit.reasons', synonyms: ['exit reason', 'resignation reason', 'attrition'], list: { columns: ['Reason', 'Voluntary or involuntary'], addLabel: 'Add reason', helper: 'People pick one when they resign, in this order. Voluntary or involuntary splits attrition. Removing a reason retires it; earlier exits keep theirs.' } },
      { section: 'Notice and resignation', key: 'exit.clearance.items', synonyms: ['clearance', 'no dues', 'exit checklist'], list: { columns: ['Item', 'Owner team', 'Due (days after the last working day)'], addLabel: 'Add item', helper: 'Each exit gets these items. Owner team is Manager, IT, Admin, Finance or HR. 0 is due on the last working day, -2 two days before it. Overdue items remind their owner, then weekly.' } },
      { section: 'Notice and resignation', key: 'exit.death.confirm', synonyms: ['death in service', 'four eyes', 'second HR'] },
      { section: 'Notice and resignation', key: 'exit.resignation.hr_recorded', synonyms: ['resignation by email', 'resignation letter', 'paper resignation'] },
      { section: 'Notice and resignation', key: 'exit.notices', synonyms: ['clearance complete', 'alumni sign-in', 'login closes'] },
      { section: 'Notice and resignation', key: 'exit.lwd.non_working', synonyms: ['last working day', 'holiday', 'weekend'] },
      { section: 'Notice and resignation', key: 'exit.experience_letter_days', synonyms: ['experience letter', 'service certificate', 'letters held'] },
      // Answer 3300 (1) / 3247: pause an employee with a company reason; what pay, leave credits and sign-in do.
      { section: 'Pause', key: 'people.pause.enabled', synonyms: ['pause', 'suspension', 'sabbatical', 'employee status'] },
      { section: 'Pause', key: 'people.pause.reasons', synonyms: ['pause reason', 'suspension', 'career break'] },
      { section: 'Pause', key: 'people.pause.pay', synonyms: ['paid pause', 'unpaid pause'] },
      { section: 'Pause', key: 'people.pause.accrues', synonyms: ['leave credits', 'accrual'] },
      { section: 'Pause', key: 'people.pause.access', synonyms: ['sign-in', 'login', 'access'] },
      { section: 'Company lifecycle policies', key: 'retirement.age', synonyms: ['superannuation'] },
      { section: 'Company lifecycle policies', key: 'retirement.alert_months' },
      { section: 'Company lifecycle policies', key: 'vrs.benefit_days', synonyms: ['voluntary retirement'] },
      { section: 'Company lifecycle policies', key: 'absconding.days', synonyms: ['abandonment', 'unauthorised absence'] },
      { section: 'Company lifecycle policies', key: 'alumni.access_years', synonyms: ['former employees'] },
      { section: 'Rehire', key: 'rehire.pf', synonyms: ['boomerang', 'rejoin'] },
      { section: 'Rehire', key: 'rehire.same_fy_tax' },
      { section: 'Rehire', key: 'rehire.service' },
      { section: 'Rehire', key: 'rehire.gratuity' },
      { section: 'Rehire', key: 'rehire.leave' },
      { section: 'Rehire', key: 'rehire.probation' },
      { section: 'Rehire', key: 'rehire.prior_records' },
      // S-7 (answer 1321): from Company rules.
      { section: 'Fixed-term contracts', key: 'contract.max_years', synonyms: ['fixed-term', 'contract'] },
      { section: 'Fixed-term contracts', key: 'contract_end.action' },
    ],
  },
  // IT assets part 1 (answer 2712): 2.8 Assets; its category list is added by assetSettingsPage (asset-settings-live).
  '2.8': {
    links: [],
    settings: [
      { section: 'Issue and return', key: 'asset.ack_method', synonyms: ['acknowledge asset'] },
      { section: 'Issue and return', key: 'asset.recovery_to_fnf', synonyms: ['recovery'] },
      { section: 'Issue and return', key: 'asset.recovery_basis', synonyms: ['recovery amount', 'written-down value'] },
      // Answer 2714.
      { section: 'Warranty', key: 'asset.warranty_alert_days', synonyms: ['warranty', 'warranty alert'] },
      // Answer 2714 (contracts).
      { section: 'Contracts', key: 'asset.contract_alert_days', synonyms: ['contract', 'notice', 'renewal'] },
      // Answer 2718.
      { section: 'Licences', key: 'asset.licence_alert_days', synonyms: ['licence', 'license', 'software', 'expiry'] },
      // Answer 2715.
      { section: 'Bookings', key: 'asset.booking_max_days', synonyms: ['booking', 'loan', 'borrow', 'spare'] },
      { section: 'Bookings', key: 'asset.booking_approval', synonyms: ['booking', 'approval', 'loan'] },
    ],
  },
  // Settings S-7 (answers 1321, 1561, 1564): the settings that were on Company rules and Access and privacy.
  '2.2': {
    links: ['privacy.dsar.requests'],
    settings: [
      { section: 'Manager access', key: 'access.manager.view_scope', synonyms: ['manager sees'] },
      { section: 'Team pay access', key: 'pay_access.days', synonyms: ['team pay'] },
      { section: 'Team pay access', key: 'pay_access.scope' },
      // Report builder part 1 (answer 3074): metrics hide groups smaller than this (5, a company may raise it).
      { section: 'Transparency and analytics', key: 'analytics.min_group', synonyms: ['minimum group', 'suppression', 'anonymity', 'small groups'] },
      // Answers 3315 (1), (3) and 3317 (1): early turnover months, the age and service bands, the regrettable split.
      { section: 'Transparency and analytics', key: 'analytics.early_turnover_months', synonyms: ['early turnover', 'new joiners leaving', 'early leavers'] },
      { section: 'Transparency and analytics', key: 'analytics.age_bands', synonyms: ['age band', 'age groups'] },
      { section: 'Transparency and analytics', key: 'analytics.service_bands', synonyms: ['length of service', 'tenure', 'service band'] },
      { section: 'Transparency and analytics', key: 'exit.regrettable', synonyms: ['regrettable exit', 'regretted attrition', 'regrettable'] },
      // Answer 3317 (2): when an open job counts as idle on the hiring dashboard.
      // Answers 3316 (1), 3317 (4): metric alerts, off by default.
      { section: 'Transparency and analytics', key: 'analytics.alerts', synonyms: ['metric alert', 'threshold alert', 'notify when', 'kpi alert'] },
      { section: 'Transparency and analytics', key: 'hiring.idle_job_days', synonyms: ['idle job', 'stale opening', 'no candidate activity', 'days to fill'] },
      { section: 'Privacy', key: 'privacy.who_accessed', synonyms: ['who looked'] },
      { section: 'Privacy', key: 'privacy.retention.internal_years', synonyms: ['retention'] },
      { section: 'Privacy', key: 'privacy.retention.personal_years' },
      { section: 'Privacy', key: 'privacy.retention.special_years' },
      { section: 'Privacy', key: 'privacy.erasure.enabled', synonyms: ['erasure', 'delete special data'] },
      // Answer 3300 (10): each person's private locker (HR sees the count only) and its space.
      { section: 'Private locker', key: 'documents.locker.enabled', synonyms: ['locker', 'personal files', 'private documents'] },
      { section: 'Private locker', key: 'documents.locker.max_mb', synonyms: ['locker size', 'storage'] },
      // DSAR part 1 (answers 3164-3173): off until the System Admin switches it on; the clock starts at identity.
      { section: 'Data requests', key: 'privacy.dsar.enabled', synonyms: ['DSAR', 'data subject request', 'right to access'] },
      { section: 'Data requests', key: 'privacy.dsar.due_days', synonyms: ['DSAR due', 'response time'] },
      { section: 'Data requests', key: 'privacy.dsar.grievance_days', synonyms: ['grievance', 'complaint'] },
      { section: 'Data requests', key: 'privacy.dsar.officer_contact', synonyms: ['privacy officer', 'grievance officer', 'DPO'] },
      { section: 'Data requests', key: 'privacy.dsar.processing_summary', synonyms: ['how we use your data', 'processing'] },
      { section: 'Home page', key: 'home.personalise_roles', synonyms: ['edit home', 'customise home', 'widgets'] },
      { section: 'Home page', key: 'home.pay_on_employee_home', synonyms: ['net pay on home'] },
    ],
  },
  '2.1': {
    links: [],
    settings: [
      { section: 'Access requests', key: 'access.request.allowed', synonyms: ['request access'] },
      { section: 'Access requests', key: 'access.request.max_days' },
      { section: 'Special permissions', key: 'access.risk.confidential_threshold', synonyms: ['confirmation'] },
    ],
  },
  '2.3': { links: [], settings: [{ section: 'Bank details', key: 'employee.bank_change.cooling_hours', synonyms: ['bank change', 'cooling'] }] },
  '2.5': {
    links: [],
    settings: [
      { section: 'Probation', key: 'probation.default_months', synonyms: ['probation length'] },
      { section: 'Probation', key: 'probation.max_total_months', synonyms: ['probation extension'] },
      { section: 'Probation', key: 'probation.review_lead_days' },
      { section: 'Probation', key: 'probation.auto_confirm_after_days', synonyms: ['confirm automatically'] },
      { section: 'Joining day', key: 'joining.reporting_time', synonyms: ['reporting time'] },
      { section: 'Joining day', key: 'joining.bring_on_day_one', synonyms: ['documents to bring'] },
    ],
  },
  '2.6': {
    links: [],
    settings: [
      { section: 'Job changes', key: 'employee_change.retro_limit', synonyms: ['back-dated change'] },
      { section: 'Job changes', key: 'promotion.must_change', synonyms: ['promotion'] },
      { section: 'Inter-entity transfer defaults', key: 'transfer.leave', synonyms: ['transfer'] },
      { section: 'Inter-entity transfer defaults', key: 'transfer.service' },
      { section: 'Inter-entity transfer defaults', key: 'transfer.code' },
      { section: 'Inter-entity transfer defaults', key: 'transfer.salary' },
      { section: 'Pay ranges', key: 'pay.band.above_max', synonyms: ['pay range', 'above max'] },
    ],
  },
  '2.9': {
    links: [],
    settings: [
      { section: 'Speak-up', key: 'speakup.anonymous', synonyms: ['anonymous', 'grievance'] },
      { section: 'Speak-up', key: 'speakup.ack_days' },
      { section: 'Speak-up', key: 'speakup.categories.grievance' },
      { section: 'Speak-up', key: 'speakup.categories.ethics' },
      { section: 'Speak-up', key: 'cases.reply_days' },
      { section: 'Speak-up', key: 'cases.disciplinary.reply_days', synonyms: ['disciplinary'] },
      { section: 'Regulated declarations', key: 'bfsi.declaration_due', synonyms: ['BFSI', 'declarations'] },
      { section: 'Regulated declarations', key: 'bfsi.preclearance_threshold', synonyms: ['pre-clearance'] },
      { section: 'Regulated declarations', key: 'bfsi.preclearance_valid_days' },
      { section: 'Regulated declarations', key: 'bfsi.preclearance_decide_days' },
    ],
  },
  // Settings S-6 (answer 1330): 2.4 Approvals, the reminder and escalation hours; the policies list comes from the API.
  '2.4': {
    links: ['approval.policy_editor'],
    related: [{ label: 'Approvals inbox', screenId: 'PLT-04' }],
    settings: [
      { section: 'Reminders and escalation', key: 'approval.remind_hours', synonyms: ['reminder', 'SLA'] },
      { section: 'Reminders and escalation', key: 'approval.escalate_hours', synonyms: ['escalation', 'escalate'] },
    ],
  },
  '2.10': {
    links: [],
    settings: [
      { section: 'Audit log', key: 'audit.retention_years', synonyms: ['audit trail'] },
      // S-7: the Not found references (who asked for which address), from Access and privacy.
      { section: 'Not found references', key: 'help.not_found.keep_days', synonyms: ['not found'] },
      // W-013 F-2: ended sessions and the sign-in log; never under a year.
      { section: 'Sign-in history', key: 'auth.sign_in_history.keep_days', synonyms: ['sign-in history', 'login history', 'sessions'] },
    ],
  },
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WORDS: Record<string, string> = { on: 'On', off: 'Off', yes: 'Yes', no: 'No', any: 'Any time', never: 'Never', any_month: 'Any month', calendar: 'Days in the month', none: 'None', basic_da: 'Basic and DA', next_month_arrears: 'As arrears next month' };
const pretty = (key: string, o: string): string => {
  if ((key === 'leave.year_start_month' || key === 'leave.encashment.window') && /^\d+$/.test(o)) return MONTHS[Number(o) - 1]!;
  // S-3: tax dates are month-day ('05-31' is 31 May); amounts in rupees.
  if (/^\d{2}-\d{2}$/.test(o)) return `${Number(o.slice(3))} ${MONTHS[Number(o.slice(0, 2)) - 1]!.slice(0, 3)}`;
  // S-4: notice periods ('15d', '1m') and the absconding timeline ('3,7,14,21').
  if (/^\d+[dm]$/.test(o)) { const n = Number(o.slice(0, -1)); return `${n} ${o.endsWith('d') ? 'day' : 'month'}${n === 1 ? '' : 's'}`; }
  if (key === 'absconding.days') { const [h, a, b, x] = o.split(','); return `Hold after ${h} days, notices at ${a} and ${b}, abandonment at ${x}`; }
  if (key === 'payroll.one_time_review_above') return o === 'none' ? 'Never' : `₹${Number(o).toLocaleString('en-IN')}`;
  if (WORDS[o]) return WORDS[o];
  if (/^[\d.]+$/.test(o)) return o;
  const w = o.replace(/_/g, ' ');
  return w.charAt(0).toUpperCase() + w.slice(1);
};
/** A setting's value in words, as its page shows it (PLT-31 policy points read it too). */
export function settingWords(key: string, def: RegistryDef | undefined, value: string): string {
  const one = (o: string) => def?.labels?.[o] ?? pretty(key, o);
  if (def?.multi) return value ? value.split(',').filter(Boolean).map(one).join(', ') : 'None';
  if (def?.text) return value || 'None';
  return one(value);
}
const isToggle = (d: RegistryDef) => d.values.length === 2 && ['on,off', 'off,on', 'yes,no', 'no,yes'].includes([...d.values].join(','));
const truthy = (d: RegistryDef) => (d.values.includes('on') ? 'on' : 'yes');
const falsy = (d: RegistryDef) => (d.values.includes('off') ? 'off' : 'no');

/** The drawn Time & Leave page with the company's settings, for SettingsPageScreen `live`. `links`: drawn editor links the viewer may open. */
export function timeSettingsPage(design: SettingsPageDef, data: TimeSettingsData, links: Set<string>): SettingsPageDef {
  const spec = TIME_SETTINGS[design.id] ?? PAY_SETTINGS[design.id] ?? PEOPLE_SETTINGS[design.id] ?? MORE_SETTINGS[design.id];
  if (!spec) return design;
  const field = (p: Place): SettingDef | null => {
    const d = data.registry[p.key];
    if (!d) return null;
    const value = data.company[p.key] ?? d.default;
    const limit = data.limits[p.key];
    const n = data.elsewhere[p.key];
    const base: SettingDef = {
      key: p.key,
      label: d.label,
      kind: 'select',
      synonyms: p.synonyms,
      starter: value === d.default,
      scope: n ? `Company · own value at ${n} ${n === 1 ? 'place' : 'places'} (Company rules)` : 'Company',
      ...(limit ? { legal: { value: limit.max ?? limit.min!, kind: limit.max != null ? ('max' as const) : ('min' as const), statute: limit.act } } : {}),
      ...(d.guard && !data.canGuard ? { locked: 'Changed by whoever manages access (Roles & access).' } : {}),
      // Answer 2477: a guarded setting (phone binding, approved computers) is turned on only after a confirm.
      ...(d.guard ? { sensitive: true } : {}),
      ...(d.dated ? { helper: 'A change applies from today. Earlier days keep the value they had.' } : {}),
    };
    const labels = Object.fromEntries(d.values.map((o) => [o, d.labels?.[o] ?? pretty(p.key, o)]));
    if (p.warn?.[value]) Object.assign(base, { warning: p.warn[value], starter: false });
    // S-7 (answer 1484): the values of its own below the company, and where one may be set, on this page.
    const conv = (v: string): SettingValue => (isToggle(d) ? v === truthy(d) : d.multi ? (v ? v.split(',') : []) : v);
    const own = data.byScope?.[p.key];
    const scoped = data.scopes
      ? {
          scope: 'Company',
          overrides: own?.length ? own.map((o) => ({ scope: o.scope, value: conv(o.value), ...(o.validFrom ? { validFrom: o.validFrom } : {}), ...(o.note ? { note: o.note } : {}) })) : undefined,
          scopeable: data.scopes.filter((s) => d.scopes?.includes(s.type)).map((s) => s.label),
        }
      : {};
    // Answer 2123: a comma list shown as a table (one row a value); saved back by timeSettingsListChanges.
    if (d.text && p.list) {
      // Two columns (answer 2845): each value is 'name:number', shown as the name and the number with ' %'; a word pair
      // list (answer 3308 (2)) shows the word as it is.
      const second = (w: string) => (TEXT_PAIR_LISTS.has(p.key) ? w : `${w} %`);
      const n = p.list.columns.length;
      // Answer 3308 (4): three columns, 'name:word:number' (the name may not hold a colon; the last parts are the others).
      const cell = (v: string) => (n >= 3 ? ((b) => [b.slice(0, b.length - (n - 1)).join(' ').trim(), ...b.slice(-(n - 1)).map((x) => x.trim())])(v.split(':')) : n === 2 ? [v.slice(0, v.lastIndexOf(':')).trim(), second(v.slice(v.lastIndexOf(':') + 1).trim())] : [v]);
      const rows = value ? value.split(',').map((v) => v.trim()).filter(Boolean).map(cell) : [];
      return { ...base, ...(p.list.helper ? { helper: p.list.helper } : {}), kind: 'list', columns: p.list.columns, rows, addLabel: p.list.addLabel };
    }
    // S-7: text HR writes (topics one a line, what joiners bring).
    if (d.text) return { ...base, ...scoped, kind: d.text.maxLength > 100 ? 'textarea' : 'text', value };
    if (isToggle(d)) return { ...base, ...scoped, kind: 'toggle', value: value === truthy(d) };
    if (d.multi) return { ...base, ...scoped, kind: 'multiselect', options: [...d.values], optionLabels: labels, value: value ? value.split(',') : [] };
    return { ...base, ...scoped, options: [...d.values], optionLabels: labels, value };
  };
  const drawnLinks = new Map(design.sections.flatMap((s) => s.settings.filter((d) => spec.links.includes(d.key) && links.has(d.key)).map((d) => [d.key, s.title] as const)));
  const titles = [...design.sections.map((s) => s.title), ...spec.settings.map((p) => p.section).filter((t) => !design.sections.some((s) => s.title === t))];
  const sections = [...new Set(titles)].map((title) => {
    const drawn = design.sections.find((s) => s.title === title);
    const settings: SettingDef[] = [
      ...(drawn?.settings.filter((d) => drawnLinks.get(d.key) === title) ?? []),
      ...spec.settings.filter((p) => p.section === title).map(field).filter((x): x is SettingDef => x !== null),
    ];
    return { title, description: drawn?.description, tone: drawn?.tone, settings };
  });
  // S-7 (answer 1484): "Apply changes to" lists the company and every place a setting on this page may differ for.
  const kept = sections.filter((s) => s.settings.length > 0);
  const places = [...new Set(kept.flatMap((s) => s.settings.flatMap((d) => [...(d.scopeable ?? []), ...(d.overrides?.map((o) => o.scope) ?? [])])))];
  // The drawn note (e.g. "Changes need a second approver") describes sample data; live, the page's own state says it.
  return { ...design, ...((spec as { summary?: string }).summary ? { summary: (spec as { summary?: string }).summary } : {}), note: undefined, related: (spec as { related?: { label: string; screenId: string }[] }).related, scopes: places.length ? ['Company', ...places] : undefined, sections: kept };
}

/** Two-column lists whose second column is a word, not a share (answer 3308 (2)). */
export const TEXT_PAIR_LISTS: ReadonlySet<string> = new Set(['exit.reasons', 'exit.clearance.items']);

/** The page's changes as company-wide settings, for PUT /org/settings (one each). */
export function timeSettingsChanges(values: Record<string, SettingValue>, data: TimeSettingsData): { key: string; value: string }[] {
  return Object.entries(values).flatMap(([key, v]) => {
    const d = data.registry[key];
    if (!d) return [];
    const value = typeof v === 'boolean' ? (v ? truthy(d) : falsy(d)) : Array.isArray(v) ? v.join(',') : String(v ?? '');
    return [{ key, value }];
  });
}

/**
 * Answer 2123: the edited tables of comma-list settings as their company values (the first column of each row; a comma in
 * a name would split it, so it becomes a space; blanks and repeats are dropped).
 */
export function timeSettingsListChanges(rows: Record<string, string[][]>, data: TimeSettingsData): { key: string; value: string }[] {
  return Object.entries(rows).flatMap(([key, list]) => {
    if (!data.registry[key]?.text) return [];
    const name = (r: string[]) => (r[0] ?? '').replace(/[,:]/g, ' ').replace(/\s+/g, ' ').trim();
    // Answer 3308 (2) and (4): 'name:word' or 'name:word:number' (the API checks the rest).
    const rest = (r: string[]) => r.slice(1).map((x) => (x ?? '').replace(/[,:]/g, ' ').trim());
    if (TEXT_PAIR_LISTS.has(key)) return [{ key, value: list.filter((r) => name(r)).map((r) => [name(r), ...rest(r)].join(':')).join(',') }];
    // Two columns (answer 2845): 'name:number' pairs; the API refuses shares that do not add up to 100.
    if (list.some((r) => r.length >= 2)) return [{ key, value: list.filter((r) => name(r)).map((r) => `${name(r)}:${parseFloat((r[1] ?? '').replace(/[^0-9.]/g, '')) || 0}`).join(',') }];
    const names = [...new Set(list.map(name).filter(Boolean))];
    return [{ key, value: names.join(',') }];
  });
}

/** One change waiting for a second person, as GET /org/settings sends it (answer 1325). */
export interface PendingSettingChange {
  id: string;
  key: string;
  scopeType: string;
  from: unknown;
  to: unknown;
  by: string;
  at: string;
  mine: boolean;
}

/** The company-wide changes waiting for a second person on this page, in the page's own words. */
export function pendingOnPage(page: SettingsPageDef, pending: PendingSettingChange[]) {
  const fields = page.sections.flatMap((s) => s.settings);
  return pending.flatMap((p) => {
    const d = fields.find((f) => f.key === p.key);
    if (!d || p.scopeType !== 'tenant') return [];
    const words = (v: unknown) => (d.kind === 'toggle' ? (v === 'on' || v === 'yes' ? 'On' : 'Off') : (d.optionLabels?.[String(v)] ?? String(v)));
    // No company value yet: the change starts from the starter value the page shows.
    const from = p.from ?? (typeof d.value === 'boolean' ? (d.value ? 'on' : 'off') : d.value);
    return [{ id: p.id, label: d.label, from: words(from), to: words(p.to), by: p.by, at: p.at, mine: p.mine }];
  });
}

/** Settings S-5 (answers 1326, 1461): one change of a setting, from the audit log (GET /org/settings/history). */
export interface SettingChangeRow {
  id: string;
  at: string;
  by: string;
  role: string | null;
  key: string;
  label: string;
  scope: string;
  from: unknown;
  to: unknown;
}

/** The person's role in words, for the "(System Admin)" after their name; unknown roles say nothing. */
const ROLE_WORDS: Record<string, string> = { org_admin: 'System Admin', super_admin: 'YukthiX support', auditor: 'Auditor' };

/** A change in the page's words: "Weekly offs a week: 1 → 2", with the place when it is not the whole company. */
export function changeWords(page: SettingsPageDef | null, r: SettingChangeRow): { what: string; from: string; to: string } {
  const d = page?.sections.flatMap((s) => s.settings).find((f) => f.key === r.key);
  const words = (v: unknown) => {
    if (v === null || v === undefined) return 'Starter default';
    if (!d) return String(v);
    return d.kind === 'toggle' ? (v === 'on' || v === 'yes' || v === true ? 'On' : 'Off') : (d.optionLabels?.[String(v)] ?? String(v));
  };
  const label = d?.label ?? r.label;
  return { what: `${label}${r.scope && r.scope !== 'Company' ? ` (${r.scope})` : ''}`, from: words(r.from), to: words(r.to) };
}

/** Answer 1326: a page's "Last changed by" line and its history drawer, newest first. */
export function historyOnPage(page: SettingsPageDef, rows: SettingChangeRow[]): { lastChange: LastChange | null; history: (LastChange & { id: string })[] } {
  const all = rows.map((r) => {
    const w = changeWords(page, r);
    return { id: r.id, by: r.by, role: ROLE_WORDS[r.role ?? ''] ?? '', at: r.at.slice(0, 16), what: `Changed ${w.what} from ${w.from} to ${w.to}` };
  });
  return { lastChange: all[0] ? { by: all[0].by, role: all[0].role, at: all[0].at, what: all[0].what } : null, history: all.slice(1) };
}

/**
 * Settings S-6 (answer 1330): 2.4 shows each request type's approval steps as the drawn read-only list (change them in
 * the policy editor), from GET /workflow/policies.
 */
export function withApprovalPolicies(page: SettingsPageDef, data: { remindHours: number; escalateHours: number; types: { label: string; steps: { mode: string }[] | null; approvers: string }[] }): SettingsPageDef {
  const list: SettingDef = {
    key: 'approval.policies',
    label: 'Active policies',
    kind: 'list',
    readOnlyList: true,
    helper: 'Change these in the approval policy editor. A change applies to new requests only.',
    columns: ['Request type', 'Approvers', 'Who must approve', 'Time to decide', 'If no decision'],
    rows: data.types.map((t) =>
      t.steps
        ? [t.label, t.approvers, t.steps.map((s) => (s.mode === 'all' ? 'All' : 'Any one')).join(' → '), `${data.escalateHours} hours a step`, `Reminder at ${data.remindHours} hours, then their manager too`]
        : // Answers 1764, 1765: the module's own steps in words, on the company's hours.
          [t.label, t.approvers, 'As built in', `${data.escalateHours} hours a manager's step`, `Reminder at ${data.remindHours} hours, then their manager too`],
    ),
  };
  const title = 'Policies per request type';
  const has = page.sections.some((s) => s.title === title);
  const sections = has ? page.sections.map((s) => (s.title === title ? { ...s, settings: [...s.settings, list] } : s)) : [{ title, settings: [list] }, ...page.sections];
  return { ...page, sections };
}

/** Settings S-7 (answer 1484): the page's values for one place (label) as PUT /org/settings rows for that place. */
export function timeSettingsOverrides(overrides: { key: string; scope: string; value: SettingValue }[], data: TimeSettingsData): { key: string; value: string; scopeType: string; scopeId: string }[] {
  return overrides.flatMap((o) => {
    const d = data.registry[o.key];
    const place = data.scopes?.find((s) => s.label === o.scope);
    if (!d || !place) return [];
    const v = o.value;
    const value = typeof v === 'boolean' ? (v ? truthy(d) : falsy(d)) : Array.isArray(v) ? v.join(',') : String(v ?? '');
    return [{ key: o.key, value, scopeType: place.type, scopeId: place.id }];
  });
}
