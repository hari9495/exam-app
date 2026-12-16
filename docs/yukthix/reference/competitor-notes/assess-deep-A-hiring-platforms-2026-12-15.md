# Assess deep research, Group A: hiring assessment platforms (15 Dec 2026)

Researcher: Group A. Only public pages were used. No sign-ups, trials, demos, forms or downloads. Built on top of `research-proctoring.md` (Sept 2026) and `pricing-assessment.md`; those are cited as **[P]** and not repeated in full.

How to read the cells: **Yes / Partly / No / Unknown**, then a few words, then a source tag like [S7]. Each tag is listed in section 5 with its URL and a confidence: **H** = I fetched the page itself, **M** = search snippet of the named page, **L** = third-party or competitor claim. **Unknown means "not found on a public page I could read".** It does not mean "No". Vendor marketing numbers are claims, not proof.

Columns: **Mettl** = Mercer Mettl, **HR** = HackerRank, **HE** = HackerEarth, **iM** = iMocha, **TG** = TestGorilla, **Cod** = Codility, **Tal** = Talview, **Ekl** = Eklavvya, **SpX** = SpeedExam, **Gld** = Glider AI, **Xob** = Xobin. Extra vendors (thin coverage, see 3.12 to 3.14): **CS** = CodeSignal, **HP** = HirePro, **Ada** = Adaface.

**Second pass (same day):** section 4A holds new findings from help centres, API docs and case studies, campus drives, psychometrics, AI interviewers and pricing. **Where 4A.1 differs from the big table in section 2, 4A.1 wins.**

---

## 1. Summary (10 lines)

1. **Best on anti-AI-cheating tools:** Codility (Desktop App finds apps hidden from screen capture, Device Integrity, typing-pattern check) [S23, S25], and HackerRank (Jul 2026: wider list of AI apps in screenshots, gaze detection in limited release) [S7]. Mettl and Talview both claim overlay (Cluely-type) blocking, but only in blog text [S3, S27].
2. **Best for AI-allowed tests:** HackerRank (guarded and unguarded AI Assistant, AI notice, AI-fluency score) [S7, S8] and Codility (AI on or off per task, every prompt kept, Claude Code and Codex tasks) [S24].
3. **Best for Indian exams at scale:** Mettl (claims 200K proctored assessments in a day, 2,000+ live proctors, dual camera, LTI to 250+ LMS) [S1, S2] and Eklavvya (centre mode with exam nodes in India, 30+ Indian languages, AI grading of handwritten sheets, CERT-In) [S29, S30].
4. **Only vendor with a public Aadhaar/DigiLocker ID check:** HackerEarth [S13, S16]. Nobody else showed one.
5. **Agentic AI interviewers are now standard:** HackerRank Chakra, HackerEarth OnScreen (launched 14 Apr 2026), Talview Ivy, Xobin, Glider, TestGorilla, iMocha [S7, S15, S26, S35, S34, S21, S19].
6. **Identity and deepfake checks are the new add-on:** Glider ID Verify, TestGorilla ID check via Veriff (Dec 2025/Jan 2026), Codility gov-ID (Premium), HackerEarth DigiLocker [S34, S22, S23, S13].
7. **Broadest compliance list:** Xobin (SOC 2 I and II, ISO 27001, ISO 42001, CSA STAR, DPDPA named) [S35, S36]. Mettl lists SOC 2 Type 2 and India hosting but no DPDP statement [S4].
8. **Agent and MCP access is starting:** HackerRank MCP (read-only, limited), Xobin MCP, Eklavvya MCP server [S7, S35, S29].
9. **Still missing across the group (our chance):** candidate appeal flow (only HackerEarth hints at "dispute handling"), public retention rules, bias audits, item analysis or adaptive tests, second camera (only Mettl documents it), and public per-attempt pricing.
10. **Market stat (L):** a Fabric study of 19,368 interviews found cheating signals in 38.5% of candidates, 45% of flagged cases from overlay tools [S41]. CodeSignal says fraud more than doubled in 2025 [S37].

---

## 2. The big table

### 2.1 Question bank and authoring

| Row | Mettl | HR | HE | iM | TG | Cod | Tal | Ekl | SpX | Gld | Xob |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1.1 Question types | Yes: MCQ, essay, code, case study, diagram, file upload, audio/video [S2] | Yes: coding, projects, repo tasks, data science, whiteboard, diagram, DevOps, QA [S7,S8] | Partly: coding plus subjective with typing analytics [S12]; rest Unknown | Yes: skill tests, 30+ compilers, logic tests [S18] | Partly: skill tests, AI video interview, job simulations [S21] | Partly: coding tasks, agentic repo tasks; no non-technical tests [S24,P] | Partly: tests plus AI video interview; types Unknown [S26] | Yes: MCQ, descriptive, practical, coding, case study, audio/video, AI voice chat [S29] | Partly: sections and difficulty; types Unknown [S31] | Partly: skills tests, AI interview, AI role play [S32] | Yes: coding 50+ languages, AI simulations, AI interviews [S35] |
| 1.2 Content library | Yes: 150K+ to 1M+ questions (page figures conflict) [S5] | Yes: 2K-4K+ questions by plan [P]; +62 coding, 166 project, 176 repo tasks in Apr 2026 [S8] | Yes: 22,000+ questions (vendor claim) [S14b] | Yes: 10,000+ tests, 300+ roles [S18] | Yes: 350+ tests [S20] | Unknown | Unknown | Partly: AI-built banks; size Unknown [S29] | Unknown | Unknown | Yes: 3,400+ tests, 2,500+ role batteries [S35] |
| 1.3 AI question generation | Unknown | Unknown | Unknown | Unknown (page silent) [S18] | Partly: custom AI interviews built from a role (Feb/Mar 2026) [S21] | Unknown | Partly: Interview Builder [S26] | Yes: papers from syllabus, Bloom tags [S29] | Unknown | Unknown | Unknown |
| 1.4 Review / approval, versions | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Yes: setter, validator, moderator roles [S29] | Unknown | Unknown | Unknown |
| 1.5 Bulk import, templates | Unknown | Partly: editable invitation templates only [S7] | Unknown | Unknown | Unknown | Unknown | Unknown | Yes: bulk import/export [S29] | Partly: test duplication [S31] | Unknown | Unknown |
| 1.6 Translations (Indian) | Partly: 20-27+ languages, Hindi on partner list [S5] | Unknown | Unknown | Yes: 50+ languages [S18] | Unknown | Unknown | Unknown | Yes: Hindi, Marathi, Tamil, 30+ [S29] | Unknown | Partly: multilingual AI interviews [S34] | Unknown |
| 1.7 Item exposure, leak detection | Unknown | Yes: leak scan of web sources, widened Jul 2026 [S7] | Partly: plagiarism vs online solutions [S14] | Unknown | Partly: random pool [S20] | Yes: similarity check scrapes web [P] | Unknown | Unknown | Unknown | Unknown | Unknown |

### 2.2 Test building

| Row | Mettl | HR | HE | iM | TG | Cod | Tal | Ekl | SpX | Gld | Xob |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2.1 Sections, pools, blueprints | Unknown | Unknown | Unknown | Partly: custom builder mixes own and library Qs [S18] | Yes: random pool of questions [S20] | Unknown | Unknown | Yes: syllabus-mapped papers [S29] | Yes: by difficulty, count, sections [S31] | Unknown | Unknown |
| 2.2 Adaptive (CAT/IRT) | Unknown (none found) [S5] | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown |
| 2.3 Psychometric / cognitive | Yes: psychometric, aptitude; norms Unknown [S5] | No evidence | Unknown | Partly: AI-LogicBox logic test for non-code roles [S18] | Yes: cognitive and personality tests [P] | No: no non-technical tests [P] | Unknown | Partly: aptitude [S29] | Partly: aptitude tests [S31] | Unknown | Unknown |
| 2.4 Coding tests | Yes: coding tests (types) [S2] | Yes: IDE, projects, repo tasks, data science, Rust, GPU on request [S7,S8] | Yes: 40+ languages claimed, FaceCode [S15] | Yes: 30+ compilers, 5,000+ problems, AI scoring [S18] | Partly: some coding skills tests [P] | Yes: real codebase tasks with Claude Code or Codex [S24] | Unknown | Partly: 10+ languages [S29] | Unknown | Unknown | Yes: 50+ languages, test cases, code reports [S35] |
| 2.5 Live / pair interview | Partly: virtual hiring page exists, not read [S5] | Yes: interviews with AI observation, video replay [S7] | Yes: FaceCode pair coding [S15] | Yes: live coding, whiteboard [S18] | Unknown | Yes: Interview product with AI on or off [S24] | Yes: live interview rooms [S26] | Unknown | Unknown | Unknown | Yes: live coding, Google Meet link [S35] |
| 2.6 Language proficiency | Yes: SpeechX speaking test (Mar 2026 news) [S42] | Unknown | Unknown | Yes: AI-EnglishPro, CEFR [S18] | Unknown | No | Unknown | Unknown | Unknown | Unknown | Partly: CEFR test mentioned [S35] |
| 2.7 Role-ready tests / from JD | Unknown | Unknown | Unknown | Yes: 300+ job roles [S18] | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Yes: 2,500+ role batteries [S35] |
| 2.8 AI-allowed tests | No evidence; "AI Agility" test is different [S42] | Yes: guarded and unguarded AI Assistant, AI notice, AI-fluency grade [S7,S8] | Unknown | Unknown | Partly: AI-fluency filter in video interviews [S21] | Yes: AI on/off per task, prompts captured, reviewer reads them [S24] | Unknown | Unknown | Unknown | Yes: "AI Assistant" checks how candidates use AI [S32] | Partly: AI Fluency assessment [S35] |

### 2.3 Delivery

| Row | Mettl | HR | HE | iM | TG | Cod | Tal | Ekl | SpX | Gld | Xob |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3.1 Invite by email, link, bulk, ATS | Partly: Greenhouse listing [S5] | Yes: editable invites, expiry dates, ATS links [S7] | Unknown | Yes: ATS partners [S19] | Yes: link and ATS [P] | Yes: invites, ATS on Custom [P] | Unknown | Unknown | Yes: self-registration [S31] | Unknown | Yes: ATS links [S35] |
| 3.2 Campus drives, college reports | Yes: university-scale (IIMB 100K/day claim) [S1] | Unknown | Partly: "campus hiring" use, third-party view [P] | Unknown | Unknown | Unknown | Unknown | Yes: entrance-exam management [S29] | Yes: campus drives listed [S31] | Unknown | Unknown |
| 3.3 Scheduling, slots, reschedule | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Yes: scheduling in interview product [S26] | Yes: slot booking [S29] | Unknown | Unknown | Partly: Google Calendar link [S35] |
| 3.4 Test centres, invigilators | Unknown | No evidence (remote only) | Unknown | Unknown | Unknown | Unknown | Partly: in-centre proctoring listed, no detail [S26] | Yes: centre tests, exam nodes across India [S29] | No evidence [S31] | Unknown | Unknown |
| 3.5 Low bandwidth / offline | Partly: low-speed OK, resume after power cut; no offline mode [S2] | No: offline Local IDE tests dropped Apr 2026 [S8] | Partly: virtual waiting room under load [S12] | Unknown | Unknown | Unknown | Unknown | Partly: centre mode; full offline Unknown [S29] | Unknown | Unknown | Unknown |
| 3.6 Phone / tablet / app | Unknown | Partly: Desktop App (Windows, Mac) [S8] | Unknown | Unknown | Unknown | Partly: Desktop App [S23] | Unknown | Unknown | Unknown | Unknown | Unknown |
| 3.7 Secure / lockdown browser | Yes: own kiosk, app allow-list, Mac and Windows [S1,S3] | Yes: Secure Mode, Desktop App (no admin on Windows) [S8] | Yes: Smart Browser blocks VMs, apps, sharing [S13] | Unknown | Partly: full-screen detection only [S20] | Yes: Desktop App [S23] | Yes: secure browser [S26] | Yes: locked browser [S30] | Partly: "secure testing options" [S31] | Partly: extension or lockdown mode [S32] | Yes: Lockdown Browser option [S35] |
| 3.8 Accommodations / accessibility | Unknown | Partly: VPAT on request [S10] | Yes: screen-reader UI, WCAG 2.1 AA (Mar 2026) [S12] | Yes: WCAG 2.1 claimed [S18] | Unknown | Unknown | Yes: WCAG 2.1 badge [S26] | Unknown | Unknown | Unknown | Unknown |
| 3.9 Candidate-facing languages | Partly: 20-27+ [S5] | Unknown | Unknown | Yes: 50+ [S18] | Unknown | Unknown | Unknown | Yes: 30+ for interviews [S29] | Unknown | Partly: multilingual interviews [S34] | Unknown (UI shows EN) [S35] |

### 2.4 Proctoring

| Row | Mettl | HR | HE | iM | TG | Cod | Tal | Ekl | SpX | Gld | Xob |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4.1 AI webcam proctoring | Yes: presence, different person, phone, window switch [S1] | Yes: photo every 5 s, no face, many faces, phone/tablet (Jul 2026 better) [S7,S9] | Yes: snapshots, multiple people [S13] | Yes: webcam AI, violation log [S18] | Partly: snapshots with permission [S20] | Partly: periodic snapshots; full recording Premium [S23] | Yes: Alvy AI proctor, mid-session face check [S26,S34b] | Yes: face match, extra person, phone, smartwatch, earbuds [S29] | Partly: webcam monitoring, flags [S31] | Yes: face, gaze, many faces, phone [S33] | Yes: AI proctoring with ID and browser control [S35] |
| 4.2 Screen record, multi-monitor | Partly: kiosk, window-switch flags [S2] | Yes: screenshot every 15 s (5 s after a flag), one monitor only, mirroring check [S8,S9] | Yes: screen record, blocks sharing [S13] | Yes: screen and tab watch [S18] | Partly: screenshot tracking [S20b] | Yes: screen snapshots, recording [S23] | Unknown | Yes: screen recorded [S29] | Yes: screen recording [S31] | Yes: screen share, recording [S33] | Unknown |
| 4.3 Audio monitoring | Yes: voice detect, mute tracking, auto-end [S1] | Unknown (not in Proctor KB) [S9] | Yes: voice, headphones, audio log [S13] | Unknown | Unknown | Yes: audio recording (Premium) [S23] | Partly: synthetic-voice claim [S27] | Yes: audio anomalies flagged [S30] | Unknown | Yes: voice and multi-voice [S33] | Unknown |
| 4.4 Room scan / second camera | Yes: phone as second camera, drop alerts [S1] | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown (image only) [S26] | Unknown | Unknown | Partly: other-device detection [S33] | Unknown |
| 4.5 ID check, face match (Aadhaar) | Yes: OTP, ID, face check; Aadhaar Unknown [S1] | Unknown | Yes: DigiLocker/Aadhaar flow, live face prompt, photo match [S13,S16] | Partly: "identity verification" (competitor text) [S20] | Yes: selfie + ID via Veriff, 1 credit [S22] | Yes: gov ID (Premium) [S23] | Yes: ID match, mid-session face auth [S26] | Yes: I-card or hall ticket, biometric match [S30] | Unknown | Yes: ID Verify product [S34] | Partly: identity checks [S35] |
| 4.6 Live human proctors | Yes: live invigilation, 2,000+ proctors/day claim; ratio Unknown [S1] | No evidence | Unknown | Unknown | No evidence | No | Yes: live invigilator [S26] | Yes: live chat, pause/resume [S30] | Yes: invigilators, chat, pause or end [S31] | Unknown | Partly: "automated, live, hybrid" (snippet) [S36] |
| 4.7 Record and review | Yes: recordings, Credibility Index [S1] | Yes: Session Replay timeline [S9] | Yes: time-stamped clips, audio log [S13] | Yes: time-stamped violations; screen record is an add-on (L) [S19] | Partly: snapshots [S20] | Yes: video, snapshot, code timeline [S23] | Yes: Record and Review mode [S26] | Yes: recorded sessions, flags [S29] | Yes: live video recorded [S31] | Yes: audit trail [S33] | Unknown |
| 4.8 Detect AI cheating tools | Yes (claim): overlay block, cheating-app list, process watch [S3] | Partly: newer AI apps in screenshots, chat-in-editor, deleted messages; invisible overlays still a gap (L) [S7,S8,P] | Partly: Smart Browser blocks gen-AI tools; OnScreen "AI-likeness" (M) [S13,S15] | Unknown | Partly: "AI-detection technologies" in honesty policy, no detail [S21] | Yes: hidden-from-capture apps, Device Integrity, typing-pattern check [S23,S25] | Yes (claim): hidden overlays, synthetic voice, Nov 2025 [S27] | Partly: typing-pattern check for LLM use [S29] | Unknown | Partly: deepfake, lip-sync [S34] | Unknown |
| 4.9 Plagiarism / LLM text | Unknown | Yes: AI plagiarism model, per-language limits Jul 2026 [S7] | Yes: vs other candidates and web [S13] | Partly: copy-paste flags [S19] | Partly: plagiarism tech in policy [S21] | Yes: Similarity Check [S23] | Unknown | Partly: typing patterns [S29] | Unknown | Yes: code plagiarism flag [S33] | Unknown |
| 4.10 Lockdown signals | Yes: window switch, background apps [S2] | Yes: full-screen exit, tab switch, copy-paste off [S9] | Yes: tabs, paste, extensions [S14] | Yes: tab switching [S18] | Yes: full screen, copy-paste off, IP [S20] | Yes: paste, focus loss, IP [S23] | Unknown | Yes: tab, copy-paste blocked [S29] | Unknown | Yes: tab switch, paste [S33] | Yes: browser controls [S35] |
| 4.11 Proctor workforce product | Partly: supplies proctors at scale; planner Unknown [S1] | No evidence | Unknown | Unknown | No evidence | No evidence | Unknown | Unknown | Unknown | Unknown | Unknown |

### 2.5 Integrity review

| Row | Mettl | HR | HE | iM | TG | Cod | Tal | Ekl | SpX | Gld | Xob |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5.1 Flags with evidence, risk score | Yes: Credibility Index [S1] | Yes: High/Medium report, one format across modes (Apr 2026) [S8,S9] | Yes: integrity score fixed after checks (Mar 2026) [S12] | Yes: violation log [S18] | Unknown | Yes: None/Low/Moderate/High risk, PDF (redesigned Jun 2026) [S23] | Yes: every flag to a human [S26] | Yes: timestamped flags, analytics report [S30] | Yes: instant flags [S31] | Yes: cheating probability score [S33] | Unknown |
| 5.2 Review workflow, 2nd reviewer | Partly: review of AI flags [S1] | Unknown | Unknown | Unknown | Unknown | Partly: human decides, "not a verdict" [S23] | Yes (claim): human reviews flags [S26] | Unknown | Unknown | Unknown | Unknown |
| 5.3 Candidate appeal | Unknown | Unknown | Partly: clips "support dispute handling" [S13] | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown |
| 5.4 Evidence retention, deletion | Unknown (none stated) [S4] | Unknown | Unknown | Unknown | Partly: ID images not stored by Veriff [S22] | Unknown | Partly: default 6 months [S28] | Unknown | Unknown | Unknown | Unknown |

### 2.6 Marking, candidate experience

| Row | Mettl | HR | HE | iM | TG | Cod | Tal | Ekl | SpX | Gld | Xob |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 6.1 Auto and manual marking | Yes: evaluator dashboards [S2] | Yes: auto score, Chakra 5-point score [S8] | Partly: subjective typing stats, not scored [S12] | Yes: auto scoring [S18] | Yes: auto scores [P] | Yes: auto tests [P] | Unknown | Yes: rubric, strictness, override [S29] | Yes: instant grading [S31] | Unknown | Yes: AI Evaluate [S35] |
| 6.2 AI grading (essay, code, speech) | Unknown | Yes: AI interviewer reports [S8] | Unknown | Yes: AI code scoring, AI interview score [S18] | Partly: AI video interview scoring [S21] | Partly: AI follow-up Qs, not scored [S23] | Yes: Ivy interviews [S26] | Yes: descriptive, handwritten OCR (75-80% claim) [S29] | Unknown | Partly: AI interview skill reports [S34] | Yes: AI Evaluate, AI interviews [S35] |
| 6.3 Moderation, blind marking | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Yes: moderators, faculty override [S29] | Unknown | Unknown | Unknown |
| 6.4 Item analysis, norms, benchmark | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown |
| 6.5 Hiring-manager reports | Yes: dashboards [S2] | Yes: CSV, scheduled reports, ATS integrity view [S7,S8] | Partly: integrity score [S12] | Unknown | Yes: PDF reports redesigned Apr 2026 [S21] | Yes: PDF report [S23] | Unknown | Yes: analytics [S30] | Yes: performance reports [S31] | Yes: skill reports [S34] | Yes: code reports [S35] |
| 6.6 Candidate feedback report | Unknown | Unknown | Unknown | Unknown | No: result not shown (Trustpilot 2025) [P] | Unknown | Unknown | Unknown | Unknown | Unknown | No: cannot notify score (Capterra, [P]) |
| 6.7 Certificates, badges | Unknown | Yes: SkillUp, tests as certifications, attempt history [S8] | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Yes: instant certificates (client) [S31] | Unknown | Unknown |
| 7.1 System check, practice | Unknown | Yes: webcam pre-check (Apr 2026); device test in Chakra [S8] | Unknown | Unknown | Unknown | Unknown | Partly: heavy pre-checks (G2, [P]) | Unknown | Unknown | Yes: mic and speaker test [S33] | Unknown |
| 7.2 Help during test | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Partly: helpline failed in exam (Capterra, [P]) | Partly: live chat with proctor [S30] | Partly: live chat with candidates [S31] | Unknown | Unknown |
| 7.3 Consent, privacy notice | Unknown | Yes: AI Notice must be accepted [S8] | Yes: DigiLocker consent screen [S16] | Unknown | Yes: snapshots only with permission [S20] | Unknown | Unknown | Unknown | Unknown | Unknown | Partly: lawful basis for proctoring stated [S36] |
| 7.4 Candidate and buyer complaints (new since Sept) | No new 2026 item found; G2 4.4 from 505 reviews [S6] | Trustpilot 1.7 from 20; Jan 2026 refund complaint; G2 ~4.5; one G2 buyer wants AI users disqualified [S11] | Nothing new found | One 2026 user review: strict proctoring sometimes flags normal movement [S19] | Nothing new beyond [P] | G2 reviewer says cheaters not caught [S25] | Nothing new beyond [P] | Capterra: UI "choppy"; support praised [S43] | Capterra 4.8 from 17; small bug notes [S43] | Nothing new beyond [P] | Nothing new beyond [P] |

### 2.7 Integrations, security, scale, pricing

| Row | Mettl | HR | HE | iM | TG | Cod | Tal | Ekl | SpX | Gld | Xob |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 8.1 ATS / HRMS | Yes: Greenhouse listed [S5] | Yes: Workday, Greenhouse, Ashby, Eightfold, SmartRecruiters [S7,S8] | Unknown | Yes: Workday, SAP SF, SmartRecruiters, Greenhouse, Lever [S18,S19] | Partly: Greenhouse gets summary scores only [P] | Partly: "not polished" [P] | Partly: API, TurboHire listing [S26] | Partly: ERP via API [S29] | Unknown | Yes: 12 named incl. Workday, iCIMS, Taleo [S32] | Yes: Greenhouse, Lever, Ashby, Workable, BambooHR, Zoho Recruit [S35] |
| 8.2 LMS / LTI | Yes: 250+ LTI, Moodle, Canvas, D2L, Blackboard [S2] | Unknown | Unknown | Partly: LMS/LXP per FAQ [S18] | Unknown | Unknown | Partly: Google and MS Forms proctoring [S26] | Unknown | Unknown | Unknown | Unknown |
| 8.3 SSO, API, webhooks | Unknown | Yes: Chakra APIs, read-only MCP [S7] | Unknown | Unknown | Unknown | Partly: SSO on Custom plan [P] | Yes: proctoring API [S26] | Yes: REST, SSO, webhooks, MCP, Zapier [S29] | Unknown | Unknown | Yes: Zapier, MCP [S35] |
| 9.1 ISO / SOC 2 | Yes: ISO 27001, ISO 9001, SOC 2 Type 2 [S4] | Partly: ISO 27001; SOC 2 type conflicts (Type 2 vs Type I) [S10] | Partly: ISO 27001/27017 claimed; SOC 2 not found [S17] | Partly: SOC 2 II and ISO 27001:2022 on page, own comparison says "coming soon" [S18,S19] | Unknown | Yes: ISO 27001, SOC 2 (competitor-written page) [S17b] | Yes: SOC 2 II, ISO 27001:2013 (certified Apr 2022) [S28] | Yes: CERT-In, ISO 27001:2013 [S29] | Unknown | Unknown | Yes: SOC 2 I and II, ISO 27001, ISO 42001, CSA STAR [S35,S36] |
| 9.2 GDPR, DPDP, India data | Partly: GDPR; hosting in India, EU, China; DPDP silent [S4] | Partly: GDPR, DPA; residency Unknown [S10] | Unknown | Partly: GDPR [S18] | Unknown | Unknown | Partly: Azure; EU data in EU; India residency unclear [S28] | Partly: GDPR; hosting Unknown [S29] | Unknown | Unknown | Partly: DPDPA 2023 named; residency Unknown [S36] |
| 9.3 Bias / fairness audits | Unknown | Unknown | Partly: "EEOC/OFCCP" claim, L [S17] | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Partly: ISO 42001 covers bias checks [S36] |
| 9.4 Biometric handling, consent | Unknown | Unknown | Partly: DigiLocker consent [S16] | Unknown | Yes: Veriff keeps pass/fail only [S22] | Unknown | Unknown | Unknown | Unknown | Unknown | Partly: legitimate-interest basis [S36] |
| 10.1 Scale, uptime | Yes: 200K proctored in a day claim; 500-600 concurrent (NISM) [S1] | Unknown | Partly: waiting room under heavy load [S12] | Unknown | Unknown | Unknown | Partly: 120+ countries, "millions" [S26] | Yes: 500K students at one university; 99.9% SLA claim [S29] | Partly: client ran 5,000 at once [S31] | Unknown | Partly: 5.3M+ assessments (L) [S36] |
| 11.1 Pricing | Quote only [P] | Starter $165/mo, extra attempt $20 [P] | Reported $209-$419/mo, L [P] | Quote [P] | Free; $142/mo annual; Plus from $400/mo [P] | $1,200/yr Starter [P] | Quote, ~$25K/yr (L) [P] | Unknown | Page lists no figures [S31] | ~$299/mo (L) [P] | Quote [P] |

### 2.8 Certification and high-stakes (row 12)

| Row | Mettl | HR | HE | iM | TG | Cod | Tal | Ekl | SpX | Gld | Xob |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 12.1 Exam owner accounts, eligibility | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Partly: entrance-exam module [S29] | Unknown | Unknown | Unknown |
| 12.2 Candidate booking, payment | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Yes: sells test packs in an online store [S31] | Unknown | Unknown |
| 12.3 Test-centre network (India) | Unknown | No evidence | Unknown | Unknown | Unknown | Unknown | Unknown (page empty) [S26] | Yes: exam nodes across India, size Unknown [S29] | No evidence [S31] | Unknown | Unknown |
| 12.4 Retake rules | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown |
| 12.5 Credential check, item security | Unknown | Partly: SkillUp certificates, leak scan [S7,S8] | Unknown | Unknown | Unknown | Unknown | Unknown | Partly: OTP-protected paper delivery [S29] | Unknown | Unknown | Unknown |
| 12.6 Govt / university exams in India | Yes: university clients, DU/IIMB/NISM (case studies) [S1,P] | No | No | No | No | No | Unknown | Yes: Mumbai University, Welingkar (vendor claim) [S29] | Partly: school and education exams [S31] | No | No |

---

## 3. Per vendor: standouts and new complaints

Only items I could source. "New" means newer than the Sept 2026 research.

### 3.1 Mercer Mettl
Standouts:
- Strongest all-round proctor set on paper: AI, live, record-and-review, phone as second camera, mute-tracking, kiosk browser [S1].
- Named defence against voice and overlay AI tools in its secure browser (blog first Nov 2025, shows update Dec 2026) [S3].
- LTI link to 250+ LMS; question types cover diagrams, math, audio, video [S2].
- ISO 27001, SOC 2 Type 2 claim, India hosting named [S4].
Complaints (new): no 2026-dated complaint found. G2 4.4 from 505 reviews; older themes (price, glitches, support) stand [S6, P].
Gaps: no retention rule, no DPDP text, no 2026 release notes found [S4, S3]. Aadhaar check Unknown.

### 3.2 HackerRank
Standouts:
- Fastest release rhythm: Apr and Jul 2026 notes add phone/tablet detection, AI-app screenshots, gaze (limited), leak scan, one integrity report across modes [S7, S8].
- Guarded and unguarded AI Assistant, AI notice, AI Fluency grade, plan mode [S7, S8].
- Chakra AI interviewer: pauses on a new monitor or screen share, video playback, CSV, Workday, Greenhouse, Ashby [S7, S8].
- Proctor Mode sends a photo every 5 s and a screenshot every 15 s, plus Session Replay [S9].
Complaints (new): Trustpilot 1.7 from 20; Jan 2026 post about refund and confusing test [S11]. A G2 buyer asks for harder action on AI use [S11]. Proctor Mode is an AI add-on, so gated by plan [S9, S7].
Gaps: no audio, ID or second camera in the Proctor KB [S9]. Offline tests ended [S8].

### 3.3 HackerEarth
Standouts:
- Only public Aadhaar/DigiLocker ID check with live face prompt and photo match [S13, S16].
- Mar 2026: screen-reader UI to WCAG 2.1 AA, virtual waiting room, typing analytics for subjective answers [S12].
- OnScreen AI interviewer launched 14 Apr 2026 with smart browser, video proctoring, KYC-grade ID [S15].
- Flagged clips, audio log and line-by-line similarity reports "support dispute handling" [S13].
Complaints (new): nothing new found. Prior: price, customisation gating [P].
Gaps: SOC 2 and data residency not found [S17].

### 3.4 iMocha
Standouts:
- Widest content: 10,000+ tests, 300+ roles, 50+ languages, AI-EnglishPro CEFR test, AI-LogicBox [S18].
- WCAG 2.1, SOC 2 II and ISO 27001:2022 shown on page, but its own comparison page said "coming soon" (conflict) [S18, S19].
- AI interviewer "Tara" (per competitor text, L) [S19].
Complaints (new): one 2026 user review says proctoring is strict and flags normal movement [S19]. Screen recording is an add-on per a competitor (L) [S19].
Gaps: no AI question generation text on page [S18]; audio and ID Unknown.

### 3.5 TestGorilla
Standouts:
- ID check with Veriff (selfie + ID, 1 credit, only pass/fail kept) in Dec 2025/Jan 2026 notes [S22].
- AI video interviews (Sept 2025), custom conversational AI interviews (Feb/Mar 2026), AI-fluency filters, new PDF reports (Apr 2026) [S21].
- Light anti-cheat set: IP, full-screen, random pool, snapshots with permission, copy-paste off [S20].
Complaints (new): none new beyond prior lock-in and charging after cancel (Trustpilot, Jan 2026 in [P]). Competitors say basic monitoring leaves a gap against ChatGPT (L) [S21].
Gaps: no overlay or second-device detection stated.

### 3.6 Codility
Standouts:
- Desktop App finds tools that hide from screen capture; Device Integrity (support article); typing-pattern detection; AI follow-up questions [S23, S25].
- AI posture on or off per task; every prompt kept; Claude Code and Codex tasks [S24].
- Never auto-fails: risk label is "decision support" [S23].
- PDF integrity report redesigned June 2026 [S23].
Complaints (new): G2 reviewer says a cheater got through [S25]. Premium gates ID and full recording [S23]. Prior price and debug-pane complaints stand [P].
Gaps: no non-technical tests [P].

### 3.7 Talview
Standouts:
- Five proctor modes: auto, record-and-review, live, in-centre, interview [S26].
- Alvy (AI proctor) and Ivy (AI interviewer); "every flag to a human" [S26].
- Blog (18 Nov 2025) claims hidden overlay, synthetic voice and Cluely-style block; vendor claim only [S27].
- Forms proctoring for Google and Microsoft Forms, proctoring API [S26].
Complaints (new): none new. Prior: setup effort, support, form edits [P].
Gaps: retention default 6 months [S28]; India data residency unclear [S28]; test centre page empty [S26].

### 3.8 Eklavvya
Standouts:
- Closest to what Indian colleges need: centre mode with exam nodes, 30+ Indian languages, syllabus-to-paper AI, setter/validator/moderator roles, OCR plus AI grading of handwritten sheets (75-80% claim) [S29].
- Proctor set: face match, phones, smartwatches, earbuds, typing-pattern LLM check, live chat and pause [S29, S30].
- CERT-In and ISO 27001:2013; 99.9% SLA claim; REST, webhooks, MCP server [S29].
Complaints (new): Capterra reviewer finds UI "choppy" [S43]. No 1-2 star reviews on Software Advice (sample of 20) [S43].
Gaps: no second camera or Aadhaar check found. Numbers (50M assessments, 99.96% accuracy) are vendor claims.

### 3.9 SpeedExam
Standouts:
- Self-serve test packs sold through own store; certificates; campus drives; live invigilator view with chat, pause, end [S31].
- Client reports 5,000 tests at once [S31].
Complaints (new): Capterra 4.8 from 17; minor bugs and UI wishes [S43].
Gaps: almost every row Unknown; site is thin on detail. No pricing figures [S31].

### 3.10 Glider AI
Standouts:
- Agentic AI interviews (multilingual) with proctoring, deepfake and lip-sync checks [S34].
- ID Verify product against fake ID and deepfake [S34].
- Proctoring page: face, gaze, human voice, other devices, cheating-probability score [S33].
- "AI Assistant" test of how a candidate uses AI [S32].
- 12 named ATS links [S32].
Complaints (new): none new. Prior: busy UI, pricey, 75% pass-then-fail-client complaint [P].
Gaps: no certifications on page [S32]. Proctoring runs by extension or lockdown, not inside Zoom or Teams [S32].

### 3.11 Xobin
Standouts:
- 3,400+ tests, 50+ coding languages, AI Evaluate, AI interviews (agentic, controlled, guided), NURA agent, Audit Agent [S35].
- Broad compliance list with DPDPA named and ISO 42001 (AI governance) [S35, S36].
- MCP support and many ATS links [S35].
Complaints (new): none found. Prior: cannot send score to candidate [P]. A Talview page calls Xobin proctoring "rule based" (competitor text, L) [S42b].
Gaps: ID, audio, second camera detail Unknown.

### 3.12 Extra vendor: CodeSignal (thin)
- Detection is layered: Suspicion Score, LeakSweep for leaked questions, AI proctoring with human review; says fraud more than doubled in 2025 [S37]. Prior research has appeals and $20 credit complaints [P]. Most rows Unknown.

### 3.13 Extra vendor: HirePro (thin, India)
- Live and automated proctoring; Windows, Mac, Chromebook, Android phone and tablet; extensive pre-test device and noise checks (G2 user) [S38]. Pricing on request. Listing sites only, so M/L. Most rows Unknown.

### 3.14 Extra vendor: Adaface (thin)
- 500+ tests including psychometric and language; web, webcam, screen and IP checks plus "ChatGPT protection" claim [S39]. Credit packs ($180 to $50,000 a year, expiring) from [P]; a 2026 listing shows different prices, so treat as conflicting [S39]. Most rows Unknown.

---

## 4. Extra features nobody in the checklist covers

| Feature | Who | Source |
|---|---|---|
| AI Fluency score (rates how well a candidate uses AI) | HackerRank, Xobin, TestGorilla filter | [S7, S35, S21] |
| Pause the interview when a monitor is added or screen shared; resume when fixed | HackerRank Chakra | [S7] |
| Plan Mode and Diff View for AI-assisted coding | HackerRank | [S7] |
| Agent and MCP access (let an AI assistant query results) | HackerRank (read-only), Xobin, Eklavvya | [S7, S35, S29] |
| Hackathon / agent-hackathon events | HackerRank Orchestrate (Aug 2026), HackerEarth | [S7] |
| Virtual waiting room when traffic is high | HackerEarth | [S12] |
| Typing analytics (WPM, corrections, paste) for written answers | HackerEarth | [S12] |
| Integrity score frozen once proctor checks end | HackerEarth | [S12] |
| Handwritten answer sheet OCR + AI marking | Eklavvya | [S29] |
| Proctoring inside Google Forms and Microsoft Forms | Talview | [S26] |
| Lip-sync and deepfake checks in interviews | Glider | [S33, S34] |
| Mid-session face re-check (catches a swap after login) | Talview | [S34b] |
| AI governance certificate (ISO 42001) | Xobin | [S36] |
| Duplicate-candidate checks on name, email, identity | Glider | [S33] |
| Candidate-side AI notice acceptance before AI-allowed tests | HackerRank | [S8] |
| Screen-mirroring detection in desktop app | HackerRank | [S8] |
| "AI Agility" test (employee adaptability to AI) | Mettl | [S42] |

---

## 4A. Second pass (15 Dec 2026): help centres, campus drives, psychometrics, AI interviewers, pricing

### 4A.1 Unknowns closed or corrected (this wins over section 2)

| Vendor | Row | New finding | Source |
|---|---|---|---|
| Eklavvya | 3.4, 3.5 centres, offline | **Yes.** Local LAN server on a Windows laptop lets a centre run with no internet; data syncs to the cloud after the exam, encrypted. Papers download 30 min before start. Roles: centre coordinator, centre in-charge, invigilators. Hall ticket, govt ID and biometric check at the door. CCTV at high-stakes centres. Examples: 25,000+ exams in 20 cities (govt corporation), 35,000+ university exams, 8,000+ BEd entrance exams in 3 days (vendor claims). Bandwidth figure not given. | [S44] |
| Eklavvya | 4.4 second camera | **Yes.** Candidate scans a QR code with their own phone, no app. Flags: electronic device, multiple faces, no face, person count, head position. Proctor can pause the exam for a room check. No-phone candidates need a centre device or single camera. | [S45] |
| Eklavvya | 5.4 retention | **Yes.** Images, audio and video auto-deleted after 30 days. | [S45] |
| Eklavvya | 8.3 API, webhooks (**corrects section 2**) | **Partly.** Core API (JWT: candidates, exams, schedules, results) and AI API (key: face match, proctor image analysis, OCR, code and SQL grading). **Webhooks not yet available** (roadmap); results are pulled. Token life 15 min. | [S46] |
| Mettl | 8.3 API, webhooks | **Yes.** Public API docs on the support portal: webhooks for test graded and live test events, optional basic-auth header, 3 delivery tries, report URL in the JSON. API keys come from the account manager (not self-serve). | [S47] |
| Mettl | 8.1 ATS | **Yes.** Help pages exist for Lever, Greenhouse, Workable, Ashby, Teamtailor, Freshteam, Skillate. | [S47] |
| Mettl | 3.4 centres, 10.1 scale | **Yes (case study).** One national campus programme ran in 200 test centres; 2,500 campuses contacted, 200+ registered, 50,000+ candidates registered for two drives, up to 3,000 hires. Page claims: 130K on-campus assessments, 350+ cities, 40+ drives a day, 20,000+ drives in 10 years. | [S50, S51] |
| Mettl | 2.3, 6.4 psychometrics | **Partly.** See 4A.3. | [S48, S49] |
| Talview | 8.3 API, webhooks | **Yes.** JavaScript SDK, REST APIs (identity, proctor status, events, exam lifecycle), webhooks for proctor events, LTI, browser plugins, public docs and a sandbox with no sales call. | [S52] |
| Talview | 3.6 devices, 7.1 system check | **Partly.** Latest Chrome or Edge on desktop; mobile advised against unless the customer allows it; built-in system check and a video diagnostics page; secure-browser page lists network needs (numbers not read). | [S53] |
| Talview | 10.1 scale | **Partly.** "7M+ exam sessions a year in 120+ countries". No concurrency limit, no uptime promise, no data regions stated. | [S52] |
| SpeedExam | 1.1 question types | **Yes.** MCQ, fill-in, multi-correct, essay, true/false, audio-video, scenario, image, matching, drag-and-match. | [S54] |
| SpeedExam | 3.9 languages, 8.3 API | **Partly.** Candidate screen in "major languages" (a directory lists 10 incl. Hindi, not confirmed). API exists; a reviewer says not every feature is exposed. AI proctoring needs a paid plan. | [S54] |
| Glider | 4.5 ID, 4.3 audio, 4.2 screen, 4.10 lockdown | **Yes.** Live-interview settings: photo capture, ID proof (admin picks accepted types, **Aadhaar named**), photo-ID match, face match against earlier attempts, "someone else speaking" audio check, second-monitor detection, tab tracking with auto-end after a set number of exits. Camera and screen share are mandatory to continue. | [S55] |
| Glider | 5.2 review, 5.4 retention | **Partly.** Tab exits need manual review; long face gaps are highlighted. **Retention period not stated.** Customer is data controller, Glider processor; ID Verify says GDPR and CCPA, deletion on request. | [S55, S56] |
| iMocha | 4.x, 5.4 | **Partly (snippets; one help page 404).** Proctoring set at global and test level: window-violation alert (on by default), image proctoring, video proctoring, screen recording (newer article). Retention follows the customer's own policy; no fixed period. **No public API or webhook docs found.** | [S57] |
| HackerEarth | 11.1 pricing | **Corrected.** Official page (USD): Growth $99/mo ($990/yr, 120 credits a year), Scale $399/mo ($3,990/yr, 300 credits), Enterprise custom. Earlier Capterra figures ($209/$419) are stale. | [S63] |
| Glider | context | A Glider page title says "Glider AI is now part of Findem". Not confirmed; check before listing as independent. | [S56] |

Still Unknown after this pass (public pages say nothing): Talview data region and uptime; Mettl retention period and DPDP text; iMocha API docs and retention days; SpeedExam help centre (none found); Glider retention; item analysis, adaptive tests and candidate appeals for every vendor in this group.

### 4A.2 Mass campus and walk-in drives (India)

| | Mettl | HirePro | HackerEarth | iMocha | (Ref) Eklavvya |
|---|---|---|---|---|---|
| Registration | Automated registration and reporting; pooled campuses; "priority slots" on chosen campuses [S50, S51] | Digital registration and invites; digital admit cards [S64] | Open online registration, then a funnel (see below) [S65] | Candidate portal with self-assessments and skill badges, recruiter microsite [S66] | Hall ticket and ID at centre; entrance-exam module [S44] |
| Slots | Pan-India campus pool; request slots [S50]. Candidate slot booking not described | Interviewer slots balanced by branch, diversity, gender [S64] | Not described | Bulk interview scheduling [S66] | Slot booking [S29] |
| Centres / on-ground | **Yes**: one drive across 200 test centres, end-to-end on-ground support [S51] | Not described; claims "zero travel" for 85% of hires [S67] | **No** (remote); "no campus visit" story [S65] | Not described (remote) [S66] | **Yes**, LAN offline mode [S44] |
| Bandwidth / low net | Page says low speed OK, resume after power cut [S2]; no numbers | Not described | Virtual waiting room under load (Mar 2026) [S12]; no numbers | Not described | Offline LAN server; no numbers [S44] |
| Results to colleges | Campus-level vs individual analytics [S50]; sending to the college not stated | Analytics by college type, college, degree, branch, CGPA; email and SMS status [S64]; college copy not stated | Not described | Compare results across campus drives [S66]; college copy not stated | Results, rankings, certificates [S44] |
| Proctoring | AI, live, record-review [S1] | AI live proctor, secure browser, IP and time access control, impersonation check, Android phone and tablet [S64, S38] | IP geofencing, tab and paste block [S65b] | ID check, smart video proctoring, safe browser [S66] | AI plus second phone camera [S45] |
| Scale claims | 130K assessments, 40+ drives a day, 20,000+ drives in 10 years [S50] | 25 events in one day; 6,000 candidates in 3 weeks (Delhivery) [S67] | 1,000+ at once [S65b]; national funnel below | 50,000 graduates at once; 2,000+ colleges [S66] | 500K students at one university [S29] |
| Named cases | Multinational: 3,000+ hires, 200 centres [S51]; Celebal: 80% of qualifiers shortlisted; defence group: 20 hires from 500 | Fortune 500 services firm: hiring time 90 to 21 days [S67]; BNP Paribas (bank): 300 interns in 60 days, 100 campuses, 25,000+ registrations [S68] | National hackathon funnel: open test, top 15,000 to 1,500 to a 48-hour build (top 50) to a live finale (top 15) over 3 weeks [S65]; Odessa 10,000+ screened, 60 hired | Indian software firm: 300 tested, 40 shortlisted in about 5 hours; Digité: 5+ drives, 700+ tested, 200+ shortlisted the same day; Avaya Pune: 123 at once, reports in 2 minutes [S66] | n/a |
| Walk-in drives | Unknown | Unknown | No | Unknown | Centre mode fits; "walk-in" not named |

Read-out for YukthiX: only Mettl and Eklavvya show real on-ground centre work. HirePro has the best college analytics. HackerEarth and iMocha are remote-first. **Nobody publishes bandwidth numbers or a college-facing result portal.** No Indian bank hiring-volume case study was found for Mettl; the bank case found was UK upskilling.

### 4A.3 Psychometrics: own norms and validity studies

| Vendor | What exists in public | What it claims | Gap |
|---|---|---|---|
| Mettl | Personality Map (MPM): reviewed by the British Psychological Society against EFPA test criteria; rated "adequate to good" on rationale, norms, reliability, validity, reports. A 2020 technical manual exists (only an unofficial copy seen) [S48, S49] | Median reliability about .75 per facet and .90 per factor; convergent validity .30 to .51; criterion validity .25 to .51. Profiler: 86 items, alpha .63 to .88. Inventory: 80 items, alpha .63 to .73 [S49] | Norm group size and make-up not published on the pages. Only MPM was reviewed, not the other tests. Item counts differ between pages. All figures are vendor-reported |
| TestGorilla | Per-test "fact sheets", not one manual. Verbal reasoning: alpha .71, criterion validity r = .34 (samples of 1,000+). Abstract reasoning: criterion validity "pending". Mechanical: "acceptable", no numbers [S69] | Says it is running more criterion studies and asking customers to join. Its own blog notes job-knowledge tests predict better than cognitive tests [S69] | No norms table, no consolidated report |
| iMocha | Nothing found | Nothing | Ask for a technical manual |
| Talview | Nothing found | Nothing | Ask for a technical manual |

### 4A.4 AI interviewers side by side

| | HackerRank Chakra | HackerEarth OnScreen | Talview Ivy | Glider agentic interview |
|---|---|---|---|---|
| Candidate sees | A live canvas or dev-style task and a voice interviewer that asks follow-ups; sample is 30 min; status shows "Listening" or "Thinking"; in-line code editor [S59, S7] | Lifelike video avatar in a two-way chat (secondary source) [S60] | Avatar asking job-specific questions, adapts live (store listing snippet; page itself blocked) [S61] | Real-time multilingual chat with role questions and simulations [S34] |
| What is scored | Score per skill, strengths and gaps, each with evidence from transcript and work; 5-point score; must-haves weigh more. Rubrics from experts; AI used only after human-AI agreement hits a set level; checked against a golden set [S59, S7, S8] | Role rubric with fixed score anchors, code run for correctness, transcript behind each score (vendor blog) [S60] | Transcript, skill scores, feedback; weighting not described [S61] | Transcript and skill report; method not described [S34] |
| Cheating handling | Flags apps (Cluely named), other device or person, many faces; pauses if a monitor is added, screen shared or full screen exited [S59, S7]; vendor says flags are 70-80% lower than in old tests [S62] | KYC-grade ID, smart browser, real-time video proctoring, "AI-likeness" check [S15, S60] | "Every flag goes to a human"; Alvy proctor; overlay and synthetic-voice claims [S26, S27] | AI proctoring, deepfake and lip-sync checks, ID Verify [S33, S34] |
| Bias and law statements | Consistency tests that vary wording, tone, grammar, apparent gender; "frequent" third-party bias analyses "in compliance with NYC Law 144"; SOC 2; candidate data not used to train models. **No audit report found. EU AI Act not mentioned** [S59, S62] | Claims "zero bias by design", no face analysis, personal data masked. Own guides admit AI brings different bias and needs audits. **No audit, no NYC or EU text found** [S60] | "Same standard for everyone" claim only. **No audit, NYC, EU or human-oversight text found** [S61] | Says it is **not** an automated hiring decision tool; humans make the final call; AI limited to proctoring and notes. **No audit or EU AI Act statement found** [S56] |
| Scale proof | 500,000 beta interviews (vendor) [S62] | Launched 14 Apr 2026; little proof [S15] | Not stated | Not stated |

Law notes (not legal advice): NYC Local Law 144 needs an independent bias audit within a year of use, a public summary and candidate notice, and has been enforced since 5 Jul 2023 [S70]. EU AI Act treats hiring AI as high-risk (risk control, logs, records, human oversight) (L) [S70]. India has no matching rule; the DPDP Act still covers the data. For YukthiX: publish an audit summary and a human-review step before selling an AI interviewer to anyone with US or EU candidates.

### 4A.5 Pricing (public numbers only)

| Vendor | Number | Per attempt (my math) | Source / conf. |
|---|---|---|---|
| HackerEarth | Growth $99/mo or $990/yr, 120 credits a year; Scale $399/mo or $3,990/yr, 300 credits; Enterprise custom. Pay only for tests candidates attempt; overage rate hidden. USD only, no INR | $990 / 120 = **$8.25**; $3,990 / 300 = **$13.30** | [S63] H |
| iMocha | "Starting at $400", Basic plan: 5 recruiters, **600 candidate assessments a year**, image proctoring, window checks, standard ATS. Unit unclear; an Eklavvya blog says $400 a month (about Rs 33,000) | If $400 a month: $4,800 / 600 = **$8.00**. If a year: $0.67 (unlikely) | [S58] M; [S71] L |
| Talview | About $25,000 a year (about Rs 21 lakh); blog estimate $20-50 per interview (about Rs 1,650-4,150) | **$20-50** (L) | [S71] L |
| HirePro | One comparison blog: Rs 800-1,500 per assessment; official: on request | **Rs 800-1,500** | [S72] L |
| Mettl | Quote only; one listing "from $99, usage based"; a G2 reviewer calls per-assessment charges high. No INR | Unknown | [S73] L |
| Eklavvya | "Custom, volume based", per interview or package; no figure | Unknown | [S71] L |
| SpeedExam | Capterra: Professional $37/mo for 500 exams with AI proctoring; Ultimate $180/yr; listings conflict | $37 x 12 / 6,000 = **$0.07** (if the listing is right) | [S54] M |
| Glider | About $299 a month (L, from [P]) | Unknown | L |
| Others | HackerRank, Codility, TestGorilla, CodeSignal, Adaface: see [P] | $12-30 at 100 a year [P] | [P] |

Reseller listings in India: Techjockey shows iMocha in USD only and no reseller price. I found **no INR rate card and no reseller price** for any vendor here. YukthiX at $1 an attempt is below every public figure except SpeedExam's listing, which looks like a low-end school plan.

---

## 5. Source list

Dates: pages I fetched mostly show no date; where a date is known it is stated. Fetch date for all: 15 Dec 2026. "[P]" = our own earlier files `research-proctoring.md` (26 Sep 2026) and `pricing-assessment.md` (27 Sep 2026).

| Tag | What | URL | Conf. |
|---|---|---|---|
| S1 | Mettl remote proctoring page | https://mettl.com/online-remote-proctoring/ | H |
| S2 | Mettl semester exam tool page | https://mettl.com/semester-exam-tool/ | H |
| S3 | Mettl blog on gen-AI and integrity (published 10 Nov 2025, page shows update 9 Dec 2026) | https://blog.mettl.com/assessment-integrity-generative-ai/ | H |
| S4 | Mettl information security page | https://mettl.com/information-security-features/ | H |
| S5 | Mettl library, language, test-type snippets; Greenhouse listing | https://mettl.com/en/skills-assessment-test/ ; https://integrations.greenhouse.com/partners/mercer-mettl | M |
| S6 | G2 Mettl Assessments (4.4 / 505) | https://www.g2.com/products/mercer-mettl-assessments | M |
| S7 | HackerRank July 2026 release notes | https://hackerrank-knowledge-base.help.usepylon.com/articles/8142080826-july-2026-release-notes | H |
| S8 | HackerRank April 2026 release notes | https://hackerrank-knowledge-base.help.usepylon.com/articles/4368819843-april-2026-release-notes | H |
| S9 | HackerRank Proctor Mode help article | https://hackerrank-knowledge-base.help.usepylon.com/articles/5663779659-proctor-mode | H |
| S10 | HackerRank trust page, accessibility page, GDPR blog | https://www.hackerrank.com/trust/ ; https://hackerrank-knowledge-base.help.usepylon.com/articles/8440817776-hackerrank%27s-approach-to-accessibility ; https://www.hackerrank.com/writing/gdpr-compliant-coding-tests-for-interviews-hackerrank-vs-eu-competitors ; https://sprinto.com/customers/hackerrank/ | M |
| S11 | HackerRank Trustpilot and G2 snippets (Jan 2026 post) | https://fr.trustpilot.com/review/hackerrank.com ; https://www.g2.com/products/hackerrank/reviews | M |
| S12 | HackerEarth release notes, 7 Mar 2026 | https://help.hackerearth.com/release-notes-march-7-2026 | H |
| S13 | HackerEarth proctoring feature page | https://www.hackerearth.com/recruit/features/proctoring | H |
| S14 | HackerEarth blog, proctoring tools 2026 (17 Apr 2026; vendor-written, competitor claims unverified) | https://www.hackerearth.com/blog/top-10-automated-online-exam-proctoring-tools-for-secure-hiring-in-2026 | H |
| S14b | HackerEarth comparison page (22,000+ questions) | https://www.hackerearth.com/recruit/comparison/hackerrank-alternative/ | L |
| S15 | HackerEarth OnScreen launch (14 Apr 2026) and FaceCode | https://itbrief.com.au/story/hackerearth-launches-ai-interview-tool-for-technical-hiring | M |
| S16 | HackerEarth photo ID (DigiLocker) help page | https://help.hackerearth.com/photo-id-verification | M |
| S17 | HackerEarth trust center and security page | https://www.hackerearth.com/trust-center | M |
| S17b | Codility certificates as shown on a HackerEarth-written page | https://www.hackerearth.com/recruit/comparison/codility-alternative/ | L |
| S18 | iMocha skills assessment product page | https://www.imocha.io/products/skills-assessment | H |
| S19 | iMocha partner, review and comparison snippets (SmartRecruiters marketplace, hirevire 2026, Testlify comparison, iMocha comparison page) | https://marketplace.smartrecruiters.com/partners/imocha-ai-powered-digital-skills-assessment ; https://hirevire.com/articles/imocha-reviews-alternatives ; https://testlify.com/testlify-vs-imocha-detailed-comparison/ | M/L |
| S20 | TestGorilla anti-cheating blog (footer 2026) | https://www.testgorilla.com/blog/talent-assessment-tools-anti-cheating/ | H |
| S20b | TestGorilla cheating-detection blog | https://www.testgorilla.com/blog/cheating-detection-skills-assessments/ | M |
| S21 | TestGorilla release notes (Dec 2025/Jan 2026; Feb/Mar 2026), candidate honesty policy | https://support.testgorilla.com/hc/en-us/articles/46569751180699 ; https://support.testgorilla.com/hc/en-us/articles/48961098742299 ; https://www.testgorilla.com/candidate-honesty-policy/ | M |
| S22 | TestGorilla ID Verification help article (Veriff) | https://support.testgorilla.com/hc/en-us/articles/44321353666715-ID-Verification | M |
| S23 | Codility Proctoring and Integrity page (PDF report redesign Jun 2026) | https://www.codility.com/1p/codility-proctoring-integrity/ | H |
| S24 | Codility AI posture page | https://www.codility.com/1p/codility-technical-assessments-with-full-ai-control/ | H |
| S25 | Codility Device Integrity article, desktop-app snippets, G2 | https://support.codility.com/hc/en-us/articles/46432701207569-Introducing-Device-Integrity ; https://www.codility.com/1p/cheating-apps-detection/ | M |
| S26 | Talview "why Talview" page | https://www.talview.com/en/why-talview | H |
| S27 | Talview blog on AI-tool blocking (18 Nov 2025) | https://www.talview.com/blog/online-test-cheating-prevention-software-that-blocks-ai-tools | H |
| S28 | Talview compliance, GDPR, retention snippets | https://www.talview.com/compliance ; https://www.talview.com/gdpr ; https://docs.talview.com/candidates/assessments/ae/how-to/how-we-protect-your-data | M |
| S29 | Eklavvya home page | https://www.eklavvya.com/ | H |
| S30 | Eklavvya remote proctoring page | https://www.eklavvya.com/remote-proctoring/ | H |
| S31 | SpeedExam online test platform page, listing snippets | https://speedexam.net/online-test-platform.html ; https://www.softwaresuggest.com/speedexam | H/M |
| S32 | Glider AI home page | https://www.glider.ai/ | H |
| S33 | Glider AI proctoring page | https://glider.ai/proctoring/ | H |
| S34 | Glider agentic interviews and ID Verify news | https://www.prnewswire.com/news-releases/glider-ai-launches-agentic-ai-interviews-human-like-conversational-interviews-with-deep-skills-validation-in-an-ai-proctored-environment-302455530.html ; https://hrtechfeed.com/?p=428013 | M |
| S34b | Talview Alvy agentic proctor, SAP listing | https://www.sap.com/uk/products/hcm/partners/talview-inc-ivy-interviewing-agent-and-alvy-proctoring-agent.html | M |
| S35 | Xobin home page | https://www.xobin.com/ | H |
| S36 | Xobin security whitepaper, ISO 42001 news, AI info page | https://xobin.com/trust-and-security-whitepaper ; https://xobin.com/news/xobin-iso-42001-certified/ ; https://xobin.com/ai-info/ | M |
| S37 | CodeSignal cheating and fraud page, 2026 press release | https://codesignal.com/cheating-and-fraud/ ; https://codesignal.com/newsroom/press-releases/codesignal-detection-systems-identify-and-stop-record-high-cheating-attempts-as-assessment-fraud-more-than-doubled-in-2025/ | M |
| S38 | HirePro proctoring listings | https://www.g2.com/products/hirepro-proctoring/discuss ; https://www.capterra.com/p/251906/HirePro-Proctoring/ | M/L |
| S39 | Adaface proctoring and pricing | https://www.adaface.com/ai-proctoring-tools ; https://www.adaface.com/pricing ; https://hirevire.com/articles/adaface-reviews-alternatives | M/L |
| S40 | Aadhaar / DigiLocker use in Indian exams (context only) | https://negd.gov.in/wp-content/uploads/2025/10/Integration-of-DigiLocker-with-TCS-iON-Recruitment-Workflow-PR_V.1-1.pdf | M |
| S41 | AI-cheating statistics (Fabric study via blog; vendor blogs) | https://agentmarketcap.ai/blog/2026/04/18/ai-cheating-detection-leetcode-hackerrank-technical-interview-collapse | L |
| S42 | Mettl AI Agility test, SpeechX news (Mar 2026), Mettl 2026 search | https://mettl.com/test/ai-agility-test/ ; https://newsbytes.ph/?p=87502 | M |
| S42b | Talview page comparing Xobin | https://www.talview.com/talview-xobin | L |
| S43 | Capterra / Software Advice for Eklavvya and SpeedExam | https://www.capterra.com/p/236844/Eklavvya-/reviews/ ; https://www.capterra.com/p/145796/SpeedExam/reviews/ | M |
| S44 | Eklavvya centre-based exams page | https://www.eklavvya.com/exam-center-based-assessments/ | H |
| S45 | Eklavvya help: 360-degree dual-camera proctoring | https://help.eklavvya.com/a/360-degree-proctoring/ | H |
| S46 | Eklavvya help: API docs | https://help.eklavvya.com/api-docs/ | H |
| S47 | Mettl support portal: API integration, webhooks, ATS integration articles | https://support.mettl.com/portal/en/kb/articles/api-integration-with-mettl ; https://support.mettl.com/portal/en/kb/articles/mettl-api-integration-flow ; https://support.greenhouse.io/hc/en-us/articles/360052385751-Mercer-Mettl-integration | M |
| S48 | Mettl blog on BPS certification (published 11 Mar 2024, updated 7 Mar 2025) | https://blog.mettl.com/bps-certification | H |
| S49 | Mettl psychometric pages and blog (reliability, validity numbers) | https://blog.mettl.com/psychometric-property-reliability-validity/ ; https://mettl.com/personality-profiler-test/ ; https://mettl.com/personality-inventory/ | M |
| S50 | Mettl campus selection page | https://mettl.com/campus-hiring/campus-selection/ | H |
| S51 | Mettl case study: content and on-ground support (200 centres) | https://www.casestudies.com/company/mercer-mettl/case-study/content-and-on-ground-support-for-techical-hiring | H |
| S52 | Talview proctoring infrastructure page | https://www.talview.com/proctoring-infrastructure | H |
| S53 | Talview docs: system requirements and secure browser compatibility | https://docs.talview.com/candidates/assessments/ae/diagnostics/system-requirements-for-taking-an-assessment | M |
| S54 | SpeedExam listings (question types, API, languages, price) | https://www.capterra.com/p/145796/SpeedExam/ ; https://www.getapp.com/exam-software/a/speedexam ; https://speedexam.net/online-exam-software.html | M |
| S55 | Glider help centre: live interview proctoring settings | https://glider.freshdesk.com/support/solutions/articles/70000676887-live-interviews-proctoring-settings | H |
| S56 | Glider AEDT position, ID Verify privacy, Findem title | https://glider.ai/?p=47402 ; https://glider.ai/what-is-ai-proctoring-hiring-guide/ | M |
| S57 | iMocha help centre proctoring articles (one page returned 404) | https://help.imocha.io/ai-enabled-proctoring ; https://help.imocha.io/how-to-enable-proctoring | M |
| S58 | Techjockey iMocha price page | https://www.techjockey.com/detail/imocha | M |
| S59 | HackerRank Chakra page | https://www.hackerrank.com/chakra | H |
| S60 | HackerEarth OnScreen (page body blocked; blogs and Product Hunt) | https://www.hackerearth.com/ai/onscreen ; https://www.hackerearth.com/blog/how-to-use-ai-interview-tools-without-losing-human-judgment | M/L |
| S61 | Talview Ivy listing on Microsoft marketplace (snippet; page itself 403) | https://marketplace.microsoft.com/en-us/product/talview.ivy | M |
| S62 | Chakra launch coverage (beta 500K interviews, 70-80% fewer flags, vendor figures) | https://techcrunch.com/2026/10/05/hackerranks-ai-interviewer-offers-a-glimpse-into-what-job-interviews-could-become/ | M |
| S63 | HackerEarth pricing page (USD) | https://www.hackerearth.com/recruit/pricing-country-switch | H |
| S64 | HirePro college hiring workflows page | https://hirepro.in/college-hiring-workflows/ | H |
| S65 | HackerEarth national-scale campus funnel case | https://www.hackerearth.com/recruit/customers/campus-hiring-at-national-scale-run-on-one-assessment-platform | H |
| S65b | HackerEarth university hiring page | https://www.hackerearth.com/recruit/university-hiring | H |
| S66 | iMocha campus hiring page and case studies (Digité, Avaya, Indian software firm) | https://www.imocha.io/solutions/campus-hiring ; https://www.imocha.io/customers/avaya-case-study-how-to-conduct-campus-recruitment-drive-successfully | H/M |
| S67 | HirePro mass-drive case studies (Fortune 500 firm, Delhivery) | https://www.casestudies.com/company/hirepro/case-study/fortune-500-global-professional-services-company-cuts-university-hiring-time-from-90-days-to-21-days-with-hirepro | M |
| S68 | HirePro BNP Paribas case | https://www.casestudies.com/company/hirepro/case-study/bnp-paribas-hires-300-interns-in-60-days-with-hirepro | H |
| S69 | TestGorilla test fact sheets and validity blog | https://www.testgorilla.com/test-library/cognitive-ability-tests/verbal-reasoning-test/facts/ ; https://www.testgorilla.com/blog/hiring-tools-validity-revisited | M |
| S70 | NYC Local Law 144 and EU AI Act explainers | https://techcrunch.com/2023/07/05/nycs-anti-bias-law-for-hiring-algorithms-goes-into-effect/amp ; https://resources.rework.com/libraries/ai-for-hr/ai-hiring-laws | M/L |
| S71 | Eklavvya comparison blog with Talview and iMocha INR figures (own marketing) | https://www.eklavvya.com/blog/?p=22891 | L |
| S72 | India AI interview platform comparison blog (HirePro INR per assessment) | https://www.thehirehub.ai/blog/ai-interview-platforms-india-2026 | L |
| S73 | Mettl pricing page and SelectHub listing | https://mettl.com/pricing/ ; https://www.selecthub.com/talent-assessment-tools/mercer-mettl/ | M/L |

## 6. Limits of this research

- G2, Capterra and Trustpilot were read only through search snippets, so complaint items are M at best.
- Several vendors (Talview, Eklavvya, SpeedExam, Glider, Xobin) have thin public docs, so many rows are Unknown on purpose. No help-centre or release-note pages were found for Mettl, Talview, Xobin, Glider or SpeedExam.
- Mettl, iMocha and TestGorilla library sizes and iMocha certificates conflict between pages; both numbers are shown.
- CodeSignal, HirePro and Adaface are covered only lightly (3 extra vendors, snippets only).
- All scale, accuracy and customer-count numbers are vendor claims.
