# Functional review 02: Attendance (14 Dec 2026)

Sources:
- **Code inventory:** read-only, 14 Dec. Main files are apps/api/src/time/*: attendance, devices, kiosk, roster, overtime, periods, night-work.
- **Research:** docs/yukthix/reference/competitor-notes/attendance-research-2026-12.md. Central law figures come from official texts: OSH Code, OSH Central Rules G.S.R. 345(E), Code on Wages, DPDP Act.

## Verdict
Attendance is very broad, and ahead of greytHR and Keka on rules. It has:
- **Capture:** multi-point geofences, office IP and Wi-Fi checks, phone binding, offline sync, a kiosk (PIN, QR and face slot).
- **Shifts and rosters:** dated shifts, night, flexi and split shifts, rosters with legal checks, open shifts, auto-roster, standby.
- **Night work:** consent for women at night by one-time code.
- **Overtime:** OT plans and caps.
- **Month close:** a two-step lock with a second sign-in, and a payroll feed.

What is missing:
- **Hardware link:** a real biometric device link. Most Indian offices and factories use eSSL, ZKTeco or Matrix machines.
- **Legal details:** a few overtime and penalty rules (section A).

## A. Must fix (law)
| # | Gap | Today | Law | Fix |
|---|---|---|---|---|
| A1 | OT rounding | Rounds down | OSH Central Rules r.69: 15-30 min counts as 30 min; over 30 min counts as 1 h | Apply r.69 rounding when OT is paid under the OSH Code |
| A2 | OT basis | Minutes past the scheduled day | s.27: 2x pay on daily OR weekly excess, whichever is better for the worker | Work out both and pay the higher |
| A3 | OT consent | No record | s.27: overtime needs the worker's consent | Consent tick on the OT plan or claim, audited |
| A4 | Late-mark penalty | Off by default (3 free, penalty 0); HR can switch on loss of pay | Code on Wages ss.19-20: a cut bigger than the time missed counts as a **fine**: it needs an approved list, a show-cause notice and a cap of 3% of wages (research reading, not tested in court) | Keep it off by default. When HR switches it on, show a warning and cap it at 3% of monthly wages |
| A5 | Register | State formats, marked "verify" | r.72: FORM XIV attendance register; electronic is allowed; English or Hindi plus the local language; keep 5 years | Add FORM XIV; keep 5 years |
| A6 | Face data consent | Kiosk face enrolment exists; consent record not checked | SPDI rules (until about May 2027): written consent for biometrics. DPDP afterwards: employment purpose; erase when the purpose ends | Consent record at enrolment; erase face data on exit |
| A7 | Field tracking | Consent, 30-day trail | DPDP purpose limit | Confirm tracking stops at clock-out |
| A8 | Weekly hours | Roster max 9 h/day, 48 h/week | s.25: 8 h/day; r.64: 48 h/week; s.26: at most 6 days a week; states mostly 10 h/day and 144 h OT a quarter (2025-26) | Hours and OT caps per state from a table, like the leave minimums |

## B. Should add (buyers expect it)
| # | Item | Why |
|---|---|---|
| B1 | **Biometric device link** (eSSL/ZKTeco push protocol, Matrix) | Most common capture in Indian SMEs and factories; competitors all have it; our only route today is a generic batch upload |
| B2 | CSV punch import | Day-1 migration and devices with no network |
| B3 | Missing-punch handling | Today it stays "missing" until fixed. Competitors auto-close or remind |
| B4 | Selfie on phone punch (setting) | Keka, greytHR and Zoho offer it against buddy punching |
| B5 | Face-match provider for kiosk | Only a dev fake today |
| B6 | Real maps provider | Field tracking and geofence pickers |

## C. Ideas, later
Auto shift detection from punch times; "why is my day a half day" explanation (same idea as leave balances); attendance via Ask YukthiX ("fix my missed punch").

## D. Known open items
time-devices e2e failing in cloud (Builder 1); shortcuts in field (first 200 staff), hybrid (today's place for the whole week); about 400 manual time tests mostly without recorded status.
