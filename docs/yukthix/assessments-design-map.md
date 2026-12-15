# YukthiX Assessments: designs and what exists (audit)

This file checks, story by story, every design under `Screens/Proctoring/` (36 story files) and the Settings page 6.5
Assessments against what is live, in the same shape as `projects-design-map.md`. It also maps the older exam product
that YukthiX grew from, says what can be reused, and checks the older routes for security, as Settings S-10 did for the
integration routes. Founder rules: never build a second, simpler version of a designed screen (make the designed one
live); every policy choice is a company setting with a default; build only from the design kit.

Founder direction (decision 1335, 13 Nov 2026): assessments stay. Hiring assessments inside Hire come first (a company
tests its own job candidates: aptitude, skills, coding, light proctoring). The exam engine is built so it can later
serve certification exams in the style of Pearson VUE (exam owners, paid booking, test centres or online live
proctoring, ID checks, secure item banks, results and certificates). Certification starts only with a real customer.

Status 13 Nov 2026 (branch `docs/yukthix-assessments-map`, from `test/yukthix-main` at 7919797a2). Audit only: nothing
was built. Every verdict below names its evidence (a file, a route, a model field or a search with no hits).

## What is live today (plain English)

- **Updated 9 Dec 2026 (W-022): the designed screens are live and the older staff pages are gone.** Of the 38 designed
  screens in `bank-tests.tsx`, `delivery.tsx`, `live.tsx`, `integrity.tsx` and `candidate.tsx`, 29 are rendered by a live
  page and 9 are still on the guard's `notLive` list (`CandidateAppScreen`, `CapacityPlannerScreen`,
  `CompanyAuditScreen`, `IdReviewQueueScreen`, `InvigilatorAppScreen`, `ProctorPlannerScreen`,
  `ProctoringSettingsScreen`, `SlotCalendarScreen`, `TestCentresScreen`). Staff work in Hire › Assessments
  (`apps/web/app/yx/(app)/hiring/assessments`: question bank, reviews, item analysis, tests and the test builder with
  its Results tab and live console, invitations and drives, marking, results, score report, integrity review and
  reports, appeals, accommodations, connectivity, fairness). Candidates use the designed pages on `/start`, `/welcome`
  (consent, photo, ready to start, practice), `/exam`, `/submitted` and `/result`. Every `/v2` staff page except
  `/v2/surveys` was deleted (W-020, decision 2398).
- **What the new pages do not do yet** is in "W-022 old vs new, action by action" below. The engine underneath is the
  same older one: the API modules `apps/api/src/questions`, `exams`, `invitations`, `drives`, `walk-in`,
  `walk-in-groups`, `attempts-admin`, `result-release`, `certificates`, `analytics/item-analytics*`, `reports`,
  `face-enrolment` and `proctoring-retention`, the newer `asmt` and `question-bank` routes, and the candidate service
  `apps/exam-runtime` (the leaderboard was removed, founder 8 Dec 2026).
- **Hire already uses tests.** A job links tests (`job_exams`); a test can be sent automatically when an application
  enters a stage (`job_exams.send_on_stage_id`, `interviewing/hiring-board.service.ts` line 91), and recruiters send a
  test to many candidates at once from the candidates list (`POST hiring/entries/bulk`, action `assessment`, line 172).
  The candidate careers portal shows an "Assessment" step in My applications (`hiring-design-map.md` line 608).
- **Who reaches the older screens today.** Hire's menu has "Assessments & more (older screens)" to `/v2/today` for
  holders of `exam:manage` or `question_bank:manage`, and "Test results (older screens)" to `/v2/panel/reports` for
  holders of `results:view` without those (`apps/web/lib/yx-nav.ts` lines 429 and 430). No YukthiX role template grants
  `exam:manage` or `question_bank:*` (`apps/api/src/access/role-templates.ts` lines 171 to 195 list only `ats.*` keys),
  so only users on the older built-in `recruiter` role (`apps/api/prisma/seed.ts` line 252) or a permission profile
  can write questions and tests. Results are read much more widely (see the security check).
- **Company isolation is only half in the database.** The tables that carry `organization_id` have forced row-level
  security (questions, tags, exams, walk-in groups, drive sessions, certificate templates, job tests). The tables that
  hold the candidate's own data do not: invitations, attempts, answers, proctoring events, face enrolments (an
  encrypted face template), proctoring analyses and AI insights have no `organization_id`, so the database does not keep
  one company out of another's rows there; the API code does (details below).
- **Settings 6.5 Assessments is not built.** The registry has the page (`registry-g5-g6.ts` line 1229, key
  `assessments.settings.manage`, 30 settings in five sections), but no API reads or writes any `asmt.*` setting or the
  `assessments.settings.manage` key (`grep -rn "asmt\.|assessments.settings.manage" apps/api/src packages/shared/src`:
  no hits). The older product keeps every choice per test on the `exams` row instead, and fixes retention at 90 days in
  code (`proctoring-retention.service.ts` line 8, `face-retention.service.ts` line 6).

So, as counted on 16 Nov 2026 before AS-1 to AS-6 went live (today: 29 of 38 screens live, above): of 210 stories (208 Proctoring and 2 for Settings 6.5), none was live with its design; 50 are "live (gap)" (an older
page does part of the job), 21 are "wire design" (the older API already holds what the story shows), 124 are "design
only, feature not built" and 15 are phone views. Split by the founder's buckets: **A** hiring, now: 25; **B** engine,
both: 140; **C** certification only, parked: 45.

Verdicts (the same words as the other maps): **live** · **live (gap)** (an older page or service does part of the job;
the note names it and the gap) · **wire design** (the older API already holds what the story shows; the designed screen
is not wired to it) · **design only, feature not built** · **phone view, mobile app not built**. A screen's empty,
loading and error stories take the screen's verdict.

Buckets: **A** hiring assessments inside Hire, needed now · **B** engine pieces both hiring and certification need ·
**C** certification only (Pearson VUE style), parked until a customer.

## W-022 old vs new, action by action (9 Dec 2026)

Checked on `test/yukthix-main` at f81867198 plus this branch, live in headless Edge at 1278 x 635 as the seeded
recruiter (older `recruiter` role: `exam:manage`, `question_bank:manage`, `results:view`), with SMTP off. The old
column is what the older engine screens allowed (section 1 and the API routes); the new column is what the YukthiX page
offers today. **works** = same job, **differently** = the job is done another way, **missing** = no control for it,
**dead** = a control that does nothing or fails.

Totals: 40 actions: 28 work, 5 work differently, 6 missing, 1 was dead and is fixed (rows 7 and 8 restored by W-022c, row 9 by W-022d, rows 26 and 27 by W-022e, answer 3218). Rows marked "wired, not run" were read
from the page code (the call is passed to the screen) but not clicked in the walk.

| # | area | old action | new page | verdict | note |
|---|---|---|---|---|---|
| 1 | Drives | add tests to a drive (`PUT walk-in-groups/:id/exams`) | Invitations › Drives › drive page | **missing** | a new drive is created with no test and nothing on its page can add one |
| 2 | Drives | drive sessions with time windows (`POST walk-in-groups/:id/drives`) | drive page | **missing** | Sessions column stays 0 |
| 3 | Drives | drive live board and drive results (`drives/:id/live`, `/results`) | drive page | **missing** | the drive page is the campus kit (form, registrants, institutions, college report) |
| 4 | Drives | list a test on the public walk-in page (`PATCH exams/:id/walk-in`, `walk-in-listed`) | test builder | **missing** | `/walk-in/[orgSlug]` still works for tests listed before |
| 5 | Live | unblock a blocked attempt (`attempts/:id/unblock`) | Live console | **missing** | Resume covers paused attempts only |
| 6 | Live | proctoring bypass for one candidate (`attempts/:id/proctoring-bypass`, revoke) | Live console | **missing** | |
| 7 | Tests | per-test settings: availability window, shuffle, release mode, feedback, certificate on/off, IP range, Safe Exam Browser, face check and enrolment policy, strike limit | builder steps 4 to 6 | works (W-022c) | Timing: window, shuffle. Scoring: release mode, what candidates see, pass certificate. Proctoring: network, Safe Exam Browser, face check and its policy, strikes. Saved on `PATCH exams/:id`; drafts only (answer 3218) |
| 8 | Tests | unpublish, archive a test (`exams/:id/unpublish`, `DELETE exams/:id`) | builder header | works (W-022c) | Unpublish while nobody has started; Archive asks first; Restore as before (answer 3218) |
| 9 | Results | release or hold one candidate's result (`attempts/:id/results/release`, `/hold`) | score report | works (W-022d) | Hold result / Release result on the score report, each after a confirm (exam:manage or asmt.evaluate; releasing asks for the second factor again); audited. A hold set here is not a legal hold (AS-5): evidence is kept only while an integrity review is open (answer 3218) |
| 10 | Results | per-candidate score report | Results › row › score report | **dead, fixed** | the page called `/reports/:exam/candidates/:id/report` (404); now `/exams/...` |
| 11 | Bank | add, edit, archive questions | Question bank | works | edit goes through submit-for-review |
| 12 | Bank | publish a question | Question bank, Question review | differently | submit, then a reviewer approves |
| 13 | Bank | bulk upload (Excel) and template | Question bank › Import | works | |
| 14 | Bank | AI generate drafts | Question bank › Draft with AI | works | |
| 15 | Bank | AI tags and distractors | question editor | works | wired, not run |
| 16 | Bank | question images | question editor | works | wired, not run |
| 17 | Tests | create, copy a test | Tests | works | Copy and edit |
| 18 | Tests | sections, fixed questions, pools by tag and difficulty, weights | builder › Sections, Blueprint | works | wired, not run; with 0 sections, Sections and Blueprint say Open, never Done (W-022c) |
| 19 | Tests | duration and pass mark | builder › Timing, Scoring | works | |
| 20 | Tests | proctoring mode | builder › Proctoring | differently | 3 presets (Open, AI-only, Record & review) instead of each switch |
| 21 | Tests | publish | builder › Pre-publish checklist | works | the checklist names what blocks it |
| 22 | Invitations | invite candidates to a test | Invitations › Invite candidates | works | |
| 23 | Invitations | resend | Invitations (bulk and row) | works | Send reminder |
| 24 | Invitations | revoke | Invitations (bulk) | works | |
| 25 | Invitations | reinvite | Invitations | works | with a reason; wired, not run |
| 26 | Invitations | extra time on an invitation (`invitations/:id/accommodation`) | Invitations › an invitation › Extra time | works (W-022e) | 0 to 300 %, until the candidate starts, for candidate:manage; audited. The candidate can still ask through Accommodation requests |
| 27 | Invitations | upload a CSV and invite (`candidates/bulk-upload-invite`) | Invite candidates › Upload a list | works (W-022e) | CSV or Excel, up to 500 rows and 5 MB, with the template; skipped and unread rows stay listed |
| 28 | Drives | create a walk-in group | Invitations › New drive | works | |
| 29 | Live | see who is taking the test, snapshots, events | Live console | works | |
| 30 | Live | end an attempt | Live console › End attempt | works | with a reason |
| 31 | Live | pause, resume, message | Live console | works | |
| 32 | Marking | manual marks, finalise | Marking | works | no pending answers in the walk; checked by the page tests |
| 33 | Marking | AI code review | Marking › suggestion | differently | one AI suggestion per answer |
| 34 | Results | results list, summary, export | Results, test Results tab | works | |
| 35 | Results | compare candidates | Results › select › Compare | works | |
| 36 | Results | release results of a test | Results tab | works | shown only when the test's release mode is manual |
| 37 | Item analysis | p, discrimination, flags, calibration | Item analysis | works | shows from 20 answers |
| 38 | Integrity | AI insight, reanalyse | Integrity review, incident | differently | reviewed as incidents with verdicts and appeals; no reanalyse button |
| 39 | Certificates | template | Settings › 6.5 › Pass certificate | differently | moved to Settings |
| 40 | Certificates | candidate download, public verify | `/result`, `/verify` | works | staff download a passing candidate's certificate from the score report when the test's certificate is on (W-022d, answer 3218) |

Not compared: the leaderboard (not wanted, founder 8 Dec 2026). Small things seen on the way: the score report's
section chart said "No data for this period" when the score was 0 % (fixed in W-022d: a 0 % section is drawn at 0); Ready to start scrolls 111 px at 1278 x 635.

## Counts (sub-pages = stories)

| | groups | live | live, gap | wire design | feature not built | phone view | stories | A | B | C |
|---|---|---|---|---|---|---|---|---|---|---|
| 1. Bank and tests (PRC-01 to PRC-06) | 6 | 20 | 10 | 12 | 18 | 0 | 60 | 5 | 52 | 3 |
| 2. Delivery and drives (PRC-07 to PRC-11, PRC-29, PRC-30) | 7 | 0 | 6 | 5 | 22 | 5 | 38 | 13 | 10 | 15 |
| 3. Proctoring and live (PRC-12 to PRC-15) | 4 | 0 | 10 | 0 | 10 | 0 | 20 | 0 | 12 | 8 |
| 4. Integrity and marking (PRC-16 to PRC-20) | 5 | 0 | 11 | 0 | 19 | 0 | 30 | 0 | 29 | 1 |
| 5. Candidate (PRC-21 to PRC-28, PRC-31, PRC-32) | 10 | 0 | 13 | 4 | 32 | 10 | 59 | 7 | 42 | 10 |
| 6. Extras and kit | 4 | 0 | 0 | 0 | 21 | 0 | 21 | 0 | 13 | 8 |
| 7. Settings 6.5 | 1 | 0 | 2 | 0 | 0 | 0 | 2 | 0 | 2 | 0 |
| **All 1-7** | **37** | **20** | **52** | **21** | **122** | **15** | **230** | **25** | **160** | **45** |

Counted by script on 13 Nov 2026 on `docs/yukthix-assessments-map`, recounted 16 Nov 2026 after AS-1 and AS-2 drew their live
states (the script is in the appendix; it prints "ok").
There are 228 stories in 36 files whose title starts `Screens/Proctoring/`, all in
`packages/yx-ui/src/screens/proctoring/stories/` (`prc-01` to `prc-32`, `kit`, `extra-fairness`, `extra-id-review`,
`extra-test-centres`); the same folder also holds the Analytics stories (`Screens/Analytics/…`), which belong to the
Analytics map. The screens are in `bank-tests.tsx`, `delivery.tsx`, `live.tsx`, `integrity.tsx`, `candidate.tsx` and
`proctoring-kit.tsx`. Settings 6.5 is two stories in `screens/settings/settings-g6.stories.tsx` (`P6_5`,
`P6_5_ReadOnly`).

## 1. The older exam product: what exists, who reaches it, and reuse

### 1.1 Pieces, with evidence

| piece | where | what it does today | reuse |
|---|---|---|---|
| Question bank | `apps/api/src/questions` (`/questions`, `/tags`), `questions.service.ts`, `bulk-upload-parser.ts` | 7 types (`single_mcq`, `multi_mcq`, `true_false`, `code`, `essay`, `file_upload`, `spoken`; `question-validation.ts` line 18), marks, negative marks, partial credit, topic, difficulty, tags, image, code tests and starter code; statuses draft, active, archived; Excel bulk upload; publish, archive | **Reuse** (engine B). Missing: versions, review, duplicate check, alt text, translations, exposure cap |
| AI question drafts | `POST /questions/ai-generate` → `jobs/processors/ai-question-generation.processor.ts` (line 120: `status: 'draft'`, `aiGenerated: true`); `ai/question-ai.controller.ts` (`tags`, `distractors`) | drafts a batch on a queue, always as drafts | **Reuse** |
| Item statistics | `apps/api/src/analytics/item-analytics*` (`/analytics/questions/:id`, `/flagged`, `/difficulty-calibration`), `packages/shared/src/analytics/item-statistics.ts` (`MIN_RESPONSES = 20`) | p-value, discrimination, distractor flags, declared vs observed difficulty | **Reuse** |
| Test builder | `apps/api/src/exams` (`/exams`, sections, pool preview, duplicate, publish) | sections with fixed questions or a pool by tags and difficulty (`ExamSection.selectionMode`, `poolSize`, `poolDifficulty`, `weightPercent`, `requiredCount`); publish refuses with no sections, weights not 100 %, a short pool or uneven marks (`exams.service.ts` lines 637 to 700) | **Reuse** |
| Per-test settings | `Exam` model (`schema.prisma` line 699) | duration, pass %, shuffle, feedback visibility, release mode, certificates, window, IP range, anti-cheating, webcam, AI webcam analysis, record only, enforcement and strike limit, switched-off signals, screen capture, lockdown (Safe Exam Browser), face check, enrolment policy, face mismatch action | **Reuse**; the 6.5 company defaults sit on top |
| Invitations | `apps/api/src/invitations` (`/exams/:examId/invitations`, resend, revoke, accommodation, bulk upload and invite) | one invitation per candidate and test, single-use token, email status, extra time % (`Invitation.extraTimePercent`) | **Reuse** (A) |
| Walk-in drives | `apps/api/src/walk-in` (public `/public/walk-in/:orgSlug/exams|register`, own rate limit), `walk-in-groups`, `drives` (`drive_sessions` with time windows, live roster, results) | public sign-up to listed tests, drives with sessions, live board and results | **Reuse** (A) |
| Test runner | `apps/exam-runtime/src/attempts` (`/attempt/start`, `answer`, `answer-file`, `submit`, `run-code`, `proctoring-event`, `webcam-snapshot`, `face-enrolment`, `screen-share-state`, `seb-config`, `certificate`, `leaderboard`), `candidate-auth` (redeem, refresh, logout); web `(candidate)/exam/page.tsx` | sections, question navigator, mark for review, timer with paused time credited (`pausedDurationMs`), code runs on Piston, spoken and file answers, pauses on screen-share loss | **Reuse** the service; the designed runner replaces the page |
| Proctoring | `exam-runtime/src/face`, `proctoring-analysis`, `integrity`, `attempts/proctoring-severity.ts` | face enrolment and in-test face match with a voter, AI webcam and screen analysis, integrity level (low, medium, high) with an AI narrative, code similarity between candidates of the same question (`integrity/similarity.ts`, 5-gram Jaccard); AI flags never auto-punish | **Reuse** |
| Live monitoring | `exam-runtime/src/monitoring` (socket gateway), `attempts-admin` (`proctoring-events`, `message`, `unblock`, `force-submit`, `proctoring-bypass`); web `LiveMonitoringPanel.tsx` | roster by status, time left, integrity level, snapshots, events, chat, unblock, end attempt | **Reuse** |
| Marking | `attempts-admin` (`answers/:qid/grade`, `finalize-manual-grade`, AI `code-review`), `exams/:id/pending-grading`; web `GradingQueuePanel.tsx` | manual marks for essay, file, spoken and code; AI code review | **Reuse** |
| Results | `reports` (`/reports/:id/results/summary`, `question-accuracy`, `candidates/:cid/report`, `compare`, `export`), `result-release` (release per test or attempt, hold), `attempts-admin` AI insight | summary, per-candidate report, compare, CSV, release and hold, email the outcome | **Reuse** |
| Certificates | `certificates` (`/certificate-template`, `attempts/:id/certificate`, public `/public/certificates/:id/verify`); web `/v2/settings/certificate`, `/verify` | a pass certificate PDF and a public check that shows only what is printed | **Reuse** (B; certification grows it) |
| Retention | `proctoring-retention.service.ts`, `face-retention.service.ts` (nightly) | deletes snapshots, screen captures and face images 90 days after the attempt | **Reuse**, with the 6.5 setting in place of the fixed 90 |
| Test helpers | `apps/api/src/testing/e2e-database.ts`; e2e `apps/api/test/exam-*.e2e-spec.ts`, `question-bank`, `candidates-invitations`, `webcam-proctoring`, `ai-proctoring`, `ai-question-generation`; `apps/exam-runtime/test/integrity.e2e-spec.ts` | the e2e database and suites; four suites test another company (`orgB`) | **Reuse** |

Missing everywhere (searches in `apps/api/src` and `apps/exam-runtime/src`, 13 Nov 2026, no hits): adaptive or IRT
(`adaptive|theta|\birt\b`), appeals (`appeal`), blind marking (`blind`), calculator, liveness, ID card or government ID,
room scan, admit card, institution or college, slot booking or rescheduling (`reschedul`), translations, alt text,
exposure cap, legal hold, practice test outside `/welcome`, companion phone, collusion report. Answers kept on the
device during a drop: `localStorage|offline|reconnect` in `(candidate)/exam/page.tsx`: none.

### 1.2 Who can reach what today

| who | how | what |
|---|---|---|
| Older built-in `recruiter` role, or a permission profile with `exam:manage` / `question_bank:manage` | Hire › "Assessments & more (older screens)" → `/v2/today` | write questions and tests, invite, drives and walk-in groups, live monitoring, end or unblock an attempt, marking, release results, certificate template |
| Holders of `results:view`, directly or through an alias (older `hiring_manager`, `auditor`; YukthiX holders of `ats.candidate.view`, `ats.candidate.manage` or `ats.assessment.view`: the Recruiter, Hiring manager and Interview coordinator templates) | API; Hire › "Test results (older screens)" → `/v2/panel/reports` (I did not check whether the menu's `has()` follows the alias) | read every test (with answer keys), every result, every candidate report, compare and export, drive results; regenerate an AI insight |
| Recruiters with `pipeline:manage` | Hire job workspace and candidates list | link tests to a job, auto-send on a stage, bulk send a test |
| A candidate | the invitation link (`/welcome` → `/start` → `/exam` → `/submitted`), a candidate token from `candidate-auth/redeem` | take one test; see their own outcome and certificate as the test allows |
| Anyone | `/walk-in/[orgSlug]` (own rate limit), `/verify` | sign up to a listed walk-in test; check a certificate |

### 1.3 Security check of the older routes (as Settings S-10)

Checked 13 Nov 2026 in code only (no database was opened; RLS read from the migrations). Key = the permission each
route checks; "older" = a /v2-era key, not a YukthiX `area.thing.action` key.

| routes | key | older or YukthiX | MFA / step-up | not while acting | isolation | finding |
|---|---|---|---|---|---|---|
| `POST|PATCH|DELETE /exams…`, sections, publish, duplicate, walk-in flags | `exam:manage` | older | MFA (the key is in `SENSITIVE_ROLE_PERMISSIONS`, `packages/shared/src/auth/mfa.ts` line 140); no step-up | **no** | `exams` forced RLS; children by the exam's company in code | changes allowed while impersonating (no `OwnSessionGuard` or `ownSession` in any exam module) |
| `GET /exams`, `/exams/:id`, `/section-titles` | `exam:manage` or `results:view` | older | no | n/a | as above | **answer keys to readers:** `findOne` returns every question with its options and `isCorrect` (`exams.service.ts` lines 397 to 406), so a hiring manager or interview coordinator reads the answer key of every test |
| `GET /questions…` | `question_bank:manage` or `question_bank:view` | older | no | n/a | `questions` forced RLS; `question_options` has none (no company column), reached only through its question | auditor reads answer keys (by design for audit) |
| `POST|PATCH /questions…`, bulk upload, images, AI generate | `question_bank:manage` | older | no | **no** | as above | AI generate is a paid call; throttled (`STRICT_AI_GENERATE_THROTTLE`) |
| `GET /reports/:id/…` (summary, accuracy, candidate report, compare, export), `GET /drives/:id`, `/live`, `/results`, `GET /attempts/:id/ai-insight` | `results:view` | older | no | n/a | the exam's company in code; `attempts`, `answers`, `attempt_insights` have no RLS | **too wide:** `LEGACY_ALIASES['results:view']` includes `ats.candidate.view` (`packages/shared/src/rbac/ats-keys.ts` line 35), and the Interview coordinator template holds it while its own text says it "cannot … see assessment results" (`role-templates.ts` lines 190 to 195). Results are not limited to the reader's own jobs: no record scoping in `reports`, `exams` or `drives` services (`grep -lniE "record.?visib|hiringManager|governed"`: none) |
| `POST /attempts/:id/ai-insight/regenerate` | `results:view` | older | no | **no** | as above | a read key starts a paid AI call |
| `POST /attempts/:id/force-submit`, `unblock`, `proctoring-bypass` (+ revoke), `answers/:qid/grade`, `finalize-manual-grade` | `exam:manage` + `@SensitiveRoleAction` | older | MFA enrolment only (`auth/step-up.decorator.ts`: AAL2 session, not a fresh step-up) | **no** | `attemptOwnershipWhere` (`attempts-admin.service.ts` lines 302 to 310: `invitation.exam.organizationId`) | ending an attempt takes **no reason** (`force-submit` has no body); no step-up for ending, grading or bypass |
| `POST /exams/:examId/results/release`, `attempts/:id/results/release|hold` | `exam:manage` | older | no | **no** | exam checked first; attempts by `examId` | releasing results is not a step-up action |
| `POST /exams/:examId/invitations`, bulk invite, resend, revoke, accommodation | `candidate:manage` | older (aliased to `ats.candidate.manage`) | no | **no** | `invitations` has no RLS; checked through `exam.organizationId` (`invitations.service.ts` lines 357, 399, 424) | |
| `GET|PUT /certificate-template`, `GET /attempts/:id/certificate` | `exam:manage` | older | no | **no** | `certificate_templates` forced RLS | |
| `GET /public/certificates/:id/verify` | none (public) | n/a | n/a | n/a | looks up a result id across all companies (`certificate.service.ts`) | by design: returns only what is printed; ids are UUIDs. Keep |
| `/public/walk-in/:orgSlug/exams|register` | none (public) | n/a | n/a | n/a | org by slug; `WalkInThrottlerGuard` plus the app-wide limit | a known candidate's details are never overwritten except the narrow name expansion rule (`walk-in.service.ts`). Keep |
| exam-runtime `/attempt/*`, `/candidate-auth/*` | candidate token from the invitation | n/a | n/a | n/a | the attempt of the token's invitation | not re-checked in depth here |
| nightly retention sweeps | system | n/a | n/a | n/a | run as super-admin because `proctoring_events` has no company column | fixed 90 days, not a company setting |

**Fixed 13 Nov 2026 (security hotfix, branch fix/exam-answer-key-exposure).** (1) Answer keys (correct options, model answers, code test cases) go only to people who write tests or questions (`exam:manage` or `question_bank:manage`, never while acting): `GET /exams/:id`, `GET /questions` and `/questions/:id`, and the candidate report (`correctOptionIds` empty) strip them for everyone else; the candidate's own right or wrong stays. (2) `results:view` no longer stands in for `ats.candidate.view`: an Interview coordinator reads no tests or results; that also closes the older routes on that key (the /hiring job board, pipeline, candidate profile, feedback, teammates and user groups), which carry test results. Hiring managers keep company-wide results through `ats.assessment.view` (own-job scoping is still open, 2004). (3) `POST /attempts/:id/ai-insight/regenerate` needs `exam:manage`. Tests: `test/exam-answer-keys.e2e-spec.ts`.

**Database isolation (RLS).** `20261005000001_tenant_rls/migration.sql` forces RLS with the company policy on every
table that has `organization_id`: `questions`, `tags`, `exams`, `walk_in_groups`, `drive_sessions`,
`certificate_templates`, `job_exams`. These have **no** `organization_id` and so **no RLS** (checked per model in
`schema.prisma`): `question_options`, `exam_sections`, `exam_section_questions`, `exam_section_pool_tags`,
`invitations`, `attempts`, `answers`, `proctoring_events`, `face_enrolments`, `proctoring_analyses`, `attempt_insights`.
The code says so itself: "answers carry no organization_id, so row-level security does not scope the lookup below"
(`attempts-admin.service.ts` line 246). Isolation there rests on each query joining up to the exam's company, which
the four cross-company e2e suites test. For candidate answers, webcam evidence and face templates this is below the
YukthiX bar (every other area keeps company data in forced RLS), so slice AS-0 adds the column and the policy first.

**Older keys.** Every route above uses an older key. Settings S-10 replaced nothing for these; question 2003 proposes
YukthiX keys with the older ones kept as aliases (the same pattern as `ats-keys.ts`).

## 2. Searches run for "not built" (13 Nov 2026, on `test/yukthix-main` at 7919797a2)

- Kit screens in the web app: `grep -rlE "<all 45 proctoring screen names>" apps/web`: **no hits**.
- Guard: `grep -c '"proctoring: ' design-live-guard.known.json`: 45 entries (44 screens and `ProctorTile`);
  `LiveConsoleScreen` missing for the reason above.
- Web routes: `find apps/web/app/yx -name page.tsx | grep -iE "assess|exam|test|proctor|question"`: none.
- Settings 6.5: no `asmt.` key and no `assessments.settings.manage` in `apps/api/src` or `packages/shared/src`.
- Feature words: see the end of section 1.1.

## 3. Design groups, story by story

### 1. Bank and tests (PRC-01 to PRC-06)

#### PRC-01 · Question bank

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Default | wire design | B | `GET /questions` (topic, difficulty, status, tag, search, pages); today `/v2/questions` |
| BulkSelected · Bulk actions | wire design | B | `/v2/questions` bulk bar publishes or discards the ticked questions through the per-question `publish` and `archive` routes |
| RowOpen · Question drawer with item stats | wire design | B | `GET /analytics/questions/:id` (p-value, discrimination, distractors; from 20 answers) |
| LibraryPacks · Library packs | design only, feature not built | A | no pack or shared library model (`grep -rniE "\bpacks?\b" questions/ schema.prisma`: none for questions); starter packs are content work too (question 2017) |
| Empty · Empty | wire design | B | as Default |
| Loading · Loading | wire design | B | as Default |
| Error · Error | wire design | B | as Default |
| CompanyQuestions · Company questions with review states | live | B | AS-1: `/yx/hiring/assessments/questions` (`GET /question-bank/questions`) |
| PacksSwitch · Starter packs switched on or off | live | B | AS-1 (answer 2017): `asmt.packs`; the tab says YukthiX is writing them |
| NoQuestions · No questions yet | live | B | AS-1: the empty bank |

#### PRC-02 · Question editor

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Default | wire design | B | `POST|PATCH /questions` with the 7 types; today `/v2/questions/new` and `/[id]/edit` |
| MajorEdit · Major edit creates a new version | design only, feature not built | B | no versions; only `Question.answerKeyChangedAt` is stamped |
| DuplicateBlocked · Duplicate blocks approval | design only, feature not built | B | no duplicate check on questions (`integrity/similarity.ts` compares candidates' code, not questions) |
| MissingAltText · Missing alt text blocks approval | design only, feature not built | B | `Question.imageUrl` has no alt text field |
| AiDraft · AI-drafted question | wire design | B | AI questions land as drafts with `aiGenerated` (processor line 120); AI tags and distractors exist |
| MobilePreviewTamil · Mobile preview, untranslated language | design only, feature not built | B | no translations (`translation` in exam code: none) |
| HindiPreview · Hindi preview | design only, feature not built | B | as above |
| Versions · Versions | design only, feature not built | B | no versions |
| ItemStats · Item stats | wire design | B | `GET /analytics/questions/:id` |
| Translations · Translations | design only, feature not built | B | no translations |
| ApprovedQuestion · Approved question with versions and a Hindi translation | live | B | AS-1 (2010): versions and approved translations |
| MajorChangeInReview · Major change in review, possible duplicate | live | B | AS-1 (2009, 2010): a major change waits as a revision; duplicate check |
| ChangesAskedFor · Reviewer asked for changes | live | B | AS-1 (2009): the reviewer's note and field comments |
| AltTextMissing · Image without alt text | live | B | AS-1: alt text before submit |
| EnglishOnly · English only (no other language switched on) | live | B | AS-1 (2010): `asmt.languages` empty |
| NewQuestion · New question | live | B | AS-1: `…/questions/new` |

#### PRC-03 · Question review queue

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Version diff with field comments | design only, feature not built | B | statuses are only draft, active, archived; the author publishes (`POST /questions/:id/publish`); no review, no versions |
| Duplicate · Near-duplicate must be confirmed | design only, feature not built | B | no duplicate check |
| Approved · Approved | design only, feature not built | B | no review |
| ChangesRequested · Changes requested | design only, feature not built | B | no review |
| Empty · Empty | design only, feature not built | B | as Default |
| Loading · Loading | design only, feature not built | B | as Default |
| WaitingForMe · Changes and translations waiting for me | live | B | AS-1: `/yx/hiring/assessments/reviews` (`GET /question-bank/reviews`) |
| TranslationOnly · Translation review | live | B | AS-1 (2010): every translation reviewed by a person |
| NothingWaiting · Nothing waiting | live | B | AS-1: the empty queue |

#### PRC-04 · Test builder

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Blueprint · Blueprint grid | live (gap) | B | `/v2/exams/[id]/edit` sections tab (`ExamSectionsPanel`): fixed or pool sections by tags and difficulty, weights, required count. Gap: the skill-by-difficulty grid |
| BelowPoolDepth · Blueprint below pool depth | wire design | B | publish refuses a pool with fewer matching questions (`exams.service.ts` lines 683 to 696); `GET …/pool-preview` |
| Template · Template library | live (gap) | A | AS-2: "Our tests" with Copy and edit (`POST /exams/:id/duplicate`). Gap: YukthiX starter tests (content, with the packs) |
| BuildFromJd · Build from job description | design only, feature not built | A | `POST ai/job-description` drafts the job description itself (`ai-drafting.controller.ts` line 20), not a test |
| Adaptive · Adaptive config | design only, feature not built | C | no adaptive or IRT (question 2015) |
| AdaptiveSimulated · Adaptive simulation results | design only, feature not built | C | as above |
| Timing · Timing and navigation | live (gap) | B | `Exam.durationMinutes`, `ExamSection.targetDurationMinutes`, shuffle, window; extra time per invitation. Gap: no forward-only navigation (`forward.?only` in exam code: none) |
| Proctoring · Proctoring mode | live (gap) | B | AS-2 (answer 2007): Open, AI-only and Record & review over the per-test switches; a new test starts in `asmt.proctor_mode`. Gap: Live (a person watching) waits for certification |
| ReviewBlocked · Pre-publish checklist, blocked | live (gap) | B | publish refuses one problem at a time (lines 637 to 700). Gap: the checklist and the approver for big tests (`asmt.high_stakes`) |
| ReviewReady · Pre-publish checklist, ready | live (gap) | B | AS-2: `/yx/hiring/assessments/tests/[id]` lists every check (`GET /asmt/tests/:id`); publish refuses on the first. Gap: cut-score approval and certification checks (no certification) |
| LiveChecklistBlocked · Company test: checklist blocked, approver needed | live | B | AS-2: the checklist with a pool below depth and the approver a test for more than `asmt.high_stakes` candidates needs |
| LiveApprovalWaiting · Company test: approval asked, waiting for you | live | B | AS-2: Ask for approval / Approve (`POST /asmt/tests/:id/approval/request`, `/approve`); never the asker or the author (also a database check); a later change asks again |
| LiveCustomProctoring · Company test: proctoring set switch by switch | live | B | AS-2 (answer 2007): a test whose switches match no mode says so until a mode is picked (`PUT /asmt/tests/:id/proctoring-mode`) |
| LiveStart · Start from one of our tests | live | B | AS-2: `/yx/hiring/assessments/tests`: the company's tests (open, Copy and edit = `POST /exams/:id/duplicate`) and a new test in the company's default mode |

#### PRC-05 · Item analysis

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Default | wire design | B | `GET /analytics/questions/flagged` and `/difficulty-calibration`; flags shown on `/v2/questions` |
| Provisional · Provisional (under 200 attempts) | live (gap) | B | the API hides a question under 20 answers (`MIN_RESPONSES`). Gap: no "provisional" band under 200 |
| Loading · Loading | wire design | B | as Default |
| CompanyItems · Company items with provisional band | live | B | AS-1: `/yx/hiring/assessments/item-analysis` with `asmt.item_stats.provisional_answers` |
| NoStatistics · No statistics yet | live | B | AS-1: fewer than 20 answers everywhere |

#### PRC-06 · Candidate score report

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| TestOwner · Test owner view (section cut-off not met) | live (gap) | A | `/v2/reports/[examId]/candidates/[candidateId]` (`GET /reports/:id/candidates/:cid/report`): score, sections, integrity, AI insight. Gap: no section cut-off field on `ExamSection` |
| Recruiter · Recruiter view | live (gap) | A | the same page. Gap: no narrower recruiter view; answer keys and full detail go to every reader |
| Held · Held: incident open | live (gap) | B | `POST /attempts/:id/results/hold`. Gap: no incident record behind a hold |
| Adaptive · Adaptive test (θ ± SE) | design only, feature not built | C | no adaptive |
| LiveRecruiter · Company result: recruiter view | live | B | AS-2: `/yx/hiring/assessments/reports/[examId]/[candidateId]` on `GET /reports/:id/candidates/:cid/report` (own-job scope from AS-0); raw marks only for test writers |
| LiveHeld · Company result: held (evidence kept) | live | B | AS-2 (answer 2008): a held result says so; its recordings, clips and face data are kept until it is released |

### 2. Delivery and drives (PRC-07 to PRC-11, PRC-29, PRC-30)

#### PRC-07 · Invitations and drives

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Invitations · Invitations | wire design | A | `GET|POST /exams/:examId/invitations`, resend, revoke; today `CandidatesPanel` on `/v2/exams/[id]/edit`; Hire sends tests too (bulk and on a stage) |
| Drives · Drives | live (gap) | A | `/v2/walk-in-groups`, `/v2/drives/[driveId]` (drive sessions with windows, live roster, results). Gap: the drawn drives list with counts per drive |
| InviteDrawer · Invite candidates | wire design | A | `POST /exams/:examId/invitations`, `POST /candidates/bulk-upload-invite` |
| MissedCandidate · Missed test: re-invite | live (gap) | A | `POST /invitations/:id/resend`; a finished drive relabels "registered" as "did not attempt" in the page. Gap: no "missed" status or re-invite rule |
| EmployeeTestTaker · Employee test-taker | design only, feature not built | B | `Invitation.candidateId` only; no employee test-taker (question 2016) |
| Empty · Empty | wire design | A | as Invitations |
| Loading · Loading | wire design | A | as Invitations |
| Error · Error | wire design | A | as Invitations |
| LiveInvitations · Live · invitations | live | A | AS-3: `/yx/hiring/assessments/invitations` (`GET /asmt/invitations`): every invitation with its state (Invited, Started, Completed, Under review, Missed, Revoked, Reused), the jobs using the test, filters, reminders, revoke, invite to a published test |
| LiveEmpty · Live · no one invited yet | live | A | as above |
| LiveError · Live · could not load | live | A | as above |
| LiveReinvited · Live · missed, already re-invited | live | A | AS-3: `POST /asmt/invitations/:id/reinvite`: a missed test once, with a reason of 10+ characters (also a database check) |

#### PRC-08 · Slot calendar

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Centre slot selected | design only, feature not built | C | tests run in a window (`Exam.availabilityWindowStart|End`, drive session windows); no slots, centres or proctor staffing |
| FullSlot · Full slot | design only, feature not built | C | as above |
| ShortOfProctors · Short of proctors | design only, feature not built | C | as above |
| Empty · Empty week | design only, feature not built | C | as above |
| Loading · Loading | design only, feature not built | C | as above |
| Error · Error | design only, feature not built | C | as above |

#### PRC-09 · Drive capacity planner

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Draft · Draft plan, 3 waves | design only, feature not built | C | no waves, seats or proctor capacity; drive sessions only check that windows do not overlap (`drives.service.ts`) |
| OverCapacity · Wave over capacity (blocked) | design only, feature not built | C | as above |
| Approved · Approved | design only, feature not built | C | as above |

#### PRC-10 · Connectivity panel

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| OverCap · Over the 10-minute cap: approve extra | live (gap) | B | AS-4b: `/yx/hiring/assessments/connectivity`; time above `asmt.time_credit_cap` waits (`connectivity_credits`), approved with a reason. Gap: the face re-check before resuming |
| WithinCap · Within cap: credited automatically | live (gap) | B | paused time is credited (`Attempt.pausedDurationMs`, `monitoring.service.ts` line 91). Gap: a plain drop without a pause is not credited; no cap (`asmt.time_credit_cap`) |
| Confirm · Approve extra time confirmation | live | B | AS-4b: the confirmation; a reason of 10+ characters first (also a database check) |
| Approved · Approved | live | B | AS-4b: approved time goes to a running test only; audited |
| LiveOverCap · Company: over the cap, test running | live | B | AS-4b: the waiting gaps and the decision for the selected one |
| LiveEnded · Company: test ended, decline only | live | B | AS-4b: an ended test cannot get time back (409) |
| LiveNothing · Company: nothing waiting | live | B | AS-4b: empty |

#### PRC-11 · Accommodation review queue

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Review · Review a request | live | B | AS-4b: `/yx/hiring/assessments/accommodations`, decided item by item; approved extra time becomes the invitation's; the evidence opens through an audited link. "Ask for more information" is not built (2203) |
| Queue · Queue | live | B | AS-4b: waiting and decided tabs (`GET /asmt/accommodations`) |
| HrLd · HR / L&D (employee test-takers) | design only, feature not built | B | no employee test-takers |
| Empty · Empty | design only, feature not built | B | as Queue |
| Loading · Loading | design only, feature not built | B | as Queue |
| LiveWaiting · Company: requests waiting | live | B | AS-4b |
| LiveDecided · Company: decided | live | B | AS-4b |

#### PRC-29 · Campus drive kit

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Registrants · Registrants with dedupe | live (gap) | A | public walk-in sign-up (`/public/walk-in/:orgSlug/register`) matches a known candidate by email and keeps their record (`walk-in.service.ts`); the drive roster. Gap: no registrants list with duplicates to merge |
| RegistrationForm · Registration form settings | live (gap) | A | `/walk-in/[orgSlug]` has a fixed form. Gap: no form settings |
| Institutions · Institution master | design only, feature not built | A | `institution|college` in exam code: none |
| AdmitCards · Admit cards | design only, feature not built | C | `admit.?card`: none; in-hall check-in goes with test centres |
| CollegeReport · College-wise report | design only, feature not built | A | no institutions |
| Coordinator · College coordinator portal | design only, feature not built | A | no coordinator sign-in |
| CoordinatorNoResults · College coordinator, results not shared | design only, feature not built | A | as above |
| LiveRegistrants · Live · registrants with a possible duplicate | live | A | AS-3 part 2: `/yx/hiring/assessments/drives/[id]` (`GET /asmt/drives/:id/campus`): registrants with eligibility, "Existing candidate" (same email), "Possible duplicate" (same roll number and college, another email); Merge (`POST /asmt/registrants/:id/merge`) or Not a duplicate |
| LiveForm · Live · registration form | live | A | `PUT /asmt/drives/:id/campus`: mobile, branch, year and CGPA each not asked, optional or required; branches, year, minimum CGPA, cap, tell why; a rule needs its field required (also the API) |
| LiveNotCampus · Live · not a campus drive yet | live | A | a walk-in drive becomes a campus drive when the form is saved |
| LiveInstitutions · Live · institutions | live | A | `GET/POST/PUT /asmt/institutions`: code unique per company, coordinator, results shared (none, counts, each student's), archive. Import waits (question 2241) |
| LiveReport · Live · college-wise report | live | A | registered, eligible, invited, attended, passed per college; the chart leaves out colleges under 5 |
| LiveError · Live · could not load | live | A | |
| LiveCoordinator · Live · coordinator, before results | live | A | `/campus/[token]` (`GET /public/campus/coordinator/:token`): the emailed link (kept as a hash, 60 days, a new one replaces it); own college only |
| LiveCoordinatorResults · Live · coordinator, each result shared | live | A | results only after the drive closes, at the college's level |
| LiveCoordinatorExpired · Live · coordinator link expired | live | A | |

#### PRC-30 · Invigilator app

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| RollCall · Roll call · phone | phone view, mobile app not built | C | in-hall invigilation |
| Scan · Admit-card QR check-in · phone | phone view, mobile app not built | C | as above |
| IdMismatch · Photo ID mismatch: admit with reason · phone | phone view, mobile app not built | C | as above |
| Incident · Incident log · phone | phone view, mobile app not built | C | as above |
| Offline · Offline sync status · phone | phone view, mobile app not built | C | as above |

### 3. Proctoring and live (PRC-12 to PRC-15)

#### PRC-12 · Proctoring settings

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| RecordAndReview · Record & review with action matrix | live (gap) | B | per test: `proctoringEnforcement`, `proctoringStrikeLimit`, `disabledProctoringSignalsJson`, `faceMismatchAction` (warn, pause, block), `webcamRecordOnly`; set on `/v2/exams/[id]/edit` (`ExamDetailsForm`). Gap: the off / flag / warn / pause / end matrix per detection and mode minimums |
| Live · Live: mode minimums locked | design only, feature not built | C | no live proctoring by a person watching (question 2007) |
| Open · Open (matrix off) | live (gap) | B | `enableAntiCheating` off. Gap: the named mode |
| NoFaceDetection · No face detection | live (gap) | B | `faceVerificationEnabled` and `webcamAiAnalysisEnabled` off. Gap: the named mode |
| AiAllowed · AI-allowed test | live (gap) | B | AS-6 part 2 (2272): the switch on the builder's Proctoring step (`PUT /asmt/tests/:id/ai-allowed`, locked once published or started, part of the approval when on); copy and paste signals and the code paste flags off for that test (2292). Gap: the detection matrix |
| Simple · Mode picker only | live (gap) | B | switches, not modes |

#### PRC-13 · Live console

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Grid · Tiles sorted by concern | live | B | AS-5 part 2 and 3: `/yx/hiring/assessments/tests/[id]/live` (a "Live console" button on a published test, 2267); each tile a 0-100 score from its flags so far and its latest camera frame (2268) |
| HighConcernFilter · Filtered to high concern | live | B | AS-5 part 2 |
| TileDetail · Tile detail: timeline, chat, actions | live | B | AS-5 part 3: the flags so far, the message thread both ways (2269), pause, resume, end; a face check handed over after 3 tries is a high flag (2270) |
| TerminateConfirm · End attempt: confirmation with reason | live | B | a reason the record keeps and the second factor (2006); a paused or blocked attempt can be ended too |
| PauseConfirm · Pause: reason required | live | B | AS-5 part 2: `POST /attempts/:id/pause` and `/resume`, a reason (kept as a proctoring event and in the audit log) and an optional message the candidate sees |
| MissedStart · Proctor missing: 10-minute fall-back | design only, feature not built | C | no live proctor to miss |
| Empty · Empty | live | B | AS-5 part 2 |
| Loading · Loading | live | B | AS-5 part 2 |

#### PRC-14 · Proctor planner

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| WithYukthixPool · Own staff + YukthiX pool | design only, feature not built | C | no proctor staffing or YukthiX pool |
| OwnStaffOnly · Not opted in: own staff only | design only, feature not built | C | as above |

#### PRC-15 · Company audit view

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Grouped by slot | design only, feature not built | C | "YukthiX proctor activity": no YukthiX proctors |
| Empty · Empty | design only, feature not built | C | as above |
| Loading · Loading | design only, feature not built | C | as above |
| Error · Error | design only, feature not built | C | as above |

### 4. Integrity and marking (PRC-16 to PRC-20)

#### PRC-16 · Integrity review queue

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Queue · Queue ordered by score | live (gap) | B | AS-5 part 1: `/yx/hiring/assessments/integrity`, incidents the analysis opened (or a reviewer), high concern first; take, verdict. Gap: no score, SLA or bulk reassign |
| ConflictOfInterest · Reassign blocked: conflict of interest | design only, feature not built | B | no reviewer assignment |
| Capacity · Reviewer capacity and SLA | design only, feature not built | C | reviewer pools and SLA at scale |
| Empty · Empty | live | B | AS-5 part 1 |
| Loading · Loading | live | B | AS-5 part 1 |
| Error · Error | live | B | AS-5 part 1 |
| LiveQueue · Live · queue | live | B | AS-5 part 1 |
| LiveEmpty · Live · nothing to review | live | B | AS-5 part 1 |

#### PRC-17 · Incident workspace

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Review · Flag review: playback, timeline, evidence | live (gap) | B | AS-5 part 1 and 3: the analysis flags, the session events, the evidence frames kept (each opened through an audited short-lived link, 2262). Gap: no video playback |
| DisqualifyNeedsSecond · Disqualify: second reviewer required | live | B | AS-5 part 1: the first reviewer names the second; second factor (2006); database check |
| Accept · Accept (cleared) with reason | live | B | AS-5 part 1: a reason of 10+ characters, audited |
| SecondReview · Second reviewer | live | B | AS-5 part 1: only the named second reviewer confirms or sends it back, with a reason |
| IdentityMismatch · Identity mismatch | live (gap) | B | face mismatch events and `faceMismatchAction`. Gap: no ID decision |
| Decided · Verdict given | live | B | AS-5 part 1: the verdict, who and when, the appeal window (`asmt.appeal_days`) |
| Escalated · Escalated: legal hold and evidence export | live (gap) | B | AS-5 part 1: the legal hold (open incident, open appeal, or a verdict still open to appeal) keeps evidence from the retention sweeps. Gap: court escalation and the sealed export (2263) |
| LiveReview · Live · waiting for a verdict | live | B | AS-5 part 1 |
| LiveSecondReview · Live · you are the second reviewer | live | B | AS-5 part 1 |
| LiveDecided · Live · verdict given, appeal open | live | B | AS-5 part 1 |

#### PRC-18 · Appeals queue

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Decide an appeal | live | B | AS-5 part 1: `/yx/hiring/assessments/appeals`; decided with a reason by someone who did not give the verdict; overturning asks for the second factor (2006) |
| Overturned · Overturned | live | B | AS-5 part 1: `/yx/hiring/assessments/appeals`; decided with a reason by someone who did not give the verdict; overturning asks for the second factor (2006) |
| Upheld · Upheld | live | B | AS-5 part 1: `/yx/hiring/assessments/appeals`; decided with a reason by someone who did not give the verdict; overturning asks for the second factor (2006) |
| Empty · Empty | live | B | AS-5 part 1: `/yx/hiring/assessments/appeals`; decided with a reason by someone who did not give the verdict; overturning asks for the second factor (2006) |
| Loading · Loading | live | B | AS-5 part 1: `/yx/hiring/assessments/appeals`; decided with a reason by someone who did not give the verdict; overturning asks for the second factor (2006) |
| LiveDecide · Live · decide an appeal | live | B | AS-5 part 1 |
| LiveExcluded · Live · you gave the verdict | live | B | AS-5 part 1 |

#### PRC-19 · Evaluator console

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Blind · Blind marking, not scored yet | live | B | AS-6: `/yx/hiring/assessments/marking`, blind by `asmt.blind_marking` (default on) |
| ScoredWithAi · Scored: AI suggestion revealed | live | B | AS-6: essays and code, only after the marker's own mark (`POST /asmt/marking/:attempt/:question/suggestion`) |
| Moderation · Disagreement: moderation | live | B | AS-6: `asmt.second_marker`, `asmt.moderation_gap`; a third person's mark is final |
| Code · Code response | live (gap) | B | code answers with Piston runs, auto-graded tests (`grading/code-autograde.service.ts`) and AI review |
| AiAllowed · AI-allowed test: assistant log | live (gap) | B | AS-6 part 2: the marker sees "not an integrity issue here", the log for the question and the turns on other questions. Gap: no criterion for "verification of AI output" (rubrics, 2271) |
| Minor · Under-18: human only | live | B | AS-6: `minorState` from the candidate's sealed date of birth; the suggestion is refused |
| NotBlind · Blind mode off | live | B | AS-6: names shown when `asmt.blind_marking` is off |
| Live · blind, not marked yet; marked, AI suggestion shown; moderator; under-18, human only; code answer; nothing to mark | live | B | AS-6 live stories |

#### PRC-20 · Integrity reports

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Collusion · Collusion | live | B | AS-5 part 3: `/yx/hiring/assessments/integrity-reports`: clusters of attempts sharing 5+ identical wrong answers (common mistakes left out), start spread, review state |
| Plagiarism · Plagiarism and code similarity | live (gap) | B | AS-5 part 3: the pairs the integrity analysis matched. Gap: no web match (partner add-on) |
| Agreement · Inter-rater agreement | live | B | AS-5 part 3: weighted kappa of the first two marks (AS-6 double marking) by week; marker pairs whose answers were moderated |
| Empty · Empty | live | B | AS-5 part 3; Export XLSX audited |
| Loading · Loading | live | B | AS-5 part 3 |

### 5. Candidate (PRC-21 to PRC-28, PRC-31, PRC-32)

#### PRC-21 · Candidate portal home

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| MyTests · My tests (booked, under review, missed) | live (gap) | A | one test per invitation link (`/welcome`, candidate token from `candidate-auth/redeem`); the careers portal shows the Assessment step. Gap: no list of a candidate's tests |
| Booking · Book a slot | design only, feature not built | C | no slots |
| Reschedule · Change slot | design only, feature not built | C | `reschedul`: none |
| RescheduleBlocked · Change slot blocked (2 used) | design only, feature not built | C | as above |
| Empty · Empty | design only, feature not built | A | no list |
| Phone · My tests · phone | phone view, mobile app not built | A | |
| LiveMyTests · Live · my tests | live | A | AS-3: `/my-tests` (`GET /attempt/my-tests`): this candidate's tests at this company; another opens in place (`POST /candidate-auth/switch`, same candidate and company only) |
| LiveReuseOffered · Live · earlier result can be used | live | A | AS-3: the open test offers the earlier result when `GET /attempt/reuse` has one |
| LiveSubmitted · Live · submitted | live | A | links to the result page |
| LiveEmpty · Live · no tests | live | A | |
| LiveError · Live · could not load | live | A | |

#### PRC-22 · Readiness check and practice

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Issues · System check: fails with fix steps | live (gap) | B | AS-4b: `/readiness` checks camera, displays, screen sharing, Safe Exam Browser, network delay and the device in the browser, with fix steps. Gap: microphone, bandwidth and blocked apps (a browser cannot see them) |
| Running · System check running | live | B | AS-4b: the rows show while the checks run |
| Passed · All passed: practice test | live (gap) | B | `PracticeStep` (an ungraded practice question before consent). Gap: not a full practice test |
| SecureClient · Secure Client install and self-test | live (gap) | B | `Exam.lockdownRequired`, `GET /attempt/seb-config` (Safe Exam Browser). Gap: the self-test |
| Phone · System check · phone | phone view, mobile app not built | B | |
| LiveChecks · Your computer: one problem blocks the start | live | B | AS-4b: `/readiness` |
| LiveRunning · Your computer: checking | live | B | AS-4b |

#### PRC-23 · Accommodation request

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Form · Request with evidence upload | live | B | AS-4b: `/accommodation` (`POST /attempt/accommodation`), evidence PDF, JPG or PNG up to 10 MB checked by its first bytes |
| Submitted · Submitted | live | B | AS-4b: one open request; the decision and message show on the same page |
| Employee · Employee: HR / L&D decides | design only, feature not built | B | no employee test-takers |
| LiveAsk · Candidate: ask with evidence | live | B | AS-4b |
| LiveWaiting · Candidate: request waiting | live | B | AS-4b |
| LiveApproved · Candidate: approved for you | live | B | AS-4b (answer 2164) |

#### PRC-24 · Consent and what we record

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Default | live | B | AS-4a part 2 (2201): `/welcome` renders the designed step with what this test records (by its proctoring settings), the company retention (AS-2) and the choices |
| Minor · Under 18: guardian consent | design only, feature not built | B | no guardian consent |
| NoFaceDetection · No face detection | live | B | with face checks off there is no face-check choice and no selfie step |
| Declined · Declined: manual path offered | live | B | AS-4b path, now on the designed step (2201): a required photo declined offers "Ask for a manual identity check"; once approved the photo is skipped |
| Phone · Consent · phone | phone view, mobile app not built | B | |
| LivePhotoOptional · Live · photo check optional | live | B | 2201 |
| LiveRequiredDeclined · Live · photo required, said no: manual check offered | live | B | 2201 with AS-4b's manual path |

#### PRC-25 · ID check, room scan, phone pairing

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| IdCard · ID card capture | design only, feature not built | C | `id.?card|government.?id`: none |
| IdBlurry · ID photo blurry | design only, feature not built | C | as above |
| Selfie · Selfie and liveness | live (gap) | B | AS-4a part 2 (2201): `/welcome` renders the designed selfie step on the real camera (blink check, 1 or 3 tries by policy). Gap: no head-turn liveness prompts |
| LivenessFailed · Liveness failed: retry | design only, feature not built | C | `liveness`: none |
| ManualReview · Manual review by proctor | design only, feature not built | C | no ID review |
| RoomScan · Room scan | design only, feature not built | C | `room.?scan`: none |
| PhonePairing · Companion phone pairing | design only, feature not built | C | `pairing|companion`: none |
| WaitingRoom · Live waiting room (10-minute fall-back) | design only, feature not built | C | no live proctoring |
| LiveSelfieTryFailed · Live · selfie, a try failed | live | B | 2201 |
| LiveSelfieBlocked · Live · photo required and not taken: manual check asked | live | B | 2201 with AS-4b's manual path |

#### PRC-26 · Test runner

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Mcq · Multiple choice with sections | live | B | AS-4a part 2 (2161): `/exam` renders the designed runner |
| Coding · Coding question | live (gap) | B | `/exam`: the Monaco editor, language choice, input and Run inside the designed runner. Gap: run output is the older panel (2234) |
| Descriptive · Descriptive answer | live | B | `/exam`, `essay` |
| CalculatorOpen · Calculator | live | B | per test (`exams.calculator`) |
| Accessibility · Accessibility settings: large text, high contrast | live | B | Display settings in `/exam` |
| Reconnecting · Reconnecting: answers kept on device | live | B | `/exam` (AS-4a answer queue) |
| WeakConnection · Weak connection | live (gap) | B | the runner shows the states; the page reports online, reconnecting and offline only |
| Break · Break between sections | live (gap) | B | breaks per test (`exams.breaks_allowed`), any time. Gap: not tied to section ends |
| PausedByProctor · Paused by proctor | live | B | AS-5 part 2 (2231) and 2280: every pause shows in the runner's paused view, with the proctor's unread messages and Reply |
| AiAllowed · AI-allowed test: logged assistant | live | B | AS-6 part 2: the assistant under the question (`GET`/`POST /attempt/assistant`), every message logged (`asmt_assistant_messages`, never rewritten), `asmt.assistant_turns` per attempt (default 20) |
| Finish · Finish confirmation | live | B | `/exam`; a failed submit says so and offers Try again |
| Submitted · Submitted and optional survey | live (gap) | B | `/submitted` (`ResultSummary`). Gap: no after-test survey (`survey` on that page: none) |
| LiveOfflineStopped · Live · offline past the limit (answers kept on device) | live | B | AS-4a: `asmt.offline_minutes`; answers kept on the device until the server has them |
| LiveSubmittedSurvey · Live · submitted, survey | live | B | AS-4a: `/submitted` with the optional survey |
| LiveBreak · Live · on a break | live | B | AS-4a: `POST /attempt/break/start|end`; the timer stops for at most the break's length |
| LiveReaderApproved · Live · screen-reader mode approved for you | live | B | AS-4b (answer 2164): shown only when approved, now on `/exam` too |
| ReviewUnanswered · Going through unanswered questions (from Finish) | live | B | AS-4a part 2 (2161): from Finish, step through only unanswered or marked questions |
| AnswerAnyN · Section: answer any 3 of 5 | live | B | 2161: the section chip and the line above the question |
| AnswerAnyNFinish · Finish: a section needs more answers | live | B | 2161: Finish counts each such section against N (best N count) |
| PhoneQuestionList · Phone: question list | live | B | 2161: under 768 px the numbers open from the header |
| PicturesAndCode · Question picture, code snippet and option pictures | live | B | 2161: with the writer's alt text (2126) from the runtime |
| ScientificCalculator · Scientific calculator | live | B | 2162: a test set to scientific; degrees or radians |

#### PRC-27 · Result and appeal

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Released · Released | live (gap) | B | `Exam.resultsReleaseMode`, `feedbackVisibility`, per-attempt release, certificate (`GET /attempt/certificate`). Gap: the 8 release elements of 6.5 |
| Held · Under review (held) | live | B | AS-5 part 1: held while the integrity incident is undecided or an appeal is open |
| Verdict · Verdict with appeal window | live | B | AS-5 part 1 and 3: the decision, "Why", the window, and "What was recorded": the flagged moments by time and how many frames are kept (2262) |
| AppealForm · Appeal form | live (gap) | B | AS-5 part 1: `POST /attempt/appeal`, once, in the window. Gap: no supporting files (2264) |
| AppealSent · Appeal sent | live | B | AS-5 part 1: the result is held while it is open (2012) |
| WindowClosed · Appeal window closed | live | B | AS-5 part 1 |
| Phone · Result · phone | phone view, mobile app not built | B | |
| LiveReleased · Live · released | live | B | AS-4a: `/result`, only what the test shows |
| LiveHeld · Live · held for review | live | B | AS-4a: a held result shows no score |
| LiveVerdict · Live · decision with appeal window | live | B | AS-5 part 1 |
| LiveAppealSent · Live · appeal sent, result held | live | B | AS-5 part 1 |
| LiveInvalidated · Live · test not counted | live | B | AS-5 part 1 |

#### PRC-28 · Privacy centre

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Default · Default | live | B | AS-5 part 3 and AS-6 part 2 (2279): `/privacy`: consents given, what is kept until when (accommodation evidence with its own date), Download my data (audited) |
| ConfirmErase · Erase: confirmation | live | B | AS-5 part 3: a request (one waiting at a time); the nightly sweep erases frames, captures and face data, emails, audits |
| LegalHold · Erasure blocked by open appeal | live | B | AS-5 part 3: the request waits while an incident is undecided or an appeal or its window is open |
| Requested · Erasure requested | live | B | AS-5 part 3: received on, erase by (30 days), then "Erased on" |

#### PRC-31 · Candidate app

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| MyTests · My tests · phone | phone view, mobile app not built | A | |
| Readiness · Readiness · phone | phone view, mobile app not built | B | |
| Pinning · Screen pinning required · phone | phone view, mobile app not built | B | |
| Runner · Proctored runner · phone | phone view, mobile app not built | B | |
| Result · Result · phone | phone view, mobile app not built | B | |
| Privacy · Privacy centre · phone | phone view, mobile app not built | B | |

#### PRC-32 · Result-reuse consent

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Reuse · Reuse with consent | design only, feature not built | A | an invitation is per test and candidate; nothing offers an earlier result (question 2013) |
| Retake · Choose to retake | design only, feature not built | A | as above |
| Expired · Outside validity window | design only, feature not built | A | as above |
| LiveOffer · Live · earlier result offered | live | A | AS-3 (answer 2013): `/reuse`: a submitted, released (not held) result on the same test within `asmt.result_reuse_months` (default 6); used only after the candidate agrees (`POST /attempt/reuse`) |
| LiveUsed · Live · earlier result in use | live | A | the invitation is `reused` (linked, not copied); the test cannot start until the candidate withdraws (`POST /attempt/reuse/withdraw`) |
| LiveNone · Live · nothing to reuse | live | A | |

### 6. Extras and kit

#### Extra · Fairness analytics

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Finding · Adverse-impact finding | live | B | AS-6: four-fifths rule on voluntary answers, groups below `asmt.fairness_min_group` hidden |
| NoFinding · No finding | live | B | AS-6 |
| ValiditySuppressed · Predictive validity suppressed (small sample) | design only, feature not built | B | predictive validity needs hire outcomes: later |
| Live · finding, open a review; review open; no finding, survey hidden | live | B | AS-6 (answers 2019, 2165): `/yx/hiring/assessments/fairness` |

#### Extra · ID manual review queue

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| LowMatch · Low face-match score | design only, feature not built | C | no ID check or review queue |
| AlternatePath · No government ID: alternate path | design only, feature not built | C | as above |
| Approved · Approved | design only, feature not built | C | as above |
| NotVerified · Not verified: live check offered | design only, feature not built | C | as above |

#### Extra · Test centre console

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Syncing · Session running, syncing | design only, feature not built | C | no test centres |
| Offline · Centre offline, sealed locally | design only, feature not built | C | as above |
| Verified · Full sync verified | design only, feature not built | C | as above |

#### Kit · Proctoring building blocks

Shared parts, not pages. None is used by a live page; the older pages have their own versions, named in the note.

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| Cameras · Cameras | design only, feature not built | B | older own version: `CameraPreview` |
| SystemCheck · System check rows | design only, feature not built | B | older: the `/welcome` steps |
| IntegrityScore · Integrity score card | design only, feature not built | B | older: the integrity level on the /v2 report |
| IntegrityClear · Integrity score card, no signals | design only, feature not built | B | as above |
| Tiles · Live proctor tiles | design only, feature not built | B | older: `LiveMonitoringPanel` rows |
| Timeline · Flag timeline | design only, feature not built | B | older: the events list on the /v2 report |
| Evidence · Evidence | design only, feature not built | B | older: snapshots on the /v2 report |
| Connection · Connection | design only, feature not built | B | older: online state in the roster |
| CalculatorTool · Calculator | design only, feature not built | B | no calculator |
| Code · Code answer | design only, feature not built | B | older: the runner's code editor and `CodeOutputPanel` |
| QrAndId · QR and ID capture | design only, feature not built | C | no admit cards or ID capture |

### 7. Settings 6.5

#### Settings 6.5

| story (sub-page) | verdict | bucket | note |
|---|---|---|---|
| P6_5 · 6.5 Assessments | live (gap) | B | AS-2: `/yx/settings/talent/assessments` with the 8 defaults the engine uses (languages, collections that need a second approver as a table (2123), duplicate %, packs, provisional answers, approver threshold, proctoring mode, retention 30 to 365). Before AS-2: | registry page `6.5` (`registry-g5-g6.ts` line 1229): 30 company defaults in Question bank, Test defaults, Delivery defaults, Proctoring, Results & retention. No API holds any of them; the older product keeps choices per test on `exams`, and retention is fixed at 90 days in code. Parts that are C (live ratio, YukthiX proctors, ID check, room scan, slot booking) are shown only when those features exist |
| P6_5_ReadOnly · 6.5 Assessments · read-only | live (gap) | B | as the page: read-only without HR's or the assessments settings key |

## 4. What can be reused, and what is missing

Reuse (never a second version): the whole older engine in section 1.1: question bank and AI drafts, item statistics,
test builder with pools and publish checks, per-test settings, invitations, walk-in drives, exam-runtime (runner, code
runs, grading, face checks, integrity analysis, live monitoring), marking, results and release, certificates, the
retention sweeps, Hire's job tests and stage auto-send, and the e2e suites. The designed screens replace the /v2 pages
and the candidate pages one by one, each /v2 page retired with a redirect when its designed screen is live (as Hire
did, `next.config.test.ts` "a v2 hiring page is retired with a redirect once its YukthiX screen ships").

Missing for A and B: company isolation for the eleven child tables, YukthiX keys, the 6.5 company defaults, question
versions, review and duplicate check, alt text, translations, exposure cap, the blueprint grid, templates, build from a
job description, the named proctoring modes and action matrix, a reason to end and a proctor pause, an incident record
with verdicts and a second reviewer, appeals, legal hold, blind marking and moderation, AI-allowed tests, integrity
reports, a candidate's test list, accommodation requests, connectivity credit with a cap, answers kept on the device,
calculator, accessibility, breaks, readiness rows, consent detail and a manual path, the privacy centre, result reuse,
campus registrants, form, institutions, college report and coordinators, fairness analytics.

## 5. Questions for the founder (before building)

2001. **Where assessments sit.** *Suggested: in Hire, a menu group "Assessments" (Question bank, Tests, Invitations &
      drives, Live console, Reviews, Marking, Reports), shown to people with an assessments key. Companies that use
      tests today keep them; a company setting `assessments.enabled`, default on.*
2002. **One engine, never two.** *Suggested: make each designed screen live on the existing exam API and
      exam-runtime service, then retire its /v2 page with a redirect, one by one. No new exam engine.*
2003. **YukthiX keys.** All exam routes use older keys, and no YukthiX role template can write tests. *Suggested: new
      keys `asmt.bank.manage`, `asmt.test.manage`, `asmt.proctor`, `asmt.evaluate`, `asmt.results.view` and
      `assessments.settings.manage`; the older keys keep working as aliases; the Recruiter template gets bank, test,
      proctor, evaluate and results; the Hiring manager template gets results only.*
2004. **Who sees results and answer keys.** Today an interview coordinator and a hiring manager can read every test's
      answer key and every result in the company. *Suggested: answer keys only with `asmt.test.manage` or
      `asmt.bank.manage`; a hiring manager sees results only for candidates of their own jobs; an interview coordinator
      sees no results (as their template already says). Fixed in the first slice.*
2005. **Company isolation in the database.** *Suggested: add the company to the eleven tables that hold candidate
      answers, evidence and face data, with the same forced row-level security as every other area, before any new
      screen goes live.*
2006. **Acting, step-up and reasons.** *Suggested: refuse every assessments change while acting for someone else;
      ask for the second factor again to end an attempt, overturn a verdict, release results or finish marking; ending
      or pausing an attempt needs a reason the candidate's record keeps.*
2007. **Proctoring for hiring.** *Suggested: three modes now: Open, AI-only and Record & review (the existing switches
      grouped into modes); company default AI-only as 6.5 draws. Live proctoring by a person and YukthiX professional
      proctors wait for certification.*
2008. **Keeping recordings and face data.** Today fixed at 90 days. *Suggested: the 6.5 setting, 30 to 365 days,
      default 30 as drawn; evidence of an open incident or appeal is kept until it closes (legal hold).*
2009. **Reviewing questions.** *Suggested: every new or changed question is reviewed by one other person before use;
      a second approver per collection is a setting, default off; AI drafts are always reviewed.*
2010. **Versions and languages.** *Suggested: a big change (stem, options, answer key) makes a new version and old
      attempts keep theirs. Question languages: English only by default; other languages are a company setting and
      every translation is reviewed by a person.*
2011. **Extra time and other help.** *Suggested: a candidate asks for help with evidence; the test owner decides;
      the decision becomes the invitation's extra time, as today. Connectivity credit is automatic up to a company cap,
      default 10 minutes per attempt, above that a person approves.*
2012. **Appeals in hiring tests.** *Suggested: a candidate may appeal an integrity decision (not the marks) within a
      company setting, default 7 days; the result is held while the appeal is open.*
2013. **Using an earlier result.** *Suggested: when a candidate applies to another job with the same test, they may
      use their earlier result if it is within 6 months (company setting) or retake it after the wait between attempts;
      the candidate chooses.*
2014. **Campus drives.** *Suggested: build registrants with duplicate merge, form settings, institutions, the
      college report and the college coordinator's view on the existing walk-in drives now. Admit cards, in-hall check-in
      and the invigilator app wait for test centres.*
2015. **Adaptive tests.** *Suggested: park with certification; hiring tests use fixed or pool sections, which exist.*
2016. **Employees taking tests.** *Suggested: not now; it comes with Learning (6.4). The engine keeps a test-taker that
      can be a candidate today and an employee later.*
2017. **Starter question packs.** *Suggested: YukthiX writes two starter packs first (Aptitude and English, about 200
      reviewed questions each), then Core IT; a company can switch packs on or off in 6.5. This is content work, not
      code.*
2018. **Phones.** *Suggested: phone views wait for the mobile app; proctored tests stay desktop only (6.5 default
      "Desktop only").*
2019. **Fairness check.** *Suggested: pass rates per group for each hiring test, only from candidates who chose to
      answer a voluntary diversity question, hidden when a group is smaller than a company setting (default 30); a
      finding opens a review task. Built after the core.*
2020. **The design guard missed one screen.** *Suggested: rename the PRC-13 story title to "Proctor console" (or fix
      the guard) so the live-console screen is counted as not live.*
2021. **Assessment cost in Recruiting costs (answer 233).** *Suggested: no change; post a cost only when assessment
      pricing exists.*

## 6. Build plan for buckets A and B (slices, at most 3 builders at once)

| slice | what | reuses | size | rough estimate |
|---|---|---|---|---|
| AS-0 | Security first: company column and forced RLS on the eleven child tables (filled from the exam), YukthiX keys with aliases, the `results:view` alias fix, answer keys only for writers, results limited to own jobs, refuse while acting, step-up and a reason to end (2003 to 2006) | `tenant_rls` loop, `ats-keys.ts` pattern, `OwnSessionGuard`, the four cross-company e2e suites | M | 5 days |
| AS-1 | Question bank: PRC-01, PRC-02 (versions, duplicate check, alt text, translations behind the language setting), PRC-03 review queue, PRC-05 item analysis (2009, 2010, 2017) | questions, AI drafts, item statistics | L | 9 days |
| AS-2 | Tests and settings: PRC-04 (blueprint grid, templates, checklist and approver, build from a job description), PRC-12 modes over the existing switches, PRC-06 score report, Settings 6.5 company defaults with the retention setting replacing the fixed 90 days (2007, 2008) | exams, publish checks, settings registry, retention sweeps | L | 9 days |
| AS-3 | Hiring delivery (A): PRC-07 invitations and drives with Hire's job tests, PRC-21 candidate's test list, PRC-32 result reuse, PRC-29 campus kit without admit cards (2001, 2013, 2014) | invitations, walk-in, drives, `job_exams`, candidate sign-in | L | 10 days |
| AS-4a | Designed runner: PRC-26 on exam-runtime (answers kept on the device, calculator, accessibility, breaks, finish and survey), PRC-27 released and held | exam-runtime attempts, code runs, grading, release | L | 10 days |
| AS-4b | Before the test: PRC-22 readiness, PRC-24 consent with a manual path, PRC-25 selfie, PRC-23 and PRC-11 accommodation, PRC-10 connectivity credit (2011) | `/welcome` steps, face enrolment, extra time, paused-time credit | M | 7 days |
| AS-5 | Review: PRC-13 live console (pause and end with reasons), PRC-16 queue, PRC-17 incidents with verdicts and a second reviewer, legal hold, PRC-18 and PRC-27 appeals, PRC-20 reports, PRC-28 privacy centre (2012) | monitoring socket, integrity analysis, attempts-admin, data rights | L | 10 days |
| AS-6 | Marking and fairness: PRC-19 (blind marking, AI suggestion after marking, moderation, under-18 human only), AI-allowed tests (PRC-12, PRC-19, PRC-26), fairness analytics (2019) | grading queue, AI code review | M | 8 days |

Not in the plan (B stories that wait on another area): employee test-takers (PRC-07 EmployeeTestTaker, PRC-11 HrLd,
PRC-23 Employee) wait for Learning (2016); phone views wait for the mobile app (2018).

Order (at most three builders at once):

1. Wave 1: AS-0, AS-1 and AS-2 together (AS-1 and AS-2 touch only tables that already have RLS; neither goes live
   before AS-0 merges). Three builders, 9 days.
2. Wave 2: AS-3, AS-4a and AS-4b (each needs AS-0's keys and AS-2's settings). Three builders, 10 days.
3. Wave 3: AS-5 and AS-6 (they need the runner's states and AS-0's isolation). Two builders, 10 days.

Every slice draws any new state in the kit first, keeps RLS, audits every write, refuses while acting, adds positive
and negative tests and an e2e suite, and retires the /v2 page it replaces.

**Estimate for A and B:** 68 builder-days (5 + 9 + 9 + 10 + 10 + 7 + 10 + 8), about **82 builder-days with a 20%
allowance** for the verify pass, manual test write-ups and fixes; about 9 + 10 + 10 = **29 working days end to end (6
weeks)** with the waves above. Hiring tests become usable on designed screens after wave 2 (about 4 weeks).

**Rough estimate for C (one line):** test centres and their console, ID check with liveness and manual review, room
scan and phone pairing, live proctoring with the YukthiX proctor pool, planner and audit, slot booking and
rescheduling, the capacity planner, adaptive tests, admit cards and the invigilator app, exam owners and paid booking:
about **90 to 120 builder-days**, plus outside vendors (ID checks, payments) and the mobile apps, started only with a
real certification customer.

### AS-0 as built (13 Nov 2026, branch feat/yukthix-assessments-as0)

No new screens: AS-0 is the security slice under the existing routes and the /v2 pages. What changed:

- **Company isolation (2005).** Fourteen tables get `organization_id`, filled from the parent and kept filled by a
  BEFORE INSERT trigger, made required, indexed and put under the forced `tenant_isolation` policy
  (`202617z0000301_assessments_company_rls`; the super-admin context is set before any data is written). The eleven
  tables listed above plus `results`, `integrity_analyses` and `candidate_messages` (they hold scores and messages). The
  candidate runtime's three reads without a company context (link sign-in, the session check, last-seen) now run in one.
- **YukthiX keys (2003).** `asmt.bank.manage`, `asmt.test.manage`, `asmt.proctor`, `asmt.evaluate`,
  `asmt.results.view`, `assessments.settings.manage`. The older keys keep working: `exam:manage` ← `asmt.test.manage`,
  `question_bank:manage` and `question_bank:view` ← `asmt.bank.manage`, `results:view` ← `asmt.results.view` (plus
  `ats.assessment.view`, `ats.candidate.manage`; never `ats.candidate.view`). Proctor routes (events, messages, unblock,
  end, excuse, re-analyse) take `exam:manage` or `asmt.proctor`; marking routes (grade, finish marking, code review,
  pending marking, release and hold results, AI insight again) take `exam:manage` or `asmt.evaluate`; the certificate
  template takes `exam:manage` or `assessments.settings.manage`. Templates: Recruiter + bank, test, proctor, evaluate,
  results; Hiring manager + results; Hiring admin + assessment settings.
- **Who sees results (2004).** Answer keys only for writers (the hotfix). Results: test writers, recruiters
  (`pipeline:manage`), hiring admins (`ats.headcount.manage`) and auditors read every candidate; anyone else who reads
  results (the Hiring manager) reads only candidates who applied to one of their own jobs (hiring manager of the job, or
  its creator) in the results list, summary, accuracy, report, compare, export, drive roster and AI insight (another
  job's candidate is 404); the company-wide /v2 dashboard is refused to them (403, question 2061). The Interview
  coordinator keeps "Jobs & requisitions", the jobs, the job board, candidate profile and résumé, feedback, fit and the
  pickers (candidate view is enough on those reads) but sees no test result anywhere (the board's results are empty;
  every test and results route is 403).
- **Acting, step-up, reasons (2006).** Every assessments change is refused while acting for someone else (reads stay
  open). The second factor again to end an attempt, overturn a proctoring verdict (unblock, excuse from proctoring),
  release results and finish marking. Ending an attempt needs a reason; it is kept on the candidate's timeline
  (`ended_by_staff` event) and in the audit log.

Tests: `test/assessments-as0.e2e-spec.ts` (cross-company reads and writes, each key, own-job results, the coordinator,
acting, step-up and reasons), `src/rbac/results-scope.spec.ts`; the suites that end attempts, unblock or finish marking
now prove the second factor first.

### Questions (from 2061)

2061. **The company-wide test dashboard for a Hiring manager.** It is refused to them now (it counts every candidate).
      *Suggested: AS-2's score report gets an own-jobs view for Hiring managers.*
2062. **Two more tables without a company column.** `candidate_refresh_tokens` and `notifications` (invitation email
      delivery) hold no answers or scores and are read by token at sign-in. *Suggested: add the column and RLS in AS-3,
      with invitations and delivery.*
2063. **Pausing an attempt.** Staff cannot pause today (the system blocks; staff unblock or end), so the reason rule
      covers ending. *Suggested: AS-5's live console adds pause, with a reason, as drawn.*
2064. **No step-up to undo an excuse or to hold results.** Both return to the stricter state. *Suggested: keep as is.*
2065. **Proctor- or marker-only people.** With only `asmt.proctor` or `asmt.evaluate` they can act on an attempt but
      cannot open the test page (it needs a test or results key). *Suggested: AS-5 and AS-6 open their own pages to
      them.*
2066. **"Own jobs" for a Hiring manager.** A candidate is theirs when the candidate applied to a job they are the hiring
      manager of, or opened; then all that candidate's test results show. *Suggested: keep; a per-job restriction comes
      with AS-3's job tests.*

## AS-4a as built, part 1 (branch `feat/yukthix-assessments-as4a`, 16 Nov 2026)

The designed runner's rules on exam-runtime, the designed submitted and result steps live, and the designed runner
ready with `live`. The in-test page `/exam` is not switched to the designed runner yet (see 2161).

- **Data:** migration `202617z0000311_asmt_runner`. `answers.question_version` (answer 2122: the version each answer saw)
  and `answers.client_saved_at`; per test `exams.calculator` (none, basic, scientific; default none), `breaks_allowed`
  (0 to 5, default 0) and `break_minutes` (1 to 30, default 5); per attempt `breaks_used` and `offline_credit_ms`; new
  table `attempt_surveys` (one per attempt, forced RLS, company filled from the attempt, the app may not change or delete
  a row).
- **Settings (registry, Settings 6.5 defaults):** `asmt.offline_minutes` (5) and `asmt.time_credit_cap` (10), added here
  because AS-2 had not yet. The runtime reads them through its own copy of the keys; the runtime e2e checks they match.
- **Answers kept on the device:** every save carries the device time and is kept in the browser until the server has it
  (it survives a reload while offline, and is sent when the connection returns, oldest first). The server never lets an
  older copy overwrite a newer one, and counts a device time in the future as now. A refusal from the server is not
  retried; a lost connection shows no error toast.
- **Time given back for a lost connection:** measured by the server before any request is handled (the gap since the
  attempt was last seen, beyond the 30-second check-in and a 45-second grace), up to `asmt.time_credit_cap` per attempt,
  kept on the attempt for reviewers. `POST /attempt/reconnected` reports it.
- **Breaks:** `POST /attempt/break/start|end`. The timer stops for at most the test's break length; a break left longer
  ends on its own (also in the settlement); answering is refused during a break; two presses start one break.
- **Survey:** `POST /attempt/survey` (rating 1 to 5, instructions clear, a comment), only after the test, once.
- **Held result (PRC-27):** a result held for review shows as `held` with no score; manual release still shows as
  waiting.
- **Screens:** `TestRunnerScreen` with `live` (sections, connection and device copies, calculator, display settings,
  breaks, paused, finish, submitted with the survey) and `ResultAppealScreen` with `live` (released, held, not ready);
  stories PRC-26 (3) and PRC-27 (2). `/submitted` and the new `/result` render them; the design-live guard now scans the
  candidate pages and both left its "not live" list.
- **Also fixed:** the exam-runtime e2e config could not load the API since `file-type` arrived; it now has the API's
  transform list.
- **Tests:** runtime unit (interceptor 4, answer 1, existing specs updated); runtime e2e `runner` (5); kit
  `runner-live` (6); web `answer-queue` (3), `useAttempt` (2 new), submitted and result pages (4).

### Questions (from 2161)

2161. **Switching `/exam` to the designed runner.** The rules and the designed runner are built; the in-test page is
      still the older one, so breaks, the calculator, display settings and the connection banner are not shown yet
      (answers are already kept on the device). The older page has things the design does not draw yet: the review
      mode for marked or unanswered questions, "answer any 3 of 5" section chips, the phone question list, option
      pictures and code snippets. *Suggested: next slice, AS-4a part 2: draw those four in PRC-26 first, then switch the
      page (about 4 days, including its 60 page tests).*
2162. **Scientific calculator.** The kit draws a basic calculator; a test set to scientific shows the basic one.
      *Suggested: add the scientific keys to the kit calculator in part 2.*
2163. **Who sets breaks and the calculator.** They are per test, with defaults (no breaks, no calculator), but no
      screen sets them yet. *Suggested: AS-2's test builder adds them to the test settings.*
2164. **Screen-reader mode "approved for you".** The design shows it as an approved accommodation; accommodations come
      with AS-4b. *Suggested: show it from AS-4b's approved help.*
2165. **Reporting the survey.** Answers are stored; nobody can see them yet. *Suggested: a per-test summary in AS-6's
      fairness reports, only for groups of 5 or more.*
2166. **The grace before time is given back.** 45 seconds beyond the 30-second check-in; a browser that slows a hidden
      tab can look offline. *Suggested: keep; reviewers see the credit on the attempt.*

## Appendix: the count script

Run from the repo root (`node check.js` after saving the block). It recounts section 3 and fails unless every story of
every `Screens/Proctoring/` file, and the two Settings 6.5 stories, has exactly one row, in file order, under the
heading that is its title after the prefix, with one of the five verdicts and one of the three buckets. Copied from
`projects-design-map.md`; the prefix, the file, the Settings 6.5 block and the bucket column differ.

```js
// Run from the repo root: node check.js. Recounts section 3 of docs/yukthix/assessments-design-map.md and checks that
// every story under Screens/Proctoring/ (and Settings 6.5) has exactly one row, in file order. Reads the story files.
const fs = require('fs');
const path = require('path');
const PREFIX = 'Screens/Proctoring/';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const exportsOf = (src) => [...src.matchAll(/^export const ([A-Z]\w*)\s*(?::\s*[\w<>.]+)?\s*=/gm)].map((m) => m[1]);
const want = {};
for (const f of walk('packages/yx-ui/src').filter((f) => f.endsWith('.stories.tsx'))) {
  const src = fs.readFileSync(f, 'utf8');
  const t = /title:\s*'([^']+)'/.exec(src)?.[1];
  // Capital first letter only: lower-case exports would be sample props.
  if (t?.startsWith(PREFIX)) want[t.slice(PREFIX.length)] = exportsOf(src);
}
want['Settings 6.5'] = exportsOf(fs.readFileSync('packages/yx-ui/src/screens/settings/settings-g6.stories.tsx', 'utf8')).filter((n) => /^P6_5(_|$)/.test(n));
const doc = fs.readFileSync('docs/yukthix/assessments-design-map.md', 'utf8');
const s3 = doc.split('## 3. Design groups, story by story')[1].split(/^## /m)[0];
const V = ['live', 'live (gap)', 'wire design', 'design only, feature not built', 'phone view, mobile app not built'];
const B = ['A', 'B', 'C'];
const errs = [], counts = {};
for (const sec of s3.split(/^### /m).slice(1)) {
  const name = sec.split('\n')[0].slice(0, 44), c = (counts[name] = { groups: 0, stories: 0, ...Object.fromEntries([...V, ...B].map((v) => [v, 0])) });
  for (const g of sec.split(/^#### /m).slice(1)) {
    const head = g.split('\n')[0].trim();
    const rows = g.split('\n').filter((l) => /^\| \w+ · /.test(l));
    const got = rows.map((l) => l.match(/^\| (\w+) · /)[1]);
    if (!want[head]) { errs.push('no story file: ' + head); continue; }
    if (got.join() !== want[head].join()) errs.push(`${head}: ${got.length} rows, ${want[head].length} stories`);
    for (const l of rows) {
      const [, , v, b] = l.split('|').map((x) => x.trim());
      if (V.includes(v)) c[v]++; else errs.push(`${head}: bad verdict ${v}`);
      if (B.includes(b)) c[b]++; else errs.push(`${head}: bad bucket ${b}`);
    }
    c.groups++; c.stories += rows.length; delete want[head];
  }
}
for (const h in want) errs.push('story file with no rows: ' + h);
const all = { groups: 0, stories: 0, ...Object.fromEntries([...V, ...B].map((v) => [v, 0])) };
for (const c of Object.values(counts)) for (const k in all) all[k] += c[k];
counts['All 1-7'] = all;
console.table(counts);
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log('ok');
```

**Founder answers (13 Nov 2026):** 2001 to 2021 all accepted as suggested ("ok for all"). Build starts with wave 1
(AS-0 first: security), after the answer-key hotfix (`fix/exam-answer-key-exposure`) merges.

**Founder answers (16 Nov 2026, "ok for all"), 2121 to 2130:** all accepted as suggested.
- 2121: when the bank goes in the menu, the older publish route refuses, changes to approved questions go through review, /v2/questions redirects.
- 2122: store the question version on each answer (AS-0 or AS-4a).
- 2123: AS-2's 6.5 page writes the second-approver setting as the per-collection table.
- 2124: keep all three packs on by default; the tab says they are being written.
- 2125: code-test editing next in the designed editor.
- 2126: image upload next (existing image route); other media later.
- 2127: per-test charts with AS-2's test builder.
- 2128: keep bulk Retire without review.
- 2129: a daily bell note to bank writers when items wait for review.
- 2130: keep text-only duplicate check at 90 %.
## AS-1 as built (branch `feat/yukthix-assessments-as1`, 16 Nov 2026)

Question bank: review, versions, duplicate check, alt text, translations and item analysis (answers 2009, 2010, 2017).
Not in the menu: the lead adds it after AS-0 merges. Pages: `/yx/hiring/assessments/questions`, `…/questions/[id]`
(`new` for a new one), `…/reviews`, `…/item-analysis`. Keys for now: `question_bank:manage` on every route
(TODO(AS-0): `asmt.bank.manage`).

- **Data:** migration `202617z0000231_question_bank_review`. `questions` gains `version`, `image_alt`, `option_alts`,
  `last_approved_by`, `last_approved_at`. New tables `question_revisions` (a proposed new question or change, its review,
  duplicate finding and field comments) and `question_translations` (per question, version and language), both with
  forced RLS and `tenant_isolation`; the app may not delete from them. The database also refuses a reviewer who is the
  author, a second approver who is the author or first reviewer, and an approval without its reviewers.
- **Review (2009):** a new question is a draft nobody can use; only its author changes and submits it. Another person
  approves or asks for changes (a note, comments per field; the author gets a bell note `asmt.question.changes_requested`).
  A collection listed in `asmt.bank.second_approver_collections` (none by default) needs a third person. AI drafts are
  reviewed like any other. Approving carries a row version: when two reviewers press at once, the second gets "reload it".
- **Versions (2010):** a change to an approved question waits as a revision; the question in use stays until approval.
  Text, type, options, the answer key, model answer or code tests make the next version (and restart item statistics);
  anything else is a minor change that keeps the number. Every approved revision stays as that version's record.
- **Duplicates and alt text:** submitting compares the text with every draft and approved question (letter trigrams;
  `asmt.bank.duplicate_percent`, default 90); a reviewer must mark "not a duplicate" before approving. Every image (question
  and options) needs alt text before submit and approval.
- **Translations (2010):** `asmt.languages` (Hindi, Tamil, Telugu; none by default, so English only). A translation is of
  the current version, all options in order, optionally marked AI-assisted, and approved by someone other than its writer.
- **Packs (2017):** only the switch, `asmt.packs` (Aptitude, English, Core IT; all on by default). The Library packs tab
  shows which are on and that YukthiX is writing them. No pack content.
- **Item analysis (PRC-05):** the older engine's statistics (from 20 answers) across tests, with the provisional band
  `asmt.item_stats.provisional_answers` (default 200) and each item's distractors.
- **Screens:** the designed `QuestionBankScreen`, `QuestionEditorScreen`, `QuestionReviewQueueScreen` and
  `ItemAnalysisScreen` with `live` (`bank-live.tsx`, export `@yukthix/ui/assessments`); new states drawn as stories in
  PRC-01 (3), PRC-02 (6), PRC-03 (3) and PRC-05 (2). The four left the design-live guard's "not live" list.
- **Security:** answer keys only for writers in their own session (`withoutAnswerKey` on the question and queue routes);
  every write refused while acting for someone else; every write audited (`question.created`, `change_drafted`,
  `submitted`, `change_withdrawn`, `duplicate_cleared`, `first_approval`, `approved`, `changes_requested`,
  `translation_drafted`, `translation_submitted`, `translation_approved`, `translation_changes_requested`).
- **Not built here:** see questions 2121 to 2130 (the older routes still publish without review, attempts do not record
  their version, image upload and media blocks, code-test editing, per-test reliability charts).
- **Tests:** API unit `bank-rules` (6); e2e `question-bank-review` (12); kit `bank-live` (14); web
  `yx-assessments-bank` (4). Manual test MT-ASMT-BANK1.

### Questions (from 2121)

2121. **The older question routes skip review.** `/questions` create, change and publish (the `/v2/questions` page, bulk
      upload and AI drafts) still make a question usable without another person. *Suggested: when the bank goes in the
      menu, the older publish refuses and changes to an approved question go through review; `/v2/questions` redirects.*
2122. **Which version an attempt saw.** Attempts and answers do not record the question version, and the engine changes
      the question row in place on approval. *Suggested: AS-0 or AS-4a stores the version on each answer (AS-0 already
      touches the answers table); reports read that version's record from the review history.*
2123. **The second-approver setting's shape.** Built as a comma list `asmt.bank.second_approver_collections`; the 6.5
      design draws "Review workflow per collection" (`asmt.review_workflow`). *Suggested: AS-2's 6.5 page writes this key
      as that list.*
2124. **Starter packs on by default.** `asmt.packs` has all three on though no pack content exists yet. *Suggested: keep;
      the tab says they are being written.*
2125. **Code, file and spoken questions in the editor.** It writes single choice, multiple choice, true or false and
      descriptive; the others keep their tests and settings. *Suggested: add code-test editing to the designed editor
      next.*
2126. **Media blocks.** The design draws LaTeX, code, audio, video and attachment blocks and an expected time; the engine
      holds one image per question and option (alt text built). *Suggested: image upload in the editor next, using the
      existing image route; the other blocks later.*
2127. **Per-test item analysis.** The design's reliability, score distribution, section correlation and item curves are
      per test; the engine computes per question across tests. *Suggested: with AS-2's test builder.*
2128. **Retiring questions.** Bulk Retire uses the older archive route with no review. *Suggested: keep; retiring only
      stops new tests using it.*
2129. **Telling reviewers.** Only the author is told (changes asked for). *Suggested: a daily bell note to bank writers
      when changes wait for them.*
2130. **Duplicate check scope.** Text only, within the company, drafts and approved questions. *Suggested: keep; add
      options to the comparison if reviewers see misses.*

**Founder answers (16 Nov 2026, "ok for all"), 2141 to 2145:** all as suggested.
- 2141: the older POST /questions creates a draft in the review queue too; move the suites over in one change.
- 2142: fixed sections take only approved questions; publishing a test refuses a draft.
- 2143: show question images in the candidate preview through a short-lived signed link.
- 2144: keep, the keys decide bank access when assessments.enabled is off.
- 2145: keep, the daily note follows the person's notification settings.

## AS-4b as built (branch `feat/yukthix-assessments-as4b`, 16 Nov 2026)

Before the test: answers 2011 and 2164. Built on AS-4a (its branch is merged into this one: the runner settings, the
offline credit and `asmt.time_credit_cap`). Staff pages not in the menu yet (as AS-1): `/yx/hiring/assessments/accommodations`
and `/connectivity`. Candidate pages `/accommodation` and `/readiness`, linked from `/welcome`.

- **Data:** migration `202617z0000321_asmt_before_test`. `accommodation_requests` (kinds, extra time, the candidate's
  words, the evidence file, the item-by-item decision and message; one open request per invitation; a decision always
  says who and when) and `connectivity_credits` (time lost above the cap, one open row per attempt; a decision needs a
  reason of 10+ characters). Both forced RLS, the company filled from the invitation or attempt by trigger, the app may
  not delete from them.
- **PRC-23 / PRC-11 (2011):** the candidate asks before the test (time 25, 50 or 100 %, breaks, screen-reader mode, font or
  contrast, a separate session, proctoring changes), with an optional PDF, JPG or PNG up to 10 MB checked by its first
  bytes (that one route takes a larger body). Test writers decide item by item; approved extra time becomes the
  invitation's (refused once the test has started); two people at once, the second is told. Extra time, screen-reader
  mode, larger font and the manual identity check apply automatically; breaks, a separate session and proctoring
  changes are noted for the test owner to arrange (2202). Evaluators and proctors never see the request or evidence.
- **PRC-24 manual path:** a candidate whose photo is required, who says no or whose photo fails, may ask for a manual
  identity check; once approved, `/welcome` lets them start without the photo.
- **PRC-10 (2011):** the AS-4a interceptor now counts a gap once (also guarded on when the attempt was last seen) and
  records time beyond the cap; a test writer or proctor approves it for a running test (the timer gives it back) or
  declines it, with a reason. An ended test cannot get time back.
- **PRC-22:** the candidate's computer checked in the browser for what the test needs (camera, displays, screen sharing,
  Safe Exam Browser, network delay, device), with fix steps; nothing saved.
- **2164:** "Approved for you" on `/welcome` and the request page; the designed runner shows "Screen-reader mode, approved
  for you" only when approved.
- **Screens:** the designed `AccommodationQueueScreen`, `ConnectivityPanelScreen`, `AccommodationRequestScreen` and
  `ReadinessCheckScreen` with `live`; stories PRC-10 (3), PRC-11 (2), PRC-22 (2), PRC-23 (3), PRC-26 (1). All four left
  the design-live guard's list. Measured at 1278 x 635: no blocks touch; every live screen scrolls less than its design.
- **Tests:** shared accommodation rules (5); runtime interceptor (6); kit `before-test-live` (11); web `readiness` (5),
  the two staff pages (2), the request page (2), `/welcome` (2 new); e2e `assessments-as4b` (13).

### Questions (from 2201)

2201. **The designed consent and selfie on `/welcome`.** The manual path is on the older welcome page; the designed
      consent ("what we record", with the company's retention from AS-2) and selfie steps are not switched in yet.
      *Suggested: switch `/welcome` to the designed steps with AS-4a part 2 (2161), the same way.*
2202. **Help that is noted, not applied.** Extra or longer breaks, a separate session and proctoring changes are recorded
      for the test owner but change nothing by themselves. *Suggested: per-invitation breaks and a "no gaze flags"
      profile next; a separate session waits for slot booking (AS-3).*
2203. **"Ask for more information".** The design has it; not built (the candidate would need to answer). *Suggested:
      the decision message covers it for now; add it with candidate notifications.*
2204. **Telling the candidate.** A decision is shown on the request page and `/welcome`, but no email is sent.
      *Suggested: an email on each decision, with what was approved.*
2205. **Face re-check before resuming.** The design asks for one after time above the cap is approved. *Suggested: with
      the live console (AS-5), which can pause.*
2206. **Who decides accommodations.** Test writers today (the test owner, answer 2011). *Suggested: keep; an HR / L&D
      reviewer comes with employee test-takers (2016).*
2207. **Evidence retention.** Evidence is kept with the invitation. *Suggested: delete it with the recordings, after the
      company's retention once the request is decided (AS-2's setting).*

## Question bank follow-ups as built (branch `feat/yukthix-bank-followups`, 16 Nov 2026; answers 2121, 2125, 2126, 2129, 2001)

- **2121, no way round review:** `POST /questions/:id/publish` refuses (409, "another person approves it in the question
  bank"), audited `question.publish_refused`. `PATCH /questions/:id` refuses an approved question and one in review; only
  the bank's approval changes an approved question. Bulk upload and AI drafts land as drafts in the review queue (shared
  `bank/queue.ts`: alt text, duplicate check, second approver; audited `question.submitted` with the source), the person
  who uploaded or asked is the author. `/v2/questions`, `/questions`, their new and edit pages and the bulk-upload page
  redirect to the designed bank, which now has Import (CSV or Excel, the refused rows listed) and Draft with AI.
- **2125, code tests:** the designed editor writes code questions: one language or any, starter code, typing own input,
  and test cases (input, expected output, weight, hidden). At least one test, every test with its output, one visible,
  and a language when fixed. A changed test after approval is a big change (a new version).
- **2126, images:** the question and each option take an image through the existing image route (PNG, JPEG or SVG, 2 MB);
  alt text is then required before submit and approval (as built in AS-1).
- **2129, the daily note:** sweep `question-review-nudges` (09:30 IST) tells each bank writer once a day how many
  questions and translations wait for them (never their own; not a change they gave the first approval to). Table
  `question_review_nudges` (forced RLS) marks who was told on which India day before the note goes, so re-runs and two
  servers send nothing more; rows kept 30 days. Company setting `asmt.bank.review_reminders` (on by default).
- **2001, the menu:** Hire › Assessments (Question bank, Question review, Item analysis) for holders of
  `asmt.bank.manage` or its older alias, when the company setting `assessments.enabled` is on (new, on by default).
- **Keys:** the bank routes take `asmt.bank.manage` or `question_bank:manage` (the alias); the TODO is gone.
- **Migration:** `202617z0000251_bank_followups`.
- **Kit first:** PRC-01 Import a file, Draft with AI; PRC-02 Code question with test cases, Question image added.
- **Tests:** API unit (publish and update refusals, note words); e2e `question-bank-followups` (new) and the changed
  `question-bank`, `ai-question-generation`; kit `bank-live` (+5); web `yx-assessments-bank` (+3), nav (+1), redirects
  (+7). Manual test MT-ASMT-BANK2.

### Questions (from 2141)

2141. **`POST /questions` still makes an approved question.** The older create route (used by integrations and about 20
      test suites) still saves a question as active. *Suggested: make it a draft in the review queue too, with the test
      suites moved to the bank's review in one change.*
2142. **A draft in a fixed test section.** A fixed section takes any question of the company, a draft included; pools
      take only approved ones. *Suggested: a fixed section takes only approved questions; publishing a test refuses a
      draft in it.*
2143. **Images in the preview.** The editor names the image file; the candidate preview does not draw it yet (stored
      addresses need a signed link). *Suggested: show it through a short-lived signed link, as candidates get it.*
2144. **Assessments switched off.** `assessments.enabled` off hides the menu and the daily note; the bank's API still
      answers its writers. *Suggested: keep; the setting is about the menu, and the keys decide access.*
2145. **The daily note by email.** It goes as a bell note and follows each person's notification choices for email.
      *Suggested: keep.*
## AS-2 as built (branch `feat/yukthix-assessments-as2`, 16 Nov 2026)

Tests and settings: answers 2007, 2008, 2123, PRC-04, PRC-06 and Settings 6.5. Not in the menu (as AS-1): pages
`/yx/hiring/assessments/tests`, `…/tests/[id]`, `…/reports/[examId]/[candidateId]`; the settings page
`/yx/settings/talent/assessments` is in Settings › Organisation for HR's settings key and the assessments settings key.

- **Settings 6.5 (company defaults):** new keys `asmt.proctor_mode` (Open, AI-only, Record & review; default AI-only),
  `asmt.retention` (30, 60, 90, 180, 365 days; default 30), `asmt.high_stakes` (50 to 2000 expected candidates; default
  500), shown with AS-1's five question-bank keys. 2123: the collections that need a second approver are edited as a
  table and saved as the comma list. `assessments.settings.manage` reads the company settings and changes `asmt.*` only.
- **2007 proctoring modes:** a test's mode is read from its switches (`custom` when set switch by switch on the older
  screen); `PUT /asmt/tests/:id/proctoring-mode` sets them (locked tests refused, audited `exam.proctoring_mode_set`).
  A new test that names no switch starts in the company mode. Live proctoring waits for certification.
- **2008 retention and legal hold:** both evidence sweeps (proctoring images, face data) use each company's days (it was
  a fixed 90) and skip any attempt whose result is held (the hold is the legal hold until AS-5's incidents and appeals).
  The candidate's photo consent states the company's days.
- **PRC-04 checklist and approver:** publish runs every check and refuses on the first (same messages as before);
  `GET /asmt/tests/:id` lists them all. A test for more than `asmt.high_stakes` expected candidates needs another
  person's approval (`…/approval/request`, `…/approval/approve`): never the asker nor the author (also a database
  check), and only of the test as it is (a fingerprint of what candidates would get; any change asks again). Migration
  `202617z0000311_assessments_test_approval` (exams: expected candidates and the approval; no data written).
- **Screens:** the designed `TestBuilderScreen` and `ScoreReportScreen` with `live` (`tests-live.tsx`, export
  `@yukthix/ui/assessments`); new states drawn as stories in PRC-04 (4) and PRC-06 (2). Both left the design-live
  guard's "not live" list. The builder's Sections step opens the older section editor for questions and pools.
- **Tests:** API unit `asmt-rules` (10), retention specs (per company and the hold), exams and runtime specs; e2e
  `assessments-as2` (13); kit `tests-live` (10); web `yx-assessments-tests` (6). Manual tests MT-ASMT-TESTS1 and
  MT-ASMT-SET65.

### Questions (from 2151)

2151. **Build from a job description.** Not built: it needs an AI step that maps a job description to the company's
      skills and proposes pool sections. *Suggested: next, behind the AI-drafted questions setting, the test always a
      draft.*
2152. **Per-test charts (2127).** Reliability, score distribution and section correlation per test are not built yet.
      *Suggested: an item-analysis tab on the test builder next, computed nightly per test.*
2153. **Sections in the builder.** Sections, questions and pools are still edited on the older `/v2/exams/:id/edit`.
      *Suggested: the designed Sections and Blueprint steps edit them next (the API exists).*
2154. **Section cut-offs (PRC-06 "cut-off not met").** No cut-off per section in the engine. *Suggested: add one with
      scoring in AS-6 (it changes pass and fail).*
2155. **The other 6.5 defaults.** 22 drawn defaults (timer, navigation, attempts, exposure cap, delivery, reminders,
      release elements, appeal window, incident time and more) have no engine behind them yet. *Suggested: each comes with
      the slice that builds it (AS-3, AS-4, AS-5).*
2156. **Retention change on deploy.** The default drops from 90 to 30 days, so evidence 30 to 90 days old is deleted on the
      first nightly run after deploy (unless held). *Suggested: tell customers before deploy; a company that wants 90
      sets it first.*
2157. **AI-only sends camera stills to the AI.** The company default (AI-only) turns on AI review of camera stills for
      every new test (before, each test opted in). *Suggested: keep, as 2007 says; the consent text already names it.*
2158. **Telling the approver.** Asking for approval does not notify anyone yet. *Suggested: a bell note to the people
      with the tests key, like the review queue (2129).*
2159. **The Tests pages in the menu.** *Suggested: the lead adds Tests next to Question bank when the bank goes in.*

## AS-3 as built, part 1 (branch `feat/yukthix-assessments-as3`, 16 Nov 2026)

Hiring delivery: answers 2001, 2013, 2159; PRC-07, PRC-21, PRC-32. PRC-29 (the campus kit) is part 2.

- **2159 menu:** Hire › Assessments now has Tests (test writers: `asmt.test.manage` or `exam:manage`) next to Question
  bank, and Invitations & drives (inviters: `ats.candidate.manage` or `candidate:manage`), when assessments are on.
- **PRC-07 invitations and drives:** `GET /asmt/invitations` (the company's newest 500, filter by test, name or state),
  `GET /asmt/drives` (walk-in drives with tests, sessions, invited and attempted), `POST /asmt/invitations/:id/reinvite`
  (a missed test only, once, a reason of 10+ characters; a new link and window by the existing resend; audited
  `invitation.reinvited`). Sending, reminders and revoking use the existing invitation routes.
- **PRC-32 result reuse (2013):** company setting `asmt.result_reuse_months` (0, 3, 6, 12; default 6; 0 = off). An open
  invitation is offered the candidate's latest submitted result on the same test within the months, with a result that
  is not held. The candidate must agree; the invitation then becomes `reused` and points at the earlier attempt
  (linked, not copied; audited `invitation.result_reused`); a reused invitation cannot start until the candidate
  withdraws. The welcome page sends the candidate to the choice first ("Take the test again" skips it).
- **Invite rule change:** inviting skipped anyone with an open invitation to the same test, even one already taken. Now
  only an open invitation not yet taken skips, so a second job using the same test can invite again (and offer reuse).
- **PRC-21 my tests:** `GET /attempt/my-tests` lists this candidate's invitations at this company; `POST
  /candidate-auth/switch` opens another one (same candidate and company only, else 404; a closed one is refused).
- **Candidate header:** the live candidate pages (my tests, reuse, result) now name the real company and candidate. The
  AS-4a result page showed the sample company and name; fixed here.
- **Migration** `202617z0000331_asmt_hiring_delivery`: invitations gain reused attempt, reused at, re-invited at and the
  reason, with checks (no data written).
- **Screens:** the designed `InvitationsScreen`, `CandidatePortalHomeScreen` and `ResultReuseScreen` with `live`
  (`delivery-live.tsx`); new states drawn as stories in PRC-07 (4), PRC-21 (5) and PRC-32 (3). All three left the
  design-live guard's "not live" list.

### Questions (from 2211)

2211. **Bulk reminders and revokes go one by one.** The page calls the existing per-invitation routes in turn. *Suggested:
      fine up to a few hundred; a bulk route with the drives work in part 2.*
2212. **Reuse across tests.** Only the same test is reused (2013 says "same test"). A copy of a test is a different test.
      *Suggested: keep; a company that wants reuse keeps one test per role.*
2213. **Hiring stage after reuse.** A reused invitation shows "Reused" to recruiters, but the job's board does not move the
      application on its own. *Suggested: treat a reused result like a submitted one on the board, next.*
2214. **New drive button.** The drawn "New drive" is left off the live page; drives are still created on the older
      walk-in screens. *Suggested: part 2 (campus kit) adds it.*
2215. **The invitations list stops at 500.** *Suggested: add paging when a company passes it.*

**Founder answers (16 Nov 2026, "ok for all"), 2151-2159, 2161-2166, 2191-2193, 2201-2207:** all as suggested.
- 2151 build a test from a job description next (behind the AI-drafts setting, always a draft); 2152 per-test charts as an analysis tab, nightly; 2153 the designed Sections/Blueprint steps edit sections; 2154 section cut-offs with AS-6; 2155 the other 6.5 defaults come with their features; 2156 tell customers before the 90 to 30 day retention change goes live; 2157 keep AI-only default; 2158 a bell note to test managers when approval is asked; 2159 Tests in the menu next to Question bank.
- 2161 AS-4a part 2: draw review mode, section chips, phone question list, option pictures and snippets in PRC-26, then switch /exam; 2162 scientific calculator keys in part 2; 2163 AS-2's builder sets breaks and calculator; 2164 approved screen-reader mode from AS-4b; 2165 survey summary in AS-6 reports, groups of 5+; 2166 keep the 75 s grace.
- 2191 bulk upload makes drafts for review; 2192 the older PATCH goes through a revision when /v2/questions is retired; 2193 keep, a restored AI draft goes through review.
- 2201 /welcome switches to the designed consent and selfie with AS-4a part 2; 2202 per-invitation breaks and a "no gaze flags" profile next, separate session with slot booking; 2203 the decision message covers "more information" for now; 2204 an email on each decision; 2205 face re-check with AS-5; 2206 keep test writers deciding; 2207 delete evidence after the company's retention once decided.

**Founder answers (16 Nov 2026, "ok for all"), 2211 to 2215:** all as suggested. 2211 a bulk route in AS-3 part 2; 2212 keep, only the same test is reused; 2213 a reused result moves the application on the board like a submitted one (next); 2214 "New drive" on the live page in part 2; 2215 paging past 500 when a company needs it.

## AS-3 as built, part 2 (branch `feat/yukthix-assessments-as3b`, 16 Nov 2026)

The campus kit (answer 2014; PRC-29) on the existing walk-in drives, plus 2211, 2213 and 2214. No admit cards.

- **Drives and the campus form:** Invitations & drives has "New drive" (a walk-in group; test writers only) and opens a
  drive's campus kit at `/yx/hiring/assessments/drives/[id]`. Saving the registration form makes the drive a campus drive
  (`walk_in_groups.campus_settings`): mobile, branch, graduation year and CGPA are each not asked, optional or required;
  eligibility by branches, year and minimum CGPA; a registration cap; whether ineligible students are told why.
- **Registration:** the public walk-in page of a campus drive (`/walk-in/:org?group=:drive`, `&college=CODE` picks the
  college) asks those fields and the college from the company's list. An eligible student gets the test link as before;
  an ineligible one is registered without a link and told why (if the drive says so). The cap counts registrations that
  are not merged. A second registration with the same email keeps the first unchanged. The same roll number at the same
  college with another email is flagged as a possible duplicate.
- **Merge:** the recruiter merges a duplicate into the one kept (the duplicate stops counting, its untaken invitation is
  revoked, audited `registrant.merged`) or clears the flag. A registration that took the test cannot be merged away.
  Candidate records are not merged here (question 2242).
- **Institutions, report, coordinator:** company-wide colleges (`asmt_institutions`); the college-wise report; "Send
  coordinator link" emails a read-only link for one drive (only its hash is kept; 60 days; a new one replaces the old).
  The coordinator sees registration and attendance for their own college, and results (counts, or each student's pass or
  not) only after the drive closes, at the level set on the college.
- **2211:** `POST /asmt/invitations/bulk` (remind or revoke, up to 500); each goes through the existing checks and each
  refusal is named. **2213:** the hiring board shows a reused invitation's earlier result like a submitted one.
- **Also fixed:** the designed candidate pages (my tests, reuse, result) now have the kit's toast provider (the candidate
  layout had only the older one, so a done message would have failed).
- **Migration** `202617z0000341_asmt_campus_kit`: three tables with forced RLS and `tenant_isolation`, and the drive's
  campus settings column (no data written). The design-live guard now also reads `apps/web/app/campus`.

### Questions (from 2241)

2241. **Importing institutions.** The drawn "Import institutions" is not built; colleges are added one by one.
      *Suggested: a CSV import (name, code, city, coordinator) next.*
2242. **Merging candidate records.** Merging two registrations does not merge the two candidate records (different
      emails). *Suggested: link to Hire's candidate merge from the drawer, next.*
2243. **Coordinator sign-in.** Coordinators use an emailed link (60 days), not an account. *Suggested: keep; an account
      only if colleges ask for it.*
2244. **OTP on email and mobile.** The drawn form verifies email and mobile by OTP; the walk-in page does not. *Suggested:
      add it with the candidate portal's OTP when it is built.*
2245. **Eligibility after a change.** Changing the rules does not re-check students who already registered. *Suggested:
      keep; a "re-check everyone" button if drives need it.*
2246. **Large drives.** The kit shows the newest 2000 registrants. *Suggested: paging when a drive passes it.*


## Question bank round 2 as built (answers 2141 to 2143; branch `feat/yukthix-bank-fu2`)

- **2141:** the older `POST /questions` (the `/v2/questions` page and anything else on that route) makes a draft, as
  the bank's New question does; nobody can use it until another person approves it in the bank. The older Publish
  refuses every time (answer 2121, merged from test main: 409, audited), so it neither approves a draft nor restores a
  retired question. Questions in
  use before the review flow count as approved (migration `202617z0000312_question_legacy_approved` stamps them; AI
  drafts that were discarded stay unapproved). The e2e suites that build tests from questions now approve the draft they
  create, as a reviewer would (`test/fixtures/approved-question.ts`); the review itself stays covered by
  `question-bank-review`.
- **2142:** a fixed section takes only approved questions ("not approved … Approve it in the question bank first"),
  and publishing a test refuses one whose fixed section holds a draft. Pool sections already draw only approved ones.
  After the merge with AS-2 this is one more line in the test builder's publish checks ("<section>: every question
  approved").
- **2143:** the editor's candidate preview shows the question and option images through short-lived signed links
  (`images` on the bank's question view, keyed by the stored value, so saving never writes a link back), with their alt
  text; an image not saved yet says so. Story PRC-02 "Candidate preview with an image".
- **Tests:** API unit (section and test rules); e2e `question-bank` (draft, refused publish, no restore, the 2142
  rules); kit `bank-live` (2143).

### Questions (from 2191)

2191. **Bulk upload still makes usable questions.** The spreadsheet upload creates questions in use at once.
      *Suggested: make them drafts in the review queue too, like 2141.*
2192. **Changing an approved question on the older route.** `PATCH /questions/:id` still changes an approved question
      in place, without review. *Suggested: send it through a revision, as the bank editor does, when `/v2/questions`
      is retired.*
2193. **AI drafts restored from Archived.** A discarded AI draft can no longer be restored straight into use; it goes
      through review. *Suggested: keep.*
2224. **Bringing back a retired question.** With 2121 the older Publish no longer restores one, and the bank has no
      Restore. *Suggested: add "Restore" in the bank for a question that was approved before; it comes back approved,
      audited.*

## AS-4a as built, part 2 (branch `feat/yukthix-assessments-as4a2`, 16 Nov 2026; answers 2161, 2162, 2201)

- **2161, drawn first in PRC-26:** going through only the unanswered or the marked questions (from Finish, with a
  banner to step through them and "Show all questions"); a section that asks for any N of its questions (its chip, the
  line above each question, and Finish counting it against N, best N count); the phone question list (under 768 px
  the numbers open from the header); the question picture, a read-only code snippet and option pictures. Stories
  PRC-26 (6 new). The kit parts are shared: `ExamShell` (review from Finish, a note in Finish, the phone list),
  `QuestionCard` (picture and snippet, a line above), `QuestionMedia` and `OptionLabel`.
- **2161, `/exam` switched:** the in-test page renders the designed runner (`TestRunnerScreen` with `live`): sections,
  review, answer-any-N, phone list, pictures and snippets, calculator, display settings (screen-reader mode only when
  approved, 2164), breaks (a break shows the break, not a proctoring pause; it ends on its own when its time is up), the
  connection banner with answers kept on the device, Finish, and a failed submit that says so with Try again. The page
  keeps what only it can do: proctoring and screen sharing (their older overlays, 2231), the Monaco code editor,
  language choice, input and Run, file answers (now through the kit upload) and spoken answers. The older
  `QuestionNavigator` and `TimerBar` are gone.
- **Alt text:** the runtime now sends the writer's alt text (2126) for the question picture and each option picture,
  matched by the options' written order although they are shown shuffled; none falls back to a plain description.
- **2162:** the kit calculator has scientific keys (sin, cos, tan, π, √, x², xʸ, ±, ln, log, 1/x, e) with a
  degrees / radians switch; a test set to scientific gets them. Results round to 8 places; what has no answer
  (√ of a negative, log of 0, tan 90°, 1/0, too large) shows Error.
- **2201, `/welcome`:** practice, then the designed consent (PRC-24, `ConsentScreen` with `live`): what this test
  records by its proctoring settings, the company retention, recording consent, face checks (required only when the
  photo is required and no manual check was approved) and the "other apps closed" statement; saying no explains the
  options, and under a required photo offers AS-4b's manual identity check. Then the designed selfie (PRC-25,
  `IdentityCheckScreen` with `live`) on the real camera with the same blink check and tries; a required photo that
  cannot be taken offers the manual check. Then the start card (camera, Safe Exam Browser, displays, Start).
- **Found and fixed:** the live candidate pages showed the sample company name ("Kaveri Foods Pvt Ltd") with sample
  portal tabs and placeholder legal links, also on AS-4b's `/readiness` and `/accommodation`. With a real invitation
  the frame now shows the inviting company and no tabs or links that go nowhere.
- **Seen at 1278 x 635 (Storybook, the same kit screens):** no blocks touch; the live consent (835 px) and selfie
  (fits) scroll less than their designs; the runner scrolls as its design does (a question needs the height).
- **Tests:** kit `runner-live` (+8), `proctoring` (+2, the calculator), `welcome-live` (9); runtime unit (attempt
  service shapes); runtime e2e `runner` (+1, alt text); web `/exam` (70 moved, 12 new: 82), `/welcome` (40),
  FaceEnrolmentStep (9). Guards: design-live (ConsentScreen and IdentityCheckScreen left the list), kit, clickable,
  design, ui-rules.

### Questions (from 2231)

2231. **Proctoring pauses on `/exam`.** A pause or block for a broken rule, the face-check warning and "share your
      screen" still use the older overlays (with the strike count and Continue). *Suggested: move them into the
      designed runner's paused view with AS-5's live console.*
2232. **The start card on `/welcome`.** After consent and the selfie, the card with the test details, instructions,
      help links, camera, Safe Exam Browser and Start is still the older design. *Suggested: draw a "Ready to start"
      step in PRC-22 and switch it next.*
2233. **Sections in the question list.** The older list grouped numbers under section headings with per-section
      counts; the kit list is one grid, with sections as chips above the question. *Suggested: keep; add section
      headings to the kit list if candidates ask.*
2234. **Code answers.** The designed runner keeps the Monaco editor (syntax colours, self-hosted) and the older run
      output panel. *Suggested: keep Monaco; draw the run output in the kit (the coding story's test results) next.*
2235. **Calculator angles.** Degrees by default, with a Deg / Rad switch. *Suggested: keep.*
2236. **Saying no to face checks when the photo is optional.** The candidate can still take the test; it is recorded
      as not checked, with no consent (as before). *Suggested: keep.*
2237. **Privacy and legal links for candidates.** The candidate pages have no privacy notice, terms or grievance links
      (the design's footer links were placeholders, now hidden on live pages). *Suggested: link the company's privacy
      notice and YukthiX's terms from the candidate frame with AS-6.*
**Founder answers (16 Nov 2026, "ok for all"), 2231-2237 and 2241-2246:** all as suggested.
- 2231 proctoring pauses, blocks and face warnings move into the designed runner with AS-5; 2232 draw a "Ready to start" step in PRC-22 and switch it next; 2233 keep the single grid with section chips; 2234 keep Monaco, draw the run output in the kit; 2235 keep degrees by default; 2236 keep, optional photo can be declined; 2237 the company's privacy notice and YukthiX terms on candidate pages with AS-6.
- 2241 CSV import of institutions next; 2242 link to Hire's candidate merge from the registration drawer; 2243 keep the coordinator link; 2244 OTP with the candidate portal's OTP; 2245 keep, a re-check button if drives need it; 2246 paging past 2000 registrants when needed.

## AS-5 as built, part 1 (branch `feat/yukthix-assessments-as5`, 16 Nov 2026; answers 2006, 2008, 2012)

Integrity review, appeals and the legal hold. Part 2 is the live console (PRC-13: pause and end with reasons), the
proctoring pauses inside the designed runner (2231) and the face re-check after approved time (2205); part 3 the
integrity reports (PRC-20) and the privacy centre (PRC-28).

- **Data:** migrations `202617z0000331_asmt_integrity_review` and `202617z0000332_asmt_second_reviewer`.
  `integrity_incidents` (one per attempt: level, reviewer, verdict cleared / warning / section / attempt with a reason
  of 10+ characters, who and when, the named second reviewer and the confirmation, the appeal window) and
  `integrity_appeals` (one per incident, in the candidate's words, decided with a reason). Forced RLS, the company
  filled from the attempt, the app may not delete them. Database checks: a verdict has a reason and a person;
  invalidating an attempt is confirmed by the named second reviewer, never the first; an appeal is decided by
  someone who did not give the verdict (trigger).
- **Opening:** the integrity analysis opens an incident in the same transaction when an attempt is flagged for review
  or high concern (also when a later similarity match lifts a counterpart); an open one follows the latest level; a
  decided one is never reopened. A reviewer may also open one on any attempt (`POST /asmt/integrity/attempts/:id/open`).
- **PRC-16 / PRC-17:** `/yx/hiring/assessments/integrity` and `/integrity/[id]`: high concern first; take a review;
  cleared, warning or a section (of that attempt) is final at once; "attempt invalidated" asks for the second factor
  and names a second reviewer, who alone confirms (second factor) or sends it back, with a reason. Any verdict but
  cleared opens the appeal window, `asmt.appeal_days` (1 to 30, default 7, Settings › Results & retention).
- **PRC-27 / PRC-18:** the candidate's `/result` shows the decision, the reason and the window; an invalidated test
  shows no score and no certificate. One appeal in the window (`POST /attempt/appeal`); the result is held while it
  is open (2012). `/yx/hiring/assessments/appeals`: someone who did not give the verdict upholds or overturns with a
  reason; overturning asks for the second factor (2006); the candidate sees the outcome and the reason.
- **Legal hold (2008):** evidence is kept while the incident is undecided, while a verdict may still be appealed, and
  while an appeal is open. AS-2's stand-in (a result held by hand) is no longer a legal hold: a bulk release lifted it.
- **Who:** the people who proctor, evaluate or own tests (`asmt.proctor`, `asmt.evaluate`, `exam:manage`) and System
  Admins; Hire › Assessments shows Integrity review and Appeals to them. No change while acting for someone else.
- **Tests:** e2e `assessments-as5` (10), `assessments-as2` (retention now follows the legal hold); runtime unit
  (mocks); kit `integrity-live` (10); web integrity pages (5), result page (+2), nav.

### Questions (from 2261)

2261. **Who reviews integrity.** Today anyone who proctors, evaluates or owns tests, and System Admins. *Suggested:
      keep; add a separate "integrity reviewer" key if a company wants it narrower.*
2262. **Evidence in the review.** The incident shows the flags, the AI note and the event times; snapshots and screen
      captures are on the candidate report, and there is no video. *Suggested: show the snapshots and captures on the
      incident (and a summary of times and key frames to the candidate), with views audited, in part 3.*
2263. **Escalation to legal.** The design has a court escalation with a sealed evidence export. *Suggested: later,
      with the evidence export; the legal hold already keeps everything an open matter needs.*
2264. **Files with an appeal.** The design lets a candidate attach files. *Suggested: one PDF or image up to 10 MB,
      checked like the accommodation evidence, in part 2.*
2265. **What a section verdict does to the score.** "Section invalidated" is recorded and shown, but the score is not
      recomputed without that section. *Suggested: recompute the result without the section on a final verdict, and
      restore it if the appeal overturns it.*
2266. **Telling the candidate.** The decision and the appeal outcome show on `/result`; no email is sent.
      *Suggested: an email on a verdict other than cleared and on the appeal decision.*

**Founder answers (16 Nov 2026, "ok for all"), 2261-2266:** 2261 keep (proctors, evaluators, test owners, System Admins review integrity); 2262 snapshots and screen captures on the incident (views audited) and a summary to the candidate, in AS-5 part 3; 2263 court escalation later; 2264 one PDF or image up to 10 MB with an appeal, checked like accommodation evidence; 2265 recalculate the score on a final "section not counted" verdict and restore it if an appeal overturns it; 2266 email the candidate for any verdict except cleared and for the appeal decision.

## AS-5 as built, part 2 (branch `feat/yukthix-assessments-as5`, 17 Nov 2026; answers 2006, 2205, 2231, 2264, 2265, 2266)

- **PRC-13 live console:** `/yx/hiring/assessments/tests/[id]/live` from the monitoring socket: the test's attempts by
  concern (a level from their flags so far), a risk filter, each attempt's flags, a message to the candidate, and
  pause, resume and end. Each needs a reason of 10+ characters that the attempt's record keeps (a proctoring event and
  the audit log); a pause may carry a message the candidate sees; ending asks for the second factor and also works on a
  paused or blocked attempt. Only a proctor lifts their pause.
- **2231:** every pause shows in the designed runner's paused view, in place of the questions: a rule broken (with the
  strike count and Continue), a face mismatch, a proctor's pause, the face re-check, screen sharing (Share my screen)
  and a block; the face warning is a notice above the question. The older overlays are gone.
- **2205:** approving time above the cap on a running face-checked test with an enrolment photo pauses it for a face
  check. The candidate checks one camera frame against the enrolment photo (`POST /attempt/face-recheck`): a match
  resumes; a clear mismatch stays paused and is recorded (`face_recheck_failed`); a check that cannot run resumes. A
  proctor may resume it too. The candidate cannot wave it away.
- **2264:** an appeal may carry one PDF, JPG or PNG up to 10 MB, checked by its first bytes (the accommodation check,
  now shared); reviewers open it through an audited short-lived link (migration `202617z0000333_asmt_appeal_file`).
- **2265:** a final "section not counted" verdict scores that section's answers as zero (it still counts toward the
  maximum); overturning it on appeal restores them. Applied wherever a result is computed and by a rescore after the
  decision (audited `result.rescored_for_integrity`).
- **2266:** the candidate is emailed a verdict other than cleared (with the reason and the appeal window) and the appeal
  outcome; their email opt-out holds; a failure is logged and never undoes the decision.
- **Tests:** e2e `assessments-as5` (17); runtime unit (795); kit live console (4), integrity (26 with the runner);
  web `/exam` (85), candidate pages and integrity pages (188), live console page (2).

### Questions (from 2267)

2267. **Opening the live console.** The page is reached by its address (`/tests/[id]/live`); the test page has no link
      yet. *Suggested: a "Live console" button on a published test for proctors, with AS-6.*
2268. **An integrity score per tile.** Tiles show a level from the flags so far; the design draws a 0-100 score and
      camera thumbnails. *Suggested: the score and thumbnails with part 3 (2262's evidence), from the same signals.*
2269. **Candidate replies.** Messages go to the candidate; their replies do not show in the console drawer.
      *Suggested: show the thread from the existing messages route in the drawer.*
2270. **Face re-check retries.** A mismatch keeps the test paused until a match or a proctor resumes it; there is no
      try limit. *Suggested: after 3 mismatches, tell the candidate a proctor will check and flag it for the console.*

## AS-6 as built, part 1 (branch `feat/yukthix-assessments-as6`, 17 Nov 2026; answers 2019, 2154, 2165, 2237)

Marking and fairness. Part 2 is the AI-allowed test (PRC-12 switch, the logged assistant in PRC-26, the assistant log
for markers in PRC-19): it needs PRC-12 live (AS-5 part 2) and the designed runner on `/exam` (AS-4a part 2, 2161),
so it was not built here (question 2272).

- **Data:** migration `202617z0000371_asmt_marking_fairness`. `exam_sections.cutoff_percent` (1 to 100, empty = no
  cut-off); `results.cutoff_missed` (the sections whose cut-off was missed); `answer_marks` (one row per marker per
  answer, round 1 to 3, the app cannot change or delete a mark); `answer_ai_suggestions` (one per answer, cached);
  `attempt_self_descriptions` (voluntary, one per attempt); `asmt_fairness_reviews` (one open review per test, decided
  keep / revise / retire with a reason of 10+ characters). Forced RLS, the company filled from the attempt.
- **Section cut-offs (2154):** set per section in the test builder's Scoring step; part of the approval fingerprint
  and the clone. The section snapshot taken at start carries the cut-off, so a later edit never changes a running
  attempt. An attempt fails if any section is below its cut-off, even when the total passes; the candidate report
  shows "Cut-off not met" on that section.
- **PRC-19 marking:** `/yx/hiring/assessments/marking` (`asmt.evaluate` or `exam:manage`). Essay, code, file and spoken
  answers waiting for a human. Blind by default (`asmt.blind_marking`, on): the marker sees "Candidate 7F3A", not the
  name. The AI suggestion (essay and code only) is offered only after the marker has saved their own mark, and never
  for an under-18 test-taker (human marking only). Double marking (`asmt.second_marker`, off by default): two blind
  marks; if they differ by more than `asmt.moderation_gap` (default 25 % of the question's marks) a third person
  moderates and sees both marks; otherwise the average is final. The final mark is written to the answer; "Finish
  marking this attempt" settles the result (second factor, as before). Every mark is audited.
- **Fairness (2019):** `/yx/hiring/assessments/fairness` (test owners, `exam:manage`, `asmt.results.view`). Pass rates
  by how test-takers describe themselves, asked once, optionally, in the end-of-test survey (Woman, Man, Another way,
  Prefer not to say; "prefer not to say" is left out). A group smaller than `asmt.fairness_min_group` (default 30)
  shows "Under 30", never a number. A group whose pass rate is below four fifths of the best shown group is a
  finding; a finding needs two shown groups. "Open review task" records the finding; the owner decides keep, revise
  or retire with a reason. Only test owners and `exam:manage` open or decide.
- **Survey summary (2165):** on the same page per test: answers, average rating and the share who found the
  instructions clear; hidden below 5 answers.
- **Privacy links (2237):** every designed candidate page shows "{company} privacy notice" (the company's latest
  applicant notice, in a dialog) and "YukthiX terms of use" (`/yx/legal/terms`). `/attempt/current` returns the notice.
- **Settings 6.5:** blind marking, second marker, moderation gap, fairness minimum group (Assessments).
- **Tests:** e2e `assessments-as6` (14: cut-offs, blind and double marking with moderation, the suggestion only after my mark and never for an under-18, fairness groups hidden below the minimum, one review decided once, the survey summary, the privacy notice); API unit (marking rules 3, fairness rules 3); runtime unit (cut-offs +2, result and snapshot shape); kit `marking-live` (5), `runner-live` (+2: survey self-description, legal links); web marking and fairness pages (4), nav (+2 cases).

### Questions (from 2271)

2271. **Rubrics.** Questions have no rubric, so a marker gives one mark out of the question's marks. *Suggested: a
      rubric per essay and code question (criteria with marks) in the question bank, marked criterion by criterion
      in PRC-19.*
2272. **AI-allowed tests.** Not built in part 1 (see above). *Suggested: build it as AS-6 part 2 after AS-5 part 2
      (PRC-12 live) and AS-4a part 2 (designed runner): a test switch, the assistant in the runner with every message
      logged, AI-assistance flags off for that test, the log shown to markers.*
2273. **What "retire" does.** Deciding "retire" is recorded only; the test is not archived. *Suggested: retiring also
      archives the test (with the usual confirmation), so no new invitations go out.*
2274. **Statistics on a finding.** The four-fifths rule only; no significance test. *Suggested: add a simple
      two-proportion test and show "may be chance" when the groups are small, later with the analysis tab (2152).*
2275. **Other groups.** Only gender is asked. *Suggested: keep to gender until a customer asks; any new group is
      voluntary, with "prefer not to say", and the same minimum.*

## Assessment follow-ups as built (branch `feat/yukthix-asmt-followups`, 17 Nov 2026; answers 2151, 2153, 2158, 2191, 2202, 2204, 2224, 2271, 2273)

- **2191:** already built with the question bank follow-ups (2121): a bulk upload makes drafts in the review queue, the
  uploader as author (e2e `question-bank-followups`). Nothing new.
- **2224 Restore:** a retired question that was approved before has "Restore" in its drawer in the question bank
  (`POST /question-bank/questions/:id/restore`, bank writers). It comes back approved as it was, audited
  (`question.restored`). A question never approved is refused ("open it and send it for review"); one not retired too.
- **2158 Telling the approver:** asking for approval of a big test sends a bell note ("A test waits for your approval")
  to everyone with the tests key, never the asker or the author, linked to the test.
- **2204 Telling the candidate:** each accommodation decision emails the candidate what was approved (or that it could
  not be), with the message. The decision stands if the email fails.
- **2202 Help that is applied:** migration `202617z0000381_asmt_followups`. Approving breaks asks how many more (1 to 3)
  and how long (10, 15, 20 or 30 minutes); the invitation gets them, never shorter than the test's own. Approving
  "changes to proctoring" gives the invitation the "no gaze flags" profile: looking down and head turns are not watched,
  and the AI review of snapshots does not flag looking away. Both only before the test starts. The runtime reads them
  once (`invitationExam`), with the extra time, wherever an attempt is settled or watched.
- **2153 Sections in the builder:** the designed Sections step renames, reweights, adds and removes sections (with a
  confirmation); the Blueprint step changes how many questions each pool draws and at what difficulty. Choosing
  questions and a pool's skills stay on the older editor (question 2284).
- **2151 Build from a job description:** behind `asmt.ai_generation` (AI-drafted questions and tests, on by default;
  also gates the AI question drafts). Only the job description and the company's skill names go to AI. It proposes
  skills with shares and a level; a skill not in the library must be mapped or removed; the person confirms and a
  draft test is made with one pool section per skill. Audited.
- **2271 Rubrics:** migration `202617z0000382_asmt_rubrics`. Essay and code questions may have up to 10 criteria with
  whole marks adding up to the question's marks, written and reviewed in the bank (a change is a reviewed change).
  PRC-19 marks each criterion; the total is their sum; the marks per criterion are kept with the mark.
- **2273 Retire:** deciding "retire" on a fairness review archives the test (audited); the dialog says so first.
- **Tests:** e2e `assessments-followups` (10); API unit (bank rubric 2, marking rubric 2, job description 3); runtime
  unit (`invitationExam` 3); kit (bank +3, tests builder +4, accommodation +1, marking +1, fairness retire).

### Questions (from 2284)

2284. **Choosing questions in the designed builder.** Sections, weights and pool draws are edited in the designed
      steps; picking a fixed section's questions and a pool's skills still opens the older editor. *Suggested: a
      question picker and a skills picker in the Sections step next, then retire the older editor.*
2285. **Mapping skills for test writers.** The skills list comes from the question tags, which need the bank key; a
      test writer without it cannot map a skill the AI did not match. *Suggested: let the tests key read the skill
      names (names only).*
2286. **Rubric and AI suggestion.** The AI suggestion still gives one mark. *Suggested: suggest per criterion when
      the question has a rubric, still only after the marker's own mark.*
2287. **Unarchiving a retired test.** An archived test has no way back in the new pages. *Suggested: "Restore" on an
      archived test for test writers, audited, like the question bank's.*

**Founder answers (17 Nov 2026, "ok for all"), 2267-2275:** 2267 a "Live console" button on a published test for proctors; 2268 integrity score and thumbnails in AS-5 part 3; 2269 show the candidate's reply thread in the console drawer; 2270 after 3 face mismatches tell the candidate a proctor will check and flag it on the console; 2271 rubrics per essay and code question, marked criterion by criterion; 2272 AI-allowed tests as AS-6 part 2 after the live console; 2273 retiring after a fairness finding archives the test (with confirmation); 2274 a "may be chance" check later with the analysis tab; 2275 keep gender only until a customer asks.

## AS-5 as built, part 3 (branch `feat/yukthix-assessments-as5`, 17 Nov 2026; answers 2262, 2267-2270)

- **2267:** a published test offers "Live console" to people who proctor (`exam:manage`, as the monitoring socket).
- **2268:** each tile shows a 0-100 score from the flags so far (a high flag costs 51, so one high flag is still
  "high concern"; medium 12, low 3) and the latest camera frame of a running attempt (`GET /asmt/live/:examId/frames`,
  short-lived links, refreshed every minute; not audited per view, question 2277).
- **2269:** the candidate sees the proctor's unread messages above the question until "Got it", and can reply
  (`POST /attempt/messages`, `/attempt/messages/read`); a poll no longer marks them read (before, a message was marked
  read without ever being shown). The console drawer shows the thread both ways, refreshed every 10 seconds.
  Migration `202617z0000381_asmt_candidate_reply` (`from_candidate`; the sender is optional with a check).
- **2270:** three face checks that do not match hand over to a proctor: no fourth try, "A proctor will check your
  face", and a high `face_recheck_handoff` flag on the console.
- **2262:** the incident lists the frames kept on its attempt (no links); a reviewer opens one through a short-lived
  link, audited (`asmt.incident.evidence_viewed`). The candidate's decision shows "What was recorded": the flagged
  moments by time and how many frames are kept, never the images.
- **PRC-20 integrity reports** (`/yx/hiring/assessments/integrity-reports`, Integrity review people): collusion
  clusters (5+ identical wrong answers; a wrong answer more than 5 % chose is left out), code similarity pairs from
  the analysis, weighted kappa of double marks by week and the moderated marker pairs; Export XLSX, audited. Reports
  point at attempts; they never change a score.
- **PRC-28 privacy centre** (`/privacy`, "Your privacy centre" on every designed candidate page): consents, what is
  kept until when (legal hold shown), Download my data (JSON, audited), and an erasure request (migration
  `202617z0000391_asmt_erasure_requests`, one waiting per candidate). The nightly proctoring-retention job erases the
  frames, captures and face data once nothing holds them, emails the candidate (unless opted out) and audits it;
  scores stay.
- **Tests:** e2e `assessments-as5` (22); API rules (integrity reports 6); kit live console, runner, integrity,
  reports and privacy; web `/exam`, `/privacy`, live console, integrity reports pages; guards (known list shrank by 2).

### Questions (from 2276)

2276. **Collusion threshold.** 5 identical wrong answers link two attempts; a wrong answer more than 5 % of attempts
      chose is ignored. Both are fixed. *Suggested: keep fixed until a company asks; then a Settings 6.5 value.*
2277. **Live frames and audit.** Opening an incident frame is audited; the live console's thumbnails are not audited
      per view (they refresh every minute). *Suggested: keep; record "opened the live console" once per visit.*
2278. **Withdraw on the privacy centre.** Each consent's Withdraw opens the erasure of recordings and face data.
      *Suggested: keep; a separate "no monitoring for future tests" choice only if a customer asks.*
2279. **Accommodation evidence.** The privacy centre does not list it and the erasure does not touch it.
      *Suggested: list it with its own delete date and include it in the erasure, in AS-6 part 2.*
2280. **A message while paused.** The proctor's message shows above the question; in the paused view only the pause
      message shows. *Suggested: show unread messages in the paused view too.*

**Founder answers (17 Nov 2026, "ok for all"), 2276 to 2280:**
- 2276: keep the collusion threshold fixed (5 identical wrong answers, 5 % common-answer cut-off); a Settings 6.5 value only when a company asks.
- 2277: keep incident frames audited per view; the live console records "opened the live console" once per visit.
- 2278: keep Withdraw = erasure of recordings and face data; a "no monitoring for future tests" choice only if a customer asks.
- 2279: the privacy centre lists accommodation evidence with its own delete date, and the erasure includes it (AS-6 part 2).
- 2280: show unread proctor messages in the paused view too.

**Founder answers (17 Nov 2026, "ok for all"), 2284 to 2287:**
- 2284: add a question picker and a skills picker to the designed Sections step, then retire the older editor.
- 2285: the tests key may read skill names (names only).
- 2286: the AI suggests a mark per rubric criterion when the question has a rubric, still only after the marker's own mark.
- 2287: "Restore" on an archived test for test writers, audited, like the question bank's.

## AS-6 as built, part 2 (branch `feat/yukthix-assessments-as6b`, 17 Nov 2026; answers 2272, 2277, 2279, 2280)

- **2277:** opening a test's live console records `asmt.live_console.opened` once per visit (`POST /asmt/live/:examId/opened`,
  proctors; the page calls it once, not on each refresh).
- **2280:** the proctor's unread messages, Got it and Reply also show in the runner's paused view (the reply dialog
  does not say the timer runs while paused).
- **2279:** the privacy centre lists accommodation evidence: "Kept until your request is decided", then a delete date
  (decision + `asmt.retention`). The nightly proctoring-retention job now deletes decided accommodation files after
  that (the request and its decision stay), and a candidate's erasure request includes them. The data copy lists the
  requests with their file names.
- **2272 AI-allowed tests:** migration `202617z0000411_asmt_ai_allowed` (`exams.ai_allowed`; `asmt_assistant_messages`,
  forced RLS, the runtime may add and never rewrite). The test writer turns it on in the builder's Proctoring step
  (draft only; it joins the approval fingerprint when on; a copy keeps it). In the runner the approved assistant sits
  under the question: each question and answer is logged with the question the candidate was on; a company allows
  `asmt.assistant_turns` answered questions per attempt (Settings 6.5, default 20); a failed answer keeps the question
  in the log and does not count; each answer is one AI credit. The assistant sees the conversation, not the test. For
  that test copy and paste are not watched and the code paste flags (large paste, mostly pasted, no iteration) are not
  raised; leaving the test is still a tab or window switch. Markers see "not an integrity issue here" and the log for
  the question. A data-rights erase deletes the log; the candidate's data copy includes it.
- **Tests:** e2e `assessments-as6` (AI-allowed: 5), `assessments-as5` (2277, 2279: 2); kit builder switch, runner
  assistant and paused messages, marking log, privacy centre accommodation; web live console visit.

### Questions (from 2292)

2292. **Which flags an AI-allowed test turns off.** Copy and paste signals and the code paste flags; tab and window
      switches, faces and screen analysis stay. *Suggested: keep; an "answer reads like AI" flag later applies only to
      tests that are not AI-allowed.*
2293. **What the assistant knows.** It sees the conversation, not the question or the marking. *Suggested: keep: what the
      candidate chooses to share is part of what is assessed.*
2294. **An under-18 candidate on an AI-allowed test.** Allowed today (people mark by hand as always). *Suggested: allow;
      the company decides by inviting.*
2295. **Cost.** Each answer is one AI credit; a big drive could use many. *Suggested: show the credits a test used on
      its report, with AS-7 billing.*

**Founder answers (17 Nov 2026, "ok for all"), 2292 to 2295 (AI-allowed tests):**
- 2292: an AI-allowed test turns off only the copy, paste and code-paste flags; tab switches, faces and screen analysis stay. A future "answer reads like AI" flag applies only to tests that are not AI-allowed.
- 2293: the assistant sees the conversation only, not the question or the marking.
- 2294: under-18 candidates may take AI-allowed tests; the company decides by whom it invites.
- 2295: a test's report shows the AI credits it used, built with AS-7 billing.

## Assessment remainders as built, part 1 (branch `feat/yukthix-asmt-remainders`, 17 Nov 2026; answers 2232, 2234, 2241, 2242)

- **2232 Ready to start:** `/welcome`'s last step is PRC-22's designed "Ready to start" (`ReadyToStartScreen` live): the
  test, its sections, instructions, what was approved, Ask for help / Check your computer / My tests, then the camera
  (Turn on camera; blocked says how to allow it), Safe Exam Browser's configuration instead of Start when needed, and
  Start test. Not open yet and closed show no Start. The older card and `CameraPreview` are gone.
- **2234 Run output:** the kit's `CodeRunOutput` (the coding story's results panel: exit code, output, errors, compile
  error, the 5-second limit, runs left) sits under Monaco on `/exam`; the older `CodeOutputPanel` is gone.
- **2241 Import institutions:** "Import institutions" on the campus kit opens a drawer (a CSV file or pasted rows).
  `POST /asmt/institutions/import` (`candidate:manage`): columns `name, code, city, coordinator_name,
  coordinator_email, results` (none, counts, each; counts by default); up to 500 rows; every row is checked first, then
  "Add N institutions" adds the good ones in one go, audited `institution.imported`. A code already in the company's
  list, or twice in the file, is refused for that row.
- **2242 Candidate records:** a merged or possible-duplicate registration whose Hire candidate record differs from the
  kept one shows "Merge candidate records in Hire", opening the kept candidate's record, where Merge joins them.
  Registrant rows now carry `candidateId` (and the kept registration's).
- **Tests:** e2e `assessments-remainders` (2241: 2) and `assessments-as3b` (+2242 checks); kit `welcome-live` (+5),
  `runner-live` (+3), `delivery-live` (+4); web `/welcome` (41, moved to the new step), `/exam` (87),
  `yx-assessments-delivery` (+2). The older Playwright golden paths only had their button names updated (not run).
- **Not built yet (next):** 2284 question and skills pickers, 2285 skill names for the tests key, 2286 AI mark per rubric
  criterion, 2287 Restore an archived test.

### Questions (from 2302)

2302. **Importing an institution that is already there.** A row whose code is already in the list is refused, not
      updated. *Suggested: keep; an "update the ones already there" choice if recruiters ask.*
2303. **Candidate merge from a drive.** The drawer opens the kept candidate in Hire; the recruiter picks the other
      record there. *Suggested: keep; open Hire's merge with the other record already chosen if it is used often.*

**Founder answers (17 Nov 2026, "ok for all"), 2302 to 2305:**
- 2302: an imported institution whose code is already listed is refused, not updated; an "update existing" choice only if recruiters ask.
- 2303: the merge link opens the kept candidate and the recruiter picks the other record there; preselect only if it is used often.
- 2304: keep the 30-day floor: a notice read in the last 30 days is never deleted, whatever the setting.
- 2305: a typed date or amount that differs from the receipt stands, and the claim's usual check flags the difference.

## Assessment remainders as built, part 2 (branch `feat/yukthix-asmt-remainders-2`, 17 Nov 2026; answers 2284-2287)

- **2284 Pickers:** each section in the designed Sections step has "Questions" (or "Skills" for a pool). The drawer's
  Segment chooses "Chosen questions" (the section's chosen questions, and the bank's live questions searched by words,
  difficulty and skill: Add / Take out) or "Pool by skill" (skills, how many are drawn, difficulty). Saving uses the
  existing section routes (a published or started test stays locked). `GET
  /asmt/tests/:id/sections/:sectionId/question-choices` (`exam:manage`) returns question text, type, difficulty, marks
  and skills, never the answer key, and leaves out questions in another section of the test. The older editor is
  retired: the builder no longer links to it, the `/v2` edit page's Sections tab points to the builder, and
  `ExamSectionsPanel` and `SectionQuestionPicker` are removed.
- **2285 Skill names:** `GET /asmt/tests/skills` (`exam:manage`): the skills as id and name only. The builder and the
  job-description mapping use it; `/tags` stays the bank key's.
- **2286 AI per criterion:** with a rubric, the AI suggests a mark and a reason per criterion, each held to its own
  maximum; the total is their sum; still only after the marker's own mark and never for an under-18. Migration
  `202617z0000423_asmt_ai_suggestion_criteria`. PRC-19 lists the criteria.
- **2287 Restore:** an archived test shows "This test is archived" and, for test writers, Restore (with a
  confirmation). `POST /asmt/tests/:id/restore` brings it back as it was before archiving (migration
  `202617z0000424_exam_archived_from` keeps that; tests archived earlier come back as drafts), audited `exam.restored`.
  The tests list now shows archived tests too.
- **Tests:** e2e `assessments-remainders` (+7: pickers 3, skills 2, restore 2), `assessments-followups` (+2286 checks),
  `assessments-as6` (suggestion shape); API unit `mark-suggestion.client` (3); kit `tests-live` (+5), `marking-live`
  (+2); web `yx-assessments-tests` (+2). The older Playwright golden paths still click the `/v2` "Sections &
  Questions" tab's editor; they were not run and will need the builder.

### Questions (from 2306)

2306. **Restoring a test archived before today.** What it was before archiving was not kept until now, so it comes back
      as a draft (publishing it runs the checklist again). *Suggested: keep.*
2307. **Restoring after a fairness "retire".** Restore is open to any test writer, even when the test was retired after
      a fairness finding. *Suggested: keep, with the audit; ask for a reason on Restore if a finding is open.*
2308. **The question picker's reach.** It shows the newest 50 matching questions. *Suggested: keep; paging when a bank
      grows past it.*

**Founder answers (17 Nov 2026, "ok for all"), 2306 to 2308:**
- 2306: a test archived before 17 Nov 2026 comes back as a draft; publishing runs the checklist again.
- 2307: Restore stays audited; while a fairness finding on the test is open, Restore asks for a reason (to build: small follow-up).
- 2308: the question picker shows the newest 50 matches; add paging when a bank grows past that.
