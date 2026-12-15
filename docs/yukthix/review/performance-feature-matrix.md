# Performance feature matrix: YukthiX vs Keka, greytHR, Zoho People, Darwinbox (14 Dec 2026)

Inputs: `functional-review-06-performance.md` (this folder) and, in `../reference/competitor-notes/`: `performance-deep-keka.md`, `performance-deep-greythr.md`, `performance-deep-zoho.md`, `performance-deep-darwinbox.md`.

**How this was built**
- **YukthiX column:** each row checked in the code, read-only, on branch `test/yukthix-main` at commit 3ccfef8f8 (14 Dec). Paths are relative to the repo root `C:\D-drive\exam-app-org`:
  - `API` = `apps/api/src` (a bare file name in a row means `API/performance/`)
  - `REG` = `apps/api/src/org-structure/settings-registry.ts` (line numbers)
  - `SCH` = `apps/api/prisma/schema.prisma`
  - `WEB` = `apps/web/app/yx/(app)`
- **Competitor columns:** taken only from section 18 ("Matrix inputs") of the four research notes, which use public help centres and product pages, with no sign-ups or logins. Each cell carries its first source in brackets; the full source list and the note behind each cell are in the same-numbered row of that file's section 18.
  - **Keka:** a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`.
  - **greytHR:** a help slug (`pm/` = `https://www.greythr.com/help-admin/performance-management/`, `ess/` = the employee help, `mu/` = monthly release notes); the full URLs are in `performance-deep-greythr.md`.
  - **Zoho People:** a short tag (APP, NORM, OKR ...). The tag list with full URLs is in the "Method and sources" table of `performance-deep-zoho.md`.
  - **Darwinbox:** the page the claim comes from (`pp/` = darwinbox.com product pages, `xp/` = explore.darwinbox.com).
- **Values:** Yes / Partial / No / ?.
  - "?" means the public material says nothing either way. It is not a "No".
  - **(pp)** marks a Darwinbox product-page claim. Darwinbox has no public help centre, so read these as claims. They count as Yes or Partial in the totals.

## Matrix

| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|---|
| **Goals** | | | | | | |
| 1 | Objectives with key results (OKR) | Yes: SCH `Goal.kind` okr/kpi; a key result moves up, down or hit API/performance/perf-rules.ts:81-95; an objective needs a key result goals.service.ts:415-416 | Yes [42791820068369] | Partial [pm/create-goal-plans-greythr] | Yes [OKR] | Yes (pp) [pp/products/performance-management] |
| 2 | KRA / KPI goals with weightage | Yes: SCH `Goal.weight`; weighted progress perf-rules.ts:98-103 | Yes [39946834715921] | Yes [pm/performance-management-system-guide] | Yes [KRA] | Yes (pp) [pp/products/performance-management] |
| 3 | Goal cascading / alignment (company > department > person) | Yes: cascade goals.controller.ts:150, goal map :59, align options :65; owner person, department or company (SCH `Goal.ownerType`); no loops perf-rules.ts:106 | Yes [52856303778961] | Partial [pm/create-goal-plans-greythr] | Yes [OKR] | Yes (pp) [pp/products/performance-management] |
| 4 | Goal check-ins / progress updates | Yes: goals.controller.ts:139; SCH `GoalCheckin`; reminder REG:375 (30 days) | Yes [53320961671441] | Yes [ess/performance-management-goals] | Yes [OKR] | Yes (pp) [pp/products/performance-management] |
| 5 | Goal approval by manager | Yes: submit and decide goals.controller.ts:118-125 on the approval engine; REG:314 (manager / none, default manager) | Yes [39946552790033] | Yes [ess/manage-team-goals-ess] | Yes [KRA] | Yes (pp) [pp/innovations/mobile-hrms] |
| 6 | Goal templates / library | Yes: goals.controller.ts:76-93; SCH `GoalTemplate` by department or designation (answer 2844) | Yes [52857254685457] | Yes [pm/pms-library-setup-guide] | Partial [KRA] | Yes (pp) [pp/products/performance-management] |
| 7 | Goal bulk import | Partial: CSV with preview goals.controller.ts:100, goal-import.ts; KPI goals only (answer 2881) | Yes [52878879721105] | Yes [pm/bulk-goals-upload-employees] | Yes [OPS] | ? |
| 8 | Goals scored inside the review | Yes: template section kind `goals` perf-rules.ts:6; scoring review-rules.ts:70-84 | Yes [39946723795729] | Yes [pm/create-review-cycle-greythr] | Yes [APP] | Yes (pp) [pp/products/performance-management] |
| 9 | Goal visibility (private / public) | Partial: one fixed rule (owner, manager chain, HR) goals.service.ts:71; no per-goal choice | Yes [39946840415889] | ? [ess/manage-team-goals-ess] | Partial [OKR] | ? |
| 10 | Goal reminders / "not updated" nudges | Yes: "No goals" and "Not updated" with Remind goals.controller.ts:48-53; REG:313; daily job perf-jobs.ts:13 | Yes [39946841286289] | Yes [pm/create-goal-plans-greythr] | Partial [GOAL] | Partial (pp) [pp/innovations/artificial-intelligence-in-hr/super-agent] |
| 11 | Goal progress from other tools (Jira, Salesforce etc.) | **No**: no goal connector (Jira appears only in API/time/providers/work-tools.ts) | Yes [39946748950161] | ? | Partial [EH] | Yes (pp) [pp/products/performance-management] |
| **Feedback and 1:1s** | | | | | | |
| 12 | Continuous feedback (ask / give) | Yes: feedback.controller.ts:84-114; give, request, decline, withdraw in 24 h feedback.service.ts:142-292 | Yes [39946863657489] | Partial [ess/performance-management-goals] | Yes [FBS] | Yes (pp) [pp/products/performance-management] |
| 13 | Praise / kudos / badges tied to core values | Yes: Engage kudos API/engage/engage.controller.ts:147-158; values and badges REG:196-198; shown in reviews, never scored review-rules.ts:89-99 | Partial [39946624476817] | Yes [help-ess-mobile/.../create-polls-write-posts-give-kudos] | ? [FBS] | Yes (pp) [pp/products/vibex] |
| 14 | Public praise wall / social feed | Yes: Engage feed posts, likes, comments engage.controller.ts:174-191 | Yes [39946863657489] | Yes [help-ess-mobile/.../create-polls-write-posts-give-kudos] | ? | Yes (pp) [pp/products/vibex] |
| 15 | Private notes about a person (manager) | Yes: feedback.controller.ts:28-44; author only, never in reviews person-notes.service.ts:6-8 | Yes [39946863657489] | ? | ? [PM] | Partial (pp) [pp/products/performance-management] |
| 16 | Anonymous feedback | **No**: quick feedback is always named (feedback.service.ts:12); anonymity only inside 360 (row 26) | ? | Partial [pm/create-360-feedback-greythr] | Yes [FBS] | Partial (pp) [pp/products/performance-management] |
| 17 | 1:1 meetings with agenda and notes | Yes: feedback.controller.ts:120-187 (agenda, private note, actions) | Yes [39946858637201] | ? | ? | Partial (pp) [xp/lp/performance-management-software-sea] |
| 18 | 1:1 agenda templates | Yes: feedback.controller.ts:146-166 (company and a manager's own, answer 2883) | Yes [39946858637201] | ? | ? | ? |
| 19 | 1:1 action items carried over | Yes: open actions carry to the pair's next 1:1 feedback.service.ts:15 | Partial [39946858637201] | ? | ? | ? |
| 20 | 1:1 calendar sync / recurring meetings / video link | Partial: repeat cadence REG:329; read-only calendar feed REG:650-651; no two-way sync, no Meet/Teams/Zoom link (answer 2748) | Yes [39946742256017] | ? | ? | ? [pp/innovations/artificial-intelligence-in-hr/super-agent] |
| **Review cycles and forms** | | | | | | |
| 21 | Review cycles configurable (period, eligibility, phases) | Yes: reviews.controller.ts:44-110 (wizard, preflight, launch); stages review-rules.ts:30-43; cycle templates reviews.controller.ts:32 | Yes [52873695590545] | Yes [pm/create-review-cycle-greythr] | Yes [APP] | Partial (pp) [pp/products/performance-management] |
| 22 | Self review | Yes: reviews.controller.ts:135-140; REG:315 (when the manager reads it) | Yes [52873695590545] | Yes [ess/performance-reviews-self-assessment] | Yes [APP] | Yes (pp) [blog/ai-in-performance-management] |
| 23 | Manager review | Yes: reviews.controller.ts:146-151 | Yes [52873695590545] | Yes [ess/performance-reviews-team-growth] | Yes [APP] | Yes (pp) [xp/org/performance-management-system] |
| 24 | Peer / 360 with nomination and approval | Yes: peer.controller.ts:37-78; min and max peer-rules.ts:64-67 | Yes [52873695590545] | Partial [pm/create-360-feedback-greythr] | Yes [APP] | Partial (pp) [pp/products/performance-management] |
| 25 | Upward review (report rates manager) | Yes: relationship `report` in 360 (review-dto.ts:223), anonymous groups peer-rules.ts:4, 49 | Yes [39946784511377] | Partial [ess/360-feedback-nominate-evaluate] | Yes [APP] | ? |
| 26 | Peer anonymity with a minimum count | Yes: groups shown only at 3+ answers peer-rules.ts:49-61; REG:317 (3-5, never below 3); author reveal only with a reason, audited peer.controller.ts:147-151 | Partial [39946590722705] | Partial [pm/create-360-feedback-greythr] | Partial [HIDE] | ? |
| 27 | Review templates / form builder (sections, question types) | Yes: setup.controller.ts:49-86 (versions, activate, retire); 5 section kinds, answers rating, text or both perf-rules.ts:6 | Yes [39946500389521] | Yes [pm/pms-library-setup-guide] | Partial [TPL] | ? |
| 28 | Rating scales configurable (points, labels, zero rating) | Yes: setup.controller.ts:24-42; whole or half points, a label per point, bands perf-rules.ts:11-46 | Yes [39946806772881] | Partial [pm/create-review-cycle-greythr] | Yes [APP] | Partial (pp) [pp/products/performance-management] |
| 29 | Competencies rated in the review | Yes: section kind `competencies` perf-rules.ts:6; library setup.controller.ts:93-134 | Yes [39946711829009] | Partial [pm/create-review-cycle-greythr] | Yes [TPL] | Yes (pp) [pp/products/performance-management] |
| 30 | Core values rated in the review | Yes: section kind `values` perf-rules.ts:6, 64 | Yes [39946711829009] | Partial [pm/create-review-cycle-greythr] | ? | Partial (pp) [pp/products/performance-management] |
| 31 | Section weightage / overall score formula | Yes: weights add to 100 perf-rules.ts:59-76; missing section never scored 0 review-rules.ts:65-84 | Yes [39946792417041] | Yes [pm/create-review-cycle-greythr] | Yes [APP] | Partial (pp) [pp/products/performance-management] |
| 32 | Multi-level reviewers (second-level manager, HR) | Yes: self, manager, skip-level stages review-rules.ts:5-6; other reviewers reviews.controller.ts:220-232 | Yes [39946784511377] | Yes [pm/create-review-cycle-greythr] | Yes [APP] | ? |
| 33 | Review shared with employee + acknowledgement | Yes: release reviews.controller.ts:169; acknowledge :176 (comment, rating unchanged) | Yes [40994792393873] | Partial [ess/performance-reviews-self-assessment] | Partial [APP] | ? |
| 34 | Rating dispute / appeal | Yes: disagree reviews.controller.ts:189-201 (REG:316, 15 days); escalated dispute with evidence, legal hold, export b3.controller.ts:87-147; REG:337 | Partial [40994792393873] | No [ess/performance-reviews-self-assessment] | Partial [ARS] | ? |
| 35 | Several cycle types (annual, quarterly, continuous, ad hoc) | Yes: annual, half-yearly, quarterly, project, probation dto.ts:131 | Yes [39946560333585] | Yes [mu/july-2025-release-updates] | Yes [APP] | ? |
| 36 | Probation review linked to confirmation | Yes: API/lifecycle/exits.controller.ts:110; confirm makes the confirmation change, terminate opens an exit case exits.service.ts:1045-1058; REG:255-264. Own short form, not the review templates | ? [39946656771857] | Partial [employee-confirmation-process-guide] | ? [PPL] | ? |
| 37 | Project-based / ad hoc review | Partial: cycle kind `project` dto.ts:131; no project-end trigger or project-manager reviewer | Partial [39946711829009] | Partial [mu/july-2025-release-updates] | Partial [APP] | ? |
| 38 | Manager change mid-cycle (reviewer reassign / transfer of data) | Yes: hand-over of reviews, PIPs, actions, goals reviews.service.ts:964-980; list and decisions handovers.service.ts:7-15, b3.controller.ts:48-84 | Partial [39946663128337] | Partial [pm/manage-360-feedback-cycles] | Yes [LEG] | ? |
| 39 | Eligibility rules (joining cut-off, exits, long leave) | Yes: cut-off, leavers, protected leave, proration review-rules.ts:9-60; override reviews.controller.ts:110 | Partial [39946711829009] | Partial [pm/create-review-cycle-greythr] | Partial [APP] | ? |
| 40 | Deadlines, reminders, escalation | Yes: remind reviews.service.ts:443, extend :463, overdue reviews.controller.ts:89; stage reminders perf-jobs.ts:13; REG:390; no automatic escalation found | Yes [47797847854225] | Partial [pm/create-review-cycle-greythr] | Partial [APP] | Partial (pp) [xp/lp/talent-management-software] |
| 41 | Reopen / roll back a submitted review | Yes: HR reopens with a reason reviews.controller.ts:208, reviews.service.ts:946; send back :163 | Yes [39946561519377] | Yes [pm/manage-review-cycle-greythr] | Yes [LEG] | ? |
| **Calibration** | | | | | | |
| 42 | Calibration sessions | Yes: calibration.controller.ts:28-85 (sessions, changes, sign-off) | Yes [42763026772497] | Partial [pm/calibrate-performance-reviews] | Partial [NORM] | Partial (pp) [pp/products/performance-management] |
| 43 | Bell curve / forced distribution guide | Yes: guide with tolerance, never blocks calibration-rules.ts:14-71; company guide REG:321-323 (off by default). No enforced curve (Q5 wave 6) | Yes [42763026772497] | Yes [pm/calibrate-performance-reviews] | Yes [APP] | ? |
| 44 | 9-box grid | Yes: potential calibration.controller.ts:71; board calibration.service.ts:172 | Yes [39946780231569] | ? | Yes [RPT] | Yes (pp) [pp/products/performance-management] |
| 45 | Rating normalisation / change with reason and audit | Yes: reason required calibration-rules.ts:73-79; SCH `CalibrationChange`; report `calibration-changes` reports.service.ts:19 | Yes [39946630148625] | Yes [pm/calibrate-performance-reviews] | Partial [ARS] | ? |
| **Improvement plans and pay** | | | | | | |
| 46 | PIP with goals, check-ins and outcome | Yes: pips.controller.ts:24-81; check-in dates, leave pause, extensions pip-rules.ts:9-76; REG:332-340 | Yes [39946818688401] | Partial [ess/performance-reviews-team-growth] | ? | ? |
| 47 | PIP approval workflow | Yes: manager proposes, HR decides pips.controller.ts:46 (Q7) | Yes [39946809565201] | ? | ? | ? |
| 48 | Salary revision / merit matrix linked to rating | Yes: comp.controller.ts:28-46; rating x compa-ratio cells comp-rules.ts:20-61 | Yes [39946804404497] | Partial [pm/create-review-cycle-greythr] | Yes [APP] | Yes (pp) [pp/products/performance-management] |
| 49 | Promotion recommendation workflow | Yes: promotion inside a comp proposal, justification and extra finance step comp.service.ts:494-498, 547 | Yes [39946804404497] | Partial [ess/performance-reviews-team-growth] | Partial [APP] | Partial (pp) [pp/products/core-hr/compensation-management] |
| 50 | Pay bands / compa-ratio in comp review | Yes: comp-rules.ts:10-11, 95-108; own band comp.controller.ts:128, REG:325 | Partial [39946755331985] | Partial [payroll/plan-employee-salary-revision] | Partial [CMPS] | Partial (pp) [pp/products/core-hr/compensation-management] |
| 51 | Revision pushed to payroll (effective date, arrears) | Yes: apply makes dated pay and promotion changes, arrears by payroll, bonuses through payroll intake comp.service.ts:27-33, 594-597 | Yes [39946861817489] | Yes [pm/create-review-cycle-greythr] | Partial [CMPOP] | Partial (pp) [pp/products/core-hr/compensation-management] |
| 52 | Revision / promotion letters | Yes: letters on apply comp.service.ts:14, 33 | Yes [39946804404497] | Yes [letter-use-cases/announce-employee-promotion-letters] | Yes [APP] | Yes (pp) [pp/products/performance-management] |
| 53 | Increment budget pool | Yes: budgets comp.controller.ts:63; comp-rules.ts:64-94; REG:324 | ? | Partial [payroll/plan-employee-salary-revision] | Partial [APP] | Yes (pp) [pp/products/core-hr/compensation-management] |
| 54 | Pay-equity check (gender) | Yes: comp.controller.ts:122; pay gap raw and adjusted comp-rules.ts:110-151; REG:326 | ? | ? | ? | Yes (pp) [pp/products/core-hr/compensation-management] |
| **Skills and growth** | | | | | | |
| 55 | Skills library | Yes: setup.controller.ts:141-166; SCH `CompanySkill` | Yes [51140981031953] | ? | Yes [SKL] | Yes (pp) [pp/innovations/skills] |
| 56 | Employee skill profile / ratings | Yes: API/learning/learning.controller.ts:516-552; SCH `LearningSkillLevel` | Yes [39946849570833] | ? | Yes [SKL] | Yes (pp) [pp/innovations/skills] |
| 57 | Team skill matrix / gap | Yes: learning.controller.ts:521, 534 | Yes [39946834018193] | ? | Yes [SKL] | Partial (pp) [pp/innovations/skills] |
| 58 | Competency library with levels and behaviours per role | Yes: SCH `RoleCompetencyMap`; "What is expected of me" expectations.service.ts:8-10 | Yes [39946787367313] | ? | Partial [CMP] | Partial (pp) [pp/products/performance-management] |
| 59 | Learning recommendations from review gaps | Partial: a training need with source "review" is raised by hand learning.controller.ts:195; nothing reads the ratings | Partial [39946826437137] | ? | Yes [INTG] | Yes (pp) [pp/products/performance-management] |
| 60 | Individual development / growth plan | **No**: YX-PERF-14 designed, not built | Yes [39946826437137] | Partial [pm/create-goal-plans-greythr] | ? | Yes (pp) [pp/products/talent-management/talent-development] |
| 61 | Career paths / job architecture (levels, tracks) | **No**: YX-PERF-15 designed, not built | Yes [43046663188113] | ? | ? | Partial (pp) [pp/products/talent-management/talent-development] |
| 62 | Succession planning / high-potential pool | Partial: critical positions and successors API/lifecycle/people-registers.controller.ts:94-100; no pool from the 9-box (YX-PERF-16) | Partial [39946630148625] | ? | Partial [MKT] | Yes (pp) [pp/products/talent-management/succession-planning] |
| **Reports** | | | | | | |
| 63 | Rating distribution report | Yes: reports.service.ts:58; small groups hidden calibration-rules.ts:82, REG:318 | Yes [42763026772497] | Partial [pm/calibrate-performance-reviews] | Partial [NORM] | ? |
| 64 | Goal progress report | Partial: goal-alignment report reports.service.ts:75; progress pills on the goals page (answer 2576); no goal progress report | Yes [46662069431569] | Yes [pm/manage-goal-plans-greythr] | Yes [RPT] | ? |
| 65 | Review completion / status dashboard | Yes: reports.service.ts:50; funnel with names reviews.controller.ts:76-83 | Yes [39946755331985] | Yes [pm/manage-review-cycle-greythr] | Yes [RPT] | Partial (pp) [blog/ai-in-performance-management] |
| 66 | Performance history on the employee profile | Yes: Performance tab WEB/people/person-record.tsx:129, 328 | Partial [39946835011857] | Yes [pm/import-historical-performance-review-data] | Yes [RPT] | Yes (pp) [pp/products/performance-management] |
| 67 | Report export (CSV / Excel) | Yes: CSV calibration.controller.ts:91; review PDF reviews.controller.ts:127 | Yes [52948664995985] | Yes [pm/manage-review-cycle-greythr] | Yes [RPT] | Yes (pp) [pp/products/performance-management] |
| **Confidentiality and data** | | | | | | |
| 68 | Role-based visibility of ratings and review content | Yes: perf.* keys (REG:54); feedback visibility REG:328; Confidential PIPs handovers.service.ts:104 | Yes [39946590722705] | Yes [pm/create-review-cycle-greythr] | Yes [PERM] | Partial (pp) [xp/lp/talent-management-software] |
| 69 | Audit log of review changes | Yes: audit on each step (e.g. peer.service.ts:441, pips.service.ts:427); hand-over audit handovers.service.ts:170 | Partial [39946630148625] | Partial [pm/manage-goal-plans-greythr] | Partial [PPL] | Partial [marketing] [blog/hr-data-security-compliance-enterprise-hrms] |
| 70 | Retention / deletion of review data | Partial: no keep period for performance data; the access pack has released reviews only (API/people/data-request-modules.ts:115-122); erasure of a leaver's performance data is "by hand" (data-request-rules.ts:76-82); a dispute on legal hold stops erasure (data-requests.service.ts:661-672) | ? | Partial [pm/manage-goal-plans-greythr] | Partial [RB] | ? |
| 71 | Sensitive feedback flag / POSH route | Partial: HR seals a concern feedback.service.ts:17, 259; reviewer block `confidential_matter` (review-dto.ts:241) stops 360 nominations and warns on a PIP pips.service.ts:99-104, but the manager still writes the review | ? | Partial [request-hub-use-cases/sexual-harassment-reporting-workflow] | ? | ? |
| **AI, mobile, integrations** | | | | | | |
| 72 | AI writing help for reviews and feedback | Partial: "Help me draft" for the manager's summary only b3.controller.ts:184; REG:339 (off by default); none for self review or feedback | ? | ? | Yes [ZIA] | ? |
| 73 | AI summary of a person's feedback / review | Yes: draft from goals, feedback and shared 1:1 notes, names removed review-draft.client.ts:4-33 | Partial [42553412708113] | ? | Yes [ZIA] | Partial (pp) [pp/products/performance-management] |
| 74 | AI bias check on review text | Yes: explainable wording and rating-spread checks b3-rules.ts:6-68; b3.controller.ts:191-198 | ? | ? | Partial [ZIA] | ? [pp/innovations/artificial-intelligence-in-hr/mcp-server] |
| 75 | AI goal suggestions / SMART check | **No**: no AI on goals | Yes [39946839036433] | ? [pm/add-smart-goals-greythr-pms] | ? [ZIA] | Partial (pp) [pp/innovations/artificial-intelligence-in-hr] |
| 76 | Mobile app for performance | Partial: phone hub WEB/me/growth/page.tsx (MobileGrowthScreen); no store app | Yes [41516397224465] | ? [help-ess-mobile index] | Yes [MOB] | Yes (pp) [pp/innovations/mobile-hrms] |
| 77 | Slack / Microsoft Teams integration (feedback, praise, 1:1) | **No**: Slack and Teams apps carry hiring and exam events only (packages/shared/src/integrations/event-types.ts:1-11) | Partial [42553412708113] | ? | Partial [SLK] | Partial [blog/darwinbox-on-microsoft-teams] |
| 78 | Public API / webhooks for performance data | **No**: the public API has candidates and exams only (API/public-api) | ? | Partial [[marketing]] | Partial [GAPI] | Partial (pp) [pp/innovations/extensibility] |

### Totals (78 rows)

| Product | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 60 | 11 | 7 | 0 |
| Keka | 55 | 14 | 0 | 9 |
| greytHR | 26 | 28 | 1 | 23 |
| Zoho People | 37 | 25 | 0 | 16 |
| Darwinbox | 27 | 24 | 0 | 27 |

Read the totals with care:
- A competitor "?" means only that the public help says nothing. greytHR's performance help is short, Zoho's help has no 1:1 or PIP pages, and Darwinbox has no help centre, so they have the most "?" cells. Keka's 335 articles leave only 9.
- Several rows test things YukthiX chose to build for Indian law or for fairness (for example 26, 34, 39, 45, 54, 69, 71, 74). Competitors rarely document these, which lifts the YukthiX Yes count.
- A fairer view is the 42 **buyer-basics rows** every buyer compares: 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 17, 18, 20, 21, 22, 23, 24, 25, 27, 28, 29, 31, 32, 33, 40, 42, 43, 44, 46, 48, 51, 52, 55, 56, 63, 65, 67, 68, 72, 76, 77. On those rows:

| Product | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 37 | 4 | 1 | 0 |
| Keka | 39 | 2 | 0 | 1 |
| greytHR | 20 | 13 | 0 | 9 |
| Zoho People | 28 | 9 | 0 | 5 |
| Darwinbox | 19 | 12 | 0 | 11 |

On the basics, YukthiX is level with Keka (Keka is a little ahead on goal import, calendar and video links for 1:1s, and a store app with goals and praise) and ahead of Zoho People, greytHR and Darwinbox. The one YukthiX "No" basic is Slack / Teams (77). The Partials that cost us most in a demo are the goal import (7, KPI only), 1:1 calendar sync and video links (20), AI writing help beyond the manager summary (72) and the store mobile app (76). Outside the basics, the gaps that matter are development plans (60), career paths (61), goal connectors such as Jira (11), AI goal suggestions (75) and the performance API (78).
