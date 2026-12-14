# Functional review 06: Performance (14 Dec 2026)

Sources:
- **Code inventory:** read-only, 14 Dec, branch `test/yukthix-main` at 3ccfef8f8. Main files:
  - apps/api/src/performance (goals, feedback and 1:1s, reviews, 360, calibration, comp, PIPs, disputes, hand-overs, coach and AI assistant, setup, reports; about 11,800 lines)
  - apps/api/src/lifecycle (probation review, exits, succession register), learning (skills profile and matrix), engage (kudos and feed), people (data requests)
  - apps/web/app/yx/(app)/performance (32 pages) and me/growth (phone hub)
  - settings in apps/api/src/org-structure/settings-registry.ts (REG) lines 196-198, 253-264, 311-340, 375, 390, 650-651
- **Matrix:** `performance-feature-matrix.md` (this folder). It has 78 rows, each with code evidence and competitor sources.
- **Research:** in docs/yukthix/reference/competitor-notes:
  - `performance-deep-keka.md`: 335 help articles read in full through the public Zendesk API (61 of them stubs).
  - `performance-deep-zoho.md`: 58 pages read in full, including all 27 performance admin articles, plus search excerpts.
  - `performance-deep-greythr.md`: about 50 help pages and release notes.
  - `performance-deep-darwinbox.md`: product pages, blogs and the marketplace feed only (about 30 pages).
- **Earlier decisions read, not asked again:**
  - M06-performance.md: Q1-Q8, D7, YX-PERF-01 to 22, and "Already decided elsewhere" (probation in M01 Q3, succession in M01 Q8).
  - compare-performance.md, and these lines of compare-summary.md: 2575-2579, 2620-2628, 2661, 2671, 2748, 2842-2848, 2880-2883, 2993, 3025, 3109, 3171.

## Verdict
Performance is complete and in several places deeper than the Indian suites. It has:
- **Goals:** OKRs and KPIs with weights and cascading, a goal map, check-ins, manager approval (a setting), templates, a KPI CSV import, and "No goals" and "Not updated" lists with Remind.
- **Conversations:** quick feedback (ask, give, withdraw within 24 hours), kudos tied to company values on the Engage feed, private notes on a person, and 1:1s with agenda templates, private notes and actions that carry over.
- **Reviews:**
  - cycles of five kinds, with eligibility, proration and protected leave;
  - self, manager, skip-level and other reviewers;
  - 360 with nomination and approval, and anonymous groups shown only at 3+ answers;
  - versioned templates with weighted sections, competencies and values, and scales with bands;
  - release, acknowledgement, disagreement and an escalated dispute with legal hold;
  - reopen with a reason, and a hand-over when the manager changes.
- **Calibration:** sessions with a bell-curve guide that never blocks, a 9-box with potential, a reason on every change, and suppression of small groups.
- **Pay:** a comp cycle with a rating × compa-ratio matrix, budgets, promotions, pay-equity gaps (raw and adjusted), market data, and apply-to-payroll with arrears and letters.
- **PIPs:** HR approval, fixed check-ins, a pause for protected leave, one extension (plus one after "not met"), and an exit case that HR starts by hand.
- **AI and coaching:** a rule-based manager coach and suggested 1:1 agenda, an optional "Help me draft" with names removed, and an explainable wording and rating-spread check.

What is missing:
- **Two legal gaps:**
  - A manager who is the subject of a POSH complaint by their report still writes that person's review (A1).
  - The data-access pack and the keep-and-erase rules cover only released reviews (A2).
- **A practice gap with legal weight:** a PIP that is "not met" opens a termination case without an evidence check (A3).
- **Buyer basics we lack:** Slack and Teams, 1:1 calendar sync and video links, AI help beyond the manager's summary, and a store app.
- **Designed but not built:** development plans and career paths (YX-PERF-14, 15) and talent pools from the 9-box (YX-PERF-16).

## A. Must fix (law)
| # | Gap | Today | Law | Fix |
|---|---|---|---|---|
| A1 | The accused manager still rates the complainant | HR can set a reviewer block for a "confidential matter" (API/performance/review-dto.ts:241). It keeps the pair out of 360 nominations (peer.service.ts header) and only **warns** HR on a PIP (pips.service.ts:99-104, 314). The **manager review stage, the PIP and calibration input stay with the current manager** (reviews.controller.ts:146-151). A POSH case can record "reporting" relief, but only as an HR task (API/cases/case-rules.ts:6-7) | **POSH Act 2013 s.12(1)(c)** with **POSH Rules 2013 Rule 8(a)**: on the woman's written request, the Committee may recommend that the respondent is restrained "from reporting on the work performance of the aggrieved woman or writing her confidential report", and that the work goes to another officer (High in substance; the wording is from secondary copies, not the gazette). Courts have set aside proceedings where the respondent took part in the complainant's appraisal (Medium: law-firm report) | While a block of the "confidential matter" kind is active between a person and their manager, these move to the next manager up, or to a reviewer HR names: the manager stage, the person's open PIP, their 1:1 thread and their calibration row. The blocked manager cannot start a PIP for them. Each move is audited, and neither side sees why. Default: on. HR setting: who takes over (see E1) |
| A2 | Performance data in the access pack, and how long it is kept after exit | The access pack's performance part lists **released reviews only** (API/people/data-request-modules.ts:115-122). Goals, check-ins, feedback the person received and was shown, shared 1:1 notes and actions, PIPs and their letters, and disputes are left out. For a leaver, erasure of performance data is "by hand" (data-request-rules.ts:76-82), and there is **no keep period** for performance data. A dispute on legal hold does stop erasure (data-requests.service.ts:661-672) | **DPDP Act s.11(1)(a)**: on request, a summary of the personal data processed (High: Act text). **s.8(7)**: erase when the purpose is served, unless a law requires keeping it (High). **s.8(3)**: data used for a decision about the person must be complete and accurate (High). Duties apply from about **13 May 2027** (DPDP Rules 2025, phased start; Medium). A worker may take a discharge to the Tribunal within **2 years** (IR Code 2020 s.53; Medium: secondary sources) | Add to the pack what the person can already see in the app: goals and check-ins, feedback shown to them, shared 1:1 notes and actions, PIPs and letters, and disputes. Notes others wrote stay out until the lawyer decides (answers 3109, 3171). Add a company keep period for a leaver's performance data, default 3 years after the last working day (company setting, 2-8 years). Then anonymise or erase, unless a legal hold applies. Ratings and pay changes stay with the payroll records under their own law (see E2) |
| A3 | Poor-performance exit without an evidence check | After "not met", HR starts a termination exit case from the plan with a free-text reason (API/performance/pips.service.ts:462-476). Nothing checks that the plan was acknowledged or that check-ins were held. Nothing attaches the plan's record to the exit case | No statute sets a PIP. A termination for poor performance must still survive challenge. For **workers**, discharge can be raised as an individual dispute (**IR Code 2020 s.2(q)**; Tribunal within 2 years, s.53; Medium). The Tribunal may order reinstatement (s.50; Medium). In establishments covered by **standing orders** (IR Code s.28-30; 300+ workers; Medium), the standing orders' process applies. A termination that is not for misconduct can be treated as **retrenchment**, with notice and compensation (IR Code s.70; Medium: case-law dependent). Courts look for written warnings, a fair chance to improve and a record (Medium) | When HR starts the exit, show an evidence checklist: plan acknowledged, check-ins held or missed, extension, outcome letter and the person's comments. Attach a frozen copy of the plan's record to the exit case. If the person is marked as a "worker", show a note on retrenchment notice and compensation and on the standing orders. Warn, do not block; HR goes on with a reason, which is kept. Default: on. Setting: which checklist items are required (see E3) |
| A4 | Fair outcomes by group | Pay gaps by gender, raw and adjusted, are shown in the comp cycle (comp-rules.ts:110-151; REG:326). Rating bands, merit % and **promotions by gender** (or by disability) are not shown in calibration or reports. The distribution report is by department (reports.service.ts:58) | **Code on Wages 2019 s.3(1)**: no gender discrimination in wages for the same or similar work. **s.3(2)**: no gender discrimination in conditions of employment (High: Act text; in force 21 Nov 2025). **RPwD Act 2016 s.20(3)**: no denial of promotion merely on the ground of disability (High). **Transgender Persons Act 2019 s.3 and s.9**: no discrimination in employment, including promotion (High) | An "outcomes by group" view in calibration and the comp cycle: band shares, average merit % and promotion counts by gender (and other groups the company keeps), with the existing small-group suppression (REG:318). It is advisory and blocks nothing. Default: on for HR who hold perf.cycle.manage. Setting: the groups to show (see E4) |

Checked and in order:
- **Maternity and other protected leave** (Code on Social Security 2020, Chapter VI, which replaces the Maternity Benefit Act 1961 s.12; Medium):
  - protected leave counts as time served and never lowers a rating (API/performance/review-rules.ts:45-59);
  - it pauses a PIP (pip-rules.ts:21-38);
  - it is left out of the distribution (calibration-rules.ts:55-59).
- **Accuracy (DPDP s.8(3)):**
  - a section with no ratings is never scored 0 (review-rules.ts:65-84);
  - every calibration change has a reason and is logged (calibration-rules.ts:73-79);
  - AI drafts are advisory and names are removed before the call (review-draft.client.ts:4-33).
- **POSH confidentiality (s.16):**
  - HR can seal a feedback item that reports a concern, so it leaves every view and report (feedback.service.ts:17, 259);
  - there is no automatic text scanning (D11);
  - the coach never reads POSH or disciplinary data (coach.service.ts:15).
- **Anonymity:** groups are shown only at 3+ answers (REG:317). Revealing an author needs a separate key and a reason, is audited, and the admins are told (peer.controller.ts:147-151; peer.service.ts:441-445).
- **No automatic exit:** "not met" opens nothing by itself (pips.service.ts:426; YX-PERF-11).
- **Probation:** the probation review confirms (a dated confirmation change) or ends employment through an exit case (lifecycle/exits.service.ts:1045-1058). Auto-confirm is off by default (REG:264).

## B. Should add (buyers expect it)
| # | Item | Why |
|---|---|---|
| B1 | **Slack and Teams** for praise, feedback requests and review reminders (matrix 77) | Connected apps exist, but they carry hiring and exam events only (packages/shared/src/integrations/event-types.ts:1-11). Darwinbox, Zoho and Keka have partial Teams or Slack. See E6 |
| B2 | **1:1 calendar sync and video links** (20) | Keka syncs Google and Outlook and adds Zoom, Teams or Meet. Ours has a read-only calendar feed (REG:650-651). Already ordered: two-way sync comes with the integrations work (answer 2748), so this is not asked again. Hiring's calendar sync (API/calendar-sync) is the part to reuse |
| B3 | **AI help for the employee and for feedback** (72, 75) | Zoho's Zia drafts self reviews and manager reviews, and Keka generates goals. Ours drafts only the manager's summary (b3.controller.ts:184; REG:339 off). See E5 |
| B4 | **Development plans and career paths** (60, 61) | Designed (YX-PERF-14, 15) but not built. Darwinbox claims IDPs and Keka has growth plans. They reuse the skills profile (learning.controller.ts:516-552) and the role competency map |
| B5 | **Talent pool from the 9-box** (62) | Designed (YX-PERF-16). The succession register exists (lifecycle/people-registers.controller.ts:94-100), but nothing feeds it from calibration |
| B6 | **Goal connectors** such as Jira and Google Sheets (11) | Keka reads Jira (JQL) and Sheets, and Darwinbox claims CRM and project tools. See E7 |
| B7 | **Performance API and events** (78) | Same as People E5 and Hiring B11. The public API serves candidates and exams only |
| B8 | **Store app** for goals, praise and reviews (76) | Same gap as People B11. Today a phone hub links to the desk pages (WEB/me/growth; answer 2993) |
| B9 | **Goal progress report** with CSV (64) | Keka, greytHR and Zoho have one. Ours has the alignment report and the pills on the goals page |
| B10 | **Import of past ratings** when a company moves to us | greytHR imports historical review data. Ours has a competency import and a KPI goal import only. This matters in migration and for history on the profile (66) |

## C. Ideas, later
- **Enforced distribution** as a company option: decided for wave 6 (Q5). Only the guide is built (REG:321-323).
- **Project-end reviews:** a review that opens when a project or allocation ends, with the project manager as a reviewer. Keka lists project reviewers. Our `project` cycle kind exists (dto.ts:131).
- **Learning from review gaps:** a rated competency below the expected level suggests a training need (Q8 said gaps feed training needs; today needs are raised by hand, learning.controller.ts:195).
- **Probation on the review templates:** M01 Q3 says the probation review reuses the review form engine. Today it is a short form with a rating and comments. Moving it to a `probation` cycle template is a build item, not a new decision.
- **A skills test** through the assessment engine as evidence on a competency (Q8, optional).

## D. Known open items
- **Manual tests:** docs/yukthix/tracker/manual-tests.json has 77 performance tests written. None has a recorded result, so the founder's page-by-page pass has not started for Performance.
- **Design wiring:** the design-live guard lists no performance screen as not live and no live copies (packages/yx-ui/src/design-live-guard.known.json). Of the 32 page files, 7 import nothing from the kit, and all 7 are expected:
  - two are moved-page stubs (cycles, reviews);
  - two are redirects or thin wrappers (goals/[id], cycles/new into `CycleSetup`);
  - the 1:1 pages render `OneOnOneScreen` through `one-on-ones-view.tsx`.
- **Off by default (by decision):** the AI review assistant (REG:339), the company calibration guide (REG:321), auto-confirm after probation (REG:264).
- **Missing pieces found by the earlier batch:** competencies have no weight (2880), and the goal import takes KPI goals only (2881). Both are kept as decided.

## Where we are behind and where we are ahead
**Behind** (a competitor has it and we do not, or only in part):
- **Everyday tools:**
  - 1:1 calendar sync and video links (Keka);
  - goal import for objectives and progress (Keka, greytHR, Zoho);
  - a goal progress report (all three);
  - Jira and Sheets goal connectors (Keka; Darwinbox claims more).
- **Reach:** Slack and Teams (partial in Keka, Zoho and Darwinbox), store apps with goals and praise (Keka, Zoho, Darwinbox) and a performance API (partial in Zoho, greytHR and Darwinbox).
- **AI:** self-review and manager-review drafting (Zoho Zia) and AI goal generation (Keka).
- **Growth:** growth plans (Keka, Darwinbox claim), job architecture and career paths (Keka add-on), and high-potential pools (Darwinbox claim).
- **Migration:** import of past ratings (greytHR) and of calibrated ratings (Keka).

**Ahead** (we have it; competitors' public material is silent or says they cannot):
- **Fairness and law:**
  - anonymous groups shown only at 3+ answers, with an audited reveal (Keka has no minimum; Zoho's "hide" covers only some raters);
  - protected leave never lowers a rating and pauses a PIP;
  - pay-equity gaps inside the comp cycle (only Darwinbox claims this);
  - sealed concern feedback and reviewer blocks (only greytHR has a separate harassment workflow);
  - an explainable bias check on review text (no competitor documents one).
- **Disputes:** disagreement, escalation, evidence files, legal hold and export. greytHR says "share your thoughts with your manager", Keka allows approve or reject only, and Zoho takes the employee's feedback after publishing, with no appeal outcome.
- **Manager change:** an audited hand-over of reviews, PIPs, 1:1 actions and aligned goals. Keka's own pages disagree on whether reviewers can change.
- **Reopen and change:** reopen with a reason after release. Zoho says reviews cannot be unpublished after completion, and greytHR and Keka lock much once a cycle is live.
- **Pay link:** a rating × compa-ratio matrix with budgets, promotions, market data and apply-to-payroll with arrears and letters. greytHR has no merit matrix, and Keka cannot run arrears for chosen months.
- **PIP depth:** HR approval, a leave pause, a second extension and an exit hand-off that never runs by itself. Zoho has no PIP, and greytHR only records a recommendation.
- **Coaching:** a manager coach and a suggested 1:1 agenda without AI. Darwinbox's coach is still "being shaped".

## E. Decisions for the founder
Every option below keeps company policy configurable: a starter default plus an HR setting per company.

**E1. Who reviews a person when their manager is blocked (law A1)**
- Option 1: while a "confidential matter" block is active between a person and their manager, the manager stage, the open PIP, the 1:1 thread and the calibration row move to the next manager up. If there is none, or HR prefers, they go to a reviewer HR names. The blocked manager cannot start a PIP for the person. Default: next manager up. Setting: `perf.block.reassign_to` (next_manager / hr_named).
- Option 2: keep the manager but have HR approve the review before release.
- Option 3: warn only, as today.
- **Recommendation: Option 1.** Rule 8(a) asks for the work to go "to another officer". The hand-over code that already runs on a manager change (reviews.service.ts:964-980) does the move, and nobody sees why.

**E2. Performance data in the access pack and after exit (law A2)**
- Option 1: the pack adds what the person can already see in the app (goals, check-ins, feedback shown to them, shared 1:1 notes and actions, PIPs and letters, disputes). A leaver's performance data is kept for a company period after the last working day, then anonymised (kept for counts) or erased. A legal hold always wins. Default: 3 years. Setting: `perf.retention.after_exit_years` (2-8).
- Option 2: add to the pack only, with no keep period.
- Option 3: no change.
- **Recommendation: Option 1.** Three years covers the 2-year Tribunal window with room to spare. Pay changes stay with the payroll records under `payroll.document_retention_years`, and others' private notes stay out until the lawyer decides (3109).

**E3. Evidence check before a poor-performance exit (A3)**
- Option 1: when HR starts an exit from a PIP, show the checklist (plan acknowledged, check-ins held or missed, extension, outcome letter, the person's comments) and attach a frozen copy of the plan to the exit case. For people marked as "workers", show a short note on retrenchment and standing orders. HR may go on with a reason. Default: warn. Setting: `perf.pip.exit_checks` (warn / require acknowledgement and outcome letter).
- Option 2: block the exit until every item is done.
- Option 3: no change.
- **Recommendation: Option 1.** It builds the record a Tribunal looks for without stopping a lawful exit. Whether a person is a "worker" is a People field that the labour lawyer should confirm before the note goes live.

**E4. Outcomes by group in calibration and comp (A4)**
- Option 1: an advisory panel with band shares, average merit % and promotions by gender (and any other group the company switches on), using the small-group suppression. HR and the calibration facilitator see it; managers do not. Default: gender on. Setting: `perf.outcomes.groups`.
- Option 2: an HR report only, outside calibration.
- Option 3: keep the pay-gap view only.
- **Recommendation: Option 1.** It is the moment when a skew can still be fixed. The same engine as the pay gap (comp-rules.ts:110-151) does the sums.

**E5. AI help beyond the manager summary (B3)**
- Option 1: "Help me write" for the self review and for feedback text (clearer wording, examples, no new facts), and goal suggestions from the person's designation and the parent goal. All go through the same AI service, credits and name masking, with the bias check on the result. Default: off. Setting: `perf.ai.writing_help` (off / managers / everyone).
- Option 2: only goal suggestions.
- Option 3: none.
- **Recommendation: Option 1, off by default** like the review assistant. Ratings are never suggested by AI.

**E6. Slack and Teams for performance (B1)**
- Option 1: send kudos to a channel, plus feedback requests, review and PIP check-in reminders as messages to the person, through the existing connected apps. Only an item's title and a link are sent, never ratings or text. Default: off per company.
- Option 2: a full bot that gives kudos and answers feedback inside Slack or Teams.
- Option 3: none.
- **Recommendation: Option 1 now and Option 2 later.** It reuses the formatters in API/integrations/formatting and keeps Confidential data in YukthiX.

**E7. Goal connectors (B6)**
- Option 1: a key result can read its current value from Jira (a saved filter count) or a Google Sheet cell, refreshed daily and shown with its source. The owner can still check in by hand. Default: off. Setting per company.
- Option 2: CSV progress import only.
- Option 3: none.
- **Recommendation: Option 2 first, then Option 1 with the integrations work.** A progress import is small and helps every company. Live connectors need OAuth per tool, which is the same work as calendar sync (2748).

---
Not checked:
- I did not run the app, open the screens or run tests, so "built" means the API and the page exist.
- The POSH Rule 8 wording and the IR Code s.53 two-year window come from secondary sources. The standing-orders threshold, the retrenchment point and the DPDP start date are Medium. Confirm them with the labour lawyer and the gazette before code uses them.
- Zoho rows rest partly on search excerpts, and settings shown only in screenshots were not read.
- Darwinbox cells are product-page claims.
- greytHR's script-loaded product tabs could not be read.
