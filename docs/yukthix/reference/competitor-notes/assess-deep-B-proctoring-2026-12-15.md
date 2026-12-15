# Assess deep research, Group B: proctoring vendors and secure exam delivery (15 Dec 2026, second pass added)

Second pass (same day): sections 1, 2, 6, 7, 8, 11, 12 filled for all vendors; confidence audit (section 7 below); flag lifecycle (section 5); gaps no vendor covers (section 6); step-by-step flows from university and customer pages (section 8). Sections 3 to 5 in the big table are from the first pass; where section 7 (audit) disagrees with the big table, the audit wins.

Scope: Proctorio, Honorlock, Meazure Learning (ProctorU), Examity, Respondus, Talview, Mercer Mettl, Integrity Advocate, Constructor Proctor, Safe Exam Browser (SEB), plus three Indian or India-active vendors: Wheebox, AutoProctor, Eklavvya.
Method: public web search and page fetches only. No sign-ups, no trials, no forms, no downloads. Earlier work (research-proctoring.md, pricing-exam-proctoring.md, T08-secure-client.md) was read first. This file does not repeat the Sept 2026 complaint and price tables. It adds what is new or missing.

Confidence: H = page fetched and read. M = search-result snippet of the named page, or a page that fetch blocked. L = third-party or competitor claim. Source codes [S#] are listed at the end.
Cell codes: Y = yes, P = partly, N = no, U = unknown (not found publicly or behind sign-up).

---

## 1. Summary (10 lines)

1. Leaders by breadth of public proof: Constructor Proctor (most open numbers: 1:150 live ratio, 30+ violation types, on-prem option), Mercer Mettl (biggest India scale claims), Honorlock and Respondus (strongest in US universities), Talview (most marketing on AI tools and second camera).
2. Biggest 2026 trend: blocking AI helper apps. Honorlock (page updated 6 Oct 2026), Proctorio (May 2025), Talview (2025) and Mettl all say they stop apps such as Cluely from launching, using an app block-list or a companion app. All of it is vendor claim; no independent test was found.
3. Phone as second camera is now common: Respondus (beta 2 Feb 2026, QR code), Talview, Mettl, Constructor, Integrity Advocate (advanced settings). Honorlock only has a "side camera". Proctorio: unknown (a Talview table says no, L).
4. Human review is the selling line. Meazure says AI-only flags can be up to 30% false and only ~10% get human review (its own marketing, L). Honorlock says a live proctor checks each AI flag first. Constructor says a human confirms every flag.
5. Live ratios are rarely public. Only Constructor states one (1 proctor : up to 150 candidates, H). Honorlock says one alerted proctor focuses on one candidate. Mettl gives "2,000+ proctors in one day".
6. Biometric law: no confirmed new 2026 BIPA ruling or settlement against a proctoring vendor was found. Past: Respondus $6.25M settlement, Healy v Honorlock, ProctorU breach suit. A claimed "$1.2B student data settlement" (LawFold, Oct 2026) could not be verified; ignore it. Meazure settled with State Bar of California (about $1.35M, a service dispute, not biometrics, M).
7. Accessibility is now documented: Honorlock claims WCAG 2.1 AA and publishes 2026 accessibility reports (ACR). Integrity Advocate claims only WCAG 2.1 Level A. Talview shows a WCAG 2.1 badge without level. University pages still list real barriers (screen reader and keyboard problems in Honorlock verification).
8. SEB stays the free baseline: kiosk, config key, VM check. No camera, no ID, no review. Windows 3.10.3, macOS 3.7.2 (MPL 2.0 licence), iOS 3.6.2 (3 Mar 2026).
9. India: Mettl is the scale leader; Wheebox, Eklavvya, AutoProctor are smaller. None of the Indian vendors publish DPDP Act wording or Aadhaar handling that I could find. Data hosting in India is claimed only by Mettl (AWS India option, M).
10. Gaps for YukthiX to check against: no vendor publishes false-flag rates audited by a third party; no vendor publishes a candidate appeal flow in detail; second-device voice-LLM detection is only claimed through "wake phrase" speech detection (Honorlock) and is not proven by anyone.

---

## 2. Big table (rows = checklist ids, columns = vendors)

Columns: **Pr** Proctorio | **Ho** Honorlock | **MZ** Meazure / ProctorU | **Ex** Examity | **Re** Respondus | **Ta** Talview | **Mt** Mercer Mettl | **IA** Integrity Advocate | **Co** Constructor Proctor | **SEB** Safe Exam Browser | **Wh** Wheebox | **AP** AutoProctor | **Ek** Eklavvya

### Sections 1, 2, 6, 12 (second pass, 15 Dec 2026)

Most proctoring vendors do not own the questions or the marking: the LMS does (Canvas, Moodle, Blackboard, D2L). Where that is the case the cell says "LMS" and means "the product marks nothing itself; the LMS quiz does". Vendors that sell a full assessment platform (Meazure Exam Platform, Mettl, Talview, Eklavvya, AutoProctor's quiz tool, Respondus 4 as an authoring tool) have real answers. Format: row id, answer, short note, [source]. Anything not listed for a vendor is U.

| Vendor | 1.1 to 1.7 Question bank and authoring | 2.1 to 2.8 Test building | 6.1 to 6.7 Marking and results | 12.1 to 12.6 Certification and high stakes |
|---|---|---|---|---|
| **Proctorio** | 1.1 to 1.7: N, LMS. It wraps a Canvas (or other LMS) quiz; settings are saved in an "exam profile" that is reused on other exams (H [S27]) | 2.1 to 2.7: N, LMS. 2.8: P. "Open book" is not recommended because looking at notes triggers false flags (H [S27]) | 6.1: N, LMS marks. 6.5: P. Proctorio gradebook ranks sessions by suspicion level, not by score (H [S27]) | 12.x: U. Used by institutions for credit exams |
| **Honorlock** | 1.x: N, LMS. Question types not covered in its FAQ (H [S28]) | 2.x: N, LMS. 2.8: P. Admin can allow named apps such as Excel or an IDE (H [S2]) | 6.x: N, LMS marks | 12.1: P. "Professional education" and corporate/interview pages exist (M [S29]). 12.2 to 12.6: U |
| **Meazure / ProctorU** | 1.1: U (types not listed). 1.3: P, automated item generation is offered. 1.4: Y, item workflow keeps unvetted items off exams. 1.5: P, migration team imports client content. 1.7: U (H [S30]) | 2.1: Y, form assembly and competency areas. 2.2 to 2.8: U (H [S30]) | 6.1: Y, scoring tool for constructed-response items. 6.4: U (psychometrics not covered). 6.5: Y, custom reports, Excel/CSV export. 6.2, 6.3, 6.6, 6.7: U (H [S30]) | 12.1: Y, permission roles, branding. 12.2: Y, test-takers buy and schedule exams from their profile ("commerce tab"). 12.3: U. 12.4: U. 12.5: P, item security by workflow (H [S30]). 12.6: P, State Bar of California used it (M [S24]) |
| **Examity** | U. Part of Meazure; no separate authoring product found | U | U | 12.2: P, test-takers schedule and pay for live sessions (M, earlier file). Others U |
| **Respondus** | 1.1: Y, Respondus 4 supports 15 question types incl. calculated. 1.2: P, publisher test banks free to adopting instructors. 1.5: Y, import from Word, RTF, QTI (1.x only) and CSV (H [S31]). 1.6: U. 1.3: N | 2.x: N, LMS builds the test; Respondus 4 publishes to Canvas, Blackboard, Brightspace, Moodle and moves tests between LMS (H [S31]) | 6.x: N, LMS marks. Monitor gives "review priority", not marks (H [S32]) | 12.x: N. Higher-ed focus |
| **Talview** | 1.1: Y, objective, coding, async video, proctored (M [S33]). 1.3: P, AI help to generate questions during a live interview (M [S33]). Others U | 2.4: Y, coding in 80+ languages, real-time Code-Pair (M [S33]). 2.3: P, personality, cognitive, SJT (third-party list, L). 2.5: Y (Code-Pair) | 6.x: U. G2 reviewer wanted more reporting detail (earlier file) | 12.2: Y, docs have a "Booking a Paid Exam" page (H [S34]). 12.1 and 12.3 to 12.6: U |
| **Mercer Mettl** | 1.1: Y, MCQ, short and long answer, code snippet, diagram, case study, coding (M [S35]). 1.2: Y, about 100,000 technical questions, 500+ skills (M [S35]). 1.3: U (none found). 1.6: P, localisation figure unclear | 2.4: Y, coding languages 25+ to 100+ depending on page (M [S35]). 2.5: Y, virtual coding interviews. 2.7: Y, ready role tests. 2.3: U. 2.8: P, "navigation control" mode allows open-book with proctoring (H [S36]) | 6.1: Y, coding auto-graded (M [S35]). 6.5: Y, Credibility Index report (H [S36]). 6.2: U | 12.1: P, certification software page exists (M). 12.3 to 12.6: U. 12.6: P, IIMB and DU-scale clients named (M, earlier file) |
| **Integrity Advocate** | N, LMS. Used inside Brightspace, Thought Industries and other LMS courses (M [S15]) | N, LMS | 6.7: Y, can issue verifiable credentials (H [S14]); marking is LMS | 12.x: U |
| **Constructor Proctor** | N for authoring in Proctor itself; other Constructor products not checked | 2.x: N. Proctor adds oversight modes per exam (H [S13]) | 6.x: N | 12.5: P, customer story cites ISO 17024-compliant exams (H [S13]). 12.6: P, a university (UNISA) runs it with Moodle in 2026 (M) |
| **Safe Exam Browser** | N | 2.x: N. Teacher chooses URL filters, quit link, display limit in Moodle quiz settings (H [S37]) | N | N |
| **Wheebox** | U. Part of an assessment company (earlier file) | U | U | 12.6: Y, used in large India exam days and an IIT-Bhubaneswar case (earlier file, M) |
| **AutoProctor** | 1.1: P, "multiple question types". 1.2: P, randomised question banks. 1.5: Y, bulk upload from spreadsheets (H [S38]) | 2.1: P, randomised banks. 2.x others U | 6.1: P, built-in quiz tool, automatic certificates (6.7) (H [S38]) | 12.x: U |
| **Eklavvya** | 1.1: P, authoring and coding tests (earlier file). 1.6: P, a blog on multi-language exams, no list (H [S39]) | 2.4: Y, coding tests (earlier file) | 6.2: Y, AI descriptive evaluation and on-screen marking (earlier file, H). 6.5: P, integrity and behaviour analytics, audit-ready logs (H [S39]) | 12.6: Y, universities use it for entrance, semester and PhD exams, Sharda University on-screen marking (M [S21]). 12.3: P, "centre-based exams" listed (earlier file) |

### Section 3: Delivery (rows checked)

| Row | Pr | Ho | MZ | Ex | Re | Ta | Mt | IA | Co | SEB | Wh | AP | Ek |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 3.1 Invite / link / LMS | P: via LMS (M) | P: LMS-native (M) | P: scheduling plus LMS (H [S7]) | U | P: LMS only (M) | Y: link/email (M) | Y: email, OTP (H [S11]) | P: LMS, API (H [S14]) | Y: LMS (30+) or standalone (M) | P: via LMS/Moodle (M) | U | Y: Google/MS Forms link (earlier file) | U |
| 3.2 Campus drives | U | U | U | U | U | U | P: semester exam tool, campus clients (M) | U | U | N | P: 30,000 exams in one day (M) | U | P: universities named (M [S21]) |
| 3.3 Scheduling | N | N | Y: appointment scheduling, rush fees (H [S7], earlier file) | Y: scheduled live (M) | N | U | U | U | P: dispatch queue (H [S13]) | N | U | N | U |
| 3.4 Test centres | N | N | U | U | N | U | P: some centre-based (M) | N | N | N | U | N | P: centre-based exams listed (earlier file) |
| 3.5 Low bandwidth / offline | U | U | U | U | U | U: high bandwidth in pre-check complaint (earlier file) | U | U | U | N: needs network for exam server (L) | U | U | U |
| 3.6 Phone / tablet delivery | N: desktop only (L, Talview table [S23]) | N (L [S23]) | N (L [S23]) | N (L [S23]) | P: SEB-like iOS not applicable; Monitor is desktop (M) | Y: "built for mobile" (L [S23]) | P: phone used as 2nd camera only (H [S11]) | Y: computers, Chromebooks, tablets, mobile (H [S14]) | Y: mobile app for phones and tablets (H [S13]) | Y: iOS app (M [S16]) | U | U | U |
| 3.7 Secure / lockdown browser | Y: extension plus Companion app (M [S3]) | Y: BrowserGuard + app blocking (H [S1]) | Y: Guardian Browser / Extension (H [S7]) | U | Y: LockDown Browser (own) (H) | Y: secure browser (H [S9]) | Y: Mac and Windows (H [S11]) | N: no install, browser only (H [S14]) | Y: blocks 150+ apps, VM check (H [S13]) | Y: this is the product (M [S16]) | Y: secure browser (M) | N: tab/focus only (earlier file) | U |
| 3.8 Accommodations / accessibility | P: VPAT on request, no WCAG statement found (M [S19]) | Y: WCAG 2.1 AA claim, ACR Aug 2026 PDF, accommodation settings (M [S17]) | P: "better accessibility and device setup" release note Sep 2025 (H [S7]) | U | P: instructor settings (M) | P: WCAG 2.1 badge, level not stated (H [S9]) | U | P: WCAG 2.1 Level A only (H [S14]) | Y: accommodation notes shown to proctor, accessibility statement (H [S13]) | P: NVDA/JAWS not compatible with one kiosk mode; works in another (M [S16]) | U | U | U |
| 3.9 Candidate languages | U | U | U | U | U | U | U | Y: 65+ languages (H [S14]) | Y: 40 interface languages (H [S13]) | U | U | U | U |

### Section 4: Proctoring (deep)

| Row | Pr | Ho | MZ | Ex | Re | Ta | Mt | IA | Co | SEB | Wh | AP | Ek |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 4.1 AI webcam | Y: face and gaze when institution enables; "mobile device detection (AI)" in Verify Video (M [S19]) | Y: phones, smartwatches, other devices; speech wake phrases (H [S1]) | P: AI flags reviewed by humans; no AI-only service since 2021 (M [S7]) | P: auto tier AI; live tier "no AI, no biometrics" (UK G-Cloud, M) | Y: Monitor facial detection (H) | Y: AI plus smart device detection (M [S9]) | Y: face, phone, distraction, multi-person (H [S11]) | Y: automated detection, human verified (H [S14]) | Y: 30+ violation types, 0-100 suspicion score (H [S13]) | N | Y: face recognition, face and voice tracking (M [S20]) | Y: camera, mic, screen, impersonation add-on (M [S22]) | Y: AI image, video, audio proctoring (M [S21]) |
| 4.2 Screen / multi monitor | Y: screen recording (earlier file) | Y: desktop activity recorded (H [S2]) | Y: Guardian (H [S7]) | U | Y: screen-only recording and screen video (M [S5]) | Y (M) | Y: lockdown limits to test screen (H [S11]) | Y: "screens" monitored (H [S14]) | P: via secure browser, not described in detail (H [S13]) | Y: kiosk, no other apps (M [S16]) | U | Y: session recording is a +4 credit add-on (earlier file) | U |
| 4.3 Audio | Y (M) | Y: speech detection for wake phrases (H [S1]) | Y (M) | Y: audio tracked (M) | Y (M) | Y: voice prompts (H [S9]) | Y: voice filtering, muted mic tracking (H [S11]) | Y: audio and video monitored (H [S14]) | P: talking in room detected; audio recording not described (H [S13]) | N | Y: voice tracking (M [S20]) | Y (earlier file) | Y (M) |
| 4.4 Room scan / second camera | U for second camera; room scan Y (earlier file); Talview table says no 2nd camera (L [S23]) | P: optional side camera; phone-as-camera not stated; room scan Y (H [S1]) | P: room scan Y (earlier file); 2nd camera U | U | Y: phone or tablet second camera via QR code, beta 2 Feb 2026; instructor sees frontal, second camera and screen videos (M [S5][S6]) | Y: phone via QR code; 360 room scan (M [S9][S10]) | Y: phone as second camera, alert if it disconnects; room scan not on page (H [S11]) | Y: room scan and second-camera checks in advanced settings (H [S14]) | Y: phone as second camera (H [S13]) | N | Y: 360 room scan (M [S20]) | Y: "auxiliary device" phone pairing, +4 credits (M [S22]) | Y: two cameras for 360 view; proctor can request surroundings view (M [S21]) |
| 4.5 ID and face match (Aadhaar) | Y: ID check (earlier file) | Y: ID verification (H [S1] link) | Y: live ID check (earlier file) | Y: photo ID, challenge questions (M) | P: facial detection, not recognition; ID check option (M) | Y: "Advanced ID Match" (H [S9]) | Y: email, mobile OTP, official ID, face check in exam (H [S11]) | Y: selfie plus ID, human confirms (H [S14]) | Y: face match and ID, proctor confirms (H [S13]) | N | Y: face recognition (M [S20]) | P: ID card match; no Aadhaar mention found (M [S22]) | U |
| 4.6 Live human proctors, ratio, chat | P: optional, "bring your own proctor" (L [S23]) | Y: Live Pop-In; alerted proctor focuses on one candidate; ratio not published (M [S26]) | Y: staff proctors; ratio not published (H [S8]) | Y: Examity staff; old ratio data only from 2021 (M) | N: automated only (M) | Y: certified live proctors; no ratio on page (H [S9]) | Y: live proctors with chat; "2,000+ proctors in one day" (H [S11]) | Y: live proctoring service launched (M [S15]) | Y: up to 1:150, set per exam, dispatch queue (H [S13]) | N | P: live proctoring listed on topic page only (M) | N (earlier file) | Y: live view plus chat (M [S21]) |
| 4.7 Record and review | Y: institution reviews (M) | Y: AI flags then proctor, then instructor (M) | Y: human review before forwarding (M [S7]) | Y: Auto Premium has human audit of recording (earlier file) | Y: instructor review dashboard (M) | Y (M) | Y: recording review to verify flags (H [S11]) | Y: time-stamped, human-verified (H [S14]) | Y: post-exam review mode (H [S13]) | N | Y (M) | Y: report with evidence (earlier file) | Y (M) |
| 4.8 AI cheating tools (Cluely, overlays, second device) | P: says unauthorised apps cannot launch; blog 28 May 2025; no tests; no second-device claim (H [S3]) | P: allow-list and block apps, "invisible assistants" named, Cluely named in blog 6 Oct 2026; wake-phrase speech detection for voice assistants (H [S1][S2]) | U for 2026 (no AI-tool release note found) (M [S7]) | U | P: LockDown Browser used on quizzes "to combat AI tools" (M [S5]); handheld-device flag listed in webinar text (M) | P: claims it blocks Cluely and detects overlays and voice prompts, 2025 posts (H [S9]) | P: blog says it blocks AI tools; no detail (M [S12]) | P: "ExposeAI" tool (M [S15]) | P: app block-list 150+, VM detection (H [S13]); no Cluely-specific claim found | P: blocks other apps in kiosk; no overlay claim (M [S16]) | U | U | U |
| 4.9 Plagiarism / LLM answer detection | U | P: flags AI-generated text (M) | U | U | U | U | U | P: ExposeAI (M [S15]) | U | N | U | U | U |
| 4.10 Browser lockdown signals | Y: tab, copy-paste, full screen (earlier file) | Y: BrowserGuard flags attempted AI use (H [S1]) | Y (M) | U | Y: LDB blocks copy, print, other sites (M [S5]) | Y: disables shortcuts, restricts navigation (H [S9]) | Y (H [S11]) | P: "participation" monitoring (H [S14]) | Y (H [S13]) | Y: kiosk, config key (M [S16]) | Y (M) | Y: tab-switch (earlier file) | Y (M) |
| 4.11 Proctor workforce product | U | U | U | U | U | U | U | U | Y: dispatching interface queues and prioritises sessions (H [S13]) | N | U | N | U |

### Section 5: Integrity review (deep)

| Row | Pr | Ho | MZ | Ex | Re | Ta | Mt | IA | Co | SEB | Wh | AP | Ek |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5.1 Flags with evidence, score | Y: suspicion level and timeline (earlier file) | Y: flags with clips; AI flags and proctor alerts (M) | Y: reports; AI flags reviewed (M) | Y (M) | Y: "priority" review ranking (earlier file) | U | Y: "Credibility Index", incident list and duration (H [S11]) | Y: time-stamped human-verified result (H [S14]) | Y: 0-100 suspicion score, video evidence, event timeline (H [S13]) | N | U | Y: flagged evidence report (M [S22]) | U |
| 5.2 Review workflow, second reviewer | P: instructor only (M) | Y: proctor then instructor (M) | Y: staff review then institution (M [S7]) | Y (M) | P: instructor (M) | U | P: recording review (H [S11]) | Y: AI, then trained reviewer (H [S14]) | Y: designated reviewers confirm or dismiss (H [S13]) | N | U | P: owner makes final call (M [S22]) | U |
| 5.3 Candidate appeal | U: no vendor flow found; institutions handle it | U | U | U | U | U | U | U | U | N | U | U | U |
| 5.4 Evidence retention, deletion | P: encrypted, institution sets retention (M [S19]) | U: links to privacy notice, no period on page (H [S1]) | U | U | U | U | U | Y: org controls retention; video typically discarded within 24 h, only validated flags kept (H [S14], M [S15]) | U: HECVAT downloadable (H [S13]) | N | U | U | U |
| False-flag handling (extra) | Vendor says bias audit found none; no independent check (M [S19]) | Human checks flag first; 2025 paper estimates about 1% false positive upper bound without human check (M [S26]); rival claims up to 30% for AI-only (L [S8]) | Says human-led cuts false flags; unverified (L [S8]) | U | Univ. of Denver advises against face detection feature (earlier file) | "reduces false positives", no numbers (M) | 98% accuracy claim (self-reported, M [S12]); rival says false positives (L) | Human verifies each flag (H [S14]) | Human confirms every flag (H [S13]) | N/A | U | U | U |

### Section 7 and 8: Candidate experience and integrations (second pass)

| Row | Pr | Ho | MZ | Ex | Re | Ta | Mt | IA | Co | SEB | Wh | AP | Ek |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 7.1 System check, practice | P: re-entry help only; no practice page read | U | Y: install Guardian Browser, test same setup on same computer (H [S40]) | U | Y: second-camera device check page; Webcam Check at start (H [S41]) | Y: Secure Browser diagnostics, video diagnostics, launch 15-20 min early (M [S42]) | Y: system check via Secure Browser and ID/room steps (H [S43]) | Y: camera and mic test with photo (H [S44]) | U | N | U | U | U |
| 7.2 Help during test | P: "re-entry with agent" so support can let student back in (H [S27]) | Y: 24/7/365 support (H [S28]) | Y: in-session chat, phone, ticket (H [S40]) | Y: phone, email, live chat all day (M [S45]) | N: LMS/instructor | Y: "Need Help" button reaches proctor (H [S46]) | Y: chat with proctor; disconnected candidate needs proctor to authorise resume (H [S43]) | P: support is a chat bot that hands to an agent (H [S47]) | P: proctors can send warnings (M) | N | U | U | Y: two-way chat with proctor, pause/resume (H [S39]) |
| 7.3 Consent, privacy notice, data request | Y: privacy notice and COPPA page (M [S19]) | Y: Exam Taker Privacy Notice; data collected only while exam runs; no sale of data; can remove extension after (H [S28]) | U | U | Y: BIPA message (M) | Y: onboarding screen asks to review recording and privacy, then accept (H [S46]) | P: GDPR processor page (M [S12]) | Y: accept privacy policy before ID photo (H [S44]) | U | N | U | Y: Privacy Policy, DPA, Trust Center pages (H [S38]) | U |
| 7.4 Complaint themes (new in 2026) | Instructors: movement causes false flags; not for open-book (H [S27]) | Screen-reader and keyboard barriers in verification (M [S17]) | Setup 8-20 min before exam starts (H [S40]); late-booking fees (H [S40]) | Earlier file | 8 h average processing before review (M [S32]); privacy worry about second camera (M [S6]) | Antivirus blocks Secure Browser (M [S42]) | Rival says false positives (L) | Reviewers "inconsistent" per a G2 reviewer (M, search) | U | NVDA/JAWS in one kiosk mode (M [S16]) | U | U | U |
| 8.1 ATS / HRMS | N | N | N | N | N | P: "ATS integrations" claimed on G2, none named (M) | U | N | N | N | U | N | U |
| 8.2 LMS / LTI | Y: Canvas (H [S27]); others U | Y: Canvas, Blackboard, Moodle, D2L, Open LMS; LTI 1.3; custom LTI (M [S29]) | Y: LTI 1.3; Moodle LTI Record+ (M [S7]) | Y (M) | Y: Respondus 4 and LDB work with Canvas, Blackboard, Brightspace, Moodle (H [S31]) | Y: Moodle quiz attempt flow documented (M [S34]) | Y: Moodle, Canvas, Blackboard, D2L via Chrome extension or REST API; LTI "almost immediate", non-LTI up to a week (H [S36]) | Y: D2L Brightspace, Thought Industries (M [S15]) | Y: Moodle plugin and LTI; MoodleCloud needs LTI (M [S13]) | Y: Moodle quiz setting with config key (H [S37]) | U | P: Google and Microsoft Forms (H [S38]) | U |
| 8.3 SSO, API, webhooks | U | U | U | U | U | U | Y: REST API (H [S36]); SSO U | Y: API (M) | U | N | U | Y: API and SDK pages (H [S38]) | Y: proctoring API page (M [S21]) |

### Section 9: Security and compliance (deep)

| Row | Pr | Ho | MZ | Ex | Re | Ta | Mt | IA | Co | SEB | Wh | AP | Ek |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 9.1 ISO 27001, SOC 2 | Y: SOC 2 Type 1 and 2 (A-LIGN), ISO 27001:2022, ISO 27018, ISO 42001 listed (M [S19]); ISO 27018 date conflicts between sources | Y: SOC 2 Type 2 badge "2026" (H [S1]) | U | U | U | Y: SOC 2, ISO 27001, GDPR, WCAG badges (H [S9]) | Y: ISO 9001, ISO 27001, SOC 2 Type 2 (H [S11]; 2020/2021 PDFs may be old) | Y: GDPR, SOC 2 (H [S14]) | Y: ISO 27001, GDPR, HECVAT; cites FERPA, COPPA, EU AI Act (H [S13]) | N/A (open source) | P: says ISO and CERT-In and infra provider SOC 2 / GDPR; no named certificate (M [S20]) | U | P: ISO 27001:2013 and CERT-In claimed (M [S21]) |
| 9.2 GDPR, DPDP, India data | GDPR Y; Amsterdam court 2020 earlier file; DPDP U | GDPR U; DPDP U | U | U | U | GDPR badge; DPDP and India hosting not addressed (H [S9]) | GDPR processor role (M [S12]); India hosting option on AWS (M [S12]); DPDP not found | GDPR Y; DPDP U | GDPR Y; cloud, private cloud, on-prem, air-gapped (H [S13]); DPDP U | N/A | Azure Tier IV, India implied not stated (M [S20]); DPDP U | U | India data centre not stated (M [S21]) |
| 9.3 Bias / fairness audit | P: says bias audit found "no measurable bias", no independent proof (M [S19]) | P: annual third-party accessibility test, no bias audit seen (M [S17]) | U | U | N: peer-reviewed study found skin-tone gap (earlier file) | U: markets "bias-free" without method (H [S9]) | U | U | U | N/A | U | U | U |
| 9.4 Biometric data and consent | P: says face detection not recognition; Hines BIPA case: Proctorio says expert found no biometric collection; outcome not clear (M [S18]) | P: BIPA suit Healy (earlier file); no biometric statement on page (H [S1]) | P: breach and BIPA suit 2021 (earlier file); UK listing says live tier has no biometrics (M) | P: same UK listing (M) | P: $6.25M BIPA settlement (earlier); DePaul BIPA suit dismissed Jan 2023 (M) | P: face ID claimed; consent text not seen (H [S9]) | P: facial verification during exam (H [S11]); consent U | Y: biometric recognition listed on Capterra (M) | P: face match; consent U | N | P: face recognition on Azure Cognitive (M [S20]) | U | U |

### Section 10: Scale and reliability (deep)

| Row | Pr | Ho | MZ | Ex | Re | Ta | Mt | IA | Co | SEB | Wh | AP | Ek |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 10.1 Concurrency, largest exam, uptime | U | U | U: 2026 maintenance schedule published (H [S7]) | U | U | U | Y: 200K concurrent assessments in one day, 2,000+ proctors in one day, 32M+ proctored (vendor claim, H [S11]) | U | Y: 10,000+ simultaneous sessions (vendor), G2 says up to 50K (L); one customer 1,000+ exams a day at peak (H [S13]) | N/A: runs on client, scale depends on host | P: 30,000 proctored exams in one day (M [S20]); also "thousands of concurrent" (M) | U | U |

### Section 11: Pricing (second pass; earlier price tables are in pricing-exam-proctoring.md)

| Row | Pr | Ho | MZ | Ex | Re | Ta | Mt | IA | Co | SEB | Wh | AP | Ek |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 11.1 Model | Per exam or per student, quote (earlier file) | Flat annual licence or volume tiers by FTE; per student or per exam; no list price; support and training included (M [S29]). K-State page: $500 per class section over 20 students, $100 per emergency exam (M, one campus). A Software Advice "$17 a month" figure conflicts; ignore (L) | Per exam by length; rush fees within 72 h; cancel under 24 h fee (H [S40]) | Per test, tiered (earlier file) | Seat tiers, student $15 (earlier file) | Unit-based quote; ~150-200 minimum (earlier file) | Quote only | Conflicting ($3.50 per user vs contact us); treat U (L) | Quote (earlier file) | Free, open source (H) | U | INR credits; 10 free attempts; SOC 2 Type 2 and GDPR badges on page (H [S38]) | Free 25 credits then quote (earlier file) |
| INR price public? | N | N | N | N | N | N | N | N | N | Free | N | Y: from Rs 9 per attempt (earlier file) | Partly: "from Rs 30,000" is third party (L) |

---

## 3. Per vendor: standouts and main complaints

### Proctorio
- Standouts: broad security certificate list (SOC 2 Type 1 and 2, ISO 27001:2022, ISO 27018, ISO 42001; M [S19]); recordings encrypted and the vendor says it cannot decrypt them (M [S19]); says face detection is not face recognition, a point used in BIPA defence (M [S18]); blog on blocking Cluely by stopping unauthorised apps from launching, 28 May 2025 (H [S3]); Companion app for stronger settings (M [S3]).
- Main complaints (new or restated): no confirmed second camera (a Talview table says none, L [S23]); accessibility history; no retention period on the pages I could read; the May 2026 blog about AI cheating and phones has no product detail (H [S4]).

### Honorlock
- Standouts: names "invisible exam assistants" and offers block/allow app lists (H [S1]); blog on Cluely updated 6 Oct 2026 (H [S2]); speech detection for wake phrases such as "OK Google" (H [S1]); Live Pop-In where a proctor checks the AI flag before interrupting (M [S26]); SOC 2 Type 2 badge 2026 (H [S1]); accessibility conformance reports dated 2026 (M [S17]).
- Main complaints: no public proctor ratio, no false-flag rate; side camera only, no phone-as-camera step shown (H [S1]); university pages list screen-reader and keyboard barriers in the verification step (M [S17]); Healy BIPA case and Ogletree room-scan ruling (earlier file).

### Meazure Learning (ProctorU) and Examity
- Standouts: human-led model; stopped AI-only service in 2021 (M [S7]); Guardian Browser and Guardian Extension with regular release notes (latest in list 14 Dec 2026, H [S7]); Blackboard Ultra detection (Feb 2026, M); claims 7 in 10 unpermitted resources are caught before the exam starts (L, own marketing [S8]).
- Main complaints: no 2026 AI-cheating-tool release found; State Bar of California settlement (about $1.35M, M [S24]); earlier no-show and wait complaints (earlier file). Examity: tier details only from UK G-Cloud listing (live = no AI, no biometrics; record and review = AI, no biometrics, M).

### Respondus (LockDown Browser and Monitor)
- Standouts: Second Camera released as beta 2 Feb 2026, phone or tablet via QR code, instructor sees three videos (frontal, second camera, screen) (M [S5][S6]); LockDown Browser now used on quizzes to limit AI tools (M [S5]); Word and Excel during a secure exam (Aug 2025, M); low cost per earlier file.
- Main complaints: privacy worry about the second camera (NIU note, M [S6]); skin-tone study and BIPA settlement (earlier file); Respondus's own release page returned 403, so details are from university pages.

### Talview
- Standouts: second camera via QR code, 360 room scan, "smart device detection" (M [S10]); Cluely pages (2025) and "Advanced ID Match" (H [S9]); SOC 2, ISO 27001, GDPR, WCAG 2.1 badges and Velocity Network membership (H [S9]).
- Main complaints: much of the evidence is its own marketing, plus a comparison blog that rates rivals (H, L trust [S23]); no live ratio; "bias-free" claim without method (H [S9]); no India data-residency statement (H [S9]).

### Mercer Mettl
- Standouts: biggest scale claims (200K concurrent assessments in a day, 2,000+ proctors in a day, 32M+ proctored, 700+ customers, H [S11]); phone as second camera with disconnect alert; three-point ID (email, OTP, official ID); Credibility Index report; voice filtering; secure browser on Mac and Windows (H [S11]); ISO 27001 and SOC 2 Type 2 badges (H); India/Europe/China hosting on AWS (M [S12]).
- Main complaints: 98% accuracy is self-reported (M [S12]); rival and a law-firm site question false flags (L); no DPDP wording found; no 2026 changelog found.

### Integrity Advocate
- Standouts: no install, works in browser on computers, Chromebooks, tablets and phones; 65+ languages; hybrid AI plus human review with time-stamped results; room scan and second-camera checks in advanced settings (H [S14]); ExposeAI and live proctoring launched (D2L partnership page, M [S15]); video typically deleted within 24 h, only validated flags kept (Gartner profile, M [S15]); credential issuance (H [S14]).
- Main complaints: WCAG 2.1 Level A only (H [S14]); pricing unclear and conflicting; I could not find "CounterAI" (the product name seems to be ExposeAI; earlier fetch summary used a wrong name).

### Constructor Proctor
- Standouts: only vendor with a public live ratio (up to 1:150, set per exam); 30+ violation types; 0-100 suspicion score; three oversight modes; 150+ blocked apps and automatic VM detection; lockdown-only mode without webcam; phone as second camera; mobile app; cloud, private cloud, on-prem, air-gapped; GDPR, ISO 27001, HECVAT; 40 languages; accommodation notes shown to proctors (all H [S13]).
- Main complaints: 90% accuracy and concurrency numbers are vendor claims; no Cluely-specific statement found; room scan not mentioned; no independent test found.

### Safe Exam Browser
- Standouts: free and open source; kiosk mode; Browser Exam Key and Config Key; refuses to run in a VM unless allowed; Windows 3.10.3, macOS 3.7.2 (MPL 2.0), iOS 3.6.2 on 3 Mar 2026 (M [S16]); iOS options for VoiceOver, Zoom and others (M [S16]).
- Main complaints: no camera, ID or review; some kiosk modes break NVDA and JAWS; VM detection had false positives fixed in 3.8.0 and improved in 3.10.1 (M [S16]); macOS and iOS need a quit password to be secure; no overlay or AI-tool detection claim found.

### Wheebox (India)
- Standouts: face recognition and AI via Microsoft Cognitive Services plus own face and voice tracking; 360 room scan; 30,000 proctored exams in one day (M [S20]); Azure Tier IV hosting (webinar deck, M).
- Main complaints: named ISO certificate not shown; ETS link not found; its main page was a placeholder when fetched, so features rely on search snippets; privacy complaints in earlier file.

### AutoProctor
- Standouts: phone "auxiliary device" mode and impersonation detection as add-ons (M [S22]); cheap per attempt (earlier file); Google and Microsoft Forms use.
- Main complaints: feature pages found only on a dev domain (ap-dev.onrender.com), so may not be current; no Aadhaar mention; no live proctors; one source says US-based, another shows INR pricing, so origin is unclear.

### Eklavvya (India)
- Standouts: two-camera 360 view, live view plus request to show surroundings, ISO 27001:2013 and CERT-In claimed, universities use it for entrance, semester and PhD exams; Sharda University used on-screen marking (M [S21]).
- Main complaints: data centre location not stated; marketing-only evidence; 404 on the proctoring page.

---

## 4. Extra features not in the checklist

1. **App allow-list with exceptions** (Honorlock): block everything except named apps such as Excel or an IDE. Allow-list per exam is the practical way to let candidates use some tools. [S2]
2. **Wake-phrase speech detection** (Honorlock): listens for "OK Google" or "Hey Siri" to catch voice assistants. [S1]
3. **Credibility Index** (Mettl): single integrity report with incident count and duration. [S11]
4. **Muted-microphone rule** (Mettl): test can end if mic is muted too long. [S11]
5. **Lockdown-only mode with no webcam** (Constructor). [S13]
6. **Accommodation notes on the proctor's screen** (Constructor); **accommodation settings that switch off specific flags** (Honorlock via UW-Madison page, M [S17]).
7. **Air-gapped and on-prem deployment** (Constructor). [S13]
8. **Phone disconnect alert** for the second camera (Mettl). [S11]
9. **Respondus three-video review**: front camera, second camera and screen played together. [S6]
10. **Verifiable credentials** (Talview: Velocity Network; Integrity Advocate: credential issuance). [S9][S14]
11. **Published accessibility conformance reports with dates** (Honorlock Instructor ACR August 2026, M [S17]).
12. **Instant data discard** (Integrity Advocate: video typically deleted within 24 h, keep only validated flags). [S15]
13. **ISO 42001 (AI management)** listed for Proctorio (M [S19]); relevant to EU AI Act language that Constructor also cites. [S13]
14. **Vendor-written rival comparison pages** (Talview, Meazure): they argue live-human versus AI-only. Useful to know the sales arguments YukthiX will face.

Not found for anyone: independent test of Cluely or Interview Coder detection; published candidate-appeal flow; false-flag rate audited by a third party; DPDP Act statement; Aadhaar handling.

---

## 5. How each one handles a flag, start to end

Based on university help pages and vendor help pages, not marketing. Where a step is not documented I say so. "Institution" means the university or company that bought the product.

| Vendor | Who sees the flag first | Who decides | Can the candidate appeal | How long is evidence kept |
|---|---|---|---|---|
| **Proctorio** | Nobody live by default. AI marks frames; the Canvas gradebook lists sessions by suspicion level (high red, medium orange, low green) with a timestamp per flag. Instructor can change the severity setting after the exam and scores update at once (H [S27]; M search) | The instructor. Proctorio says it reports data and does not decide misconduct (M) | Not in the vendor's pages. Pitt advises a department policy for escalating flags because movement causes false flags (H [S27]) | Not stated. Set by the institution (M [S19]) |
| **Honorlock** | AI flags the event; a live proctor reviews it first (Live Pop-In). Instructor opens the "Recommended" list, sees levels Low, Medium, High and Confirmed, and jumps to each timestamp; urgent items arrive by email (H [S48]) | The institution decides on action; the vendor does not (H [S28]) | Vendor FAQ has no appeal process. Lamar page also silent on appeals (H [S48]). University of Minnesota gives accused students the right to view the video (M [S51]) | 365 days by default, shorter or longer if the institution asks; deleted when the period ends (H [S28]). Longer for integrity cases or grade challenges, e.g. ASU (M [S51]) |
| **Meazure / ProctorU** | Live+ : a proctor watches the whole session, can control mouse and keyboard during start-up only, then view only; session fully logged (H [S40]). Human reviews AI reports before they go to the institution (M [S7]) | The institution decides. Instructor is told to email right away with screenshots if there is a problem (H [S40]) | Not described. Candidate contacts support and the instructor (H [S40]) | U |
| **Examity** | Live proctor during the session. In "Live Authentication + Audit", a proctor and an auditor review both the authentication and the recording after the exam (M [S45]) | The institution | U | U |
| **Respondus** | Nobody live. Monitor makes a Low, Medium or High "review priority" from face, device, network and interaction data, with flags, milestones, timeline and thumbnails. Average 8 hours before video is ready (H [S32]; M) | The instructor. The page says flags are not cheating (H [S32]) | Not in vendor pages. Some universities say only Monitor recordings count as evidence in their policy (M [S50]) | Not on the vendor page. One university states 12 months (M [S50]) |
| **Talview** | Live proctor can be reached with a "Need Help" button; AI flags go to reviewers (H [S46]; M) | The institution. Review screens not documented in pages I could open | U | U |
| **Mercer Mettl** | Seven AI flag types (face not visible, another person, away from window, looking away, face partly visible, not present, phone). Live proctor sees live feed, screenshots every 60 s, audio off by default. Admin sees Credibility Index and Score (H [S43][S36]) | The institution's admin. A disconnected candidate can resume only if a proctor authorises it (H [S43]) | U | Not stated (H [S43][S36]) |
| **Integrity Advocate** | AI flags; an Integrity Advocate human reviewer checks every flag and can remove it (for example a sneeze). Teacher gets a report about 5 minutes after the session saying clear or flags need attention (H [S44]) | The teacher; at Deakin the review team passes validated flags to the university's assessment team for final validation (M [S15]) | Partly: a student who thinks a flag is false can use the vendor's support line, which starts with a chat bot (H [S47]). Not a formal appeal | Recordings deleted after 24 hours (Deakin, M [S15]); only validated flags kept (M). Organisation can set retention (H [S14]) |
| **Constructor Proctor** | Dispatcher queues sessions; in live and record modes a human confirms every flag; AI-only mode available. Proctor can send warnings (H [S13]; M) | Designated reviewers confirm or dismiss; the institution acts (H [S13]) | U | U (cloud, private, on-prem, air-gapped options mean the owner sets it) |
| **Safe Exam Browser** | No flags. Moodle simply refuses an attempt if the config key does not match (H [S37]) | n/a | n/a | n/a |
| **Wheebox** | U (brochure page returned 404) | U | U | U |
| **AutoProctor** | Report with evidence; owner reviews (M [S22]); feature page does not describe review (H [S38]) | The test owner | U | U (links to a Trust Center) |
| **Eklavvya** | AI analysis in real time; live proctor chat, pause/resume; integrity and behaviour analytics after the exam, audit-ready logs (H [S39]) | The institution | U | U |

## 6. Things no vendor does well (openings for YukthiX Assess)

Each point lists the evidence. "No vendor" means none of the 13 I could read.

1. **Independent, published false-flag and bias numbers.** Honorlock's best number is a 2025 research-paper estimate of about 1% false positives as an upper bound before human checks (M [S26]). Meazure says up to 30% of AI-only flags are false and only about 10% get human review, but that is a rival's marketing with no data (H, L trust [S8]). Proctorio quotes its own bias audit (M [S19]). Talview says "bias-free" without method (H [S9]). Nobody publishes a third-party audit or adverse-impact report.
2. **A real candidate appeal.** Honorlock FAQ has no misconduct process (H [S28]); Lamar's page says nothing on appeals (H [S48]); Respondus says the instructor decides (H [S32]); only Integrity Advocate gives a support line for false flags, and it begins with a chat bot (H [S47]). No vendor shows the candidate their own evidence by default.
3. **Plain retention rules.** Only Honorlock (365 days, H [S28]) and Integrity Advocate (24 hours via Deakin, M [S15]) state a period. Respondus (H [S32]), Proctorio (M [S19]) and Mettl (H [S43][S36]) do not.
4. **Proof that AI-helper blocking works.** Every claim is the vendor's own (Honorlock H [S2], Proctorio H [S3], Talview H [S9]). Honorlock's own post says it blocks only what the admin configures and that allowed apps stay available (H [S2]). No independent test was found.
5. **Second-device voice AI.** Only Honorlock's wake-phrase listening is described (H [S1]). Nobody claims to detect a phone running a voice assistant that does not use a wake phrase.
6. **Open-book and AI-allowed exams.** Pitt says Proctorio is not recommended for open-book because looking at notes triggers false flags (H [S27]). Mettl offers a "navigation control" mode (H [S36]) and Honorlock an allow-list (H [S2]), but nobody records and scores "AI used as allowed". Checklist row 2.8 is empty for all.
7. **Live proctor ratio and wait time.** Only Constructor states a ratio (1:150, H [S13]). ProctorU asks candidates to log in 5 minutes early and says start-up takes 8 to 12 minutes, up to 20 (H [S40]).
8. **Reconnect after a drop.** Mettl needs a proctor to authorise resume (H [S43]). Proctorio says its support cannot re-enter a student after a timeout and Canvas's timer keeps running (H [S27]).
9. **Accessibility depth.** Integrity Advocate claims only WCAG 2.1 Level A (H [S14]). SEB's NVDA and JAWS do not work in one kiosk mode (M [S16]). Honorlock has documented verification barriers (M [S17]). Proctorio has no WCAG statement found (M [S19]). Honorlock's 2026 accessibility conformance report is the best public evidence and no one else matches it.
10. **India fit.** No vendor shows Aadhaar or DigiLocker handling, a DPDP Act statement, or consent text for India. Only Mettl states an India hosting choice (M [S12]); Eklavvya and Wheebox say nothing clear about data location (M [S20][S21]).
11. **Review speed.** Respondus's average processing time before an instructor can review is about 8 hours (M [S32] search). Most others do not state it.
12. **Price clarity.** Honorlock publishes no list price (M [S29]); Mettl, Talview, Constructor, Wheebox quote only. Only AutoProctor and SEB publish a price.
13. **Phone-as-camera friction.** Respondus asks for iOS 18 or later (or Chrome on Android), a charged and plugged-in phone, Do Not Disturb, and the page kept open until "Session complete" (H [S41]). Nobody offers an app-free fallback with offline upload.

## 7. Confidence audit for sections 4 and 5

I fetched primary pages where I could. Where this audit and the big table differ, this audit wins.

**Confirmed from a fetched primary page (H):**
- Honorlock: 4.1 phones/smartwatches/speech (S1), 4.4 optional side camera (S1), 4.8 app blocking (S2), 4.6 live proctor reviews flag first (S48 incident levels; S28), 5.1 incident levels with timestamps (S48), 5.4 365 days (S28).
- Proctorio: 4.2 screen sharing, 4.5 live ID check with document validation, 4.6 bring your own proctor, 4.8 "Detect AI use" listed (S49), 5.1 suspicion levels and timestamps (S27). 4.4: a university page says room camera panning must be disabled, which shows a room-camera setting exists (H [S27]); the product page does not list room scan (S49). 4.1 "mobile device detection" stays M.
- Respondus: 4.4 second camera full student flow (S41), 5.1 and 5.2 review priority, flags, sensitivity, instructor decides (S32).
- Talview: 4.4 phone QR code with 8-digit code, 360 room view, ID capture, whole-screen share (S46), 4.5 ID capture (S46). 4.8 Cluely claim is H as a claim only (S9).
- Mettl: 4.1 seven flag types (S43), 4.3 audio (S43), 4.4 phone as second camera (S11), 4.5 ID flow (S11, S43), 4.6 live monitoring (S43), 5.1 Credibility Index (S11, S36).
- Integrity Advocate: 4.1 AI plus human review (S14, S44), 4.5 selfie plus ID (S44), 5.2 human reviewer checks every flag (S44).
- Constructor: 4.1, 4.4, 4.6, 4.11, 5.1, 5.2 (S13).
- AutoProctor: 4.1 camera and mic, 4.2 tab and multi-monitor, 4.4 auxiliary phone, 4.5 impersonation and ID card match, blocks ChatGPT (S38).
- Eklavvya: 4.1 AI analysis, 4.3 audio anomalies, 4.6 live chat and pause/resume, 4.7 recording, 5.1 analytics (S39).
- Meazure/ProctorU: 4.6 live proctor all the way through in Live+ (S40).

**Not confirmed from a primary page, so treat the Yes as M or lower:**
- Meazure/ProctorU and Examity: 4.1, 4.3, 4.7, 5.1, 5.2 (only search snippets or older files). Examity "no AI, no biometrics" for live comes from a UK G-Cloud listing (M).
- Wheebox: all of 4.x (its own pages were a placeholder or 404). Treat as M or L.
- SEB: 4.x kiosk and VM detection are confirmed by Moodle docs and SEB release notes (H/M [S37][S16]) only for kiosk and keys; the VM check is M.
- Proctorio 4.1 face and gaze (M), 4.3 audio (M), 4.10 lockdown signals (M, earlier file). Honorlock 4.9 "flags AI-generated text" (M).
- Mettl 4.8 "blocks AI tools" (M blog, not the product page).
- Integrity Advocate 4.4 room scan and second camera is on the vendor page under "advanced settings" (H) but no university page showed students doing it, so how it works is U.

**Marked down or dropped from the first version:**
- Proctorio 4.4: second camera stays U. The earlier note that Proctorio has "room scan" now rests only on the Pitt page. Honorlock "room scan" in 4.4 is likewise from the earlier file, not the 2026 page (H [S1] did not list it).
- Mettl 4.4 room scan: the Mettl proctoring page does not mention it, but the support article lists an optional 360 check (H [S43]). Kept as Partly.
- Integrity Advocate "CounterAI": removed; the product name is ExposeAI (M).
- Wheebox 4.1 "face recognition via Microsoft Cognitive Services": M only, from a third-party summary.

## 8. Candidate and instructor flows from university and customer pages (step by step)

Pages opened per vendor (H = fetched and readable):

**Honorlock** ([S48] Lamar, H; [S28] vendor FAQ, H; [S17] UW-Madison, M)
1. Instructor sets which behaviours and apps are allowed in the LMS (Canvas shown in the FAQ).
2. Student installs the Chrome extension and verifies identity before the exam.
3. During the exam the AI raises flags; a live proctor checks them and may step in.
4. After the exam the instructor opens Books & Tools, filters "Recommended", reads incident levels and jumps to timestamps.
5. The instructor decides and the page suggests a conversation with the student.
6. Data is deleted after 365 days unless extended.

**Proctorio** ([S27] Pitt, H; [S49] vendor product page, H; Mines and Fullerton gradebook guides, M)
1. Student installs the Chrome extension. Instructor builds an exam profile before anyone starts, because settings lock after the first attempt.
2. Randomised passcode connects Canvas and Proctorio; giving it to students disconnects Proctorio.
3. After the exam the gradebook lists sessions by suspicion level; flags show timestamps.
4. Instructor can raise or lower severity afterward and scores update.
5. Instructor decides. No retention or appeal step is described.

**Meazure / ProctorU** ([S40] UConn, H; support.proctoru.com exam-day pages, M search; Illinois Moodle LTI page, M)
1. Student makes an account, installs Guardian Browser, tests the same computer and room, books at least a week ahead (late fee under 72 h).
2. Logs in 5 minutes early. A proctor checks photo ID, may do a room check with the phone or a mirror, and controls the mouse during start-up only.
3. Proctor watches the full session (Live+); chat is available for help.
4. Student tells the proctor when done; proctor watches the submission.
5. Report goes to the instructor. Cancel under 24 h or no-show can cost a fee.

**Examity** (APSU, WTAMU and Penn State guides, M via search; the pages themselves returned 404 or were unreadable)
1. Student finds the exam card on the dashboard and picks "Connect to Proctor".
2. Live proctor checks ID; some courses add a room scan; student enters the exam password after authentication; authentication time does not count against the exam.
3. Live+Audit adds a post-exam review by a proctor and an auditor.

**Respondus** ([S41] GVSU second camera, H; [S32] vendor review page, H; ASU, Marquette, UVM review guides, M)
1. Instructor turns on Monitor and chooses sensitivity (strict, standard, relaxed) and whether to require a second camera.
2. Student does the Webcam Check, then (if required) scans a QR code with a phone, allows camera and mic, places the phone to the side and behind, taps "I'm Ready", and keeps the page open until "Session complete".
3. Instructor sees review priority, flags and milestones, plays video (up to three feeds), and marks sessions reviewed.
4. Sensitivity can be changed after the exam.

**Talview** ([S46] onboarding guide, H; docs.talview.com getting-started overview, H; candidate docs, M)
1. Start from the session link; review recording and privacy and accept.
2. Allow camera and mic; share the entire screen.
3. With a second device: scan the QR code, type the 8-digit code, show a 360-degree view of the room, photograph both sides of the ID, then set the phone horizontally.
4. Without one: hold the ID to the laptop and rotate it to show the room.
5. Click Begin Exam. "Need Help" at the bottom left reaches a proctor. Switching devices later can force re-verification.

**Mercer Mettl** ([S43] support article, H; [S36] LMS proctoring FAQ, H)
1. Candidate books a slot, installs the Secure Browser, shows ID and a face snapshot, and optionally a 360-degree room check.
2. If the connection drops, a proctor must authorise resume.
3. Admin watches live (feed, screenshots every 60 s) or reviews later; flags and recordings feed a Credibility Index and Score.
4. In an LMS the proctoring runs from a Chrome extension; reports arrive almost at once.

**Integrity Advocate** ([S44] online school guide, H; [S47] CCIS help, H; Deakin page, M because the fetch hit a block page)
1. Open the link in the LMS in Chrome or Edge; accept the privacy policy.
2. Take a selfie and a photo of ID; read rules; take the exam with your video visible.
3. AI flags; a human at the vendor checks every flag; the teacher gets a report about 5 minutes after the session.
4. A student who thinks a flag is wrong uses the vendor's support chat.

**Constructor Proctor** ([S13] product page, H; Moodle plugin docs, M; UNISA 2026 PDF and several docs pages returned 404 or unreadable, so no step-by-step student page was read)
1. Instructor adds "Proctor by Constructor" as an access restriction on a Moodle quiz (plugin) or uses LTI.
2. Student opens the test by special link, Moodle or the mobile app.
3. Dispatcher queues sessions; reviewers confirm or dismiss flags; integrity report has video and timeline.

**Safe Exam Browser** ([S37] Moodle docs, H; SEB release notes, M)
1. Teacher sets "Require the use of Safe Exam Browser" in quiz settings (manual, template, own config, or client config).
2. Moodle checks the Config Key header (SHA-256 of key plus URL); Browser Exam Key is optional.
3. Student installs SEB, clicks launch from the quiz page, and cannot start outside SEB.
4. No camera, no flags, no evidence.

**Wheebox, AutoProctor, Eklavvya**: only vendor pages read ([S38] AutoProctor features page, H; [S39] Eklavvya page, H; Wheebox brochure 404). I could not find university or customer help pages that show the real flow for these three, so the flow is U.

## 9. Sources (accessed 15 Dec 2026 unless noted)

- S1 Honorlock, blocking AI tools: https://honorlock.com/blocking-ai-tools (H; page footer 2026)
- S2 Honorlock, Cluely blog, updated 6 Oct 2026: https://honorlock.com/blog/what-is-cluely-how-to-block-it/ (H)
- S3 Proctorio, How Proctorio Blocks Cluely, 28 May 2025: https://proctorio.com/about/blog/how-proctorio-blocks-cluely (H); Companion app help: https://proctorio.com/support/hc/faq (M)
- S4 Proctorio blog, 29 May 2026: https://proctorio.com/about/blog/ai-cheating-phones-and-the-long-term-decline-in-student-learning (H, no feature detail)
- S5 Respondus Monitor release 2 Feb 2026: https://support.respondus.com/hc/en-us/articles/46225824562459-Respondus-Monitor-Release-February-2-2026 (M; fetch returned 403); SIUE news Feb 2026: https://www.siue.edu/its/news/2026/02/whats-new-with-respondus-monitor.shtml (M)
- S6 Second camera guides: https://services.gvsu.edu/TDClient/60/Portal/KB/PrintArticle?ID=27660 ; https://www.siue.edu/its/news/2026/05/respondus-second-camera.shtml ; https://tdx.msu.edu/TDClient/32/Portal/KB/ArticleDet.aspx?ID=2350 (M)
- S7 Meazure product updates: https://productupdates.meazurelearning.com/tag/guardian-extension (H, entries to 14 Dec 2026); https://productupdates.meazurelearning.com/product-release-notes-february-2-2026 (M); https://campustechnology.com/articles/2021/05/24/proctoru-gets-rid-of-ai-only-proctoring.aspx (M, 2021)
- S8 Meazure article, 2 Jun 2025, updated 22 Apr 2026: https://www.meazurelearning.com/resources/what-human-proctors-offer-that-software-cant-3-data-backed-outcomes (H, own marketing)
- S9 Talview Cluely page: https://www.talview.com/en/stop-cluely-cheating (H); https://www.talview.com/en/how-talview-blocks-cluely-cheating-app-in-online-exams-interviews (M, June 2025)
- S10 Talview second camera: https://www.talview.com/blog/improving-online-proctoring-with-talviews-secondary-camera-feature ; https://www.talview.com/en/glossary/secondary-camera-proctoring (M, H for glossary)
- S11 Mettl proctoring page: https://mettl.com/online-remote-proctoring/ (H); https://mettl.com/safe-and-secure-exam-browser/ (M)
- S12 Mettl security and blog: https://mettl.com/information-security-features/ ; https://pages.mettl.com/gdpr-readiness ; https://blog.mettl.com/assessment-integrity-generative-ai/ (M); critique: https://studentdisciplinedefense.com/mercer-mettl-and-online-cheating (L)
- S13 Constructor Proctor: https://constructor.tech/products/learning/proctor (H); https://docs.constructor.tech/documentation/proctor-proctor-guide/the-key-features-of-constructor-proctor.html (M, fetch 404); G2 discussion (L)
- S14 Integrity Advocate: https://www.integrityadvocate.com (H)
- S15 Integrity Advocate and D2L: https://d2l.com/blog/d2l-integrity-advocate-partnership (M); Gartner profile https://www.gartner.com/reviews/product/integrity-advocate-1274243495 (M); Capterra https://www.capterra.com/p/164595/Integrity-Advocate/ (M)
- S16 Safe Exam Browser: https://safeexambrowser.org/download_en.html ; https://safeexambrowser.org/news_en.html ; https://www.safeexambrowser.org/windows/win_release_notes_en.html ; https://safeexambrowser.org/developer/seb-config-key.html (M)
- S17 Honorlock accessibility: https://kb.wisc.edu/113392 ; https://honorlock.com/wp-content/uploads/2026/07/Honorlock_ACR_Instructor_August_2026.pdf ; https://honorlock.com/wp-content/uploads/2026/07/Instructor-Accessibility-Audit-2026.pdf (M)
- S18 Proctorio BIPA document: https://proctorio.com/files/b8b62836c94588c1.pdf (M, party-provided); https://www.biometricupdate.com/202104/online-proctor-faces-third-biometric-privacy-suit-as-bipa-arbitration-rules-considered (M, 2021)
- S19 Proctorio audits and privacy: https://proctorio.com/privacy/audits ; https://proctorio.com/about/data-security ; https://trustlists.org/company/proctorio/ ; https://proctorio.com/coppa (M)
- S20 Wheebox: https://wheebox.com ; https://wheebox.com/assets/pdf/webinar2.pdf ; https://news.careers360.com/30000-candidates-took-part-online-proctored-exams-using-wheebox-face-recognition-ai-tool/amp (M)
- S21 Eklavvya: https://www.eklavvya.com/360-degree-remote-proctoring/ ; https://www.eklavvya.com/ai-proctoring-exam/ ; https://www.eklavvya.com/university-examination-management/ (M)
- S22 AutoProctor features (dev domain): https://ap-dev.onrender.com/features ; https://ap-dev.onrender.com/features/detect-impersonation (M)
- S23 Talview vendor comparison, own marketing: https://www.talview.com/blog/best-proctoring-solutions-in-2026-a-comprehensive-guide (H for what it says, L as evidence about rivals)
- S24 State Bar of California and Meazure: https://www.calbar.ca.gov/index.php/news/state-bar-enters-settlement-agreement-meazure-learning ; https://www.lawcommentary.com/articles/california-bar-exam-meazure-learning-1-35-million-settlement (M)
- S25 Earlier internal research: research-proctoring.md (26 Sep 2026), pricing-exam-proctoring.md (27 Sep 2026), T08-secure-client.md (26 Sep 2026)
- S26 Honorlock Live Pop-In and human review: https://honorlock.com/live-pop-in/ ; https://honorlock.com/blog/the-ai-only-trap/ ; academic paper https://aclanthology.org/2025.aimecon-wip.11.pdf (M)
- Not relied on: https://lawfold.com/education-lawsuit-last-week/ (claims a 2026 facial-scan settlement; unverified, ignored)
- S27 Pitt Proctorio instructor guide: https://services.pitt.edu/TDClient/33/Portal/KB/ArticleDet?ID=2272 (H)
- S28 Honorlock FAQ: https://honorlock.com/faculty-student-faq (H)
- S29 Honorlock pricing and integrations: https://honorlock.com/pricing/ ; https://www.k-state.edu/tlc/teaching_resources/honorlock_for_instructors.html ; https://honorlock.com/professional-education (M, search snippets)
- S30 Meazure Exam Platform: https://www.meazurelearning.com/exam-technology/meazure-exam-platform (H)
- S31 Respondus 4: https://web.respondus.com/he/respondus/ (H); https://support.respondus.com/hc/en-us/articles/4409595580955 (M)
- S32 Respondus Monitor review page: https://web.respondus.com/monitor-review (H); ASU, Marquette, UVM review guides (M)
- S33 Talview assessment formats: https://www.talview.com/coding-test ; https://docs.talview.com/candidates/assessments/ae/how-to/how-to-follow-assessment-dos-and-donts-on-talview (M)
- S34 Talview docs, LMS and paid-exam booking: https://docs.talview.com/candidates/getting-started (H); https://docs.talview.com/integrations/lms-integrations/candidate/moodle/moodle-attempt-quiz (M)
- S35 Mettl question library and coding: https://mettl.com/computer-based-tests/ ; https://mettl.com/coding-platform (M)
- S36 Mettl proctoring in LMS FAQ: https://blog.mettl.com/mpaas-faqs (H)
- S37 Moodle docs on SEB: https://docs.moodle.org/503/en/Safe_Exam_Browser (H)
- S38 AutoProctor features: https://www.autoproctor.co/features (H)
- S39 Eklavvya proctoring: https://www.eklavvya.com/remote-proctoring/ (H)
- S40 UConn ProctorU student guide: https://ecampus.uconn.edu/?p=2595 (H); https://support.proctoru.com/hc/en-us/articles/360043565051-Exam-Day-What-to-Expect (M, fetch 403)
- S41 GVSU Respondus second camera for students: https://services.gvsu.edu/TDClient/60/Portal/KB/ArticleDet?ID=27679 (H)
- S42 Talview candidate docs (secure browser, diagnostics): https://docs.talview.com/candidates/system-diagnostics/talview-secure-browser-tsb-compatibility/tsb-platform-compatibility-and-system-requirements (M)
- S43 Mettl proctoring basics support article: https://support.mettl.com/portal/en/kb/articles/proctoring-basics-23-6-2020 (H; dated 2020, may be older than current product)
- S44 Integrity Advocate student experience: https://sophie.onlineschool.ca/books/information-for-families/page/integrity-advocate-student-experience (H, one school's page)
- S45 Examity student FAQ and guides: https://www.apsu.edu/online/technology/examity/student/faq.php ; https://wtamu.edu/it/students/wtclass/files/examity_live_proctoring_test_taker_guide_web5.pdf (M via search; direct fetch 404)
- S46 Talview proctored onboarding guide: https://docs.talview.com/candidates/system-diagnostics/proctoring-onboarding/proctored-assessment-onboarding-guide (H)
- S47 CCIS Integrity Advocate help: https://help.ccis.edu/TDClient/117/Portal/KB/Article/24786/Integrity-Advocate-Issues-With-Proctored-Exam (H)
- S48 Lamar reviewing Honorlock results (Nov 2025): https://www.lamar.edu/lu-online/instructional-support/blog/2025/11/reviewing-honorlock-exam-results-quickly.html (H)
- S49 Proctorio product page: https://proctorio.com/products/online-proctoring (H)
- S50 Respondus retention (TMU) and sensitivity guides: https://www.torontomu.ca/courses/toolbox/respondus-ldb/instructor-guide/ ; https://services.gvsu.edu/TDClient/60/Portal/KB/PrintArticle?ID=19536 (M)
- S51 Honorlock retention extensions: https://tlc.sols.asu.edu/technology/honorlock-security-and-privacy-information ; https://teachingsupport.umn.edu/privacy-video-proctoring-guidelines (M)
- Pages that failed in the second pass (so not used): Wheebox RPaaS brochure (404), Proctorio TXST admin guide PDF (image-only), ProctorU UNLV PDF (unreadable), Constructor UNISA 2026 PDF (unreadable), Deakin Integrity Advocate (block page), Examity guides (404), UMN Proctorio review page (empty), Honorlock UF flags PDF (404).
