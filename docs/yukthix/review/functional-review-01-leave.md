# Functional review 01: Leave (14 Dec 2026)

Sources:
- Code inventory: read-only; paths are in the session notes.
- Competitor research: Keka, greytHR, Zoho People, Darwinbox, from public help centres.
- Indian law as of Dec 2026: the four labour codes in force since 21 Nov 2025; OSH Central Rules notified 8 May 2026.
- Legal figures marked (verify) need CA/lawyer confirmation before they become defaults.

## Verdict
Leave is broad and deep, about Zoho People's level, and ahead of greytHR and Keka on rules:
- dated versions, policy scopes and ranking;
- sandwich and clubbing rules, pay steps;
- encashment windows, year-end preview;
- delegation, statutory lock on maternity;
- comp-off from overtime and roster, optional-holiday pro-rating.

The main problem is **legal**: earned leave still follows the old Factories Act, not the OSH Code. Next come two **sales blockers**: bulk balance import, and a state-minimum warning.

## A. Must fix (law)
| # | Gap | Today | Law now | Fix |
|---|---|---|---|---|
| A1 | Annual leave eligibility | 240 days worked (Factories Act s.79, answer 2833) | OSH Code s.32: 180 days; 1 day per 20 worked (1 per 15 for adolescents) | Statutory preset for OSH annual leave; switch factory table to 180 |
| A2 | Refused leave | Counts against the 30-day carry-forward cap | Leave applied for and refused carries forward with no cap | Track refused days separately at year end |
| A3 | Encashment on demand | Only HR windows and year-end excess | A worker may ask for encashment at year end, and of days above 30 | Rule on the OSH preset (verify mechanics) |
| A4 | Exit payout timing | Final settlement pays the balance; timing not checked | Pay wages in lieu by the 2nd working day; within 2 months on retirement or death (verify) | Check final-settlement due dates; add an alert |
| A5 | Adoption 12 weeks | Seed has 12 weeks; age condition not checked | Supreme Court reportedly struck the "child under 3 months" condition (17 Mar 2026, verify) | Remove any age limit if present |
| A6 | State minimums | KA, TN, MH, TS, DL rows, all "verify before go-live" | Sources conflict (MH 1/20 vs 1/12) | CA/lawyer check; add WB, UP, GJ; **warn HR when a policy is below the state floor** |
| A7 | Polling day | Possible as a manual holiday | Paid holiday under RPA s.135B | "Election day" quick-add per state |
| A8 | Leave registers | Not checked | OSH Central Rules forms and retention | Check report covers the register format |

## B. Should add (buyers expect it)
| # | Item | Why |
|---|---|---|
| B1 | **Bulk opening-balance import** (CSV) | Every customer moving from greytHR or Keka needs it on day 1; it is missing |
| B2 | "Why is my balance this?" line per employee | greytHR's top complaint is opaque accrual; easy to win |
| B3 | Certificate upload | Built as a tick-box only; waits on Documents (P05) |
| B4 | Screens for pay steps and HR "cancel some days" | API exists, no screen |
| B5 | Karnataka menstrual leave starter (off by default, HR switch) | Court case still live; offer it as a starter |
| B6 | Comp-off: "OT pay or comp-off" choice per date | greytHR has it; check overlap with our overtime rules |
| B7 | Leave apply by chat (Ask YukthiX "apply leave") | Keka and Darwinbox advertise it; our assistant already prepares actions |

## C. Ideas, later
Leave donation/pool (none of the four has it), quarter-day leave (we decided hourly permission instead, answer 2477), public-holiday feed provider (TIM-42 open).

## D. Known open items
TIM-23 e2e failing (Builder 1 on it); EMP-06 long absence status; LC-06/07/21/25 (W-021); paternity has no state seed (no statutory paternity in private sector, so starter 5 days is fine); about 371 manual leave tests mostly without recorded status.
