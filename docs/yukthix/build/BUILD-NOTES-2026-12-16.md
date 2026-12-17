# Build notes, 16 Dec 2026 (founder decisions 3350–3356)

Read with the queue in `docs/yukthix/reference/competitor-notes/zoho-decisions-status.md` and the full answers in `compare-summary.md`. Every builder brief for these items links this file. Nothing here may be dropped silently: anything that changes needs the founder's OK and a new numbered answer.

## 1. Phone app (3347, 3350, 3351, 3353)
- **The full requirements live in `docs/yukthix/build/MOBILE-APP-BRIEF.md`:** plan, sizes, security, quality, design and founder to-dos. Its checklist goes into every report.
- **3350:** one app for Android and iOS. Every phone and tablet size fits:
  - small phones, Pro Max, foldables and tablets;
  - upright and sideways, safe areas, text at 200%, 44 px touch targets;
  - tablets use the wide layout.
- **3351:** the gold-standard bar:
  - OWASP MASVS L2 plus resilience;
  - positive and negative tests on every screen;
  - zero crashes;
  - speed budgets (start under 2.5 s, punch under 1 s, app under 30 MB);
  - Apple and Material behaviour from our kit; WCAG 2.2 AA.
  - No software is "bug-free"; the promise is this level of testing and no known bug shipped. Before release: one real-device pass and an outside security test.
- **Decisions on the brief (16 Dec, brief updated):**
  - Refresh proof is a signature over the token hash plus a time, within 2 minutes. Reusing a refresh token ends the whole session family.
  - The refresh token stays in its HttpOnly cookie, bound to the device key.
  - Fingerprint or face is an app lock: at open, and after 5 minutes away (setting). No link or notification can skip it.
  - Phone genuineness check: at linking and once a day. Real phones are refused until the founder's Google Cloud project and Apple team id exist.
  - Field tracking reuses `field.tracking` and `field.trail_retention_days`.
  - Tablets 768 px and wider use the desk layout with the side rail.
  - New setting `attendance.device_integrity`: flag (default) or refuse.
  - No silent phone binding. Binding is always a visible, consented step.
  - Emulator punch tests use a local https dev origin. The dev CA is trusted only in debug builds, and a test proves release builds don't trust it.
  - Kit touch fixes (44 px targets on touch screens, OTP boxes, switch hit area, 200% text wrapping) are accessibility fixes. Desktop must not change: the visual baselines must show 0 changed.
- **3353:** the 8 new screens are approved:
  - phone link waiting, approved and lost;
  - unlock, and unlock not recognised;
  - offline check-in waiting, none and too old.

  Final versions show the header and footer: signed-in screens inside the app shell with the bottom tab bar (Time active); first-run and unlock screens with the first-run header and step footer. Show the founder the final look, then wire them.
- **Installed on the laptop (founder approved the exact list):** downloaded by the coordinator, checksums checked.
  - Tools in `C:\D-drive\tools`: JDK 21, Android SDK and emulator, Appium 2 with the uiautomator2 driver.
  - In apps/mobile: Capacitor 7.6.11 and 12 plugins, all MIT, pinned.
  - In `~/.gradle`: the Gradle 8.11.1 parts. The wrapper checksum is pinned.
  - Build quirks:
    - sdkmanager needs `JAVA_TOOL_OPTIONS=-Djdk.net.unixdomain.tmpdir=C:\D-drive\tools\tmp`;
    - Gradle runs with `--no-daemon --max-workers=2 -Xmx2g`, `--offline` from now on;
    - any new download needs the founder's OK.
- **First debug APK:** built 16 Dec, 28.7 MB.

## 2. Security (3352) and migrations on real data (3357)
- After the builders' current work, on the first free builder:
  - add CodeQL and Semgrep code scanning, a Trivy scan and an OWASP ZAP attack scan of the running app to CI;
  - serious findings fail the build; every finding is fixed or recorded with the reason.
- Then a second full security review of everything since the 25 Nov review (all 14 findings of that review are fixed, with proof tests in CI).
- Before launch: an outside penetration test (go-live item 10).
- Founder: make the GitHub repository private now.

## 3. Company brand kit (3356)
- One Settings page per company and per legal entity:
  - letterhead (header and footer images, or a Word letterhead), logo, brand colour;
  - registered address, CIN, GSTIN;
  - the authorised signatory's signature and the company seal (used only with consent, audited).
- Used on every generated document and outside page:
  - all letters;
  - payslips, Form 16 and statutory forms where the law allows;
  - certificates;
  - PDF and Excel reports and exports;
  - emails;
  - careers site and job posts;
  - candidate and proctoring pages;
  - phone app sign-in and splash;
  - documents shared outside.
- App screens show the company logo but keep the YukthiX colours, for contrast and accessibility.
- Uploads are checked: type, size and virus scan.
- Reuse what exists: company logo, email branding, Word templates with their own letterhead, certificate logo.

## 4. Open integrations (3354, 3355)
Customers connect any tool themselves. Each connection is off by default, turned on per company, follows each person's access rights (RLS, field access, scopes) and is audited.

1. **Full public API for every module,** including hiring (ATS) and proctoring:
   - OpenAPI spec, versioned;
   - OAuth2 client credentials and API keys;
   - scopes per module, rate limits, audit;
   - absorbs the People API (3250).
2. **Any reporting or BI tool, through open standards:**
   - OData v4 (Power BI, Excel, Tableau, Qlik, SAP Analytics);
   - REST and JSON plus CSV feeds (any tool);
   - a Google Sheets and Looker Studio connector;
   - scheduled exports to the customer's own warehouse or storage (Snowflake, BigQuery, Redshift, Databricks, PostgreSQL, S3, Azure Blob, Google Cloud Storage), which Looker, Metabase, Superset, Zoho Analytics, Domo and others read.
3. **YukthiX MCP server** (remote, OAuth):
   - AI tools (Claude, ChatGPT and others) read data and prepare actions;
   - every change is confirmed by a person;
   - read tools first, then actions.
4. **Webhooks and Zapier** (built) for the rest.

**The company decides what data goes out:**
- per connection (API key, BI feed, MCP client, export), per module, per data set and per field;
- personal fields can be masked; nothing goes out until HR turns it on;
- a "data leaving YukthiX" page lists every connection and what it can see; every pull is audited.

**Pay data:** three separate company switches (API, BI, MCP), all off by default. This replaces the 14 Dec "no MCP on pay data" (3305).

**Hiring job boards:**
- Built: LinkedIn, Indeed, Google for Jobs, XML job feed.
- Add: Naukri, foundit (Monster), Instahyre, iimjobs, hirist, Shine, Apna, WorkIndia, Cutshort, Wellfound, Glassdoor.
- Applications come back into the ATS with the source recorded. Each company connects its own board accounts.
- Most boards need a partner agreement (founder to-do). Until then the XML feed and Google for Jobs reach them.

**Other connections through the same API:** video interviews (Zoom, Google Meet, Microsoft Teams), background checks, assessment tools.

**Specific business tools** (Tally, banks, attendance machines, ERP) are added when customers ask.

Build in parts, with a security review of each part before merge: API, then BI feed and exports, then MCP, then job boards.

## 5. Order of work (as of 16 Dec evening)
1. **Builder 1:**
   1. company wiki 3310 (1)–(8) in the order (6), (3), (5), (4), (2), (7), (8), (1), with a report and merge after (8) and after (1);
   2. a retired course item shows "removed" and warns L&D;
   3. Engage screens fit at 1278×635.
2. **Builder 2:** phone app steps (a)+(b):
   1. header and footer on the 8 screens, wire them;
   2. size matrix rerun, visual baselines with 0 changed;
   3. emulator runs (phone and tablet) with bind, signed punches, offline queue and sync, and the speed budgets;
   4. report with the brief checklist; then (c) field tracking, (d) self-service and store pack.
3. **First free builder after that:**
   1. security scanners (3352);
   2. second security review;
   3. brand kit (3356);
   4. integrations (3354/3355).
4. **From Mon 21 Dec (3338):** the Assess list A1–A14, then B1 B2 B3 B5 B7 C2 C3 C1a C6 C7, then D, plus the parked course test-item parts (3310 (17)–(20), 3324 (2)).
5. **Then the part-2 queues in zoho-decisions-status.md:**
   - Builder 1: AI governance 3187, portals, console, gap audit, enterprise readiness, SHOULD-DECISIONS.
   - Builder 2: payroll, attendance law, attendance, devices, leave, help desk.
   - Billing (3113–3163) before launch.

## 6. Founder to-dos added today
- Make the GitHub repository private.
- Apple Developer (D-U-N-S, USD 99/yr) and Google Play (USD 25).
- Firebase/APNs.
- Store text, privacy URL, background-location video.
- The phone-app signing keys stay with the founder.
- Google Cloud project (Play Integrity) and Apple team id (App Attest).
- A staging domain for the phone app (until then: a local dev origin).
- Job board partner agreements (Naukri, foundit and others).
- Unchanged: DLT and SMS gateway, e-sign and SpringVerify quotes, Ask YukthiX key, website facts and legal pages, CA list, hosting.

## 7. Migrations on real-looking data (3357)
With the security scanners: a CI job seeds a database with the full demo data plus sample rows for every table (including company-card expense lines), then applies every migration added since main, so a migration that breaks on existing rows fails the build. Found when 1105 (expense origin check without 'card') failed on the dev database on 16 Dec; 1105 is fixed.

## 8. Assess as its own product (3358)
A0, first on Mon 21 Dec before A1-A13: Assess gets its own left-menu icon, pages and Settings group, separate from Hire (the ATS); old links redirect; Hire keeps Send a test and the results panel (A8). Access by role, as today; the plans work later can sell Assess alone. The kit already designs this (proctoring-shared.tsx): wire its rail icon and menu exactly (names, groups, order, counts), check every designed page live element by element, and add a guard comparing every area's kit menu to the live menu.

## 9. Menu design pass, all 16 areas (3359)
First job Mon 21 Dec (includes A0 of 3358): design every area's full menu in the kit (all real pages, grouped; Assess own rail icon); build or drop designed items missing live; check access gaps (employee Performance reviews/skills, manager Buddies, HR My time); founder approves screenshots of all 16 menus; then live menus come from the kit definition filtered by role, with a guard that fails on any difference. The 16 Dec audit of differences per area is in docs/yukthix/review/menu-audit-2026-12-16.md.

## 10. Ask YukthiX help hub (3361, 3362)
After item 7: redesign the Ask YukthiX window as a hub with Home / Messages / Help tabs (kit first, founder approves screenshots); launcher always shown, works without AI for tickets and help; then the remaining Ask YukthiX parts (manager team questions, HR numbers, approve from chat last, recruiter tools). Founder: AI key in server config.
