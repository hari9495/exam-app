// Story and test sample: the Time & Leave, Payroll and People entries of the API's settings registry
// (apps/api/src/org-structure/settings-registry.ts), as GET /org/settings sends them.
import type { RegistryDef } from './time-settings-live';

export const TIME_REGISTRY_SAMPLE: Record<string, RegistryDef> = {
  // Report builder part 1 (answer 3074): Settings 2.2, metrics hide groups smaller than this (never below 5).
  "analytics.min_group": { "label": "Reports: hide groups smaller than (people)", "values": ["5", "6", "7", "8", "9", "10"], "default": "5", "scopes": ["tenant"] },
  // Answers 3315 (1), (3) and 3317 (1): Settings 2.2.
  "analytics.early_turnover_months": { "label": "Reports: early turnover means leaving within the first (months)", "values": ["3", "6", "9", "12"], "default": "6", "scopes": ["tenant"] },
  "analytics.age_bands": { "label": "Reports: age bands start at (years)", "values": ["25,35,45,55", "20,30,40,50,60", "30,40,50", "25,30,35,40,45,50,55,60"], "default": "25,35,45,55", "scopes": ["tenant"], "labels": { "25,35,45,55": "Under 25, 25–34, 35–44, 45–54, 55 and over", "20,30,40,50,60": "Under 20, 20–29, 30–39, 40–49, 50–59, 60 and over", "30,40,50": "Under 30, 30–39, 40–49, 50 and over", "25,30,35,40,45,50,55,60": "Five-year bands from 25 to 60" } },
  "analytics.service_bands": { "label": "Reports: length-of-service bands start at (years)", "values": ["1,3,5,10", "1,2,5,10", "0.5,1,2,5", "1,5,10,20"], "default": "1,3,5,10", "scopes": ["tenant"], "labels": { "1,3,5,10": "Under 1 year, 1–3, 3–5, 5–10, 10 years and over", "1,2,5,10": "Under 1 year, 1–2, 2–5, 5–10, 10 years and over", "0.5,1,2,5": "Under 6 months, 6 months–1 year, 1–2, 2–5, 5 years and over", "1,5,10,20": "Under 1 year, 1–5, 5–10, 10–20, 20 years and over" } },
  "exit.regrettable": { "label": "Reports: split exits by regrettable or not (HR’s tick on the exit, HR-only)", "values": ["off", "on"], "default": "off", "scopes": ["tenant"] },
  "analytics.alerts": { "label": "Reports: metric alerts (HR sets a level; each subscriber is checked with their own access)", "values": ["off", "on"], "default": "off", "scopes": ["tenant"] },
  "hiring.idle_job_days": { "label": "Reports: an open job is idle after this many days with no candidate activity", "values": ["7", "14", "21", "30"], "default": "14", "scopes": ["tenant"] },
  // DSAR part 1 (answers 3164-3173): Settings 2.2 Data requests.
  "privacy.dsar.enabled": { "label": "Data requests: track requests about personal data", "values": ["off", "on"], "default": "off", "guard": "access.role.manage", "scopes": ["tenant"] },
  "privacy.dsar.due_days": { "label": "Data requests: days to answer access, correction, erasure and consent requests", "values": ["7", "15", "30"], "default": "30", "scopes": ["tenant"] },
  "privacy.dsar.grievance_days": { "label": "Data requests: days to answer a grievance", "values": ["7", "15", "30", "60", "90"], "default": "30", "scopes": ["tenant"] },
  "privacy.dsar.officer_contact": { "label": "Data requests: the privacy officer contact people write to", "values": [], "text": { "maxLength": 300 }, "default": "", "scopes": ["tenant"] },
  "privacy.dsar.processing_summary": { "label": "Data requests: how we use your data (sent with every access answer)", "values": [], "text": { "maxLength": 2000 }, "default": "", "scopes": ["tenant"] },
  // T2-F 79 (answer 2884): Settings 2.2 Home page, who may personalise their own home.
  "home.personalise_roles": { "label": "Roles that may personalise their own home", "values": ["employee", "manager", "hr", "finance", "recruiter"], "default": "", "multi": true, "labels": { "employee": "Employee", "manager": "Manager", "hr": "HR", "finance": "Finance", "recruiter": "Recruiter" }, "scopes": ["tenant"] },
  // IT assets part 1 (answer 2712): Settings 2.8.
  "asset.ack_method": { "label": "Acknowledgement", "values": ["click", "none"], "default": "click", "labels": { "click": "Click to accept", "none": "None" }, "scopes": ["tenant"] },
  "asset.warranty_alert_days": { "label": "Warranty alert", "values": ["off", "7", "15", "30", "60", "90"], "default": "30", "labels": { "off": "Off", "7": "7 days before", "15": "15 days before", "30": "30 days before", "60": "60 days before", "90": "90 days before" }, "scopes": ["tenant"] },
  "asset.licence_alert_days": { "label": "Licence expiry alert", "values": ["off", "7", "15", "30", "60", "90"], "default": "30", "labels": { "off": "Off", "7": "7 days before", "15": "15 days before", "30": "30 days before", "60": "60 days before", "90": "90 days before" }, "scopes": ["tenant"] },
  "asset.contract_alert_days": { "label": "Contract notice alert", "values": ["off", "0", "7", "15", "30"], "default": "0", "labels": { "off": "Off", "0": "On the notice date", "7": "7 days before the notice date", "15": "15 days before the notice date", "30": "30 days before the notice date" }, "scopes": ["tenant"] },
  "asset.booking_max_days": { "label": "Longest booking", "values": ["1", "3", "7", "14", "30"], "default": "14", "labels": { "1": "1 day", "3": "3 days", "7": "7 days", "14": "14 days", "30": "30 days" }, "scopes": ["tenant"] },
  "asset.booking_approval": { "label": "IT approves each booking", "values": ["on", "off"], "default": "off", "scopes": ["tenant"] },
  "asset.recovery_to_fnf": { "label": "Add unreturned-asset recovery to F&F", "values": ["on", "off"], "default": "on", "scopes": ["tenant"] },
  "asset.recovery_basis": { "label": "Recovery amount", "values": ["category_default", "written_down", "hr_decides"], "default": "category_default", "labels": { "category_default": "Category default", "written_down": "Written-down value", "hr_decides": "Decided by HR each time" }, "scopes": ["tenant"] },
  "attendance.check_in_opens_minutes": {
    "label": "Check-in opens before the shift starts (minutes)",
    "values": [
      "any",
      "15",
      "30",
      "60",
      "90",
      "120",
      "180"
    ],
    "default": "any"
  },
  "attendance.phone_binding": {
    "label": "Phone check-in only from an approved phone",
    "values": [
      "off",
      "on"
    ],
    "default": "off",
    "guard": "access.role.manage"
  },
  "attendance.offline_max_hours": {
    "label": "A phone may sync a punch taken offline up to (hours)",
    "values": [
      "12",
      "24",
      "48",
      "72"
    ],
    "default": "72"
  },
  "attendance.device_integrity": {
    "label": "A check-in from a rooted or tampered phone is",
    "values": [
      "flag",
      "refuse"
    ],
    "default": "flag",
    "guard": "access.role.manage"
  },
  "attendance.app_biometric": {
    "label": "The phone app opens with fingerprint or face unlock",
    "values": [
      "on",
      "off"
    ],
    "default": "on",
    "guard": "access.role.manage"
  },
  "attendance.app_lock_minutes": {
    "label": "The phone app locks again after (minutes away)",
    "values": [
      "1",
      "5",
      "15",
      "30"
    ],
    "default": "5"
  },
  "kiosk.methods": {
    "label": "At a kiosk people sign in with",
    "values": [
      "pin",
      "qr",
      "face"
    ],
    "default": "pin,qr",
    "multi": true
  },
  "kiosk.training_opens_minutes": {
    "label": "Training check-in at a kiosk opens this many minutes before the start",
    "values": [
      "0",
      "5",
      "10",
      "15",
      "30",
      "60"
    ],
    "default": "15"
  },
  "kiosk.pin_tries": {
    "label": "Wrong kiosk PIN tries before a 15-minute lock",
    "values": [
      "3",
      "5",
      "10"
    ],
    "default": "5",
    "guard": "access.role.manage"
  },
  "field.tracking": {
    "label": "Track field staff on duty (with their consent)",
    "values": [
      "off",
      "on"
    ],
    "default": "off"
  },
  "field.ping_minutes": {
    "label": "A moving phone reports its place every (minutes)",
    "values": [
      "1",
      "2",
      "5",
      "10",
      "15"
    ],
    "default": "5"
  },
  "field.max_accuracy_m": {
    "label": "Ignore places less accurate than (metres)",
    "values": [
      "50",
      "100",
      "200",
      "500"
    ],
    "default": "100"
  },
  "field.trail_retention_days": {
    "label": "Keep the location trail for (days)",
    "values": [
      "7",
      "15",
      "30",
      "45",
      "90",
      "180"
    ],
    "default": "30"
  },
  "roster.max_daily_hours": {
    "label": "Most hours of shifts in a day",
    "values": [
      "8",
      "9",
      "10",
      "11",
      "12"
    ],
    "default": "9"
  },
  "roster.max_weekly_hours": {
    "label": "Most hours of shifts in a week",
    "values": [
      "40",
      "45",
      "48",
      "54",
      "60"
    ],
    "default": "48"
  },
  "roster.max_spread_over_hours": {
    "label": "Longest working day from start to end, breaks included (hours)",
    "values": [
      "10.5",
      "12",
      "13"
    ],
    "default": "10.5"
  },
  "attendance.min_rest_hours": {
    "label": "Least rest between shifts (hours)",
    "values": [
      "0",
      "8",
      "9",
      "10",
      "11",
      "12"
    ],
    "default": "11"
  },
  "attendance.overtime.pre_approval": {
    "label": "Overtime claimed without pre-approval",
    "values": [
      "flag",
      "refuse",
      "allow"
    ],
    "default": "flag"
  },
  "standby.call_out_minimum_hours": {
    "label": "A call-out is paid for at least (hours)",
    "values": [
      "0",
      "1",
      "2",
      "3",
      "4"
    ],
    "default": "2"
  },
  "roster.change_notice_hours": {
    "label": "Notice before a published shift changes (hours)",
    "values": [
      "0",
      "12",
      "24",
      "48",
      "72"
    ],
    "default": "24"
  },
  "roster.open_shift_rule": {
    "label": "Open shifts go to",
    "values": [
      "manager_picks",
      "first_come"
    ],
    "default": "manager_picks"
  },
  "roster.min_weekly_offs": {
    "label": "Weekly offs each week at least",
    "values": [
      "0",
      "1",
      "2"
    ],
    "default": "1"
  },
  "attendance.late_mark_penalty": {
    "label": "Each late mark over the free ones costs (days of pay)",
    "values": [
      "0",
      "0.5",
      "1"
    ],
    "default": "0"
  },
  "attendance.short_hours.band1": {
    "label": "Short day: the shortest band is worked time under (hours)",
    "values": [
      "2",
      "3",
      "4",
      "5"
    ],
    "default": "4"
  },
  "attendance.short_hours.band2": {
    "label": "Short day: the middle band ends at (hours)",
    "values": [
      "5",
      "6",
      "7"
    ],
    "default": "6"
  },
  "attendance.short_hours.band3": {
    "label": "Short day: the longest band ends at (hours; a full day from here)",
    "values": [
      "7",
      "8",
      "9"
    ],
    "default": "8"
  },
  "attendance.frequent_breaks.count": {
    "label": "Frequent breaks: more breaks than this in a day",
    "values": [
      "2",
      "3",
      "4",
      "5",
      "6"
    ],
    "default": "3"
  },
  "attendance.frequent_breaks.minutes": {
    "label": "Frequent breaks: or breaks adding up to at least (minutes a day)",
    "values": [
      "30",
      "45",
      "60",
      "90",
      "120"
    ],
    "default": "60"
  },
  "attendance.regularise_monthly_limit": {
    "label": "Fixes a month with manager approval only",
    "values": [
      "0",
      "2",
      "3",
      "4",
      "5",
      "6",
      "8",
      "10"
    ],
    "default": "4"
  },
  "attendance.wfh_monthly_limit": {
    "label": "Work from home days a month with manager approval only",
    "values": [
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "8",
      "10",
      "15",
      "22"
    ],
    "default": "4"
  },
  "attendance.day_place_rule": {
    "label": "A day with both office and remote punches counts as",
    "values": ["office_wins", "remote_wins", "first_punch", "last_punch", "most_hours", "office_hours"],
    "labels": {"office_wins": "Office (any office punch)", "remote_wins": "Remote (any remote punch)", "first_punch": "Where the first punch was", "last_punch": "Where the last punch was", "most_hours": "Where most hours were worked", "office_hours": "Office once its hours reach the number below"},
    "default": "office_wins"
  },
  // Answer 3299 (e).
  "attendance.day_place_office_hours": { "label": "With \"office hours reach\", a mixed day is office from (hours)", "values": ["2", "3", "4", "5", "6"], "default": "4", "scopes": ["tenant", "legal_entity", "location"] },
  "attendance.wfh_same_day": {
    "label": "Clock in as work from home on the day (sent for approval)",
    "values": [
      "on",
      "off"
    ],
    "default": "on"
  },
  "timesheet.off_day_hours": { "label": "Timesheet: hours on a holiday or a full day of leave", "values": ["warn", "block", "allow"], "default": "warn", "labels": { "warn": "Allow, and tell the approver", "block": "Refuse the week", "allow": "Allow" }, "scopes": ["tenant", "legal_entity", "location"] },
  "timesheet.week_hours.check": { "label": "Timesheet: a week under the minimum or over the maximum hours", "values": ["off", "warn", "block"], "default": "off", "labels": { "off": "Not checked", "warn": "Allow, and tell the approver", "block": "Refuse the week" }, "scopes": ["tenant", "legal_entity", "location"] },
  "timesheet.week_hours.min": { "label": "Timesheet: minimum hours a week (a fifth less for each weekday on holiday or leave)", "values": ["none", "20", "25", "30", "35", "37.5", "40", "45"], "default": "none", "labels": { "none": "No minimum" }, "scopes": ["tenant", "legal_entity", "location"] },
  "timesheet.week_hours.max": { "label": "Timesheet: maximum hours a week", "values": ["none", "40", "45", "48", "50", "55", "60", "70"], "default": "none", "labels": { "none": "No maximum" }, "scopes": ["tenant", "legal_entity", "location"] },
  "attendance.shift_allowance.min_hours": { "label": "Shift allowance: counted only after this many hours worked on the shift", "values": ["off", "4", "5", "6", "7", "8"], "default": "off", "labels": { "off": "Any day worked" }, "scopes": ["tenant", "legal_entity", "location", "department"] },
  "attendance.auto_shift": { "label": "Shift picked from the check-in time (that day only)", "values": ["off", "30", "60", "90", "120"], "default": "off", "labels": { "off": "Off", "30": "Within 30 minutes of a shift start", "60": "Within 1 hour of a shift start", "90": "Within 1.5 hours of a shift start", "120": "Within 2 hours of a shift start" }, "scopes": ["tenant", "legal_entity", "location", "department"] },
  "employee_code.number_width": { "label": "New employee codes: running number digits", "values": ["3", "4", "5", "6", "7"], "default": "4", "scopes": ["tenant", "legal_entity"] },
  "employee_code.location_code": { "label": "New employee codes: add the work location code after the prefix", "values": ["off", "on"], "default": "off", "scopes": ["tenant", "legal_entity"] },
  "attendance.rollcall_hours": { "label": "Fire roll-call: a check-in with no check-out counts as on site for (hours)", "values": ["8", "12", "16", "24", "36", "48"], "default": "24", "scopes": ["tenant", "location"] },
  "attendance.presence": {
    "label": "Presence-based attendance on work-from-home days",
    "values": [
      "off",
      "on"
    ],
    "default": "off"
  },
  "attendance.on_duty.ahead_days": {
    "label": "On duty can be asked this many days ahead",
    "values": [
      "0",
      "7",
      "15",
      "30",
      "60",
      "90"
    ],
    "default": "30"
  },
  "attendance.on_duty.back_days": {
    "label": "On duty can be asked this many days back",
    "values": [
      "0",
      "3",
      "7",
      "15",
      "30",
      "60"
    ],
    "default": "60"
  },
  "attendance.on_duty.send_back": {
    "label": "Managers can send on duty back for changes",
    "values": [
      "on",
      "off"
    ],
    "default": "on"
  },
  "attendance.permission.monthly_limit": {
    "label": "Hourly permissions a month",
    "values": [
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6"
    ],
    "default": "2"
  },
  "attendance.permission.max_minutes": {
    "label": "Longest hourly permission (minutes)",
    "values": [
      "30",
      "60",
      "90",
      "120",
      "180",
      "240"
    ],
    "default": "120"
  },
  "leave.notice_days.default": {
    "label": "Apply leave at least this many days ahead (types without their own number)",
    "values": [
      "0",
      "1",
      "2",
      "3",
      "5",
      "7",
      "10",
      "14",
      "15",
      "21",
      "30"
    ],
    "default": "0"
  },
  "leave.on_behalf.approval": {
    "label": "Leave HR applies for someone",
    "values": [
      "chain",
      "approved"
    ],
    "default": "chain"
  },
  "leave.send_back": {
    "label": "Approvers can send leave back for changes",
    "values": [
      "on",
      "off"
    ],
    "default": "on"
  },
  "leave.team_compare": {
    "label": "People see their team's average beside their own (hours a day, leave taken)",
    "values": [
      "on",
      "off"
    ],
    "default": "on"
  },
  "leave.encashment.window": {
    "label": "Leave can be cashed in while working",
    "values": [
      "off",
      "any_month",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12"
    ],
    "default": "off"
  },
  // Answer 3233: the earned-leave law.
  "attendance.late_penalty_takes": {
    "label": "The late-mark penalty is taken from",
    "values": [
      "leave_first",
      "pay"
    ],
    "labels": {
      "leave_first": "Leave balance first, then pay",
      "pay": "Pay only"
    },
    "default": "leave_first"
  },
  "leave.backdated_days": {
    "label": "People can apply for leave up to this many days back (more needs HR)",
    "values": [
      "7",
      "15",
      "30",
      "45",
      "60",
      "90"
    ],
    "default": "30"
  },
  "leave.joiner_cutoff_day": {
    "label": "Joiners after this day of the month get no credit for that month",
    "values": [
      "off",
      "10",
      "15",
      "20",
      "25"
    ],
    "labels": {
      "off": "Off: share by days worked"
    },
    "default": "off"
  },
  "leave.absent_to_leave": {
    "label": "Absent days at the month lock",
    "values": [
      "lop",
      "leave_first"
    ],
    "labels": {
      "lop": "Stay loss of pay",
      "leave_first": "Taken from leave balance first, then loss of pay"
    },
    "default": "lop"
  },
  "leave.deduct_order": {
    "label": "When leave is taken for absent days or late marks, take it from",
    "values": [
      "casual_first",
      "earned_first"
    ],
    "labels": {
      "casual_first": "Casual leave first, then earned leave",
      "earned_first": "Earned leave first, then casual leave"
    },
    "default": "casual_first"
  },
  "leave.approve_from_email": {
    "label": "Approvers can approve leave from the email (single-use link)",
    "values": [
      "on",
      "off"
    ],
    "default": "on"
  },
  "leave.bradford": {
    "label": "Absence score (Bradford) in leave reports and to approvers",
    "values": [
      "off",
      "on"
    ],
    "default": "off"
  },
  "leave.bradford.warn_at": {
    "label": "Warn approvers when the absence score reaches",
    "values": [
      "125",
      "250",
      "400",
      "650"
    ],
    "default": "250"
  },
  "leave.bradford.period_days": {
    "label": "Absence score looks back over",
    "values": [
      "90",
      "180",
      "365"
    ],
    "labels": {
      "90": "The last 3 months",
      "180": "The last 6 months",
      "365": "The last 12 months"
    },
    "default": "365"
  },
  "leave.earned_law": { "label": "Earned leave follows", "values": ["osh", "factories"], "labels": { "osh": "OSH Code 2020 (180 days worked)", "factories": "Factories Act 1948 (240 days worked, old rule)" }, "default": "osh", "scopes": ["tenant"] },
  "leave.year_end.encash_excess": {
    "label": "At year end, pay out cash-in leave over the carry-forward limit",
    "values": [
      "on",
      "off"
    ],
    "default": "on"
  },
  "leave.liability.divisor": {
    "label": "Daily pay for the leave liability: monthly pay divided by",
    "values": [
      "26",
      "30",
      "calendar"
    ],
    "default": "26"
  },
  "leave.probation.leave": {
    "label": "Leave while on probation",
    "values": [
      "all",
      "casual_sick_unpaid",
      "unpaid_only"
    ],
    "default": "all"
  },
  "leave.comp_off.claim_within_days": {
    "label": "Claim comp-off within (days of the work)",
    "values": [
      "7",
      "15",
      "30",
      "45",
      "60"
    ],
    "default": "30"
  },
  "leave.comp_off.auto_from_roster": {
    "label": "Credit comp-off automatically when the roster puts someone to work on a weekly off or holiday and they work it",
    "values": [
      "off",
      "on"
    ],
    "default": "off"
  },
  "leave.overview.no_leave_days": {
    "label": "Team leave: \"no leave taken\" means none approved in the last (days)",
    "values": [
      "30",
      "60",
      "90",
      "120",
      "180"
    ],
    "default": "90"
  },
  "leave.calendar_feed": {
    "label": "People may add their leave, holidays, 1:1s and training to their own calendar app (a private link)",
    "values": [
      "off",
      "on"
    ],
    "default": "on"
  },
  "leave.comp_off.expiry_days": {
    "label": "Comp-off must be used within (days of the work)",
    "values": [
      "30",
      "45",
      "60",
      "90",
      "180",
      "365",
      "never"
    ],
    "default": "60"
  },
  "leave.block_leave.days": {
    "label": "Block leave length (working days in a row)",
    "values": [
      "5",
      "10",
      "15"
    ],
    "default": "10"
  },
  "leave.block_leave.next_year_days": {
    "label": "A block may run into the next leave year if it starts within (days)",
    "values": [
      "0",
      "30",
      "60",
      "90"
    ],
    "default": "60"
  },
  "leave.optional_holiday.prorate_on_move": {
    "label": "Prorate optional holidays after a move to another office",
    "values": [
      "yes",
      "no"
    ],
    "default": "yes"
  },
  "leave.year_start_month": {
    "label": "Leave year starts in",
    "values": [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12"
    ],
    "default": "1"
  },
  "leave.block_dates.mode": {
    "label": "Planned leave on company block dates",
    "values": [
      "block",
      "warn"
    ],
    "default": "block"
  },
  "payroll.arrears.auto_draft": {
    "label": "Draft arrears by themselves after a back-dated salary change or joining date",
    "values": ["on", "off"],
    "default": "on",
    "labels": { "on": "On: draft them; payroll still checks and approves each one", "off": "Off: payroll drafts them by hand" }
  },
  "payroll.journal.suspense": {
    "label": "Pay lines with no ledger account go to the suspense account",
    "values": ["on", "off"],
    "default": "on",
    "labels": { "on": "On: park them there and let the journal go to the books", "off": "Off: refuse the export until every line is mapped" }
  },
  "payroll.costing.split": {
    "label": "Split each person's payroll cost by",
    "values": ["cost_centre", "project_hours"],
    "default": "cost_centre",
    "labels": { "cost_centre": "Cost centre (from the job)", "project_hours": "Project hours (approved timesheets, else allocations)" }
  },
  "payroll.journal.format": {
    "label": "Journal export format",
    "values": ["csv", "tally", "zoho", "sap", "oracle"],
    "default": "csv",
    "labels": { "csv": "CSV", "tally": "Tally (XML)", "zoho": "Zoho Books (CSV)", "sap": "SAP (flat file)", "oracle": "Oracle GL (interface CSV)" }
  },
  "payroll.variance_threshold_pct": {
    "label": "Ask to confirm a net pay change above (%)",
    "values": [
      "5",
      "10",
      "15",
      "20",
      "25"
    ],
    "default": "10"
  },
  // Answer 3300 (1): pause an employee.
  "people.pause.enabled": { "label": "HR can pause an employee (sabbatical, suspension and similar)", "values": ["off", "on"], "default": "off", "scopes": ["tenant"], "labels": { "off": "Off", "on": "On" } },
  "people.pause.reasons": { "label": "Reasons for a pause (comma list)", "values": [], "text": { "maxLength": 600 }, "default": "Sabbatical,Long absence,Suspension,Career break", "scopes": ["tenant"] },
  "people.pause.pay": { "label": "Days on pause are", "values": ["unpaid", "paid"], "default": "unpaid", "scopes": ["tenant"], "labels": { "unpaid": "Unpaid", "paid": "Paid as usual" } },
  "people.pause.accrues": { "label": "Leave is earned during a pause", "values": ["no", "yes"], "default": "no", "scopes": ["tenant"], "labels": { "no": "No", "yes": "Yes" } },
  "people.pause.access": { "label": "Sign-in during a pause", "values": ["keep", "pause"], "default": "keep", "scopes": ["tenant"], "labels": { "keep": "Keeps working", "pause": "Stopped until the day back" } },
  "learning.categories": { "label": "Course categories (comma list)", "values": [], "text": { "maxLength": 600 }, "default": "Compliance,Technical,Leadership,Soft skills,Safety,Onboarding", "scopes": ["tenant"] },
  "documents.locker.enabled": { "label": "Private locker for personal files", "values": ["off", "on"], "default": "off", "scopes": ["tenant"], "labels": { "off": "Off", "on": "On" } },
  "documents.locker.max_mb": { "label": "Private locker: space for each person (MB)", "values": ["10", "25", "50", "100"], "default": "25", "scopes": ["tenant"] },
  "payroll.pay_currency.enabled": { "label": "Pay some people in another currency", "values": ["off", "on"], "default": "off", "scopes": ["tenant", "legal_entity"] },
  // Answer 3300 (8): the kinds of pay change.
  "payroll.revision.reasons": { "label": "Kinds of pay change (comma list)", "values": [], "text": { "maxLength": 600 }, "default": "Annual hike,Promotion,Mid-year revision,Adjustment,Correction", "scopes": ["tenant"] },
  "payroll.net_rounding": {
    "label": "Round net pay",
    "values": [
      "none",
      "rupee"
    ],
    "default": "rupee"
  },
  "payroll.standard_daily_hours": {
    "label": "Standard hours a day (for hourly rates and cost rates)",
    "values": [
      "8",
      "8.5",
      "9"
    ],
    "default": "8"
  },
  "payroll.leave_encashment_basis": {
    "label": "Leave encashment is paid on",
    "values": [
      "basic_da",
      "gross"
    ],
    "default": "basic_da"
  },
  "payroll.protected_net_percent": {
    "label": "Recoveries leave at least this share of gross pay (%)",
    "values": [
      "0",
      "10",
      "20",
      "25",
      "30",
      "40",
      "50"
    ],
    "default": "0"
  },
  "payroll.notice_shortfall": {
    "label": "An unserved notice period is",
    "values": [
      "recover",
      "waive"
    ],
    "default": "recover"
  },
  "payroll.one_time_review_above": {
    "label": "One-time pay above this amount needs approval",
    "values": [
      "none",
      "10000",
      "25000",
      "50000",
      "100000"
    ],
    "default": "50000"
  },
  "payroll.mid_period.join": {
    "label": "Joining in the middle of a month is paid",
    "values": [
      "segments",
      "cutoff",
      "next_month_arrears"
    ],
    "default": "segments"
  },
  "payroll.mid_period.exit": {
    "label": "Leaving in the middle of a month is paid",
    "values": [
      "segments",
      "cutoff"
    ],
    "default": "segments"
  },
  "payroll.mid_period.revision": {
    "label": "A pay change in the middle of a month is paid",
    "values": [
      "segments",
      "cutoff",
      "next_month_arrears"
    ],
    "default": "segments"
  },
  "payroll.mid_period.cutoff_day": {
    "label": "Whole-month cut-off day (changes after it are paid next month)",
    "values": [
      "10",
      "15",
      "20",
      "25"
    ],
    "default": "15"
  },
  "payroll.settings.second_person": {
    "label": "Payroll setting changes need a second person",
    "values": [
      "on",
      "off"
    ],
    "default": "on",
    "guard": "access.role.manage"
  },
  "payroll.settings.lapse_days": {
    "label": "A payroll setting change nobody decides lapses after (days)",
    "values": [
      "7",
      "14",
      "21",
      "30"
    ],
    "default": "14"
  },
  "payroll.payslip_email": {
    "label": "Email payslips as password-protected PDFs",
    "values": [
      "off",
      "on"
    ],
    "default": "off"
  },
  "payroll.document_retention_years": {
    "label": "Keep issued pay documents for (years)",
    "values": [
      "8",
      "10",
      "12",
      "15"
    ],
    "default": "8",
    "guard": "access.role.manage"
  },
  "tax.regime_cutoff": {
    "label": "Employees choose their tax regime until (day of the tax year)",
    "values": [
      "04-30",
      "05-31",
      "06-30",
      "07-31"
    ],
    "default": "05-31"
  },
  "tax.proof_window_opens": {
    "label": "Tax proof window opens",
    "values": [
      "10-01",
      "11-01",
      "12-01",
      "01-01",
      "01-15"
    ],
    "default": "01-01"
  },
  "tax.proof_cutoff": {
    "label": "Tax proof cut-off",
    "values": [
      "01-31",
      "02-15",
      "02-28",
      "03-15"
    ],
    "default": "02-28"
  },
  "exit.notice.probation": {
    "label": "Notice period during probation",
    "values": [
      "0d",
      "7d",
      "15d",
      "30d",
      "45d",
      "60d",
      "90d",
      "1m",
      "2m",
      "3m"
    ],
    "default": "15d",
    "dated": true
  },
  "exit.notice.confirmed": {
    "label": "Notice period once confirmed",
    "values": [
      "0d",
      "7d",
      "15d",
      "30d",
      "45d",
      "60d",
      "90d",
      "1m",
      "2m",
      "3m"
    ],
    "default": "30d",
    "dated": true
  },
  // Answer 3308 (1): a second HR person confirms a death in service.
  "exit.death.confirm": { "label": "Another HR person confirms a death in service", "values": ["on", "off"], "default": "off", "scopes": ["tenant"] },
  // Answer 3308 (6): HR records a resignation received by email or on paper.
  "exit.resignation.hr_recorded": { "label": "HR can record a resignation received by email or on paper", "values": ["on", "off"], "default": "off", "scopes": ["tenant"] },
  // Answer 3308 (4): the clearance list.
  "exit.clearance.items": { "label": "Clearance items (item, owner team, due days from the last working day)", "values": [], "text": { "maxLength": 3000 }, "default": "Work and files handed over:Manager:0,Accounts closed; devices and data handed back:IT:0,Access card; keys and seat handed back:Admin:0,Advances; loans and expense claims settled:Finance:0,Documents and exit formalities done:HR:0", "scopes": ["tenant"] },
  // Answer 3308 (7): exit notices.
  "exit.notices": { "label": "Exit notices (clearance complete; staff login closes, use the alumni sign-in)", "values": ["on", "off"], "default": "on", "scopes": ["tenant"] },
  // Answer 3308 (2): the company's exit reasons.
  "exit.reasons": { "label": "Exit reasons (reason and voluntary or involuntary)", "values": [], "text": { "maxLength": 1500 }, "default": "A better opportunity:voluntary,Higher studies:voluntary,Moving to another city:voluntary,Family reasons:voluntary,Health:voluntary,A change of career:voluntary,My manager:voluntary,The work or the team:voluntary,Pay and benefits:voluntary,Something else:voluntary", "scopes": ["tenant"] },
  // Answer 3323 (2): a last working day on a weekend or holiday.
  "exit.lwd.non_working": { "label": "If the last working day by notice falls on a weekend or holiday (HR can still edit the date)", "values": ["keep", "previous", "next"], "labels": { "keep": "Keep as is", "previous": "Previous working day", "next": "Next working day" }, "default": "previous", "scopes": ["tenant", "legal_entity"] },
  // Answer 3246: the experience letter is never held; issued N days after the last day.
  "exit.experience_letter_days": { "label": "Exit: issue the experience letter this many days after the last day (never held)", "values": ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30"], "default": "10", "scopes": ["tenant"] },
  "retirement.age": {
    "label": "Retirement age",
    "values": [
      "58",
      "60",
      "62",
      "65"
    ],
    "default": "58"
  },
  "retirement.alert_months": {
    "label": "Open the retirement exit this many months before",
    "values": [
      "1",
      "3",
      "6"
    ],
    "default": "6"
  },
  "vrs.benefit_days": {
    "label": "VRS benefit: days of basic + DA per completed year",
    "values": [
      "30",
      "45",
      "60",
      "90"
    ],
    "default": "45"
  },
  "absconding.days": {
    "label": "Absconding timeline (days: hold, notice 1, notice 2, abandonment)",
    "values": [
      "3,7,14,21",
      "3,7,14,30",
      "5,10,20,30"
    ],
    "default": "3,7,14,21"
  },
  "alumni.access_years": {
    "label": "Alumni can read their documents for (years after leaving)",
    "values": [
      "3",
      "5",
      "7",
      "10"
    ],
    "default": "7"
  },
  "rehire.pf": {
    "label": "Rehire: PF membership (the UAN is always kept)",
    "values": [
      "continue",
      "transfer",
      "fresh"
    ],
    "default": "continue"
  },
  "rehire.same_fy_tax": {
    "label": "Rehire in the same financial year: tax",
    "values": [
      "combine",
      "previous_employer"
    ],
    "default": "combine"
  },
  "rehire.service": {
    "label": "Rehire: service",
    "values": [
      "fresh",
      "continuous",
      "break_counted"
    ],
    "default": "fresh"
  },
  "rehire.gratuity": {
    "label": "Rehire: gratuity service",
    "values": [
      "fresh",
      "add_prior"
    ],
    "default": "fresh"
  },
  "rehire.leave": {
    "label": "Rehire: leave balance",
    "values": [
      "fresh",
      "carry"
    ],
    "default": "fresh"
  },
  "rehire.probation": {
    "label": "Rehire: probation",
    "values": [
      "normal",
      "skip_if_break_lt_6m",
      "never"
    ],
    "default": "normal"
  },
  "rehire.prior_records": {
    "label": "Rehire: earlier warnings and PIPs",
    "values": [
      "hr_only",
      "manager",
      "hidden"
    ],
    "default": "hr_only"
  },
  "audit.retention_years": {
    "label": "Keep the audit log for (years)",
    "values": [
      "8",
      "9",
      "10",
      "12",
      "15",
      "20"
    ],
    "default": "8",
    "guard": "access.role.manage"
  },
  "auth.sign_in_history.keep_days": {
    "label": "Keep sign-in history (ended sessions and the sign-in log) for (days)",
    "values": [
      "365",
      "730",
      "1095",
      "1825",
      "2555"
    ],
    "default": "365",
    "guard": "access.role.manage"
  },
  // Answer 3299 (f).
  "attendance.night_hours": {"label": "Late-night hours tracked for pay", "values": ["off", "21-06", "22-06", "22-05", "23-06"], "labels": {"off": "Not tracked", "21-06": "9 pm to 6 am", "22-06": "10 pm to 6 am", "22-05": "10 pm to 5 am", "23-06": "11 pm to 6 am"}, "default": "off", "scopes": ["tenant", "legal_entity", "location"]},
  // Answer 3301 (2).
  "attendance.assumed_present_people": { "label": "People always paid as present (employee codes)", "values": [], "text": { "maxLength": 2000 }, "default": "", "scopes": ["tenant", "legal_entity"] },
  // Answers 3301 (1) / 3320 (1): a reminder this long after the shift starts with no check-in, or ends with no check-out (in-app and push, once a shift).
  "attendance.punch_reminder_minutes": {"label": "Remind people who have not checked in or out (minutes after the shift starts or ends)", "values": ["off", "10", "15", "30", "60"], "labels": {"off": "Off", "10": "10 minutes", "15": "15 minutes", "30": "30 minutes", "60": "1 hour"}, "default": "off", "scopes": ["tenant", "legal_entity", "location"]},
  // Answers 3301 (1) / 3320 (1): the manager hears this much later if the person still has not punched.
  "attendance.punch_reminder_manager_minutes": {"label": "Then tell the manager after a further (minutes)", "values": ["15", "30", "60", "120"], "default": "30", "scopes": ["tenant", "legal_entity", "location"]},
  // Answer 3320 (4): no check-out this many hours after the shift ends clocks the person out at the shift end, flagged to the manager (never overtime by itself).
  "attendance.auto_clock_out_hours": {"label": "Clock people out automatically if they have not, hours after the shift ends", "values": ["off", "2", "4", "6", "8"], "labels": {"off": "Off", "2": "2 hours", "4": "4 hours", "6": "6 hours", "8": "8 hours"}, "default": "off", "scopes": ["tenant", "legal_entity", "location"]},
  // Answer 3320 (2): staff availability; people change the days they cannot work at least this many days ahead (off: not used).
  "roster.availability_notice_days": {"label": "Staff availability: people change the days they cannot work at least (days ahead)", "values": ["off", "0", "3", "7", "14"], "labels": {"off": "Not used", "0": "Any time", "3": "3 days ahead", "7": "7 days ahead", "14": "14 days ahead"}, "default": "off", "scopes": ["tenant", "legal_entity", "location"]},
  // Answer 3320 (3): people may give a shift to a teammate (who agrees) or drop it, the manager approving like a swap.
  "roster.giveaway": {"label": "Let people give away a shift (to a teammate, or drop it)", "values": ["off", "on"], "default": "off", "scopes": ["tenant", "legal_entity", "location"]},
  // Answer 3320 (3): a shift is dropped (with no teammate taking it) at least this many hours before it starts.
  "roster.giveaway_notice_hours": {"label": "A shift can be dropped up to (hours before it starts)", "values": ["12", "24", "48", "72"], "default": "24", "scopes": ["tenant", "legal_entity", "location"]},
  // Answer 3311 (1) / 3335: absent this many working days in a row (no leave or fix) alerts the manager and HR, who may start the absconding process; the system never starts it.
  "attendance.absence_alert_days": {"label": "Tell the manager and HR when someone is absent this many working days in a row", "values": ["off", "2", "3", "5", "7"], "labels": {"off": "Off", "2": "2 days", "3": "3 days", "5": "5 days", "7": "7 days"}, "default": "off", "scopes": ["tenant", "legal_entity", "location"]},
  // Answer 3314: a stricter wage-payment day than the law's (rule set IN.WAGEDUE); the run and the payroll home warn past it, never block.
  "payroll.wage_deadline_day": {"label": "Warn when a month's wages are not paid by", "values": ["law", "1", "3", "5"], "labels": {"law": "The law's day", "1": "The 1st of the next month", "3": "The 3rd of the next month", "5": "The 5th of the next month"}, "default": "law", "scopes": ["tenant", "legal_entity"]},
  // Answer 3305 (13): a change to the bonus rates applies at once (default), or from the next bonus year (the year's rates are kept).
  "payroll.bonus.rate_lock": {"label": "A change to the bonus rates applies", "values": ["now", "year"], "labels": {"now": "At once, to bonuses not yet approved", "year": "From the next bonus year"}, "default": "now", "scopes": ["tenant", "legal_entity"]},
};
