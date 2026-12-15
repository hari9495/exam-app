# YukthiX Assess against the market: the combined report (15 Dec 2026)

Answer 3337. This report combines four research files in this folder:

- **A** = `assess-deep-A-hiring-platforms-2026-12-15.md` (hiring test platforms). Its section 4A corrects its main table; 4A wins.
- **B** = `assess-deep-B-proctoring-2026-12-15.md` (proctoring vendors). Its section 7 audit corrects its big table; the audit wins.
- **C** = `assess-deep-C-certification-hr-suites-2026-12-15.md` (Pearson VUE style vendors, HR suites, India exam law).
- **D** = `assess-deep-D-yukthix-today-2026-12-15.md` (what YukthiX has today, read from the code).

Row numbers like "4.5" are the shared ids in `assess-deep-checklist.md`. A source tag like **[A-S7]** means source S7 in file A; every tag used here is listed with its link in section 11. Confidence on a source: H = page read, M = search snippet, L = third-party or vendor's own claim about rivals. Vendor numbers are their own claims, not proof.

Words used:
- **Live** (for YukthiX) = screen, API and database are wired in code and have tests. Nobody clicked it for this report (D section 4).
- **Proctoring** = watching a candidate during an online test (camera, screen, browser) to stop cheating.
- **Sponsor / exam owner** = the body that owns a certification exam (for example a software company's certificate). Pearson VUE delivers it for them.

---

## 1. The answer in 15 lines

1. YukthiX Assess is already a wide hiring-test product inside an HR suite: question bank with review, test builder, invitations, campus drives, slots, test centres with an invigilator portal, a live console, an integrity review with appeals, blind and double marking, certificates with a public check, and a candidate privacy centre (D section 1).
2. Its strongest side is **trust and fairness**: candidate appeals, two-person rules, a retention setting with deletion, DPDP-style consent that names the AI provider and country, and a fairness report. None of the 13 proctoring vendors shows a real appeal flow or a DPDP statement (B section 6).
3. Its weakest side is **what the candidate is tested with and watched by**: no ready-made test library, no psychometric tests, single-file coding only, no live pair interview, no audio checks, no live second camera, no own secure client, and the face-match model is not installed (D summary).
4. **Hiring tests for Indian companies:** we beat the HR suites easily (Darwinbox, Keka, greytHR, Freshteam only pass candidates to partners [C section 3]). Against HackerRank, Mettl, iMocha and HackerEarth we are level on process and behind on content, coding depth and AI interviews.
5. **Campus drives:** one of our best areas. Institutions, a college coordinator portal, a college report, duplicate merge, a capacity plan and a proctor planner are live. Research found no rival with a public college-facing result portal [A section 4A.2]. What we lack is proof of scale (no load test) and Indian-language candidate pages.
6. **Proctored high-stakes exams:** we are behind Mettl, Talview, Constructor and Honorlock. We take webcam snapshots and screen stills and check them with AI after the test; they offer live video, audio, a phone as a second camera and their own lockdown apps [B-S11, B-S13, B-S46].
7. **Certification (Pearson VUE style):** not in the race. No sponsor accounts, no paid booking, no retake waiting periods, no shared centre network (D rows 12.1 to 12.4). Pearson VUE sells a managed programme with people, not just software [C section 7.4].
8. **Government exams:** not a target, and a separate market with criminal liability under the Public Examinations Act 2024 (C section 5b).
9. **Best buyer today:** an Indian company already using YukthiX Hire that runs hiring tests and campus drives with its own staff, and cares about fair treatment and DPDP-careful data handling.
10. **Price:** A says a planned price of $1 an attempt is below every public figure except one school-level listing [A section 4A.5]. No public INR price list exists in our code yet (D row 11.1).
11. **Biggest quick wins:** show translated questions and Hindi candidate pages, install the face model, wire or hide the 24 settings with no API reader, and bring back the missing buttons.
12. **Biggest must-builds to compete:** a starter content library, data in India, a load test, ISO 27001, and project-style coding tasks.
13. **To beat proctoring vendors:** our own secure client, a live phone camera, audio checks and video record-and-review.
14. **Caution:** nothing was clicked for this report, there is no load test, and no customer has used it. "Live" means "wired and tested in code".
15. **Bottom line:** strong for in-suite hiring tests and campus drives; not yet ready to sell as high-stakes proctoring or certification.

---

## 2. Scorecard

One row per checklist group. "Best competitor" names the strongest public example found, with its source.

| # | Group | YukthiX status (D) | Best competitor and what they have | Verdict |
|---|---|---|---|---|
| 1 | Question bank and authoring | Review, second approver, duplicate check and versions live. AI drafts from a topic or a job description. CSV and Excel import. Hindi, Tamil and Telugu translations can be written but are **not shown to candidates**. No content library, no QTI import, no exposure control. | iMocha: 10,000+ tests, 300+ roles, 50+ languages [A-S18]. Eklavvya: setter, validator and moderator roles, 30+ Indian languages [A-S29]. HackerRank: scans the web for leaked questions [A-S7]. | **Behind** (content). Ahead on review process. |
| 2 | Test building | Sections, random pools, blueprint, build from a job description, AI-allowed tests live. No adaptive tests, no psychometrics, single-file code only, no live pair interview, no English speaking test. | HackerRank: projects, repo tasks, guarded AI assistant [A-S7, A-S8]. Codility: real-codebase tasks with Claude Code or Codex [A-S24]. Mettl: personality test reviewed by the British Psychological Society [A-S48]. | **Behind** |
| 3 | Delivery | Invitations, campus and walk-in drives, slots and booking, test centres with invigilator portal, answers kept on the device when offline, accommodations all live. Safe Exam Browser (SEB) only. No candidate app. Candidate pages English only. | Mettl: one drive across 200 test centres [A-S51]. Eklavvya: centre server on a laptop that runs with no internet [A-S44]. Constructor: 40 interface languages and a phone app [B-S13]. | **Level** (ahead on slots plus centres plus campus in one product; behind on languages) |
| 4 | Proctoring | Lockdown signals and screen checks live. Webcam snapshots checked by AI after the test. Phone used for check-in only. Face match inert. No audio, no live video, no overlay-tool detection. | Mettl: AI plus live proctors, audio, phone as second camera, own secure browser [B-S11]. Constructor: 1 proctor to up to 150 candidates, 150+ blocked apps, VM detection [B-S13]. Codility: finds apps hidden from screen capture [A-S23]. | **Behind** |
| 5 | Integrity review | Flags with evidence, AI narrative, two-person rule for invalidation, candidate appeal with a held result, retention setting with nightly deletion. | Constructor: a human confirms every flag [B-S13]. Honorlock: 365-day retention stated [B-S28]. No vendor shows a real candidate appeal [B section 6, point 2]. | **Ahead** |
| 6 | Marking and results | Auto and manual marking, rubrics, blind marking by default, double marking, moderation, agreement report, item analysis, fairness report, certificates with public check. No auto AI grading, no speech scoring, no norms, no badges. | Eklavvya: moderators and AI marking of handwritten sheets (75-80% claim) [A-S29]. Pearson VUE: item and test performance reports for exam owners [C-S41]. Item analysis is Unknown for all 11 hiring vendors in A. | **Ahead** (for hiring buyers) |
| 7 | Candidate experience | System check and practice test live. Consent screen and privacy centre live. Help = message the company's staff. English only. | Meazure/ProctorU: in-session chat, phone and tickets [B-S40]. Talview: "Need Help" button reaches a proctor [B-S46]. | **Level** (ahead on consent and privacy, behind on help and languages) |
| 8 | Integrations | Works inside YukthiX Hire (tests linked to jobs, auto-send on a hiring stage). Read-only public API, 3 webhooks. No other ATS, no LMS link, no write API. | Mettl: public webhooks and help pages for 7 ATS products [A-S47], LTI to 250+ LMS [A-S2]. Talview: SDK, REST, webhooks, LTI, open sandbox [A-S52]. | **Behind** (but being native in the HR suite is an advantage the standalone vendors lack) |
| 9 | Security and compliance | Database isolation per company, consent records, privacy centre, fairness report, biometric data with its own consent and deletion. No ISO 27001 or SOC 2. Data in India is planned, not running. | Xobin: SOC 2 I and II, ISO 27001, ISO 42001, DPDPA named [A-S35, A-S36]. Mettl: ISO 27001, SOC 2 Type 2, India hosting [A-S4]. | **Behind** (certificates); ahead on practice |
| 10 | Scale and reliability | No load test, no concurrency figure, no uptime promise. | Mettl: claims 200K proctored assessments in a day [B-S11]. DEXIT: claims 1 lakh+ seats per session [C-S15]. | **Behind** (unproven) |
| 11 | Pricing | Plans carry limits; AI credits enforced; per-attempt price decided (D18). No public INR price list yet. | HackerEarth: $8.25 to $13.30 per attempt from its public page [A-S63]. AutoProctor: from Rs 9 per attempt (earlier file, via B section 2). | **Level** (planned price is the lowest, but not public yet) |
| 12 | Certification and high stakes | None of the section 12 features. Public certificate check and two-person approval for large tests exist. | Pearson VUE: exam owner programme, paid booking, centres, palm-vein checks, forensics team [C-S3, C-S4, C-S40]. | **Not in the race** |

---

## 3. Where we are ahead

Strict rule: only things that are live today (D status Live) and that rivals do not show in public.

| # | What we have | Our evidence (D, spot-checked where marked) | Why rivals lack it |
|---|---|---|---|
| 1 | **Candidate appeal with a held result.** The candidate appeals inside a company window (default 7 days); evidence is kept while it is open; staff uphold or overturn with a reason. | `integrity-review.controller.ts:122-183`; `settings-registry.ts` `asmt.appeal_days` (checked) | No proctoring vendor shows a real appeal flow; institutions handle it [B section 6, point 2; B-S28, B-S32, B-S47]. Among hiring vendors only HackerEarth hints at "dispute handling" [A-S13]. |
| 2 | **Two-person rules.** Invalidating an attempt and refusing an ID check each need a second, different reviewer. Big tests need an approver. | `integrity-review.controller.ts:105-119` (checked); `id-review.controller.ts:51-67`; `asmt.high_stakes` (checked) | Row 5.2 is Unknown for almost every hiring vendor [A section 2.5]. Constructor has "designated reviewers" but no second-reviewer rule is described [B-S13]. |
| 3 | **Retention as a company setting** (30 to 365 days, default 30), nightly deletion, evidence held while a case is open, and the candidate can ask to erase. | `proctoring-retention.service.ts:1-20`; `asmt.retention` (both checked); `privacy.service.ts` | Only Honorlock (365 days) [B-S28], Integrity Advocate (24 hours) [B-S15] and Eklavvya (30 days) [A-S45] state a period. Mettl, Respondus and Proctorio do not [B section 6, point 3]. |
| 4 | **Consent said as it happens, plus a privacy centre.** The consent screen lists what is recorded and names the company's AI provider and its country; the agreement is stored with the notice version; guardian consent for under-18s; privacy centre with copy and erase. | `proctoring-consent.ts:6-25` (checked); `privacy.service.ts` | No proctoring vendor shows DPDP Act wording or India consent text [B section 6, point 10]. Xobin names the DPDPA, but on a legal-basis page, not a candidate flow [A-S36]. |
| 5 | **Fairness report.** Pass rates per group from voluntary self-description, hidden below a minimum group size, four-fifths rule finding (ratio under 0.8 is flagged), review workflow. | `fairness-rules.ts:20-32` (checked) | No vendor publishes adverse-impact reports [B section 6, point 1]; row 9.3 is Unknown or a bare claim for all hiring vendors [A section 2.7]. Note: ours is a report for the customer, not an independent audit of YukthiX. |
| 6 | **Marking integrity.** Blind marking by default, optional second marker, moderator when marks are far apart, agreement (kappa) report; the AI suggestion shows only after the person has marked, never for under-18s. | `marking.service.ts:9-12`; `integrity-reports.service.ts:14` (both checked) | Only Eklavvya shows moderators [A-S29]. Row 6.3 is Unknown for every other hiring vendor [A section 2.6]. |
| 7 | **Item analysis.** Share correct, point-biserial, distractor flags, miskey suspect, shown from 20 answers. | `item-analytics.service.ts` (checked) | Row 6.4 is Unknown for all 11 hiring vendors [A section 2.6]. Pearson VUE gives exam owners this, but as a managed service [C-S41]. |
| 8 | **Campus drives with a college portal.** Institutions with CSV import, a college coordinator link and read-only portal, college report, duplicate registrant merge, drive capacity plan, proctor planner. | `campus.controller.ts:70-135` (checked); `apps/web/app/campus/[token]` (checked); `planner.controller.ts` | "Nobody publishes bandwidth numbers or a college-facing result portal" [A section 4A.2]. HirePro has the best college analytics but no college copy is stated [A-S64]. Mettl's strength is on-ground service, not a portal [A-S50, A-S51]. |
| 9 | **Reconnect after a drop (remote tests).** Answers kept on the device through a reload, sent when the connection returns; an older copy never wins; time credit is capped and audited. | `useAttempt.ts:60-80` (checked); `asmt.offline_minutes`, `asmt.time_credit_cap` (checked) | Mettl needs a proctor to authorise resume [B-S43]; Proctorio support cannot re-enter a student after a timeout [B-S27]; HackerRank dropped offline tests in Apr 2026 [A-S8]. Caveat: Eklavvya's no-internet centre server is stronger for centres [A-S44]. |
| 10 | **Tests native inside an HR suite.** Tests linked to jobs and sent automatically on a hiring stage. | `hiring-board.service.ts:102` (D) | Darwinbox, Keka, greytHR, Freshteam, SuccessFactors Recruiting and Workday all use partners; greytHR allows one vendor and does not move the candidate on [C section 3]. Only Zoho has its own test builder, and no proctoring [C-S20a]. |

Strong, but cannot be compared (rivals do not publish it): forced row-level company isolation on every candidate and evidence table, also hidden from YukthiX support sessions (`202617z0000301_assessments_company_rls/migration.sql`, checked).

---

## 4. Where we are level

| What | Ours (D) | Who else has it |
|---|---|---|
| Question review before use, versions | Live | Eklavvya setter/validator/moderator [A-S29]; Meazure item workflow [B-S30] |
| AI drafts questions or a test from a job description | Live (drafts only) | Eklavvya syllabus-to-paper [A-S29]; TestGorilla AI interviews from a role [A-S21]; Zoho Recruit Zia [C section 3] |
| AI-allowed tests, every assistant turn stored | Live | HackerRank guarded/unguarded assistant [A-S7, A-S8]; Codility prompts kept [A-S24]. Still an opening against proctoring vendors [B section 6, point 6] |
| Browser lockdown signals (tab, paste, full screen, devtools) | Live | Almost everyone [A section 2.4, B section 2] |
| Screen sharing, multi-monitor, AI screen check about every 75 s | Live (stills only) | HackerRank screenshot every 15 s, one monitor [A-S9] |
| Phone check-in: QR, selfie, ID, 4 room photos, ID photos dropped after the decision | Live | Talview QR plus 360 room view [B-S46]; Pearson OnVUE room photos and greeter [C-S1]; PSI room video [C-S11] |
| AI flags never punish on their own; a person decides | Live | Codility "decision support" [A-S23]; Constructor, Integrity Advocate human confirms [B-S13, B-S14]; Pearson VUE [C-S1] |
| Code similarity, paste telemetry, collusion clusters | Live | HackerRank AI plagiarism model [A-S7]; HackerEarth vs web and others [A-S13]; Codility [A-S23] |
| Accommodations decided per item (extra time, breaks, screen reader, font) | Live; no accessibility standard claimed | HackerEarth WCAG 2.1 AA [A-S12]; Pearson approval before booking [C-S1] |
| Certificate with QR and public check | Live; no badges | HackerRank SkillUp [A-S8]; SpeedExam [A-S31]; Credly (Pearson) badges [C-S19] |
| System check and practice test | Live | HackerRank webcam pre-check [A-S8]; Talview diagnostics [B-S42] |
| Reports, compare candidates, CSV/XLSX/PDF export | Live | Most hiring vendors [A section 2.6] |
| Live console (pause, resume, message, end) for the company's own proctors | Live, but **no live video** | SpeedExam and Eklavvya chat, pause, end [A-S31, A-S30] |
| Proctor planner (shifts, capacity, ratio) | Live, for the company's own proctors | Constructor dispatcher [B-S13]; only Constructor publishes a ratio |

---

## 5. Where we are behind, or missing

Importance for Indian buyers: **High / Medium / Low**. Size: **S** (days), **M** (weeks), **L** (a month or more, or needs content or outside work).

| # | Missing | Who has it | Matters | Size |
|---|---|---|---|---|
| 1 | Ready-made content library (aptitude, English, core IT, role tests) | iMocha 10,000+ tests [A-S18]; Mettl about 100,000 questions [B-S35]; Xobin 3,400+ tests [A-S35]; TestGorilla 350+ [A-S20] | High | L |
| 2 | Candidate pages and questions in Indian languages | Eklavvya 30+ Indian languages [A-S29]; Mettl 20-27+ incl. Hindi [A-S5]; Constructor 40 [B-S13]; Integrity Advocate 65+ [B-S14] | High | M |
| 3 | Working automatic face match | Pearson VUE facial comparison [C-S1]; Talview mid-session face check [A-S34b]; TestGorilla selfie plus ID via Veriff [A-S22] | High | M |
| 4 | Data kept in India (running) | Mettl India hosting option [A-S4] | High | M |
| 5 | Load test and a public scale figure | Mettl 200K a day claim [B-S11]; Eklavvya 99.9% SLA claim [A-S29] | High (campus) | M |
| 6 | ISO 27001 / SOC 2 | Mettl [A-S4]; Xobin [A-S35]; Talview [A-S28]; HackerRank ISO 27001 [A-S10] | High (big companies) | L |
| 7 | Project and repo coding tasks | HackerRank [A-S8]; Codility [A-S24] | High (tech hiring) | L |
| 8 | Detection of hidden AI helper apps (Cluely type) | Codility desktop app [A-S23, A-S25]; claims by Honorlock, Talview, Proctorio, Mettl [B-S2, B-S9, B-S3, A-S3] (none independently tested) | High (tech hiring) | L |
| 9 | Psychometric and cognitive tests with norms | Mettl (BPS review) [A-S48, A-S49]; TestGorilla fact sheets [A-S69] | Medium | L |
| 10 | Live pair-programming interview | HackerEarth FaceCode [A-S15]; HackerRank [A-S7]; Codility [A-S24]; Xobin [A-S35] | Medium | M to L |
| 11 | AI interviewer | HackerRank Chakra, HackerEarth OnScreen, Talview Ivy, Glider [A section 4A.4] | Medium (trend; needs bias-audit care [A-S70]) | L |
| 12 | Own secure desktop client (app block-list, VM check) | Mettl kiosk [A-S3]; HackerRank Desktop App [A-S8]; HackerEarth Smart Browser [A-S13]; Constructor [B-S13] | Medium | L |
| 13 | Live second camera (phone) during the test | Mettl with disconnect alert [B-S11]; Respondus [B-S41]; Talview [B-S46]; Eklavvya [A-S45] | Medium | M |
| 14 | Audio monitoring | Mettl [B-S11]; HackerEarth [A-S13]; Glider [A-S55]; Eklavvya [A-S30] | Medium | M |
| 15 | Video record-and-review | Mettl [B-S11]; Talview [A-S26]; Codility (Premium) [A-S23]; Respondus three-video view [B-S6] | Medium (High for high-stakes) | L |
| 16 | Aadhaar / DigiLocker ID check | HackerEarth only [A-S13, A-S16]; Glider accepts Aadhaar as an ID type [A-S55] | Medium (High for government) | M |
| 17 | English speaking and writing test with AI scoring (CEFR) | iMocha AI-EnglishPro [A-S18]; Mettl SpeechX (M) [A-S42] | Medium (BPO and services hiring) | M to L |
| 18 | AI-written answer detection, typing patterns | HackerRank AI plagiarism model [A-S7]; HackerEarth typing analytics [A-S12]; Eklavvya typing-pattern LLM check [A-S29] | Medium | M |
| 19 | Item exposure control and leak checks | HackerRank leak scan [A-S7]; CodeSignal LeakSweep [A-S37] | Medium | M |
| 20 | Phone or tablet test delivery | HirePro Android [A-S38]; Constructor app [B-S13]; Integrity Advocate [B-S14] | Medium | M to L |
| 21 | Help line during the test | Meazure chat and phone [B-S40]; Honorlock 24/7 [B-S28] | Medium | M (needs people) |
| 22 | Accessibility conformance report | HackerEarth WCAG 2.1 AA [A-S12]; Honorlock 2026 ACR [B-S17] | Medium | M |
| 23 | Other ATS connectors, write API, more webhooks | Mettl webhooks and 7 ATS [A-S47]; HackerRank Workday, Greenhouse [A-S7]; Xobin [A-S35] | Medium (only if sold outside YukthiX) | M |
| 24 | Retake limits and waiting periods | Kryterion example (every attempt counts, waits apply) [C-S14] | Medium | S |
| 25 | LMS / LTI link | Mettl 250+ LMS [A-S2]; Honorlock LTI 1.3 [B-S29] | Low for hiring, Medium for colleges | M |
| 26 | QTI import | Respondus (QTI 1.x) [B-S31] | Low | S to M |
| 27 | Digital badges | Credly (Pearson) [C-S19] | Low | S to M |
| 28 | Adaptive testing | Nobody found in A (row 2.2 Unknown for all) | Low | L |

---

## 6. Things nobody does well (openings)

From B section 6 and A's gaps (A section 1 point 9, section 4A.2). **Covered** = we already have it live. **Partly** = some of it. **Could win** = no one has it and we could.

| # | Opening | Evidence nobody does it well | Our position |
|---|---|---|---|
| 1 | Real candidate appeal | [B section 6, point 2]; [A section 1, point 9] | **Covered** (live). Say it loudly on the website. |
| 2 | Plain retention rules | [B section 6, point 3] | **Covered** (company setting). Publish our default. |
| 3 | College-facing result portal | [A section 4A.2] | **Covered** (coordinator portal and college report). |
| 4 | Item analysis for hiring tests | Row 6.4 Unknown for all of A | **Covered**. |
| 5 | Reconnect after a drop | [B section 6, point 8] | **Covered** for remote tests. |
| 6 | Open-book and AI-allowed tests recorded and scored | [B section 6, point 6] (proctoring vendors); HackerRank and Codility do it [A-S7, A-S24] | **Covered**; ahead of proctoring vendors, level with HackerRank and Codility. |
| 7 | India fit: DPDP statement, India consent text, Aadhaar handling | [B section 6, point 10] | **Partly** (consent live; no Aadhaar; India hosting not running). **Could win.** |
| 8 | Published false-flag and bias numbers | [B section 6, point 1] | **Partly** (fairness report per customer; no published audit of our own AI flags). **Could win.** |
| 9 | Clear public price per attempt in INR | [B section 6, point 12]; [A section 4A.5] (no INR rate card from any vendor) | **Could win** (price decided, not public). |
| 10 | Live proctor ratio and wait time stated | [B section 6, point 7] | **Partly** (planner uses a ratio, default 12). **Could win** by publishing it. |
| 11 | Accessibility depth | [B section 6, point 9] | **Partly** (accommodations live, no conformance report). Could win with an audit. |
| 12 | Phone camera without an app, with an offline fallback | [B section 6, point 13] | **Partly** (phone check-in is browser-only, no app). Could win if extended to a live camera with later upload. |
| 13 | Review speed stated | [B section 6, point 11] | Unknown for us; AI review runs when the test is settled. Could publish once measured. |
| 14 | Bandwidth numbers for campus drives | [A section 4A.2] | **Partly** (offline minutes setting). Could publish after a test. |
| 15 | Proof that AI-helper blocking works | [B section 6, point 4] | Not covered. Hard to win; needs our own client and an outside test. |
| 16 | Second-device voice AI detection | [B section 6, point 5] | Not covered. Nobody solves it. Not worth chasing now. |
| 17 | Adaptive tests, public second-camera practice | [A section 1, point 9] | Not covered. Low priority. |

---

## 7. Problems found in our own product

From D, with my spot-checks (section 10). Each gets a plain fix.

| # | Problem | Evidence | Plain fix |
|---|---|---|---|
| P1 | **24 Settings 6.5 entries have no reader in the API.** The page shows 45 keys; the API knows 21. A company can change them and nothing happens. | D section 3(b). I checked 8 of them (`ats_advance`, `cooldown`, `exposure_cap`, `room_scan`, `yx_proctors`, `no_show_grace`, `attempts_hiring`, `device`): 0 hits in `apps/api/src` and `apps/exam-runtime/src`. | Wire each one, or mark it "Coming" and make it read-only until it is built. Add a guard test: every key on the page must have an API reader or a "Coming" mark. |
| P2 | **Translated questions are not shown to candidates.** Hindi, Tamil and Telugu can be written and approved but the exam runtime never reads them. | D row 1.6; `grep translation` in `apps/exam-runtime/src` (non-test): no hit (checked). | Let the candidate pick a language at the start; the runtime serves the approved translation and falls back to English. |
| P3 | **Candidate pages are English only.** | D row 3.9; no locale code in `apps/web/app/(candidate)` (checked). | Put candidate pages on the same text system as staff screens; Hindi first, then Tamil and Telugu. |
| P4 | **Face match is inert.** The model file is not installed and the runtime package is deliberately not a dependency (licence question and a security advisory), so every face check returns "no verdict". | `face-embedder.service.ts:1-30` (checked). | Decide the licence, or pick a model with a clear commercial licence; install; calibrate thresholds before raising the mismatch level. Until then do not sell face match. |
| P5 | **ID check is human only.** No automatic match of the ID photo to the selfie. | D row 4.5. | After P4, show an automatic match score to the reviewer as a hint; the person still decides. |
| P6 | **Old actions not reachable from the new screens:** revoke a proctoring bypass, re-run AI analysis, regenerate AI insight, per-answer AI code review, raw event list, drive session results and delete, rename or delete a drive group and link it to a job, the old results summary and question-accuracy report, duplicate a section. | D section 3(c). I confirmed the `proctoring-bypass/revoke` and `reanalyze` routes exist (`attempts-admin.controller.ts:79,125`) and have no caller in `apps/web` or `packages/yx-ui` (checked). | Add "Revoke excuse" to the live console and "Re-run AI check" to the incident page. Decide for the rest: add a button or delete the route and its orphan components. |
| P7 | **Starter packs setting is on by default but there is no content.** | `asmt.packs` default `aptitude,english,core_it` (checked); no pack model (D row 1.2). | Turn the default off or hide the setting until B1 exists. |
| P8 | **Exposure % column is sample data only.** | D row 1.7. | Remove it from the live screen until item exposure (B10) is built. |
| P9 | **Retake limits and waiting periods are design only.** | D row 12.4. | Enforce `asmt.cooldown` and `asmt.attempts_*` (part of A7). |
| P10 | **No test results on the Hire candidate profile; "advance after a pass" has no reader.** | D rows 6.5, 8.1. | Add a results panel to the candidate profile and wire `asmt.ats_advance`. |
| P11 | **Public walk-in registration page and some components still use the old style; 5 orphan components.** | D section 3(b). | Rebuild the walk-in page from the kit; delete the orphans. |
| P12 | **Known code shortcuts:** collusion threshold fixed at 5; campus list shows newest 2,000; an invigilator on two centres signs in to the first; two assistant questions at once may pass the cap by one. | D section 3(b). | Make the threshold a setting; page the campus list; let the invigilator choose the centre; count assistant turns in one database step. |
| P13 | **Per-test reliability and score-distribution charts not built.** | D row 6.4. | Add them to the test's results page. |
| P14 | **Exam page on a phone browser was never checked.** | D section 4. | Check it; many Indian campus candidates use phones. |
| P15 | **Data in India and disaster recovery are plans only.** | D row 9.2. | Follow `GO-LIVE-PLAN.md`; this is B2. |
| P16 | **Design map is out of date** on isolation, retention and not-live screens. | D section 3(b). | Update `assessments-design-map.md` "What is live today". |

Two corrections to D found while spot-checking:
- D section 3(c) item 9 says staff can still publish questions without review through `POST questions/:id/publish`. **Not true.** The route exists, but `questions.service.ts:426-431` writes an audit row `question.publish_refused` and always refuses with a conflict. It is dead code, not a bypass. Fix: delete the route.
- D list (a) item 6 says AI flags are "capped at medium". **Mostly true.** Face mismatch, webcam AI and background-app flags are medium, but the AI screen check's `remote_access_suspected` is **high** (`proctoring-severity.ts`). None of them is on the strike list, so the "never auto-punish" claim holds. Decide whether one AI remote-access flag should push an attempt to "high concern".

---

## 8. Suggested build list for the founder to choose from

Answer with ids, for example "build A1, A2, B1". Sizes as in section 5.

### (A) Fix what we have

- **A1** Wire or mark "Coming" the 24 Settings 6.5 entries with no API reader, plus a guard test. Why: settings that do nothing break trust. **M**
- **A2** Show approved Hindi, Tamil and Telugu questions to candidates, with a language choice at the start. Why: the work is done but candidates never see it. **M**
- **A3** Candidate pages in Hindi, then Tamil and Telugu. Why: campus candidates; rivals offer 20 to 65 languages. **M**
- **A4** Settle the face-model licence, install it, calibrate face match; then show an ID-to-selfie match hint to reviewers. Why: face match is advertised in screens but returns nothing. **M**
- **A5** Bring back "Revoke excuse" and "Re-run AI check"; decide button-or-delete for the other old routes; delete the dead publish route and orphan components. Why: staff cannot undo an excuse today. **S**
- **A6** Turn off or hide the starter-packs setting and the sample exposure column until the real features exist. Why: no fake features on live screens. **S**
- **A7** Enforce retake limits and waiting periods. Why: needed for hiring rules and later for certification. **S**
- **A8** Test results panel on the Hire candidate profile, and "advance after a pass". Why: hiring managers do not see results where they work. **S**
- **A9** Rebuild the public walk-in registration page from the kit. Why: it is the first page a campus candidate sees. **S**
- **A10** Fix the four code shortcuts (collusion threshold, campus list paging, invigilator centre choice, assistant cap). Why: they break at campus scale. **S**
- **A11** Per-test reliability and score-distribution charts. Why: completes item analysis, a lead we hold. **S**
- **A12** Check and fix the exam page on phone browsers. Why: never checked; phone-first candidates. **M**
- **A13** Update the assessments design map. Why: it misleads the next builder. **S**

### (B) Must-have to compete for hiring tests in India

- **B1** Starter content library: aptitude, English and core IT packs first, then role-ready tests. Why: every rival sells a library; we sell an empty bank. **L**
- **B2** Data kept in India, production and disaster recovery running. Why: DPDP-careful buyers ask; Mettl offers it. **M**
- **B3** Load test for a large campus drive, a published figure and a status page. Why: campus buyers ask "how many at once"; failures become news [C section 7.3]. **M**
- **B4** ISO 27001 first, then SOC 2 Type 2. Why: big companies require it; Mettl and Xobin show it. **L** (process and audit, little code)
- **B5** Project and repo coding tasks (T07 part 1). Why: tech hiring has moved past single-file tasks. **L**
- **B6** Live pair-programming interview (T07 part 2). Why: standard in HackerEarth, HackerRank, Codility. **M to L**
- **B7** Aptitude and cognitive tests first, then personality with norms (T06). Why: Indian campus and BFSI hiring use aptitude; Mettl has a reviewed personality test. **L**
- **B8** English speaking and writing test with AI suggestion and a CEFR rubric (T01 B14). Why: services and BPO hiring. **M to L**
- **B9** AI-written answer and typing-pattern signals for essays and code. Why: rivals flag LLM text; we only flag pastes. **M**
- **B10** Item exposure counts, a cap, and a leak check. Why: protects the library once it exists. **M**
- **B11** Write API (create invitations), more webhooks; outside ATS connectors only if we sell Assess on its own. Why: big customers automate. **M**
- **B12** AI interviewer with human review and a published bias-audit summary (optional, trend). Why: now standard in A; needs legal care for US or EU candidates [A-S70]. **L**

### (C) To win against proctoring vendors

- **C1** Own secure desktop client (T08): app block-list, VM and virtual-camera checks, hidden-overlay detection. Why: SEB cannot catch Cluely-type tools. **L**
- **C2** Live phone camera during the test, built on the phone check-in, with a disconnect alert. Why: Mettl, Respondus, Talview, Eklavvya have it. **M**
- **C3** Audio checks (voice, more than one voice, muted mic) as flags for review. Why: most proctoring vendors have it. **M**
- **C4** Video record-and-review: webcam, screen and phone played together on one timeline. Why: snapshots are weak evidence in an appeal. **L**
- **C5** Live video in the console for the company's proctors. Why: our console has no video today. **M to L**
- **C6** Aadhaar / DigiLocker ID check with masking and consent. Why: only HackerEarth has it; India fit opening. **M**
- **C7** Publish our trust facts: retention, appeal flow, proctor ratio, false-flag method, review time. Why: nobody publishes these; costs little. **S**
- **C8** Accessibility audit and a published conformance report (WCAG 2.1 AA). Why: rivals are weak here. **M**
- **C9** LTI 1.3 for colleges and LMS users. Why: universities buy proctoring through the LMS. **M**
- **C10** Paid YukthiX proctor service (`asmt.yx_proctors`). **Waits for the billing work** (answer 3232). **L** (people and product)

### (D) Certification / Pearson VUE style

Answer 3336: parts with no payment come after the Builder 1 queue; paid parts go with plans and billing.

- **D1** Exam-owner (sponsor) workspace: own rules, branding, eligibility, no-test list. No payment. **L**
- **D2** Owner policy settings: reschedule and cancel windows, no-show rule, retake wait, attempts, ID rules (builds on A7). No payment. **M**
- **D3** Candidate account with legal name matched to ID, and accommodation approval before booking. No payment. **M**
- **D4** Check-in window and a greeter step: a person approves ID and room photos before start (builds on phone check-in). No payment. **M**
- **D5** Disconnect rules: resume limits and a three-drops rule. No payment. **S to M**
- **D6** Results for certification: scaled score, topic diagnostics, certificate expiry, revoke and renew, Open Badges. No payment. **M**
- **D7** Exam forms with versions and unscored pilot items; answer-pattern forensics (very fast answers, proxy patterns). No payment. **L**
- **D8** Owner dashboard: bookings, pass rates, incidents. No payment. **M**
- **D9** Shared registry of partner test centres. No payment. **L**
- **D10** Paid booking: UPI and card, GST invoice, receipts, refunds by owner rules, vouchers. **Waits for billing.** **L**
- **D11** Note, not code: owners buy a managed programme (programme manager, policy templates, support team) [C section 7.4]. Decide who would do that.

### (E) Government exams under the Public Examinations Act 2024

This is a **separate market with legal duties**. The Act covers UPSC, SSC, railway boards, IBPS, central ministries, NTA and notified bodies; a "service provider" includes sub-contractors. Not reporting an incident is an offence; the 2026 amendment raises the service-provider fine to Rs 5 crore and an 8-year bar (M, assent date not confirmed) [C-S23, C-S24, C-S25]. Talk to a lawyer before building any of this.

- **E1** Decide whether to enter at all (legal review, insurance, a named compliance owner). **S** (decision; big risk)
- **E2** Immediate incident reporting to police and the exam authority, with an escalation clock and audit trail (C L1, L2). **M**
- **E3** Venue-in-charge, centre coordinator and Regional Officer roles with Form 1 and Form 2 reports, roll-up and review access (C L3 to L5). **M**
- **E4** Approved centre list; any venue change needs written approval on record (C L6). **S**
- **E5** Computer-based paper flow: encrypted server to centre server to candidate machines, time release, access logs; a centre server that runs without internet (C L7; Eklavvya pattern [A-S44]). **L**
- **E6** Checklist for the 14 areas of the National Recruitment Agency's computer-test norms, once notified (C L8). **M**
- **E7** Biometric registration and check-in (fingerprint or Aadhaar face match) (C L9). **L**
- **E8** Evidence preservation and police export; retention set with counsel (C L10). **M**
- **E9** Sub-contractor and personnel register with contract terms (C L11). **S**
- **E10** Roll-number lists, state-wise centre allocation, answer-key challenge window, on-screen marking (C section 5, item 44). **L**

---

## 9. Questions for the founder

1. **Which buyer do we sell Assess to first?** Recommended: Indian companies on YukthiX Hire, for hiring tests and campus drives. Not universities' proctoring, not certification, not government, until A and B are done.
2. **Who writes the starter content (B1)?** Recommended: AI drafts reviewed by paid subject experts through our own review queue, starting with the three packs already named (aptitude, English, core IT). Buying a content licence is the alternative if speed matters more.
3. **Face model (A4): settle the current licence question, or switch to a model with a clear commercial licence?** Recommended: switch if the current answer is not clear soon; keep the human ID review either way.
4. **Own secure client (C1): build it, or stay on Safe Exam Browser?** Recommended: stay on SEB until A and B are done; then build C1, because hidden AI helper apps are the top cheating trend [A section 1, point 10].
5. **AI interviewer (B12): build now?** Recommended: not now. It needs a bias audit and human review before any US or EU candidate [A-S70]; revisit after B.
6. **Order for the no-payment certification parts (D)?** Recommended: D2, D4 and D6 first, because they also help hiring tests; D1, D7, D8, D9 after.
7. **Government exams (E): enter?** Recommended: no for now. It is a separate market with criminal liability and heavy on-ground work; revisit only with a partner and counsel.
8. **ISO 27001 (B4): start now?** Recommended: yes, start alongside data-in-India (B2), because both take months and large buyers ask for them first.

---

## 10. How sure we are

### Confidence notes
- **YukthiX side:** read from code on `test/yukthix-main` at `c9f1fece1`; nothing was run or clicked (D section 4). "Live" means wired with tests, not seen working.
- **Competitor side:** public pages only, no trials. Many cells are Unknown, which means "not found in public", not "No" (A, B, C headers).
- **Vendor marketing:** scale, accuracy and "we block AI tools" statements are the vendors' own claims.

### Claims I spot-checked in the code (read only)
Confirmed:
- Company isolation migration `202617z0000301_assessments_company_rls` exists and forces row-level security.
- Face embedder is inert: model path is a setting; `onnxruntime-node` deliberately not installed (`face-embedder.service.ts`).
- Exam runtime has no translation code outside tests.
- Candidate pages have no language code; staff `yx-i18n` is not used there.
- Consent text names the AI provider and its country (`proctoring-consent.ts`).
- No AI flag is on the strike list (`proctoring-severity.ts`); see the correction about "high" in section 7.
- Appeal routes and `asmt.appeal_days` (default 7); second-reviewer route for invalidation.
- Retention setting 30 to 365 days (default 30) with hold for held results.
- 8 of the 24 "no reader" settings have 0 hits in API and runtime.
- `asmt.packs` setting exists with all three packs on by default.
- `proctoring-bypass/revoke` and `reanalyze` routes exist with no caller in `apps/web` or `packages/yx-ui`.
- `MediaRecorder` is used only for spoken answers (no video recording); no Cluely, Aadhaar, DigiLocker or LTI code in Assess.
- SEB config file and Config Key check; answers kept on the device; assistant turns stored; phone check-in drops ID photos.
- Campus coordinator routes and pages; invigilator portal page; the 4 not-live Proctoring screens in the guard list.
- Code similarity thresholds 0.70 and 0.85; item analysis with point-biserial, distractor and miskey flags; blind marking by default, AI suggestion after the human mark; kappa target 0.7; four-fifths rule at 0.8.
- Public API has GET routes only.

Corrected: the question publish "bypass" (it refuses) and "AI flags capped at medium" (one is high). Both are in section 7.

Not checked: the other 16 "no reader" settings, the kit story files, and anything at run time.

### Main Unknowns
- For every hiring vendor: adaptive tests, item analysis and candidate appeals [A section 4A.1].
- Mettl retention period and DPDP text; Talview data region and uptime; iMocha API and retention; Glider retention [A section 4A.1].
- Proctor ratios for everyone except Constructor [B section 6, point 7].
- Pearson VUE owner portal screens, retake-rule set-up and owner pricing; Prometric forensics; TCS iON current centre count [C final note].
- Whether the National Recruitment Agency has notified its computer-test norms; Gazette date of assent for the 2026 amendment [C final note].
- For us: real concurrency, behaviour on phone browsers, review speed, and whether the planned $1 an attempt price holds (it comes from A section 4A.5, not from code).

### Vendor claims we could not verify
- Mettl: 200K proctored assessments in a day, 2,000+ proctors in a day, 98% accuracy, blocking of AI tools (blog only) [B-S11, B-S12, A-S3].
- Honorlock, Proctorio, Talview: blocking Cluely and hidden overlays; no independent test found [B section 6, point 4].
- Codility: hidden-app detection works; a G2 reviewer says a cheater got through [A-S25].
- Eklavvya: 50M assessments, 99.96% accuracy, 75-80% handwritten OCR accuracy, 99.9% SLA [A-S29].
- Constructor: 10,000+ simultaneous sessions, 90% accuracy [B-S13].
- DEXIT: 237+ centres and 1 lakh+ seats per session [C-S15].
- HackerRank Chakra: 500,000 beta interviews, 70-80% fewer flags [A-S62].
- iMocha SOC 2 II and ISO 27001 (its own pages conflict) [A-S18]; HackerRank SOC 2 type (sources conflict) [A-S10].
- Glider "now part of Findem" (page title only) [A-S56].
- Eduquity blacklisting reports (opinion sites, L) [C-S17].
- Market figure: cheating signals in 38.5% of interviews (one study via a blog, L) [A-S41].
- Ignored as unverified: a claimed "$1.2B student data settlement" (B section 1, point 6).

---

## 11. Sources used in this report

All links copied from the input files. Read on 15 Dec 2026 by the researchers.

### From file A (hiring platforms)
| Tag | Link | Conf. |
|---|---|---|
| A-S1 | https://mettl.com/online-remote-proctoring/ | H |
| A-S2 | https://mettl.com/semester-exam-tool/ | H |
| A-S3 | https://blog.mettl.com/assessment-integrity-generative-ai/ | H |
| A-S4 | https://mettl.com/information-security-features/ | H |
| A-S5 | https://mettl.com/en/skills-assessment-test/ ; https://integrations.greenhouse.com/partners/mercer-mettl | M |
| A-S7 | https://hackerrank-knowledge-base.help.usepylon.com/articles/8142080826-july-2026-release-notes | H |
| A-S8 | https://hackerrank-knowledge-base.help.usepylon.com/articles/4368819843-april-2026-release-notes | H |
| A-S9 | https://hackerrank-knowledge-base.help.usepylon.com/articles/5663779659-proctor-mode | H |
| A-S10 | https://www.hackerrank.com/trust/ ; https://sprinto.com/customers/hackerrank/ | M |
| A-S12 | https://help.hackerearth.com/release-notes-march-7-2026 | H |
| A-S13 | https://www.hackerearth.com/recruit/features/proctoring | H |
| A-S15 | https://itbrief.com.au/story/hackerearth-launches-ai-interview-tool-for-technical-hiring | M |
| A-S16 | https://help.hackerearth.com/photo-id-verification | M |
| A-S18 | https://www.imocha.io/products/skills-assessment | H |
| A-S20 | https://www.testgorilla.com/blog/talent-assessment-tools-anti-cheating/ | H |
| A-S21 | https://support.testgorilla.com/hc/en-us/articles/46569751180699 ; https://support.testgorilla.com/hc/en-us/articles/48961098742299 | M |
| A-S22 | https://support.testgorilla.com/hc/en-us/articles/44321353666715-ID-Verification | M |
| A-S23 | https://www.codility.com/1p/codility-proctoring-integrity/ | H |
| A-S24 | https://www.codility.com/1p/codility-technical-assessments-with-full-ai-control/ | H |
| A-S25 | https://support.codility.com/hc/en-us/articles/46432701207569-Introducing-Device-Integrity ; https://www.codility.com/1p/cheating-apps-detection/ | M |
| A-S26 | https://www.talview.com/en/why-talview | H |
| A-S28 | https://www.talview.com/compliance ; https://www.talview.com/gdpr | M |
| A-S29 | https://www.eklavvya.com/ | H |
| A-S30 | https://www.eklavvya.com/remote-proctoring/ | H |
| A-S31 | https://speedexam.net/online-test-platform.html | H |
| A-S34b | https://www.sap.com/uk/products/hcm/partners/talview-inc-ivy-interviewing-agent-and-alvy-proctoring-agent.html | M |
| A-S35 | https://www.xobin.com/ | H |
| A-S36 | https://xobin.com/trust-and-security-whitepaper ; https://xobin.com/news/xobin-iso-42001-certified/ | M |
| A-S37 | https://codesignal.com/cheating-and-fraud/ | M |
| A-S38 | https://www.g2.com/products/hirepro-proctoring/discuss ; https://www.capterra.com/p/251906/HirePro-Proctoring/ | M/L |
| A-S41 | https://agentmarketcap.ai/blog/2026/04/18/ai-cheating-detection-leetcode-hackerrank-technical-interview-collapse | L |
| A-S42 | https://mettl.com/test/ai-agility-test/ ; https://newsbytes.ph/?p=87502 | M |
| A-S44 | https://www.eklavvya.com/exam-center-based-assessments/ | H |
| A-S45 | https://help.eklavvya.com/a/360-degree-proctoring/ | H |
| A-S47 | https://support.mettl.com/portal/en/kb/articles/api-integration-with-mettl ; https://support.greenhouse.io/hc/en-us/articles/360052385751-Mercer-Mettl-integration | M |
| A-S48 | https://blog.mettl.com/bps-certification | H |
| A-S49 | https://blog.mettl.com/psychometric-property-reliability-validity/ | M |
| A-S50 | https://mettl.com/campus-hiring/campus-selection/ | H |
| A-S51 | https://www.casestudies.com/company/mercer-mettl/case-study/content-and-on-ground-support-for-techical-hiring | H |
| A-S52 | https://www.talview.com/proctoring-infrastructure | H |
| A-S55 | https://glider.freshdesk.com/support/solutions/articles/70000676887-live-interviews-proctoring-settings | H |
| A-S56 | https://glider.ai/?p=47402 ; https://glider.ai/what-is-ai-proctoring-hiring-guide/ | M |
| A-S62 | https://techcrunch.com/2026/10/05/hackerranks-ai-interviewer-offers-a-glimpse-into-what-job-interviews-could-become/ | M |
| A-S63 | https://www.hackerearth.com/recruit/pricing-country-switch | H |
| A-S64 | https://hirepro.in/college-hiring-workflows/ | H |
| A-S69 | https://www.testgorilla.com/test-library/cognitive-ability-tests/verbal-reasoning-test/facts/ | M |
| A-S70 | https://techcrunch.com/2023/07/05/nycs-anti-bias-law-for-hiring-algorithms-goes-into-effect/amp ; https://resources.rework.com/libraries/ai-for-hr/ai-hiring-laws | M/L |

### From file B (proctoring vendors)
| Tag | Link | Conf. |
|---|---|---|
| B-S2 | https://honorlock.com/blog/what-is-cluely-how-to-block-it/ | H |
| B-S3 | https://proctorio.com/about/blog/how-proctorio-blocks-cluely | H |
| B-S6 | https://services.gvsu.edu/TDClient/60/Portal/KB/PrintArticle?ID=27660 ; https://www.siue.edu/its/news/2026/05/respondus-second-camera.shtml | M |
| B-S9 | https://www.talview.com/en/stop-cluely-cheating | H |
| B-S11 | https://mettl.com/online-remote-proctoring/ | H |
| B-S12 | https://mettl.com/information-security-features/ ; https://pages.mettl.com/gdpr-readiness | M |
| B-S13 | https://constructor.tech/products/learning/proctor | H |
| B-S14 | https://www.integrityadvocate.com | H |
| B-S15 | https://d2l.com/blog/d2l-integrity-advocate-partnership ; https://www.gartner.com/reviews/product/integrity-advocate-1274243495 | M |
| B-S17 | https://kb.wisc.edu/113392 ; https://honorlock.com/wp-content/uploads/2026/07/Honorlock_ACR_Instructor_August_2026.pdf | M |
| B-S27 | https://services.pitt.edu/TDClient/33/Portal/KB/ArticleDet?ID=2272 | H |
| B-S28 | https://honorlock.com/faculty-student-faq | H |
| B-S29 | https://honorlock.com/pricing/ | M |
| B-S30 | https://www.meazurelearning.com/exam-technology/meazure-exam-platform | H |
| B-S31 | https://web.respondus.com/he/respondus/ | H |
| B-S32 | https://web.respondus.com/monitor-review | H |
| B-S35 | https://mettl.com/computer-based-tests/ ; https://mettl.com/coding-platform | M |
| B-S40 | https://ecampus.uconn.edu/?p=2595 | H |
| B-S41 | https://services.gvsu.edu/TDClient/60/Portal/KB/ArticleDet?ID=27679 | H |
| B-S42 | https://docs.talview.com/candidates/system-diagnostics/talview-secure-browser-tsb-compatibility/tsb-platform-compatibility-and-system-requirements | M |
| B-S43 | https://support.mettl.com/portal/en/kb/articles/proctoring-basics-23-6-2020 | H (dated 2020) |
| B-S46 | https://docs.talview.com/candidates/system-diagnostics/proctoring-onboarding/proctored-assessment-onboarding-guide | H |
| B-S47 | https://help.ccis.edu/TDClient/117/Portal/KB/Article/24786/Integrity-Advocate-Issues-With-Proctored-Exam | H |

### From file C (certification, HR suites, India law)
| Tag | Link | Conf. |
|---|---|---|
| C-S1 | https://learn.microsoft.com/en-us/certifications/online-exams | H |
| C-S3 | https://www.pearsonvue.com/us/en/test-owners/secure.html | H |
| C-S4 | https://www.pearsonvue.com/gb/en/about/news/highlights/behind-every-credential.html | H |
| C-S11 | https://www.psiexams.com/test-takers/online-proctoring-guide/ | H |
| C-S14 | https://support.kryterion.com/llms.txt ; https://support.google.com/cloud-certification/answer/10220719?hl=en | M |
| C-S15 | https://www.dexitglobal.com/ | H (vendor claims) |
| C-S17 | https://www.inventiva.co.in/stories/eduquity-why-the-government-is-allowing-the-persistent-presence-of-a-blacklisted-company-in-indias-examination-system/ | L |
| C-S19 | https://info.credly.com/credly-frequently-asked-question | M |
| C-S20a | https://help.zoho.com/portal/en/kb/people/administrator-guide/learning-management-system-lms/courses-in-lms/articles/online-test | H |
| C-S23 | https://indiankanoon.org/doc/83526718/ | H |
| C-S24 | https://www.staffnews.in/2024/06/public-examinations-prevention-of-unfair-means-rules-2024.html ; https://www.scconline.com/blog/?p=325082 | M |
| C-S25 | https://www.prsindia.org/billtrack/the-public-examinations-prevention-of-unfair-means-amendment-bill-2026 | M |
| C-S40 | https://www.pearsonvue.com/ca/fr/test-owners/manage.html | H |
| C-S41 | https://www.pearsonvue.com/us/en/test-owners/develop.html | H |

Section references without a tag (for example "C section 3", "A section 4A.2") point to the summary tables in that file; their own sources are listed there.
