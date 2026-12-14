# Zoho People hands-on: admin settings (14 Dec 2026)

Account: a Zoho One organisation lent by the founder's friend (1 user licence; no other employees). Settings screens were only viewed; nothing was saved or changed. No personal data recorded.

## Leave Tracker settings seen
- Methods: Compensatory Off, **Bradford Score** (score = occurrences x occurrences x missed days; score types per leave type, threshold levels, workflow emails on level change).
- Leave policy steps: Details (validity from/expiry) -> Entitlement (effective after N years from joining; accrual yearly/monthly with prorate; reset yearly; carry forward with cap; encash; opening balance; maximum balance; deductible holidays; multiple levels) -> Applicability (criteria OR employee; exceptions) -> Restrictions.
- Restrictions: allow exceeding entitlement; sandwich policy (also a general one by number of days, with auto-reverse when absences become attendance); **clubbing** (cannot be taken with); report display; document upload above N days; durations **full / half / quarter day / hourly**; past N days, future N days, N days in advance; admin-only apply; min/max per request; max consecutive days; min gap between requests; **max requests per week/period**; allowed weekdays.
- Leave request: cancellation rights by who (self / manager / approver) and by time window (current pay period, current day onward, current year); **partial cancellation**; reason mandatory; **leave extension** with the same rights; future requests up to 1 year ahead.
- Additional: password-protected file export (password by email); Google / Microsoft 365 calendar sync with busy status per leave type.
- Work calendar per location (year Apr-Mar, work week).

## Attendance settings seen
- Methods: Office-In vs Remote-In, Regularization, On Duty, Hourly Permission, Break, Kiosk (photo), Location tracking (mobile GPS between check-in and check-out).
- Working hours: first-in/last-out vs every valid pair; strict / lenient / manual expected hours; full and half day from shift; overtime and deviation; max hours per day; round-off.
- Pay days include weekends / statutory weekends / holidays / leave; **late-night work hours** tracked separately per location for pay.
- **Office-In vs Remote-In** rules: which sources count as office (biometric, API, FTP, import, on-duty, regularization, IP ranges, geo ranges); day status when both (any office punch, any remote punch, office hours >= X, most hours, first punch, last punch); custom names.
- Regularization: new entry vs replace first/last; reasons list; within N days; N per week; future allowed; only on approved remote days.
- On duty: full / half / quarter / hourly; types; restrict future.
- Password-protected export.

## HR Help Desk settings seen
- Categories with FAQs, "Ask your manager" category; statuses customisable (Open, In Progress, Pending, On Hold, Closed); feedback 3 or 5 point scale; **auto-reopen on poor rating**; feedback mandatory per category.

## Performance
- Not set up in this account (Getting Started wizard only): review methods, KRA, goals, skill set, competency. Not explored further (would need setup changes).

## Checked against YukthiX code
Already have: leave extension and cancel some days (time/leave.service.ts D12), not-with types (leave.service.ts:230), min gap (:314), days per month cap (:290), hourly permission (dto.ts:277), night shift day rules, reopen window for desk.
Not found in code: **Bradford score**, **quarter-day leave**, **hourly leave units** (only permission), **max requests per week/period**, **office-in vs remote-in day rule**, **late-night hours tracked for pay**, **auto-reopen on poor rating**, **password-protected exports**.
