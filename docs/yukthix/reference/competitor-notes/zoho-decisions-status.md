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

## Answers 3233-3298: checked item by item against the code (16 Dec 2026)
Built already: 3233, 3234 (a-c, e), 3235, 3236 (e, g, h), 3242a, 3244a, 3245c, 3247, 3251-3259, 3260a, 3275, 3276 (a-e).
Everything below is added to the build queue (answer 3334). Each item: a default and an HR setting, P+N tests, the usual rules.

### Builder 2 queue, part 2 (after Reports), in this order
1. FIRST, legal: the experience letter is never held; it is issued about 10 days after exit (3246; today it is holdable until clearance, last-day.service.ts).
2. Payroll: per-state minimum wage rows loaded with source and date, HR override with an audited reason (3241, 3245); year-end PF/tax true-up (3244); joining-date correction with a second approver (3249); car and house perquisite tables with HR override (3274, 3276f); payslips on WhatsApp as a secure link, opt-in (3273); employee bank check typed reference and the auto/manual/both setting per entity (3271, partner call waits); USB-DSC signing helper before April 2027 (3272).
3. Attendance law: OT rounding per r.69, OT on the higher of daily or weekly excess, OT consent record, FORM XIV register kept 5 years (3236); face data erased on exit (3236f); late cut warning and 3% cap, early-out and short-hours penalties that take leave first (3239, 3261).
4. Attendance: missing punch next-morning reminder, N days then HR, half-day auto-close (3238); month start day per legal entity (3262); request own shift or weekly-off change, 2 a month, 24 h notice (3263); reminder on by default at 15 min and a manager late-arrival digest (3264); shift allowance amount per shift paid by payroll (3265); roster upload from Excel with preview and law checks (3266); regularisation hard limit and look-back (3268); selfie on phone punch (3240); liveness check wherever face is used (3267).
5. Attendance devices: eSSL, ZKTeco and Matrix push link plus punch CSV import (3237); attendance-only phone app (3269).
6. Leave: election-day quick add, optional Karnataka menstrual leave (off), balance explanation line (3234 d, f, g).
7. Help desk: grievance committee rule at 20+ workers and make-up checks (3294); s.177 vigil setting and outside portal for the chair and POSH external member (3295); closed-ticket keep default 36 months, range 12-96, speak-up and POSH kept 8 years (3296); AI help for agents, Ask YukthiX reads desk articles, article visibility by group or entity, ticket API (3298).

### Builder 1 queue, part 2 (after item 7, before Assess certification)
1. Hiring: screening and knockout questions (3277); job templates and copy a job (3278); job-ad wording check (3279); consent link for referral, manual and CSV candidates (3280); consent notice translations, Hindi first (3281); candidate email reply-to address (3283); Ask YukthiX recruiter tools (3284); careers widget (3285a); Naukri with the customer's key, bulk resume upload, Zoom interviews (3286); hiring watch card and vacancy-return export after the gazette check (3282).
2. Performance: blocked-manager handover on a POSH complaint (3287); data-access pack gets goals, feedback, 1:1 notes, PIPs, disputes, and leaver data kept 3 years then anonymised (3288); exit after a failed PIP: evidence checklist and frozen PIP copy (3289); outcomes by group in calibration and pay review (3290); AI help for self reviews, feedback and goals (3291); Slack and Teams notifications (3292a); goal progress CSV (3293a).
3. Platform: People API, employee read scope on company keys, joiner, mover and leaver webhooks (3250).

### Waiting (not queued)
3242b payout partner; 3248 e-sign provider and SpringVerify; 3270 filing partner; 3271 partner bank check; 3245d law update service (founder); 3260b report builder (after the build); 3276g gratuity (CA); 3285b custom domain; 3292b full bot; 3293b Jira and Sheets; 3297 lawyer answer 3171; 3243 founder sends the CA list.

## Full check of every other answer (16 Dec 2026)
Checked: answers 1-106 (97 built), 3100-3232, the 17 Nov gap audit, enterprise-readiness and SHOULD-DECISIONS lists. Answers 2004-3099 were checked against code on 7 Dec (0 built wrong). There are no answers 107-2003 apart from mentions.

### Added to Builder 1 queue, part 2 (platform), in this order
1. FIRST, security: answer 3226 says a company's own single sign-on must not count as the second sign-in step yet, but `mfaTrusted` (auth/identity-providers.service.ts, saml.strategy.ts:299) lets an admin trust it. Ignore it until the founder changes 3226; keep a YukthiX factor required. Negative test.
2. AI governance (3187): add copilot to the platform kill switch (platform/features.ts); model register, evals and promotion gate.
3. Portals (3177, 3178, 3180, 3181, 3184): trainer portal, IC member and audit chair portals (also 3295b), vendor portal on the contractor sign-in, referee questionnaire, candidate request screen live. Retire AnonymousCaseScreen (3179). Automation notice as a consent notice (3183).
4. Platform console: cost per company screen (3175), status page and developer docs (3185), uptime probes (3186).
5. Gap audit (17 Nov): leave types "cannot combine with" (Z2), approval desk with archive (K1), project page with burndown and pending actions (K20), negligence cards (K4), employee salary timeline (K16), punctuality board (K3, off unless points 2667), "last used" item (Z11), person search per module (Z4); add several people to a project at once (96).
6. Enterprise readiness: Form 10E / section 89(1) relief, back-dated recalculation after absence-rule changes, inter-entity charges. (Payroll items go to Builder 2 after its part-2 list.)
7. SHOULD-DECISIONS (28 Sep): reference checks (T11), appraisal joining cut-off (J11), AI course drafting (T14), integrations directory (S18), payout readiness (J2), incentive scheme (R5).

### Stays parked (founder decision: plans and apps at the end)
All billing and plans answers 3113-3163, plus roadmap, cancellation flow, referral programme and calculators screens (S5-S8), Assess menu area (3139) and held-products checks (3136).

### Waiting
WhatsApp provider (52, 93), receipt-reading provider (98), points decision (91), two-way calendar sync with integrations (90), new team reports with the metric layer (92), e-sign provider and SpringVerify (101, 102, 3248), face-match vendor (3182), SMS route for portals (3178), native-app decision (3188), go-live keys (3223), pen test timing (3229), lawyer (3165, 3169, 3171, 3196, 3230 texts), CA (3134, 3146), Razorpay e-NACH (3121), proctor service (3232), right-to-left UI (G1), EOR connector (T17).

## Founder choices on the waiting items (answers 3343-3349, 16 Dec 2026)
- 3343 WhatsApp: none for now. 3273 (payslips on WhatsApp) leaves the Builder 2 queue and waits.
- 3344 Receipt reading: own PaddleOCR worker, company setting off by default. Added to Builder 2 queue part 2, item 2 (small).
- 3345 SMS: Indian DLT gateway via the generic connection. Founder to-do: DLT registration and gateway account. Portals (3178) no longer wait on the route choice.
- 3346 Face match: own open model, licence checked first (I check the licence). Liveness (3267) and kiosk face use it; Assess A4 runs it on the device.
- 3347 Phone app: store app now. New Builder 2 job right after the experience-letter fix: Android and iOS app reusing the web screens and API; attendance first (background location, offline punches, device binding 3188, biometric unlock), then self-service. Attendance items 3240, 3267, 3269 go with it.
- 3348 Points: none. 91 and K3 dropped.
- 3349 E-sign and background checks: click + SMS code at launch; founder collects quotes; connect before the first customer who needs them.

- 16 Dec 2026: Learning parts that need a test item inside a course (3310 (17)-(20), 3324 (2) before/after test) are parked to the Assess work, so the course test item is built once on the shared question bank (2677, 3020).

## Next after current work (answer 3352, 16 Dec 2026)
First free builder after Learning/Engage (Builder 1) or the phone app steps a+b (Builder 2): add CodeQL, Semgrep, Trivy and an OWASP ZAP baseline scan to .github/workflows/ci.yml; serious findings fail the build; fix or record every finding. Then the second full security review (everything since 25 Nov). Then the Assess list from 21 Dec.

## Integrations (answer 3354, 16 Dec 2026)
After the security scanners (3352) on the first free builder, in parts: (a) public API for every module with OpenAPI, OAuth2 client credentials, scopes, rate limits, audit, absorbing 3250; (b) OData reporting feed for Power BI, Tableau and Excel, then warehouse export; (c) MCP server with read tools first, then prepare-and-confirm actions; pay data behind three company switches (API, BI, MCP), all off by default. Security review of each part before merge.
Answer 3355 widens 3354: any BI tool via open standards (OData, REST/CSV, Sheets, warehouse and storage exports); company-controlled data sharing per connection, module, data set and field with a 'data leaving YukthiX' page; job posting to Indian and global boards beyond LinkedIn and Indeed, applications back into the ATS with source; video interview, background check and assessment tool connections.
Answer 3356: company brand kit (letterhead, logo, colour, signatory signature and seal, per legal entity) applied to every generated document and outside page; on the first free builder after the security scanners, before the integrations.

**Read first:** docs/yukthix/build/BUILD-NOTES-2026-12-16.md holds every decision of 16 Dec (3350-3356) and the current order of work.
