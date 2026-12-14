# Zoho Shifts hands-on (15 Dec 2026)

Account: founder's own YukthiX demo Zoho login. I created a test organisation, "YX test - delete me" (id 60100725531). No employees were added and no invites were sent. I saved one draft shift for the founder (Wed 16 Dec, 09:00-18:00), never published it, and then cleared it. The organisation itself can't be deleted from inside Shifts (Manage organisations has no delete). It's on a 29-day trial and stays empty.

## What Zoho Shifts offers
- **Schedule editor**: a week grid by employee, with an **open shifts** row. Hours and **labour cost** per person and per day. A shift has time, breaks, position, notes, **repeat** (every N weeks on chosen days, with an end date) and a publish tick. Shifts stay as drafts until **Publish**. Tools: unpublish, **auto schedule** (fills open shifts with staff), copy previous week, apply or save a week as a template, clear shifts, calendar sync, export, print.
- **Employee options**:
  - **availability**, changed N days ahead;
  - **shift swap**, **shift offer** (give a shift to a colleague) and **shift drop**, each with optional manager approval and "respect schedule limits", and drops must be N hours before the start;
  - **open-shift pickup**, with optional approval;
  - **employee confirms each shift**.
- **Time clock**:
  - clock in from web or mobile, GPS within N metres, and clock in without a scheduled shift;
  - a **window** for clocking in before or after the shift start, and the same for clock-out;
  - a **late mark** after N minutes;
  - **auto clock-out** N minutes after the shift end, or after N hours for an unscheduled shift;
  - automatic break deduction;
  - **rounding** (nearest, up or down, by 15 minutes), or snapping to the shift start and end within a grace period;
  - **reminders to clock in or out** N minutes after the shift start or end, and **alerts to managers**.
- **Pay rules**: overtime and double time by day (per weekday), by week, on the **7th day in a row** and on public holidays; overtime rate multipliers; a **shift differential**; blended overtime across jobs with different rates.
- **Other**: breaks (paid or unpaid), positions, job sites, **skills** with an expiry report, access levels (admin, manager, employee), time-off policies, **blocked days** (no leave allowed), public holidays, messages, timesheets and payroll export.
- **Reports**: scheduled hours, time off, availability, skill expiry, worked hours, **scheduled vs actual**, attendance, schedule and timesheet audit.

## Code check (YukthiX Attendance / roster, apps/api/src/time)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Shifts, patterns, roster, publish, copy week | Yes | roster.service.ts, schedule.ts |
| Auto roster | Yes | auto-roster.service.ts, auto-roster-plan.ts |
| Open shifts and pickup | Yes | open-shifts.service.ts |
| Shift swap: colleague agrees, manager approves | Yes | roster.service.ts:749 (SHIFT_SWAP) |
| Rest gaps, consecutive days, night-work consent (Factories Act) | Yes | roster-guard.ts, roster-rules.ts, night-work.service.ts, factories-act.spec.ts |
| Skills / licences with expiry, required per shift | Yes | licences.service.ts, roster-licences.controller.ts |
| Geofence, kiosk, devices, late mark and grace, missed punch regularisation | Yes | attendance.service.ts, kiosk.service.ts, field-rules.ts |
| Overtime plans and approval, comp-off for rostered holidays | Yes | overtime.service.ts, ot-plan-rules.ts, roster-comp-off.spec.ts |
| Hybrid, on-duty, field visits, standby | Yes | hybrid.service.ts, on-duty-rules.ts, field.service.ts, standby.service.ts |
| **Staff availability** (when I can / can't work), used by the auto roster | **No** | no availability store in roster code |
| **Give away / drop a shift** (offer to anyone, or drop with notice) | **No** | swap only (one named colleague) |
| **Labour cost on the roster** (hours x pay rate per day / week) | **No** | no cost in roster or auto-roster |
| **Reminder to clock in / out** when the shift started or ended without a punch, plus a manager alert | **No** | reminders only on approvals |
| **Clock-in window and auto clock-out** | **No** | no early-punch window or auto clock-out |
| **Scheduled vs actual** report | Check | team-today and insights show the day; no rostered-vs-worked report found |
| Rounding punches to 15 minutes | Not for India | statutory hours use actual time |
