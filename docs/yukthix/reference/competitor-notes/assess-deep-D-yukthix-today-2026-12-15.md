# Assess deep research, group D: what YukthiX Assess really has today (15 Dec 2026)

Checked from code on branch `test/yukthix-main` at `c9f1fece1` (15 Dec 2026). Read-only: nothing was run, built or
clicked. All paths are under `C:\D-drive\exam-app-org` unless they start with `apps/` or `packages/` (then they are
relative to that folder). Rows use the shared checklist ids (`assess-deep-checklist.md`).

Status words: **Live** (a real page or route works end to end) · **Partly** (the note says what is missing; a backend
route with no screen counts as Partly) · **Designed, not live** (a kit screen or a Settings entry with no working
backend) · **Planned only** (in a design doc only) · **Missing**.

"Live" here means the code path exists from screen to API to database and has tests in the repo. I did not click it.

## 1. Summary

- YukthiX Assess is a full hiring-test product inside Hire: question bank with review and versions, test builder
  (sections, pools, blueprint, approval for big tests), invitations (single, bulk, CSV/Excel, auto-send from a hiring
  stage), campus and walk-in drives, slots and booking, test centres with an invigilator portal, a live console,
  proctoring with an incident review workflow, appeals, fairness report, marking with blind and double marking,
  certificates with public verification, and a candidate privacy centre.
- Since the 9 Dec map, all of this is now live: proctoring settings, ID review queue, slots and booking, test centres
  and invigilator portal, proctor planner, drive capacity plan, company proctoring audit page, and phone check-in
  (QR, selfie, ID photos, 4 room photos). The design-live guard now lists only 4 Proctoring screens as not live:
  `CandidateAppScreen`, `AnalyticsHomeScreen`, `AskAnalyticsScreen`, `DashboardBuilderScreen`
  (`packages/yx-ui/src/design-live-guard.known.json` lines 71 to 74; plus `growth: MyTestsScreen`).
- The old map's "company isolation is half in the database" is out of date: migration
  `apps/api/prisma/migrations/202617z0000301_assessments_company_rls/migration.sql` added `organization_id` and forced
  row-level security to invitations, attempts, answers, results, proctoring events, face enrolments, analyses, insights
  and messages. Attempts, proctoring events and face enrolments are also hidden from YukthiX support sessions
  (`apps/api/test/rls-isolation.e2e-spec.ts` lines 77 to 78).
- The 9 Dec "missing" old-engine actions (drive tests and sessions, walk-in listing, unblock, proctoring bypass) were
  restored by W-022a and W-022b (see section 4).
- Biggest gaps against the checklist: no adaptive testing, no psychometric tests, no multi-file projects or live pair
  interview, no own secure client, no audio monitoring, no live second camera, no detection of overlay AI tools, no
  QTI import, no starter content library, no item exposure control, no LMS/LTI, no write API, no certifications
  (ISO/SOC 2), no load figures, no candidate-side translation, no candidate phone app, and none of the section 12
  certification features (sponsor accounts, paid booking, retake waiting periods, a test-centre network).
- Face matching exists in code but is **inert until a model file is installed** (licensing question open), and the ID
  check is a human review, not an automatic match.

## 2. The table

| Row | Status | Note | Evidence |
|---|---|---|---|
| 1.1 | Partly | Types: single choice, multiple choice (optional partial credit), true/false, code, essay, file upload, spoken (candidate records audio; a person marks it). No fill-in-the-blank, typing test, video answer, case study or simulation. | `apps/api/src/questions/question-validation.ts:18`; `apps/exam-runtime/src/attempts/attempt.service.ts:291`; `apps/api/prisma/schema.prisma:598` (`partialCredit` line 607 area) |
| 1.2 | Designed, not live | The setting `asmt.packs` (aptitude, english, core_it) exists, but no pack content or pack model. The bank screen shows "copy from a YukthiX library pack" as sample copy only. | `apps/api/src/org-structure/settings-registry.ts:107-108`; `docs/yukthix/assessments-design-map.md:242` (LibraryPacks: design only); searched `starter pack\|library pack` in api src: only settings registry and unrelated service-desk |
| 1.3 | Partly | Live: AI drafts questions from a topic (`POST questions/ai-generate`, Question bank "Draft with AI"); AI reads a job description, proposes skills with shares, a person confirms, a draft test with one pool per skill is made. Drafts only; company can switch AI off (`asmt.ai_generation`). Missing: generation from an uploaded document. | `apps/api/src/questions/questions.controller.ts:34`; `apps/api/src/assessments/tests/asmt-tests.controller.ts:100,107`; `apps/api/src/assessments/tests/jd-test.ts:1-40`; web `.../hiring/assessments/tests/page.tsx`, `questions/page.tsx` |
| 1.4 | Live | Submit for review, reviewer approves or asks changes, optional second approver for chosen collections, duplicate check (similarity %), versions (`version`, `QuestionRevision`), review reminders. Edit goes through review. | `apps/api/src/questions/bank/question-bank.controller.ts:172-214`; `apps/api/prisma/schema.prisma:16049`; `apps/api/src/questions/bank/bank-rules.ts:110-123`; web `questions/page.tsx`, `reviews/page.tsx` |
| 1.5 | Partly | CSV and Excel bulk upload with a downloadable template, live. No QTI import (the word QTI appears only in kit sample text). | `apps/api/src/questions/questions.controller.ts:41,57`; `apps/api/src/questions/bulk-upload-parser.ts:1-2,35`; searched `qti` in api src and web: only `packages/yx-ui/src/screens/proctoring/bank-tests.tsx:221,232` (sample copy) |
| 1.6 | Partly | Translations in Hindi, Tamil and Telugu can be written, AI-assisted, and must be approved by someone other than the writer; each company switches languages on (`asmt.languages`). The candidate runtime does not read translations: searched `exam-runtime/src` for translation: no hit outside tests. So translated questions are not shown to candidates yet. | `apps/api/src/questions/bank/question-bank.service.ts:13,391-398`; `apps/api/prisma/schema.prisma:16080`; searched `question_translations\|questionTranslation` in exam-runtime and `(candidate)` pages: none |
| 1.7 | Designed, not live | Exposure % column and "over the 30 % cap" flag exist in kit sample data; setting `asmt.exposure_cap` exists only in the Settings 6.5 design. No API computes or enforces exposure; no leak detection. | `packages/yx-ui/src/screens/proctoring/bank-tests.tsx:82,953`; `packages/yx-ui/src/screens/settings/registry-g5-g6.ts:1357`; searched `exposure` in api src and exam-runtime: no hit |
| 2.1 | Live | Sections, fixed questions, random pools by skill tag and difficulty, per-section cut-off, weights, blueprint step, question pickers, pre-publish checklist. Pool is drawn per attempt. | `apps/web/app/yx/(app)/hiring/assessments/tests/[id]/page.tsx:43-66`; `apps/exam-runtime/src/attempts/attempt.service.ts:724-742`; `apps/api/src/assessments/tests/asmt-tests.controller.ts:119` |
| 2.2 | Planned only | Adaptive mode is in design T02 ("Missing, add"). Searched `adaptive\|IRT\|rasch\|item response` in assessments, analytics, exam-runtime, exams: no hit. | `docs/yukthix/design/T02-test-builder-adaptive.md` lines 1, 26, 46; searched code: none |
| 2.3 | Planned only | T06 design is "Decided"; no Likert, trait, SJT, norm-group code. The only hits for these words are in performance reviews, not tests. | `docs/yukthix/design/T06-psychometric-assessments.md:1-40` (section 2: "no Likert / forced-choice items, trait scales, norm groups"); searched `likert\|personality\|situational judg\|norm group` in assessment code: none |
| 2.4 | Partly | Single-file code questions run on self-hosted Piston (languages come from the runtime list), Monaco editor in the exam page, visible and hidden test cases with weights, auto-grading, run limiter, AI code review, paste and similarity telemetry. No multi-file projects, no repo tasks, no live preview, no notebooks (T07 planned). | `apps/exam-runtime/src/code-execution/piston-client.ts`; `apps/exam-runtime/src/attempts/attempt.controller.ts:305,310`; `apps/exam-runtime/src/grading/code-autograde.service.ts`; `apps/api/prisma/schema.prisma:598` (`codeTestsJson`); T07 section 2 |
| 2.5 | Planned only | Live pair-programming interview (shared editor plus video) is in T07. Hire has interview scheduling and scorecards, which is a different thing. Searched `codepair\|pair-programming\|code playback` in code: none. | `docs/yukthix/design/T07-project-coding-live-interview.md:1-20` |
| 2.6 | Partly | Only the item types: `spoken` (recorded answer, human marked) and `essay` with a rubric. CEFR rubric content and AI scoring of speech or writing are design T01 B14, not built. AI mark suggestion works for essay and code text only. | `docs/yukthix/design/T01-question-bank.md:60-63`; `apps/api/src/assessments/marking/marking.service.ts:16`; `mark-suggestion.client.ts:5` |
| 2.7 | Partly | "Build from a job description" is live (see 1.3). No ready-made role tests or starter tests (content not written). "Our tests" with Copy and edit is live. | `apps/api/src/assessments/tests/asmt-tests.controller.ts:100-111`; `docs/yukthix/assessments-design-map.md:291` |
| 2.8 | Live | A test can be marked AI-allowed; the candidate gets an approved assistant; every question and answer is stored on the attempt for markers; a company caps the turns (`asmt.assistant_turns`). | `apps/api/src/assessments/tests/asmt-tests.controller.ts:140`; `apps/exam-runtime/src/attempts/assistant.service.ts:7-12`; `attempt.controller.ts:85,90`; `apps/api/prisma/schema.prisma:810` (`aiAllowed`) |
| 3.1 | Live | Invite from a test (single, bulk, CSV or Excel upload up to 500 rows with template), resend, revoke, reinvite with a reason, extra time per invitation; auto-send when a candidate enters a hiring stage; recruiters invite many from the candidates list; public walk-in link. | `apps/api/src/invitations/invitations.controller.ts:25,31,60-77`; `apps/api/src/assessments/delivery/delivery.controller.ts:69,76`; `apps/api/src/interviewing/hiring-board.service.ts:102`; `packages/yx-ui/src/screens/hiring/hiring-candidates.tsx:198,260` |
| 3.2 | Live | Drives: add tests, sessions with time windows, live board, results, public registration page, institutions (CSV import), college coordinator link and read-only portal, college report, duplicate registrant merge, drive capacity plan. Note: the public registration page `/walk-in/[orgSlug]` is the older page style, not a kit screen. | `apps/web/app/yx/(app)/hiring/assessments/drives/[id]/page.tsx:27-90`; `apps/api/src/assessments/campus/campus.controller.ts:70-135`; `apps/web/app/campus/[token]/page.tsx`; `apps/web/app/walk-in/[orgSlug]/page.tsx`; `apps/api/src/assessments/planner/planner.controller.ts:67-79` |
| 3.3 | Live | Slots (online or at a centre) with seats, candidate booking with one seat-taking update, candidate may change a slot N times until H hours before (company settings), staff move or cancel (bookings move), window mode on the test. "No-show grace" and "reschedules" in Settings 6.5 are design only. | `apps/api/src/assessments/slots/slots.controller.ts:64-90`; `apps/exam-runtime/src/attempts/slot-booking.service.ts:53-101`; `apps/api/src/org-structure/settings-registry.ts:122-123` |
| 3.4 | Live | Test centres, invigilator list, centre board, seat plan CSV, invigilator portal (sign-in by emailed code), roll call, photo ID check, incident report, check-in rows. No hardware or kiosk integration. | `apps/api/src/assessments/centres/centres.controller.ts:58-158`; `apps/web/app/invigilate/[org]/page.tsx:68-70`; `apps/api/prisma/schema.prisma:17472-17521` |
| 3.5 | Live | Answers are kept on the device (survives reload) and sent when the connection returns; the server never lets an older copy win; company sets how many offline minutes (default 5) and a time-credit cap (default 10 min); lost time above the cap waits for a person (connectivity page). Not a full offline app (needs the page to be open). | `apps/web/lib/hooks/useAttempt.ts:63-100`; `apps/exam-runtime/src/attempts/attempt.service.ts:221-237,583`; `apps/api/src/assessments/before-test/before-test.controller.ts:82-95`; settings-registry lines 115,118 |
| 3.6 | Designed, not live | Candidate phone or tablet app: `CandidateAppScreen` is on the not-live list; device policy (`asmt.device`) is design only. The phone is used only for check-in. The staff web app is installable (manifest) but the candidate test is browser-based. | `packages/yx-ui/src/screens/proctoring` (`candidate.tsx`); `design-live-guard.known.json:73`; `apps/web/app/manifest.ts:5` (staff app) |
| 3.7 | Partly | Safe Exam Browser supported: config file endpoint, ConfigKey check at start, readiness check detects SEB, per-test "Safe Exam Browser required". YukthiX's own secure client (T08) is planned only: no process blocking, VM or virtual-camera detection. | `apps/exam-runtime/src/attempts/attempt.controller.ts:162`; `apps/web/lib/readiness.ts:109`; `apps/api/prisma/schema.prisma:841` (`lockdownRequired`); `docs/yukthix/design/T08-secure-client.md:1-40` |
| 3.8 | Live | Candidate asks with evidence; the test owner decides each item: extra time (25, 50, 100 %), extra or longer breaks, screen-reader mode, larger font or high contrast, separate session, proctoring changes, manual identity check. Calculator and breaks per test. Staff can also give extra time on an invitation (0 to 300 %). No accessibility-standard conformance claim found. | `packages/shared/src/assessments/accommodation.ts:9-20`; `apps/api/src/assessments/before-test/before-test.controller.ts:63-75`; `apps/exam-runtime/src/attempts/attempt.controller.ts:116,122,196,203`; `apps/api/src/invitations/invitations.controller.ts:66` |
| 3.9 | Missing | Candidate pages are English only. The staff web app has English and Hindi (self-service screens only). Question translations are not delivered (see 1.6). Searched `(candidate)` pages and `lib` for locale hooks: only staff `lib/yx-i18n.ts`. | `apps/web/lib/yx-i18n.ts:6-13`; searched `apps/web/app/(candidate)`: no locale code |
| 4.1 | Partly | Webcam snapshots at intervals with strike rules; after the attempt an AI vision step flags another person, phone or device, looking away, no candidate, notes or material (flag for review, never auto-punish); client-side "looking down". Live face match (enrolment vs snapshots) is **inert until the face model file is installed** (licensing open). No real-time AI during the test. | `apps/exam-runtime/src/proctoring-analysis/webcam-vision.client.ts:4,21-22`; `apps/exam-runtime/src/attempts/proctoring-severity.ts:12-50`; `apps/exam-runtime/src/face/face-embedder.service.ts:1-28`; `attempt.controller.ts:242,248,254,275` |
| 4.2 | Live | Screen sharing required when the test says so, stopped-sharing event, multi-monitor detection, and an AI check of a screen still about every 75 s (minimum 60 s) for remote-access tools and background apps. Stills only, no screen video. | `apps/exam-runtime/src/attempts/attempt.controller.ts:287,299`; `attempt.service.ts:356-381,1496`; `apps/web/lib/hooks/useScreenCapture.ts`; `proctoring-severity.ts:20-26` |
| 4.3 | Missing | No audio monitoring. Microphone is used only to record spoken answers. Searched `microphone\|ambient\|noise` in candidate pages and runtime. | `apps/web/app/(candidate)/components/SpokenAnswerRecorder.tsx` (only hit) |
| 4.4 | Partly | Phone check-in: laptop shows a QR (15 minutes, single use, token stored hashed); the phone takes a selfie, ID front and back and 4 room photos, then is put away. No live second camera during the test; no 360 degree scan (`asmt.room_scan` is design only). | `apps/exam-runtime/src/attempts/phone-checkin.controller.ts:13-27`; `phone-checkin.service.ts:1-40`; `packages/shared/src/assessments/phone-checkin.ts:15-17`; `apps/web/app/phone-check-in/page.tsx`; `apps/api/prisma/schema.prisma:17396` |
| 4.5 | Partly | ID check modes off, by a person, or required before start. A reviewer clears, asks again, or proposes a refusal that a second reviewer must confirm. ID photos are transient (dropped on decision, nothing about the ID kept except "checked by X at T"). No OCR, no Aadhaar or DigiLocker, no automatic ID-photo to selfie match. | `apps/api/src/assessments/integrity/id-review.controller.ts:30-67`; `id-review.service.ts:1-12`; `apps/api/src/org-structure/settings-registry.ts:147`; searched `aadhaar\|digilocker\|ocr` in assessments, runtime, face-enrolment: none |
| 4.6 | Partly | Live console (customer's own people): watch snapshots and events, pause, resume, message, end with a reason, unblock, excuse one candidate from proctoring (who may is a setting). Candidate can message staff. Invigilators at centres. Planner uses a candidates-per-proctor ratio (default 12). No live video; "YukthiX professional proctors" (`asmt.yx_proctors`) is a design toggle only. | `apps/web/app/yx/(app)/hiring/assessments/tests/[id]/live/page.tsx:15-35,94-95`; `apps/api/src/attempts-admin/attempts-admin.controller.ts:31-119`; `attempt.controller.ts:261,268`; `apps/api/src/org-structure/settings-registry.ts:117,148` |
| 4.7 | Partly | Reviewers open an incident and see snapshots, screen stills and the event timeline, with an AI narrative; every evidence view is audited. No continuous video recording (`MediaRecorder` used only for spoken answers). | `apps/api/src/assessments/integrity/integrity-review.controller.ts:79,129,164`; `apps/exam-runtime/src/integrity/integrity-narrative.client.ts:14`; searched `MediaRecorder` in apps/web: only `SpokenAnswerRecorder.tsx` |
| 4.8 | Partly | The AI screen check names AnyDesk, TeamViewer, Chrome Remote Desktop, RustDesk, VNC, screen-sharing and messaging apps; AI-allowed tests record the assistant. No detection of overlay tools (Cluely, Interview Coder) and no second-device LLM detection. | `apps/exam-runtime/src/attempts/attempt.service.ts:360-364`; searched `cluely\|interview coder\|overlay` in runtime and assessments: none |
| 4.9 | Partly | Code similarity (5-token fingerprints, Jaccard, flags at 0.70 and 0.85), paste telemetry (large paste, paste-dominant, no-iteration), collusion clusters from identical wrong answers (5 or more). No LLM-written answer detection. | `apps/exam-runtime/src/integrity/similarity.ts:1-6`; `integrity-rules.ts:3-60`; `apps/api/src/assessments/integrity/integrity-reports.service.ts:6-15` |
| 4.10 | Live | Tab switch, window blur, full-screen exit, copy and paste, right-click, devtools, refresh, idle, multi-monitor; strike limit and enforcement per test; each signal can be switched off per test; client events are validated against a fixed list. | `apps/exam-runtime/src/attempts/proctoring-severity.ts:1-60`; `apps/api/prisma/schema.prisma:841-846`; web `tests/[id]` Proctoring step |
| 4.11 | Live | Proctor planner (shifts per day, add and remove) and drive capacity plan (waves, proctors needed from the ratio, saved plan). Planner is for the company's own proctors. | `apps/api/src/assessments/planner/planner.controller.ts:40-79`; `planner-rules.ts`; web `proctor-planner/page.tsx`, `drives/[id]/capacity/page.tsx` |
| 5.1 | Live | Incidents carry flags, snapshots, screen stills, event timeline and an AI narrative; level is clear, review or high concern (no numeric trust score). A single face mismatch or AI flag is capped at medium and never auto-punishes. Evidence viewing is audited. | `apps/exam-runtime/src/integrity/integrity-rules.ts:145`; `proctoring-severity.ts:28-46`; `integrity-review.controller.ts:79,129`; web `integrity/[id]/page.tsx` |
| 5.2 | Live | Take an incident, give a verdict; invalidation needs a second, different reviewer (propose, then confirm or send back); same two-person rule for ID refusal; reviewer list. | `integrity-review.controller.ts:91-114`; `id-review.controller.ts:51-67` |
| 5.3 | Live | Candidate appeals from the runtime (days allowed is a company setting, default 7); staff see evidence and uphold or overturn; the result stays held while an appeal is open. | `apps/exam-runtime/src/attempts/attempt.controller.ts:224`; `integrity-review.controller.ts:122,164-178`; settings-registry line 149; web `appeals/page.tsx` |
| 5.4 | Live | Retention is a company setting (30 to 365 days, default 30) for snapshots, screen stills, clips and face data; nightly sweep deletes; an open incident or appeal holds the evidence; candidate can ask to erase and the sweep honours it. | `apps/api/src/proctoring-retention/proctoring-retention.service.ts:1-20`; `settings-registry.ts:141`; `apps/exam-runtime/src/attempts/privacy.service.ts:1-22`; `attempt.controller.ts:98-109` |
| 6.1 | Live | Auto marking (choice questions, code test cases); manual marking queue for essay, code, file and spoken answers; per-criterion rubric marks. | `apps/api/src/assessments/marking/marking.controller.ts:46-65`; `apps/exam-runtime/src/grading/grading.ts`; `apps/api/prisma/schema.prisma:598` (`rubric`) |
| 6.2 | Partly | AI suggests a mark (and per rubric criterion) for essay and code text, shown only after the marker has entered their own mark and never for under-18s; company can switch off. No automatic AI grading and no speech scoring by design. | `apps/api/src/assessments/marking/mark-suggestion.client.ts:5-30`; `marking.service.ts:11-13`; `marking.controller.ts:65` |
| 6.3 | Live | Blind marking by default, double marking, moderation when marks differ by a set gap, agreement (kappa) report. | `apps/api/src/assessments/marking/marking.service.ts:12-13,77-79`; `integrity-reports.service.ts:6` |
| 6.4 | Partly | Item analysis: share correct, point-biserial, distractor flags, miskey suspect, difficulty calibration, shown from 20 answers, "provisional" band to 200. Fairness (four-fifths rule) and agreement reports exist. No IRT, no reliability or score-distribution per test (not built, map note 2152), no norms, no cross-company benchmarking. | `apps/api/src/analytics/item-analytics.service.ts:9-175`; `item-analytics.controller.ts:15-28`; `docs/yukthix/assessments-design-map.md:1203`; searched `cronbach\|reliability\|kr-20` in assessments, analytics, reports: none |
| 6.5 | Partly | Results list per test, score report per candidate, compare candidates side by side, export CSV, XLSX or PDF, integrity report export. Hiring managers need `results:view`. Searched for a test-results panel on the Hire candidate profile: no link found. | `apps/web/lib/yx-test-results.ts:28-36`; `apps/api/src/reports/reports.controller.ts:12-19,41-70`; web `results/page.tsx`, `reports/[examId]/[candidateId]/page.tsx` |
| 6.6 | Partly | After release the candidate sees the level the test allows: nothing, pass or fail, score, or breakdown; release can be immediate or manual, held per candidate. No written development feedback report. | `apps/api/src/exams/dto/create-exam.dto.ts:4`; `apps/api/src/result-release/result-release.controller.ts:21-45`; web `(candidate)/result/page.tsx` |
| 6.7 | Partly | Certificate template per company, candidate download, staff download from the score report, QR and public check at `/verify/[id]`. No digital badges. | `apps/api/src/certificates/certificates.controller.ts:24-38`; `public-certificates.controller.ts:11`; `apps/web/app/verify/[id]/page.tsx:1-10`; searched `badge` in certificates: none |
| 7.1 | Live | Readiness check (camera, displays, screen sharing, SEB, network, device) and an optional practice test that saves nothing. | `apps/web/app/(candidate)/readiness/page.tsx:1-15`; `(candidate)/welcome/page.tsx:34,100`; `apps/web/lib/readiness.ts` |
| 7.2 | Partly | During the test the candidate can message staff, and in AI-allowed tests use the assistant. No help chat or phone line, no support tooling. | `apps/exam-runtime/src/attempts/attempt.controller.ts:261,268`; `assistant.service.ts` |
| 7.3 | Live | Consent screen states exactly what is recorded, who checks it (company's AI provider and country) and keeps the agreement with the notice version; separate guardian consent for under-18s; privacy centre shows consents, what is kept and until when, a copy of the data, and an erase request. | `apps/exam-runtime/src/attempts/proctoring-consent.ts:6-20`; `privacy.service.ts:6-22`; `apps/web/app/(candidate)/privacy/page.tsx`; `consent/[kind]/[token]/page.tsx`; `apps/api/prisma/schema.prisma:1810` |
| 7.4 | Partly | Not applicable as a vendor review. The product has its own after-test survey and a summary (shown only for 5 or more answers). | `apps/exam-runtime/src/attempts/attempt.controller.ts:217`; `apps/api/src/assessments/marking/fairness-rules.ts:36-44` |
| 8.1 | Partly | The ATS is YukthiX Hire itself: tests are linked to jobs, sent automatically on a stage, or in bulk from the candidates list. No connectors to other ATS or HRMS products. "After a pass, advance in the pipeline" (`asmt.ats_advance`) is a Settings design with no reader. | `apps/api/src/interviewing/hiring-board.service.ts:102,210`; `packages/yx-ui/src/screens/settings/registry-g5-g6.ts:1419`; searched `ats_advance` in api src: none |
| 8.2 | Missing | No LMS, LTI or SCORM link for tests (the SCORM code belongs to the Learning module). Searched `lti\|scorm` in assessments, exams, invitations: none. | none |
| 8.3 | Partly | Read-only public API with API keys: exams, results, invitations, candidates. Webhooks: `attempt.submitted`, `attempt.settled`, `integrity.flagged`. Staff single sign-on exists in the app. No write API (cannot create invitations by API), no candidate SSO. | `apps/api/src/public-api/public-exams.controller.ts:22-36`; `public-invitations.controller.ts:41`; `apps/api/src/internal/dto/dispatch-webhook.dto.ts:8`; `apps/web/app/sso` |
| 9.1 | Missing | No ISO 27001 or SOC 2. An independent penetration test is planned before the payroll pilot. | `docs/yukthix/GO-LIVE-PLAN.md:117` |
| 9.2 | Partly | Consent records, privacy centre with export and erase, retention setting, forced company isolation in the database. Data kept in India is planned (production and disaster-recovery both in India), not yet running. | `docs/yukthix/GO-LIVE-PLAN.md:41-45`; `privacy.service.ts`; RLS migration above |
| 9.3 | Live | Pass rates per group from voluntary self-description only, hidden under the company's least group size, four-fifths rule finding, fairness review opened and decided with audit, plus after-test survey summary. | `apps/api/src/assessments/marking/fairness-rules.ts:21-40`; `fairness.controller.ts:31-43`; web `fairness/page.tsx`; `apps/api/prisma/schema.prisma:1280-1292` |
| 9.4 | Live | Face data and photos have their own consent row, retention and erase; ID photos are transient; face templates are encrypted; a face verdict never auto-punishes. | `apps/exam-runtime/src/attempts/proctoring-consent.ts`; `packages/shared/src/assessments/phone-checkin.ts:3-5`; `apps/exam-runtime/src/face/face-verification.service.ts:1-30`; `apps/api/src/face-enrolment/face-retention.service.ts` |
| 10.1 | Missing | No load test result, no concurrency claim, no uptime promise. The spec lists "thousands of concurrent candidates" as a goal; the server has a busy-retry filter and per-route throttles. | `docs/yukthix/spec.md:134`; `apps/exam-runtime/src/server-busy-retry-after.filter.ts`; `rate-limit-tiers.ts` |
| 11.1 | Partly | Plans carry limits (candidates, AI credits, proctoring minutes, seats) and AI-credit quotas are enforced. Design decision D18 says per-attempt price, included features. No public INR price list in code. | `apps/api/prisma/schema.prisma:14-25`; `apps/exam-runtime/src/billing/quota.service.ts:1-20`; `docs/yukthix/design/T06-psychometric-assessments.md:19` |
| 12.1 | Missing | No exam-owner or sponsor accounts or eligibility rules. Certification is parked until a real customer (founder direction 13 Nov). | `docs/yukthix/assessments-design-map.md:12-14,66` |
| 12.2 | Missing | No paid booking by the candidate, no payment or refund in slot booking. Searched `paid\|payment\|price\|razorpay` in slots service and slot-booking service: none. | `apps/exam-runtime/src/attempts/slot-booking.service.ts` |
| 12.3 | Missing | Only a company's own centres can be added (`test_centres` per company). No shared network of centres. | `apps/api/prisma/schema.prisma:17472` |
| 12.4 | Partly | Reinvite with a reason, and an earlier result may be reused for a set number of months (default 6). No retake limits or waiting periods enforced (`asmt.cooldown`, `asmt.attempts_*` are design only). | `apps/api/src/assessments/delivery/delivery.controller.ts:76`; settings-registry line 120; searched `asmt.cooldown\|asmt.attempts` in api and runtime: none |
| 12.5 | Partly | Public certificate check, collusion and similarity reports, audited evidence views, two-person approval for large tests (`asmt.high_stakes`, default 500 candidates), approved-version fingerprint on a test. No item-bank security or exam forensics beyond that. | `apps/api/src/assessments/tests/asmt-tests.controller.ts:146-153`; `apps/api/prisma/schema.prisma:858-862`; `integrity-reports.service.ts` |
| 12.6 | Missing | Not a target; no government or university exam features. | design map direction note |
| Extra | see (a) | Items YukthiX has that the checklist does not list. | section 3 (a) |

## 3. Lists

### (a) Unusual or strong things, with evidence

1. **Company isolation in the database.** Forced row-level security on every candidate and evidence table, filled by
   triggers, plus exclusion of attempts, proctoring events and face enrolments from YukthiX support sessions.
   `apps/api/prisma/migrations/202617z0000301_assessments_company_rls/migration.sql:1-12`;
   `apps/api/test/rls-isolation.e2e-spec.ts:77-78,100-105`.
2. **Consent said exactly as it happens (DPDP style).** Each monitored test shows what is recorded, who checks it and
   in which country, and the agreement is stored with the notice version; guardian consent for under-18s.
   `apps/exam-runtime/src/attempts/proctoring-consent.ts:6-20`.
3. **Candidate privacy centre.** Consents, what is kept and until when, data copy, erase request that the nightly
   sweep honours. `apps/exam-runtime/src/attempts/privacy.service.ts:6-22`; `attempt.controller.ts:98-109`.
4. **Appeals with a held result.** Candidate appeals an integrity verdict inside a company window; evidence stays
   held until it is decided; staff uphold or overturn with audit. `integrity-review.controller.ts:122-178`.
5. **Two-person rules.** Invalidating an attempt and refusing an ID check each need a second, different reviewer
   (propose then confirm). Large tests need an approver. `id-review.service.ts:1-12`;
   `asmt-tests.controller.ts:146-153`.
6. **No auto-punishment from AI.** Face mismatch, webcam AI and screen AI flags are capped at medium and are never
   strike-worthy; every evidence view is audited. `proctoring-severity.ts:12-46`.
7. **Fairness analytics.** Four-fifths rule on voluntary self-described groups, hidden under a minimum group size,
   with a review workflow. `fairness-rules.ts:21-40`.
8. **Phone check-in.** QR pairing (single use, 15 minutes, hashed token), selfie, ID front and back, 4 room photos;
   ID photos dropped on decision; "required" mode blocks the start until a person clears it.
   `phone-checkin.service.ts:1-40`; `packages/shared/src/assessments/phone-checkin.ts`.
9. **Marking integrity.** Blind marking by default, double marking, moderation on a gap, kappa agreement report,
   AI suggestion shown only after the human mark. `marking.service.ts:11-13`.
10. **Question governance.** Review queue, second approver per collection, duplicate detection, versions,
    translations approved by another person, alt text required for images. `question-bank.controller.ts:172-235`.
11. **Test from a job description** with skills mapped to the company's skill names, draft only.
    `jd-test.ts:1-40`.
12. **AI-allowed tests** where the assistant's every turn is stored for markers. `assistant.service.ts:7-12`.
13. **Answers kept on the device** through a reload, with a server rule that an older copy never wins and a capped,
    audited time credit for lost connection. `useAttempt.ts:63-100`.
14. **Everything per company is a setting with a default** (retention, proctor ratio, offline minutes, slot changes,
    appeal days, blind marking and so on). `settings-registry.ts:104-149`.
15. **Campus and centre tools in one product:** institutions, coordinator portal, duplicate merge, capacity plan,
    proctor planner, centre board, seat plan CSV, invigilator portal. `campus.controller.ts`; `centres.controller.ts`;
    `planner.controller.ts`.
16. **Integrity reports for reviewers:** collusion clusters, code similarity pairs, agreement over time, audited export.
    `integrity-reports.service.ts:6-30`.
17. **Employees as test-takers and result reuse** (My tests, reuse offer and withdraw).
    `attempt.controller.ts:46,66-77`.

### (b) Known gaps and limits written in the code or docs

- Face matching needs a model file that is not installed; the library is deliberately not a dependency until the
  licence question is answered, so every face check returns "no verdict". `face-embedder.service.ts:1-28`.
- Spoken answers, essays, code and files are always marked by a person (the AI only suggests). `marking.service.ts:16`.
- Translated questions can be authored (hi, ta, te only) but are not shown to candidates. See 1.6.
- 24 Settings 6.5 entries have no reader in the API: `asmt.action_matrix`, `ats_advance`, `attempts_hiring`,
  `attempts_training`, `bias_response`, `consent`, `cooldown`, `delivery_mode`, `device`, `exposure_cap`,
  `incident_sla`, `live_ratio`, `navigation`, `no_show_grace`, `readiness`, `release_elements`, `reminders`,
  `reschedule_cutoff`, `reschedules`, `review_workflow`, `room_scan`, `skills`, `timer`, `yx_proctors`. The page shows
  45 keys; the API registry has 21. Compare `packages/yx-ui/src/screens/settings/registry-g5-g6.ts:1229-1470` with
  `apps/api/src/org-structure/settings-registry.ts:104-149`.
- Per-test reliability and score-distribution charts are not built (`assessments-design-map.md:1203`).
- Known code shortcuts: collusion threshold fixed at 5 identical wrong answers (`integrity-reports.service.ts:11`);
  campus list shows the newest 2000 registrants (`campus.service.ts:247`); a person on two centres' lists signs in to
  the first (`invigilator-portal.service.ts:72`); two assistant questions at the same moment may pass the cap by one
  (`assistant.service.ts:64`).
- A hold set on a result is not a legal hold: evidence is kept only while an incident or appeal is open
  (`assessments-design-map.md:89`).
- Question images need alt text before approval; a test locks once published or started.
- Data in India and disaster recovery are plans, not running (`GO-LIVE-PLAN.md:41-45`).
- Designed but not live (guard list): `CandidateAppScreen` (phone or tablet candidate app), analytics home, ask
  analytics, dashboard builder (`design-live-guard.known.json:71-74`).
- Planned designs not built: T06 psychometric (all of it), T07 projects and live pair interview (only single-file
  code today), T08 secure client (SEB only today).
- The public walk-in registration page and several older components still use the older component set, not the kit
  (`apps/web/app/walk-in/[orgSlug]/page.tsx`). Orphan components still in the repo, used by no page:
  `apps/web/components/drives/DriveLiveBoard.tsx`, `DriveResults.tsx`, `CandidateReportPanel.tsx`,
  `QuestionAccuracyPanel.tsx`, `QuestionStatisticsPanel.tsx`.
- Design map `assessments-design-map.md` "What is live today" is out of date on isolation (see summary), on retention
  (now a company setting, not fixed 90 days), and on the nine not-live screens.

### (c) Old-engine actions still not reachable from the new screens

Checked by searching the new pages and shared hooks for each old route (`apps/web/app/yx`, `apps/web/lib/yx-*`,
`packages/yx-ui/src/screens/proctoring`). Restored since 9 Dec and now reachable: add tests to a drive, drive
sessions, list a test on the walk-in page (drive page, `drives/[id]/page.tsx:27-90`), unblock and proctoring bypass
(live console, `tests/[id]/live/page.tsx:94-95`).

Still not reachable:

1. Revoke a proctoring bypass: `POST attempts/:id/proctoring-bypass/revoke` (`attempts-admin.controller.ts:79`); no
   caller in the new live console.
2. Re-run the AI integrity analysis: `POST attempts/:id/reanalyze` (line 125) and AI insight regenerate (line 139).
   Only unused older hooks call them. The new incident page has no reanalyse button (map row 38).
3. Per-answer AI code review get and regenerate (`attempts-admin.controller.ts:145,151`): replaced by the marking
   suggestion; the older hook `apps/web/lib/hooks/useCodeGrading.ts` is not used by any page.
4. Raw proctoring event list for one attempt (`GET attempts/:id/proctoring-events`, line 24): only an unused hook.
5. Drive session results (`GET drives/:id/results`), delete a drive session (`DELETE drives/:id`), and show one
   session record (`GET drives/:id`): `drives.controller.ts:36-55`. Only the session roster (`/live`) is called.
6. Rename, change or delete a drive group, and link a drive to a job: `PATCH`/`DELETE walk-in-groups/:id`,
   `PATCH walk-in-groups/:id/job` (`walk-in-groups.controller.ts:41,52,69`).
7. Test results summary and question-accuracy report (`reports.controller.ts:27,34`): only the unused
   `QuestionAccuracyPanel`; item analysis covers per-question figures but not the old summary.
8. Duplicate one section inside a test (`POST exams/:id/sections/:sectionId/duplicate`, `exams.controller.ts:146`): no
   caller found.
9. Staff can still publish questions without review through `POST questions/:id/publish`
   (`questions.controller.ts:118`); the new bank uses the review queue (the older route is a bypass of review, not a
   missing screen).

Checked and fine (reachable today): resend, revoke, reinvite, extra time, CSV upload, copy test, unpublish, archive,
restore, release or hold a result, release all results of a test, compare, export CSV/XLSX/PDF, certificate download,
bulk upload of questions, AI question generation, pending-grading through the marking queue.

## 4. What I did not check

- I did not run, click or test anything. "Live" means a screen, an API route and a database table are wired in code and
  tests exist, not that I saw it work. The 9 Dec walk (`assessments-design-map.md:68-123`) was done in a browser by the
  earlier author; parts after that were only read.
- I did not read the kit story files for the 36 proctoring story groups one by one; the live-or-not decision comes
  from the guard list and from which pages import each screen.
- Whether the exam page works on a phone browser was not checked (no mobile-specific code was found).
