# What YukthiX takes from Zoho: one-page status (15 Dec 2026)

Source: the numbered answers in compare-summary.md. Status checked against git on test/yukthix-main.
Every item is a company setting with a default unless it is a bug fix. "Items" = numbered points inside the answer.

**Summary:** 31 decisions. 3 done, 1 part-built, 27 not started (builders paused for budget).

## Done (merged)
| No. | What | Area |
|---|---|---|
| 3304 | A missing PT or LWF rule stops the pay run with a clear message; bonus eligibility on the salary rate | Payroll (bug) |
| 3307 | On a death in service, family notice and no-dues letter go to the right record | Exit (bug) |
| 3309 | Learning: a refused, failed or waitlisted enrolment can't be marked done | Learning (bug) |

## Part-built (on the paused Leave branch, not merged)
| No. | What | Area |
|---|---|---|
| 3299 | (a)-(d) Bradford score, quarter-day leave, leave in hours, max requests per period are on the Leave branch. (e)-(f) office/remote rule and late-night hours wait for Attendance. (g) bad-rating reopen became 3321. (h) password-protected exports later | Leave, Attendance |

## Not started
| No. | What (short) | Items | Area |
|---|---|---|---|
| 3300 | Custom employee statuses, ID patterns, shift allowance after N hours, timesheet rules, other currency pay, pay-change reasons, editable exit questions, document locker, learning plans, Ask YukthiX instructions | 12 | Several |
| 3301 | Check-in reminder, assumed-present by grade, timesheet auto-submit, document archive, transfers in approval rules, per-desk notification switches, manager surveys | 7 | Several |
| 3302 | Candidate notes and tags, job alerts by consent, shortlist to hiring manager, triggers, follow-up tasks, resume inbox, parse check, job match (AI, off), translations, cooling-off, attachment types | 11 | Hiring |
| 3303 | Expense rules: no withdraw after approval, out-of-trip lines, per diem from trips, GST bill age, reminders, trip notice, petty cash, attendees, claim PDF, forex mark-up, WhatsApp | 13 | Expenses |
| 3305 | Payroll: holiday pay day, extra TDS, proof reminders, liability report, loan perquisites, PF options, bonus rate lock, missing state PT/LWF, director flag, LTA carry, PT exemption, year-end reimbursements (CA to confirm 8) | 18 | Payroll |
| 3306 | Goal weight rule, anonymous quick feedback, feedback categories, skill raise reason, calibration notice, check-in files, daily reviewer email, hike as amount, 9-box names, company words | 11 | Performance |
| 3308 | Death record second check, editable exit reasons, interview form, clearance list, last-day on holiday, paper resignation, exit notices, exit list filters | 8 | Exit |
| 3310 | Knowledge sharing links, templates, saved list, course report, reminders, item order, ratings, certificate signatory, test attempt limit, explanations, fill-in-blank, must pass | 20 | Learning |
| 3311 | Consecutive-absence alert, absence-pattern score, saved employee groups, Ask YukthiX company settings | 4 | Several |
| 3313 | Spend budgets, itemised bills, bulk add | 3 | Expenses |
| 3314 | "Pay by the 7th" warning on pay runs and dashboard | 1 | Payroll |
| 3315 | Workforce metrics, same period last year, age and service bands, report from a plain question | 4 | Reports |
| 3316 | Metric alerts, written findings under charts | 2 | Reports |
| 3317 | Exit insight, days to fill, leave use, probation headcount, alert options | 4 | Reports |
| 3318 | Letter reminders and accept-by date, acceptance code by SMS | 2 | Letters |
| 3319 | Events, repeating and automatic surveys, ideas box, leadership Q&A, interest groups | 5 | Engage |
| 3320 | Punch reminders, staff availability, give away a shift, clock-in window and auto clock-out | 4 | Roster |
| 3321 | Reopen a ticket on a bad rating (off) | 1 | Help desk |
| 3322 | Interview buffers, minimum notice, reschedule cut-off, daily interview limit | 4 | Hiring |
| 3323 | Skip people serving notice in reviews; last working day on a weekend or holiday | 2 | Performance, Exit |
| 3324 | Managers enrol their team, before/after test, manager rates the change, pin until a date | 4 | Learning, Engage |
| 3325 | Recall a sent letter, extend accept-by, upload paper-signed copy | 3 | Letters |
| 3327 | Up to 2 more signers in order after the person accepts (guarantor, witness, second signatory), off by default per template | 1 | Letters |
| 3328 | Full text editor in every long text box (about 199 screens checked); editor gains tables, alignment, @mention, emoji, pasted images | 2 | Design kit, all areas |
| 3329 | Editor also gets font choice (fixed list incl. Indian scripts), merged table cells, files inside text (video dropped, 3330) | 3 | Design kit, all areas |
| 3332 | Custom buttons that run a workflow; public web forms that create records for HR to review | 2 | Platform |
| 3326 | Plans: features outside the plan shown locked with an upgrade note (parked plans work) | 1 | Plans |

## Not taken, on purpose
Points and leaderboards (2667), team chat and forums, video inside the editor (3330), full custom domain (3285: careers widget now),
visual flow builder.

## Build queue (answer 3334, 15 Dec 2026): every item, one by one, merged before the next starts
Builder 1 (platform, kit, letters, reports, engage, hiring):
1. Rich text editor, kit part (3328-3331), then long-text boxes switched area by area
2. YukthiX Assess: the 4 not-live designed screens (analytics home, Ask analytics, dashboard builder, candidate phone app) (3336)
3. Custom buttons and web forms (3332)
4. Letters: reminders and accept-by, SMS code, recall, extend, paper copy, extra signers (3318, 3325, 3327)
5. Reports: workforce metrics, last year, bands, alerts, findings, exit and hiring insight (3315, 3316, 3317)
6. Learning and Engage (3310, 3324, 3319)
7. Help desk bad-rating reopen (3321), interview booking rules (3322), Hiring (3302)

Builder 2 (HR core: leave, time, pay, money, performance, exit):
1. Leave (3299 a-d), now on feat/yukthix-leave-osh
2. Attendance and roster (3299 e-f, 3301, 3311, 3320)
3. Payroll: pay-by-7th warning (3314), then 3305 (CA-marked items wait for the CA)
4. Expenses (3303, 3313)
5. Performance (3306, 3323 part 1)
6. Exit (3308, 3323 part 2)
7. Remaining general items (3300)
After Builder 1's list: Assess certification features without payment (exam owners and the rest, 3336). Paid booking and the YukthiX proctor service go with the plans and billing work, together with the locked view (3326), at the end.
From Monday 21 Dec 2026 (answer 3338), YukthiX Assess list from assess-deep-REPORT-2026-12-15.md section 8, on the first builder that is free, one item at a time: A1-A14 (A4 face match on the device, A14 three exam modes: answer 3339), then B1, B2, B3, B5, B7, C2, C3, C1a overlay detector (3341), C6, C7, then the D certification items (no payment first).
Checking after all building: full walks of every area as every role, Assess first (3336).

## Missed from the queue (found 16 Dec 2026): answers 3250-3298 (Keka deep research, 14 Dec)
Answer 3334 covers these too, but they were never put in the build queue above. A quick code search on 16 Dec suggests these are NOT built yet:
3262 attendance month start day, 3266 roster upload from Excel, 3267 liveness check, 3269 attendance phone app, 3273 payslips on WhatsApp,
3277 screening and knockout questions, 3278 job templates, 3281 consent notice translations, 3290 performance outcomes by group,
3292 Slack and Teams for performance, 3298 AI help for help desk agents.
Others in 3250-3298 look part-built or built (3251, 3253, 3254, 3258, 3283, 3295, 3296) and each needs a proper check against its answer.
Plan: check every answer 3233-3298 item by item against the code, write the result here, and add the missing items to the builders' lists after Builder 1's item 7 and before the Assess certification work. Partner items (3242, 3248, 3270, 3271) wait for the partner contracts.
