# Compare summary: all areas (Keka, Zoho People, YukthiX)

Draft of 17 Nov 2026, for the founder. One line per area, then one build order across all areas. Row ids point into
the area files:
- `compare-attendance-leave.md`;
- `compare-timesheet-projects.md`;
- `compare-approvals-team.md`;
- `compare-expenses-pay.md`;
- `compare-performance.md`;
- `compare-helpdesk-engage.md`;
- `compare-people-lifecycle.md`;
- `compare-admin-platform.md`.

The YukthiX column in every file was checked in code on `test/yukthix-main`. Size: S, M or L.

## Picks per area

| Area | Rows | Keep ours | Take | Mix | Skip | Top 3 to build |
|---|---|---|---|---|---|---|
| Attendance and leave | 42 | 14 | 20 | 6 | 1 | Leave C2 full history; Attendance A1 / A2 list view and day panel; Attendance B4 hourly permission |
| Timesheet and projects | 34 | 15 | 14 | 3 | 2 | A5 "Not sent" weeks; B1 approval drill-down; A3 copy last week |
| Approvals and notifications | 14 | 8 | 5 | 1 | 0 | A8 HR view of all pending approvals; A3 bulk reject; A2 three-column desk |
| Team view (manager) | 11 | 2 | 8 | 0 | 1 | C7 bulk penalty waiver; C3 team calendar dots; C5 negligence bands |
| Expenses and travel | 15 | 11 | 4 | 0 | 0 | A4 "Waiting on" column; A7 past-claim filters; A2 "Save and add another" |
| Pay, tax and payroll | 22 | 17 | 4 | 0 | 1 | B12 sign in again before salary; B7 declaration window cards; B3 salary timeline |
| Performance | 18 | 9 | 7 | 2 | 0 | A4 "no goals" with Remind; A2 progress summary; B2 quick actions and private notes |
| Helpdesk and HR letters | 13 | 10 | 3 | 0 | 0 | A10 POSH cases live; A7 ask your manager; A4 first-response column |
| Engagement | 9 | 1 | 5 | 1 | 2 | C1 announcements; C5 praise wall; C4 surveys |
| Org and people records | 15 | 12 | 2 | 0 | 1 | A4 company documents with expiry; A7 "About me"; A2 "Go to top" |
| Onboarding and exit | 15 | 15 | 0 | 0 | 0 | B2 grade and type rules; B4 Aadhaar e-sign; B5 background-check vendor |
| Admin and data safety | 19 | 6 | 10 | 3 | 0 | B4 sign in again; B2 recycle bin everywhere; A6 users and sign-in list |
| Home, navigation and reports | 13 | 5 | 7 | 1 | 0 | E1 / E2 reports library with schedules; D3 "last used" slot; D6 moved-page stubs |
| **All** | **240** | **125** | **89** | **17** | **8** | |

Notes:
- "Take" counts Take K and Take Z together.
- One attendance row (E1, team today) was "being built" and is now merged, so it has no pick.
- Attendance E2 (leave clash for the approver) is a Take K in its file, but the code audit found it live. It is not
  in the order below.
- YukthiX keeps its own way in about half the rows. It is far ahead on payroll, statutory work, onboarding and exit,
  expenses, and project cost and billing. The gaps are mostly daily-use views (lists, filters, nudges), engagement, and
  admin safety nets.

## Build order across all areas

### 1. Must for daily use

1. Pay B12 and Admin B4: sign in again before salary pages (S).
2. Attendance and leave C2: full leave history (S).
3. Admin B2: recycle bin across YukthiX (L).
4. Approvals A8: HR view of all pending approvals, with reassign (M).
5. Attendance and leave A1 / A2: list view and day panel (M).
6. Team C7: bulk waive late-mark penalties before payroll (M).
7. Attendance and leave B4: hourly permission (M).
8. Attendance and leave D15: LOP reversal (M).
9. Attendance and leave D11: exceptional working days (S).
10. Timesheet A5: "Not sent" weeks list (S).
11. Timesheet B1: approval drill-down (M).
12. Engagement C1: announcements (M).
13. Helpdesk A10: POSH cases live (M).
14. Admin E1 / E2: reports library with scheduled emails (L).
15. Team C3: team calendar dots and legend (S).
16. Team C5: negligence hour bands and breaks (M).
17. Approvals A3: bulk reject (S).
18. Attendance and leave A3: requests tab (S).
19. Pay B7: declaration window cards (S).
20. Admin A6: users and sign-in list (M).
21. People A4: company documents in folders with expiry (M).
22. Timesheet A3: copy last week (S).
23. Timesheet A14: daily nudge (S).
24. Timesheet B3: billable and non-billable totals (S).
25. Timesheet A8: request leave from the week (S).
26. Approvals A2: three-column desk (M).
27. Expenses A4: "Waiting on" column (S).
28. Expenses A7: past-claim filters (S).
29. Admin B1: activity log in plain sentences (S).
30. Performance A4: "no goals" list with Remind (S).
31. Performance A2: progress summary (S).
32. Performance B2: quick actions and private notes (S).
33. Helpdesk A7: ask your manager (S).
34. Helpdesk A4: first-response column (S).

### 2. Depth

35. Attendance and leave B6: bulk shift, weekly off and penalty changes (M).
36. Attendance and leave A9: office or remote label on each punch (M).
37. Attendance and leave D12: partial cancel and extend (M).
38. Attendance and leave D10: editable balance grid (S).
39. Attendance and leave D2 / D3 / D6 / D8: policy gallery, levels, clubbing, request limits (M).
40. Attendance and leave D9: comp-off auto credit and expiry (S).
41. Admin A2: modules list, on / off and order (M).
42. Admin A3: rule-based groups (M).
43. People B2: onboarding rules by grade and type (S).
44. Admin A5: pick a person per module (M).
45. Admin B3: scheduled backups (M).
46. Admin B5: import and export log (M).
47. Admin E4: headcount and attrition (M).
48. Team C6: leave overview cards (M).
49. Approvals A6: filter chips (S).
50. Approvals A4: "Decided by me" tab (S).
51. Notifications B3: Home nudges (S).
52. Notifications B2: WhatsApp and push choice (M).
53. Team C2: peers view (S).
54. Team C11: manager approves internal moves (S).
55. Timesheet A10 / A11: my projects with my hours (S).
56. Timesheet A9 / C4: tasks with assignees and a board (M).
57. Timesheet C2: actions pending and who is on leave (M).
58. Timesheet C10: per-project settings (M).
59. Timesheet B4: second approval level (M).
60. Timesheet C11: hours reports (M).
61. Timesheet A2: view switch (S).
62. Timesheet A6: activity card (S).
63. Pay B3: salary timeline (S).
64. Pay B1: pay summary (S).
65. Pay B4: download the year (S).
66. Expenses A2: "Save and add another" (S).
67. Expenses A6: advance rules (S).
68. Performance D3: "What is expected of me" page (M).
69. Performance D1 / D2: skills profile and matrix live (L).
70. Performance B1: agenda templates and calendar sync (M).
71. Performance A3: goal templates and import (M).
72. Performance C2: bell-curve guide (S).
73. Engagement C5: praise wall (M).
74. Engagement C4: surveys (L).
75. Engagement C3: polls (M).
76. Engagement C6: new joiners (S).
77. Helpdesk A5: satisfaction filter (S).
78. Helpdesk B1: bonafide letter template (S).
79. Home D2: choose Home widgets (S).
80. Home D3: "last used" slot (S).
81. Home D5: quick create (M).
82. Home D6: moved-page stubs (S).
83. Admin A4: settings and work-page cross-links (S).
84. Admin C1: renaming terms and Hindi screens (L).
85. Home D8: phone screens live (L).
86. People A2: "Go to top" (S).
87. People A7: "About me" (S).

### 3. Later

88. Attendance and leave A5: me vs team stats (S). Built: a quiet strip on My attendance (hours a day) and My leave (leave taken) beside the team's average (3 or more others, never one person's numbers); setting leave.team_compare on Settings 3.6 (feat/yukthix-tier3-small).
89. Attendance and leave C3: leave charts (S). Built: the year's leave by type on My leave (kit BarChart with its table view), and a manager's team totals (3 or more reports) (feat/yukthix-tier3-small).
90. Attendance and leave D14: calendar sync (M).
91. Team C4: leaderboards (M).
92. Team C9: team reports in the library (L, with item 14).
93. Approvals A9: WhatsApp approvals (M).
94. Timesheet A7: attach a file (S). Built: up to 5 files on a timesheet week through the shared file pipeline (type check, 10 MB, virus scan), removable until approved; the week's approvers open them on Projects › Timesheet approvals; migration 980 timesheet_files with RLS (feat/yukthix-tier3-small).
95. Timesheet B5: phone approvals (M).
96. Timesheet C3: add several people at once (S).
97. Expenses A15: phone capture live (M).
98. Expenses A3: receipt reading switched on (S).
99. Performance D4: learning (L).
100. Engagement C2: feed (L).
101. People B4: Aadhaar e-sign (M).
102. People B5: background-check vendor link (M).
103. Admin C2: custom forms (L).
104. Admin C3: workflows (L).
105. Admin E3: report builder (L).
106. Admin A1: field-level control (M).

## Founder decision (17 Nov 2026, "ok for all")

Tier 1 is built in seven batches by area, in this order, after the assessments slices:
- **A. Attendance and leave daily:** 2, 5, 18, 7, 8, 9, plus attendance-leave C4 "Notify colleagues" on Apply leave.
- **B. Safety:** 1, 29, 20 first, then 3 (recycle bin).
- **C. Approvals and team:** 4, 17, 26, 6, 15, 16.
- **D. Timesheet:** 10, 11, 22, 23, 24, 25.
- **E. Pay and expenses quick wins:** 19, 27, 28.
- **F. Performance and helpdesk quick wins:** 30, 31, 32, 33, 34, 13.
- **G. Bigger single pieces:** 12, 14, 21.

Tiers 2 and 3 are decided after tier 1. Attendance-leave E2 (leave clash) is already live and off the list.

## Payroll (Zoho Payroll compare, 17 Nov 2026)

From `compare-payroll.md` (Zoho Payroll India trial, Keka My Finances, YukthiX code). 66 rows; 64 have a pick (two
point to `compare-expenses-pay.md`).

| Keep ours | Take Z | Mix | Skip |
|---|---|---|---|
| 42 | 10 | 11 | 1 |

YukthiX is ahead on runs, filings, arrears, bonus, F&F and controls. Zoho is ahead on statutory breadth (every PT and
LWF state, loan perquisites, flexible benefits, the new Act's section names).

Top 5 must-builds. They do not fit batches A to G, so they go in a new batch:

- **H. Payroll:**
  1. D4: PT rule files for every PT state (M).
  2. D14: loan perquisite worked out into TDS (M).
  3. D10: new Income Tax Act section numbers with the old ones in brackets (S).
  4. B2: "PF only below the ₹15,000 ceiling" component flag (S). (Updated 7 Dec 2026, answer check: PF wage ceiling is dated: ₹15,000, then ₹25,000 from 17 Sep 2026, statutory finding 1.)
  5. A2: block run approval when the entity's TAN, PAN or a PT registration is missing (S).

The rest of the payroll Must tier (B8 / E5 flexible benefits, D5 LWF states, E1 open and lock declaration windows,
A3 "Not ready for payroll" on People, E2 HR declares on behalf) follows in batch H after these five.

## Founder decision (17 Nov 2026, "ok for all"): payroll and multi-country

- **Batch H (Payroll statutory) moves before batch C.** The order is now A, B, H, C, D, E, F, G. H covers:
  - PT rule files for every PT state;
  - the loan perquisite in TDS;
  - the new Income Tax Act section names;
  - the "PF only below ₹15,000" component flag; (Updated 7 Dec 2026, answer check: the ceiling is dated, see statutory finding 1.)
  - blocking pay-run approval when PAN, TAN or PT registration is missing.

  LWF for every state and the bonus minimum wage per state go into H too.
- **Multi-country:**
  - HR works in any country, with per-country rule packs, currencies and time zones.
  - Payroll stays India-first; other countries connect to local payroll or EOR partners.
  - The Oracle pass covers multi-country (entities, countries, currencies) next to the six enterprise areas.
- **Enterprise batch:** gaps from the enterprise readiness check (costing and GL, retro pay, approval rules, position management, absence depth, audit history) become an "Enterprise" batch after tier 1, or earlier for a big customer.
- **India rule files marked "verify":** they must be checked by a CA before any real company goes live on payroll.

## Founder decision (17 Nov 2026, "ok for all"): GLPI ideas

- **Added to batch F (helpdesk quick wins):** GLPI 4, 8 and 10 from `glpi-docs.md`:
  - requester chase with auto-solve after N days with no reply (S);
  - OLA team targets on tickets (S);
  - rule export and import (S).
- **New "IT assets" batch, with the Enterprise batch after tier 1:** GLPI 1, 2, 3, 5, 6 and 7:
  - helpdesk IT asset register (L);
  - warranty and finance per asset (M);
  - asset booking (M);
  - vendor contracts and suppliers (M);
  - software licence seats (M);
  - ticket and change costs rolling into budgets (M).
- **GLPI 9:** notification templates in more languages, with the Hindi/locale work (Admin C1).

## Founder decision (17 Nov 2026, "ok for all"): earlier gap order folded in

Four items the founder had ranked first earlier move from tier 2 into **batch A**:
- attendance-leave D12: partial cancel and extend;
- D10: editable balance grid;
- A9: office or remote on each punch;
- B6: bulk shift, weekly-off and penalty changes.

Batch A is now: 2, 5, 18, 7, 8, 9, C4, D12, D10, A9, B6. The order stays A → B → H → C → D → E → F → G. This
replaces the 17 Nov "gap order" in `keka-ideas-map.md`; every item from it is now placed (calendar sync is tier 3,
backups tier 2).

## Founder decision (17 Nov 2026, "ok for all"): statutory findings

1. **Urgent fix, ahead of the queue:** the PF and EPS wage ceiling becomes a dated rule: ₹15,000 before 17 Sep 2026, ₹25,000 from 17 Sep 2026 (S.O. 5109(E); the CA to confirm).
2. **Same fix:** Tamil Nadu (Greater Chennai) PT deduction months become August and January, with the due date per the 4 Aug 2026 notice.
3. **Batch H follows the H1–H16 builder list** in `reference/statutory/india-state-rules-2026-27.md`. Officially confirmed states go first; the rest wait for the CA.
4. **CA checklist:** section 6 of that file goes out as a document for the CA.

**Founder answers (17 Nov 2026, "ok for all"), 2310 to 2316 (batch A):**
- 2310: hourly permission limits are a company setting, default 2 per month of up to 2 hours each; permission does not use leave; past the limit the request is refused (no automatic short day).
- 2311: an employee may ask to cancel days not yet taken, up to the leave's last day; extend is a new linked request; both go to the approver; HR may cancel any day with a reason (audited).
- 2312: a day with both office and remote punches follows a company setting (office wins / remote wins / first punch), default office wins.
- 2313: notify up to 10 colleagues, told on approval (not on applying), with the dates only, never the type or reason.
- 2314: each balance-grid edit needs a reason, is audited and posted as a ledger adjustment, and may not go below the leave type's minimum balance.
- 2315: LOP reversal for locked months goes through payroll corrections, paid in the next run; for an open month the drawer sends HR to regularisation.
- 2316: bulk shift, weekly-off and penalty-policy changes apply from a chosen date, never before the last locked attendance month.

**Builder questions (batch A part 2, 17 Nov 2026), each with the default built:**
- 2320: hourly permission uses the on-duty date window (asked up to 30 days ahead or 60 back, the on-duty settings). Suggested answer: keep it; give permission its own two settings only if HR asks.
- 2321: "Reverse loss of pay" sends all the picked days in one call (POST /payroll/corrections/lop-reversal, the same rules and approver as POST /payroll/corrections, one HR correction per day) so a bad day saves none. Suggested answer: keep it.
- 2322: in the reversal drawer HR types the days; it does not yet list the person's LOP days of that month. Suggested answer: add the list later from the locked month's attendance (read-only), keep typing as the fallback.
- 2323: "Notify colleagues" is offered when people apply for themselves, not when HR or a manager applies on someone's behalf. Suggested answer: keep it for self only.
- 2324: colleagues are told on approval only; if the leave is later cancelled they are not told again. Suggested answer: tell them "no longer away" on a cancel, same dates-only rule (small follow-up).

**Founder answers (17 Nov 2026, "ok for all"), 2320 to 2324 (batch A part 2):**
- 2320: hourly permission uses the on-duty date window (30 days ahead, 60 back); its own settings only if HR asks.
- 2321: the LOP reversal sends all days in one call, so one bad day saves none.
- 2322: the reversal drawer will list the person's loss-of-pay days to pick from, later.
- 2323: "Notify colleagues" is offered only when applying for yourself.
- 2324: when approved leave with notified colleagues is cancelled (fully or some days), they are told "no longer away", dates only.

## Accessibility batch (founder request, 17 Nov 2026; answers 2330 to 2333, "ok for all")

Reference: the Income Tax Department site's Accessibility menu (font size, saturation, screen reader, high contrast, basic HTML, invert colours).

- 2330: build an Accessibility menu with
  1. text size (5 steps, about 90 % to 150 %, scaling the --yx-text-* tokens; the no-scroll rule relaxes at the larger steps);
  2. a High contrast theme beside Light and Dark;
  3. a Reduce motion switch (as well as the OS setting);
  4. reading spacing (line and letter spacing, underlined links);
  5. a stronger focus outline;
  6. Reset.
  Choices are saved per person (follow them across devices), and a company can never turn them off. Plus automated WCAG 2.1 AA checks (axe) in the kit guards and a one-time NVDA pass on the main flows. Skipped: an in-site screen reader button, saturation, invert colours, basic HTML view (the OS and the user's own screen reader do these better; colour is never the only signal).
- 2331: the menu is on the staff top bar, the sign-in pages, the candidate and careers pages, and the exam screens.
- 2332: built as its own small batch right after batch A, before batch B.
- 2333: after it is built, publish a WCAG 2.1 AA conformance statement, with known gaps listed honestly.
- 2334 (17 Nov 2026, "good"): follow india.gov.in's Accessibility Tools panel as the layout reference: a grid of tiles in groups (Contrast: High contrast / Normal; Text size: Increase / Decrease / Reset; Text spacing and Line height as two separate tiles; Others: Big cursor). Add Big cursor; skip Hide images and the in-site Screen reader. Reduce motion and the stronger focus outline stay. Our own YukthiX design.

**Builder questions (batch A part 3, 17 Nov 2026), each with the default built:**
- 2325: HR's "cancel any day with a reason" is built in the API (POST /time/hr/leave/:employeeId/requests/:id/cancel-days, audited) but has no screen yet; the employee's TIM-19 drawer is the one built. Suggested answer: add a "Cancel some days" button to HR's view of a person's request in the next HR leave slice, reusing the same drawer (it already has an HR mode).
- 2326: when some days are cancelled, an approval delegation set for the leave stays for the original dates. Suggested answer: keep it (the approver is back but the delegate can still act); trim it per day only if approvers ask.
- 2325 (17 Nov 2026, "ok"): add HR's "Cancel some days" button now, reusing the drawer's HR mode.
- 2326 (17 Nov 2026, "ok"): after a partial cancel, the leave's approval delegation keeps the original dates; trim per day only if approvers ask.

## Oracle-based additions (founder answers 2340 to 2342, 17 Nov 2026, "all ok"; detail in compare-oracle.md)
- 2340: the Enterprise batch gets positions (O1–O6, O8, O9), the approval rules editor (O24–O26, the PLT-12 shape), automatic back-dated pay (O13, O14), costing (O19–O22) and payroll controls (O16, O17). It keeps its place after tier-1 batches A → H → … → G.
- 2341: positions are a company setting, off by default.
- 2342: fold into current leave work now: a ceiling (maximum balance) per service band (O10), and a period of ineligibility, "no accrual for the first N months", as a setting (O11).
### Accessibility batch: builder questions (17 Nov 2026), each with a suggested answer

- 2350: High contrast is one look today (black on white). Add a dark high-contrast look (white on black) too, chosen by the Light / Dark choice? Suggested: yes, later, as its own small item; the device's own high-contrast mode already works. (Updated 7 Dec 2026, answer check: closed by 2394: one high-contrast look, black page with yellow accents.)
- 2351: On a shared computer, a signed-in person whose account has never saved choices keeps what this browser has (for example text made bigger on the sign-in page). Keep that, or reset to normal at sign-in? Suggested: keep it (a low-vision person who enlarged the sign-in page should not lose it); their first change saves to their own account.
- 2352: The public page `/yx/legal/accessibility` says "every screen in our design library is checked automatically", which is more than is true (the key screens are). Replace its text with the draft statement in `docs/yukthix/accessibility-statement.md` once you approve it, and which contact address goes in it? Suggested: yes, with accessibility@ the YukthiX domain.
- 2353: A support or impersonation session uses the menu but saves only in that browser, never on the person's account. OK? Suggested: yes.
- 2354: Big cursor uses a 40 px arrow and hand. Chrome may hide a cursor larger than 32 px near the edge of the window. Keep 40 px, or 32 px so it always shows? Suggested: keep 40 px.
- 2355: The old candidate pages outside the YukthiX design (the older welcome / readiness pages) and the `/v2` console have no Accessibility menu. Add it there, or wait until they are replaced? Suggested: wait; they are being replaced.
- 2356: Fix gap G-1 (the page behind an open dialog is hidden from screen readers but still in the code: 14 screen states flagged by axe) by making it inert, as the next small item? Suggested: yes.

**Founder answers (17 Nov 2026, "ok for all"):**
- 2350 to 2356 (accessibility): all as suggested. Dark high contrast later as a small item; a shared computer keeps the browser's choices until the person saves their own; replace the public accessibility page with the draft statement, contact accessibility@ the YukthiX domain; support and impersonation sessions save in the browser only; big cursor stays 40 px; old candidate and /v2 pages wait for replacement; fix G-1 (make the page behind an open dialog inert) next. (Updated 7 Dec 2026, answer check: dark high contrast closed by 2394.)
- 2360 to 2369 (batch B): all as suggested. Salary step-up needs a passkey or app factor (set-up prompt otherwise); HR and payroll pages only, not employees' own pay pages; salary keys are employee.salary.*, pay.range.* and payroll.* except payroll.query.handle; the re-check can be turned off (default on, audited, needs step-up); activity sentences in English now; the Accounts tab uses the security-admin key and user.manage plus step-up, never yourself or the last System Admin; add an invitation resend (never-signed-in only, old link revoked, 3 a day); recycle-bin first wave as listed (payroll and statutory never deletable); bin keeps 180 days by default, 30 to 365; the /v2 bin redirects to the new page.
- 2370 (17 Nov 2026, "ok"): when someone cancels "Confirm it's you" on a salary page, show "Confirm it's you to see salary details" with a Try again button (small kit follow-up).
- 2371 (17 Nov 2026, "ok"): the salary re-check keeps covering all payroll pages, including set-up screens with no amounts.

**Builder questions (batch A part 4, 17 Nov 2026), each with the default built:**
- 2327: the balance grid asks a reason for each cell (one dialog, one ledger line per edit). Suggested answer: keep it; add a "save several with one reason" mode for go-live and year-start loads only if HR asks.
- 2328: a penalty-policy change (free late marks, cost of each) starts on the 1st of a month, because late marks are counted a month at a time. Suggested answer: keep it.
- 2329: a fairness finding counts as "open" for Restore (2307) while the test's latest review is undecided or was decided Retire; Keep or Revise closes it. Suggested answer: keep it.
- 2335 (2330 to 2334 are taken): the bulk shift and weekly-off change saves each person's new week as a weekly shift pattern (named like "G · off Sat, Sun", reused by everyone with the same week). Suggested answer: keep; hide these generated patterns from the pattern list only if they clutter it.
- 2336: field staff punching with location recorded outside every office count as remote, like work from home. Suggested answer: add a third label "on site" for field staff later, if asked.
- 2337: the leave ceiling (2342) sits on the policy line beside the accrual rate, because years-of-service bands (D3) are not built yet; a credit over it is posted and lapsed at once so the ledger shows it. Suggested answer: move it into each band when D3 is built.
- 2327, 2328, 2329, 2335, 2336, 2337 (17 Nov 2026, "ok for all"): as built: one reason per balance-grid cell (a batch mode only if HR asks); penalty policy changes start on the 1st; a fairness finding is open while its latest review is undecided or decided Retire; bulk changes save generated weekly patterns (hide from the pattern list if they clutter it); field staff count as remote (an "on site" label later if asked); the leave ceiling moves into the service bands when D3 is built.
- 2390 to 2393 (17 Nov 2026): page translation and Bhashini are parked by the founder ("leave it now"). Notes for later: india.gov.in loads Bhashini's website_translation_utility.js (live machine translation of page text), Reverie Swalekh (Indic typing) and Reverie STT (voice search). If it is revisited: no live plugin on screens with personal data; human-reviewed translation files instead (C1).
- 2394, 2395 (18 Nov 2026, "ok", "go with your suggestion"): high contrast must be clearly visible. It follows the india.gov.in style: black page, white text, yellow headings, links, main buttons and focus ring, 2 px light borders, bright status colours. It replaces the black-on-white look and closes 2350.
- 2410 (18 Nov 2026): the founder chose to finish the agreed order first (batch B → H part 2 → v2 retirement → C → D → E → F → G → Enterprise → IT assets → tiers 2 and 3). The 226 designed-but-not-live screens (design-live-guard.known.json: about 65 phone screens, about 55 platform, 39 portals, 29 engage and learning, 18 proctoring, 6 compliance, 3 pay, 3 time, 2 settings, 1 kit) and the 9 performance and hiring live copies are planned after that.
- 2411 (18 Nov 2026, "ok"): when a batch works in an area, its builder also makes that area's already-designed, not-live screens live (and re-wires live copies) in the same batch, where they fit. Example: Engage and Learning screens in batches C–G, the 9 performance live copies when Performance is touched, proctoring analytics with the next assessment work. The mobile app, platform builder tools and portals stay at the end.

## Plans and apps, like Zoho One (founder request 18 Nov 2026; 2462 to 2465 PARKED to the end, after all building is finished)
- **Model:** YukthiX One (everything, one per-employee price), or separate apps bought à la carte and added later in the same account.
- **Draft app list:** People (base), Time, Payroll, Hire, Assess, Performance, Helpdesk, Engage & Learn, Expenses, Visitors & contract labour. Hire, Assess and Helpdesk work alone; the HR apps need People.
- **Build when resumed:**
  1. an app catalogue and plans in the staff console;
  2. apps on or off per company: menu, home, search and notifications show only bought apps, the API refuses the rest, and this is proved by tests;
  3. dependencies;
  4. per-app sign-up and set-up;
  5. billing: per employee or per candidate/minute, a One discount, prorated add/remove, GST invoices;
  6. trials and "Upgrade to One".
- **Pricing:** the mechanism only; prices are set in the console later, never in code. Existing demo companies go on One.
- **Size:** 3–4 weeks. It goes with AS-7 billing at the end, as the founder decided.

**Founder answers (18 Nov 2026, "ok for all"):**
- 2420 to 2438 (retire /v2), all as suggested:
  - super_admin lands on /staff/companies;
  - system logs live in the staff console only;
  - logo and colours go in Settings 1.1;
  - interview business hours reuse holiday calendars plus one hiring setting;
  - the pass certificate becomes a section on Settings 6.5;
  - candidate and job custom fields get an entity switch on /yx/settings/custom-fields;
  - field permissions are kept as a panel in Roles & access;
  - record visibility and reminders become settings on 6.1 Hiring;
  - ANL-08 goes live for scheduled reports;
  - approval, interview and sender emails go into 5.4 Notifications;
  - user groups go in 2.1 Roles & access;
  - a cross-company user search is added to the staff console;
  - ANL-02 goes live with hiring metrics;
  - old approval chains and drip campaigns are retired, with existing data moved into the new approvals and HIR-20 campaigns; (Updated 7 Dec 2026, answer check: narrowed by 2511 and 2513: only pending approvals moved; drips became empty draft campaigns, members not moved.)
  - a stage message template editor goes on 6.1 Hiring;
  - offer templates move into Letters (5.2), used by the HIR-09 offer builder;
  - candidate experience surveys are kept and built later with Engage;
  - a Results tab goes on each test page (PRC-15 if it fits);
  - old gap pages stay until their new version exists, then redirect.
- 2439: the recycle bin saves and restores child rows (user group members, survey responses, billing draft lines). Items with no hard delete have nothing to bin.
- 2450: the ₹20,000 vs ₹2,00,000 exemption goes on the CA checklist; it is one rule value.
- 2451: TDS also counts this month's loan perquisite for the rest of the year (spread evenly).
- 2452: a salary advance is a concession loan; expense advances are not.
- 2453: a mid-month pre-closure and the re-run balance are accepted for now.
- 2454: manual "loan" perquisite entries are refused while the automatic calculation is on.
- 2455: design the employee FBP ledger and payroll's settlement screen in the Pay kit first, then make them live.
- 2456: benefits.settings.manage is added to the HR Admin role template.
- 2457: a part month counts in full.
- 2458: everyone gets every component for now; per-grade eligibility later.
- 2459: the year-end settlement is allowed only from the March pay month.
- 2460: the exit settlement starts automatically when F&F is handed off.
- 2461: FBP claims are taxable under the new regime (also added to the CA checklist). (Updated 7 Dec 2026, answer check: our view; not applied until the CA confirms checklist item 56, per 2480.)

## Old branch audit (18 Nov 2026; founder answers 2471 to 2476, "ok for all")
Audit of 69 local branches not in test main: 54 already in (by content or merged PRs), 9 redone later, 0 abandoned, 6 with missing work.
- 2471: merge feat/yukthix-postgres (health check 30s / 20s / 5) now.
- 2472: bring back the founder's testing record and docs from feat/yukthix-workspace (C:\D-drive\exam-app-ws). That means GO-LIVE-PLAN, the build designs, review/HANDOFF-2026-10-12-manual-testing.md, review/DESIGN-AUDIT-2026-10-15.md, GLOBAL-HCM-GAP-PASS.md and the side-by-side screenshots, plus manual-tests.json with 231 test results, hand-merged by test ID.
- 2473: port feat/yukthix-payroll-budget (#203) into test main now, as a small item (new migration name).
- 2474: port feat/yukthix-learning (#210) during the Engage and Learn batch, instead of rebuilding it.
- 2475: list each time piece from feat/yukthix-time-parity (#195) and feat/yukthix-reclockin (#212) and say whether a later decision replaced it; the founder then chooses which to rebuild. The pieces are geofence location fences, Wi-Fi names, device binding, dated leave type versions, hourly leave and re-clock-in.
- 2476: close the 15 safe old PRs after #221 merges (#220, #219, #216, #214, #209, #208, #207, #206, #205, #204, #202, #201, #200, #197, #194). Keep #203, #210, #195 and #212 open until ported. Leave Dependabot #173–177 open.
- 2477 (18 Nov 2026, "ok build now"): a time batch, rebuilt on today's code before batch C, from the old #195 and #212 pieces:
  1. several geofence points per location, plus office network and Wi-Fi names checked at check-in;
  2. phone binding, off until HR turns it on per site;
  3. dated leave type versions (leave follows the version in force on its first day; past leave unchanged);
  4. leave eligibility by employment type, months worked and probation, most days in a month, and blocked dates;
  6. paid or unpaid dated per version, with the payroll feed reading the rule in force on each leave day;
  7. clock in again after clocking out, per shift or location, off by default.

  Item 5 (leave by the hour) stays as hourly permission (B4). Check, and fill gaps in: leave during notice, credit during long absence, and a 10-character reason on attendance fixes and work-from-home requests shown to the approver.
- 2480 (18 Nov 2026, "ok"): add approved FBP claims to taxable pay for new-regime employees once the CA confirms checklist item 56; until then it stays on the checklist.
- 2481 (18 Nov 2026, "ok"): page the PAY-60 settlement list when a company passes a few thousand people.
- 2490 (18 Nov 2026, "ok"): "already clocked out" is refused only on web clock-in. Kiosk and phone punches (including offline syncs) are always recorded so nothing is lost.

**Batch C (approvals and team), founder answers (18 Nov 2026, "ok for all"), 2500 to 2509:**
- 2500: a new key, workflow.approvals.oversee, in the HR Admin template (legal-entity scope), for "Everyone's pending approvals".
- 2501: reassign to any active user who passes the step's own checks, never the requester. A reason is required; it is audited, and both the old and new approver are told.
- 2502: both HR and the approver can reassign; both need a reason.
- 2503: bulk "Do not approve" has the same 100 cap as bulk approve, with one shared reason the requester sees.
- 2504: the three-column desk shows at 1440 px or wider; below that, the list plus drawer.
- 2505: attendance.lock holders waive late marks, with a reason of 10 or more characters; a manager can only ask. Only for unlocked months; audited, and can be undone before lock.
- 2506: a waived late mark stays visible as "waived"; only the penalty goes.
- 2507: short-hours bands are a company setting, default under 4 h, 4–6 h and 6–8 h of worked time against the shift.
- 2508: frequent breaks are a setting, default more than 3 breaks or 60+ minutes a day. Where clock-in-again is off, the report says breaks are not recorded.
- 2509: team calendar dots are for the manager's own team now; peers come with C2 (tier 2).
- 2510: interview hours become one setting on 6.1 plus the company holiday calendars. Before the old holiday list is dropped, every date found only in the old list is reported to the founder; none are added automatically.
  - Built (18 Nov 2026, feat/yukthix-retire-v2-settings): interview business hours (2423) are one hiring setting on 6.1 Hiring: candidates may book interviews from / until (half hours, India time, default 09:30 to 18:30) and on which days (default Monday to Friday). Holidays come from the holiday calendars: the published calendar of the job's location, else the company-wide one; optional and restricted holidays stay open. Only the candidate self-booking link checks them, as before. Existing /v2 hours are copied once (open days, earliest opening, latest closing). Addition: before the old /v2 holiday list is dropped, every date only in the old list is reported per company (apps/api/scripts/v2-holiday-compare.ts, read-only) and nothing is added to a calendar automatically; the founder decides. On the local databases (examapp_pay, examapp_org, examapp) no company had /v2 hours or holidays, so the report was empty; the lead then had the old /organizations/business-hours endpoints, the report script and the two old columns removed (migration 202617z0000551).
- 2511 to 2517 (18 Nov 2026, "ok for all"), retiring the /v2 console (builder 2's half):
  - 2511: pending old approval_requests move into P03 at their current step with the same approvers; the move is re-runnable, keyed on the old id. Approved and rejected requests stay read-only.
  - 2512: the old job open/close gate in pipeline.service is replaced by P03 'ats.requisition'; ApprovalsService.submit/decide are then dropped.
  - 2513: drip members without talent-pool consent never move into a pool. Each drip becomes a DRAFT HIR-20 campaign (templates, pool and steps, waits = delayDays) with no members; active drip enrolments end as 'migrated'.
  - 2514: drip stage auto-enrol is dropped and noted on the migrated draft; add it back only if asked.
  - 2515: each offer template becomes a P05 'offer' letter template (same text, mapped fields, e-sign → "person signs"), re-runnable, and the HIR-09 builder lists them. Issuing the offer as a P05 letter with OTP e-accept is a separate next step.
  - 2516: the order is system logs and user search, then approvals and campaigns, then offer templates.
  - 2517: /v2/system-logs sends company admins to /yx/settings/audit-log.
- PR #221 (test/yukthix-main → main): the founder asked whether merging affects the present code. It doesn't. The repo has no deploy workflow, hooks or environments; only CI runs.
- 2520 to 2524 (18 Nov 2026, "ok for all"), offer templates into Letters:
  - 2520: the old recruiter-name field becomes "who signs" (the entity's signatory).
  - 2521: moved offer letters need no separate approval; offers already go through the P03 offer route.
  - 2522: moved templates come in switched on (preview recorded as seen by the system).
  - 2523: the 6.1 e-sign switch changes the Letters offer templates under the hiring settings key until the issue step, then it moves to Letters only. (Updated 7 Dec 2026, answer check: done: the switch is now in Settings › Letter templates only.)
  - 2524: until offers are issued as P05 letters, the offer email is built from the letter text and extra letter fields drop out. "Issue offers as real P05 letters with OTP e-accept" is scheduled right after batch C. (Updated 7 Dec 2026, answer check: done: offers are issued as P05 letters.)
- 2525 (18 Nov 2026, "ok"): the reassign reason must be at least 10 characters (same as late-mark waivers).
- 2526 (18 Nov 2026, "ok"): "Everyone's pending" works by company or legal entity only; a location-only grant sees nothing.
- 2527 to 2529 (18 Nov 2026), batch C, awaiting founder: a manager "ask HR to waive" request in a later batch; WFH dots from the actual check-in place; half day against half the shift, and above the last band = no band.
- 2530 (18 Nov 2026, "ok"): make CI fully green before PR #221 merges. That means fixing the 114 affordance findings in the shared components, and updating the ~44 web-e2e journeys to the current screens (fixing any real bug they reveal). Builder 1 pauses the settings gaps for it.
- Founder answers (18 Nov 2026, "ok for all"):
  - **2527:** a manager "ask HR to waive" request (pick days and reason; HR waives from the same list) goes in a later batch.
  - **2528:** WFH dots come from the actual check-in place, not an approved WFH request alone.
  - **2529:** a half day is measured against half the shift; above the last band falls in no band.
  - **2541:** OTP e-accept applies per template ("Accepts it"), the default for new offer templates.
  - **2542:** the accepted offer letter is copied into the joiner's documents after joining (small follow-up).
  - **2543:** offers skip the template's "needs approval" (P03 covers it), and templates needing the company digital signature are refused for offers.
  - **2533:** Copy last week fills only empty cells, working days up to today, current projects, never notes.
  - **2534:** "Not sent" shows past weeks with expected hours never sent; last 12 weeks, then "Show older"; locked months are read-only.
  - **2535:** managers get a "Not sent" tab on PRJ-02 with Remind, once a day per person.
  - **2536:** the Home nudge appears from 4 pm when today has no hours, plus one reminder at 10:00 the day before the cut-off; both are company settings.
  - **2537:** B3 shows approved billable, approved non-billable and total booked hours for a chosen range.
  - **2538:** "By person" only regroups what the viewer may already approve.
  - **2539:** "Request leave" opens the leave drawer for that day, and the day shows "Leave requested" until decided.
  - **2540:** the PRJ-02 phone layout stays with phone approvals in tier 3.
- Founder answers (18 Nov 2026, "ok for all"):
  - 2557: the timesheet drill-down is read-only; "By person" shows one card per project.
  - 2558: a manager's "own team" means direct and indirect reports (same as the team calendar dots).
  - 2559: HR may decline an open waiver request after lock (no pay change); waiving and asking are refused after lock.
  - 2560: a declined day can be asked again with a new reason.
  - 2550: B7 window cards are already built; check and add a manual test.
  - 2551: "Waiting on" shows the approver's name, "HR" or "Finance" for a shared step, "You" when sent back, and "Finance (payment)" once approved and not paid.
  - 2552: managers also see "Waiting on" in Team claims.
  - 2553: past-claim filters are status (multi), a sent-date range with "Paid between", and search by title or claim number; 25 per page; filters kept in the page address.
  - 2554: Finance's To pay filters come later.
  - 2555: make the "payroll not set up" FirstUse empty state live in batch E.
  - 2556: a step with several approvers shows the first name and "and N more".

**Enterprise batch plan, builder 1 (25 Nov 2026).** The Enterprise batch is the founder's 2340: positions, the approval rules editor, automatic back-dated pay, costing and payroll controls (rows O1–O26 in `compare-oracle.md`). It also makes the designed, not-live screens in those areas live (2411). It comes after G and G4 in the agreed order (2410). Before writing this plan, I checked each area in code on `feat/yukthix-retire-v2-settings` (test main of 25 Nov):
- **Positions:** there is no position record. Headcount plans already exist, with lines per designation, grade and location, a count and a budget, approved through P03. A hiring job links to a plan line.
- **Approvals:** there are two systems.
  - The old chains (`approval_chains` / `approval_requests`, gates `requisition` and `offer`) still run the requisition gate in pipeline.service, the old offer submit in offers.service and hiring home. The live Hiring › Approvals page edits them.
  - The P03 engine already has skip conditions (P19), user groups, named users, the manager at level N, the cost-centre owner and HR. Its company editor (PLT-12, Settings 2.4) offers only 13 people request types, with "manager / manager's manager / HR" and "any / all".
- **Back-dated pay:** arrears worksheets are strong (corrected minus as-paid, per month and component, maker-checker). They are made by hand from a salary change, a statutory rule change or manually. Late attendance corrections are already paid automatically (late-corrections.ts).
- **Costing:**
  - The journal per run and its export are live.
  - The ledger mapping engine is live (cost centre, then entity, then company; unmapped amounts block export). Its API (`ledger-mappings`) is live, but no screen uses it; the PAY-16 set-up wizard's Accounting mapping step is only drawn.
  - The per-person cost-centre split by percent is live and dated with the assignment.
  - There are no department, location or project dimensions, and no reversal.
- **Payroll controls:** a pay group has a cut-off day and a pay day. Nothing exists for a separate payment, gross-up or a payslip release date.

Because of its size, the batch is built in five parts, each with its own commits and report. **Nothing in E2 or E3 is built before the Mythos review** (week of 23 Nov) passes the approval rules engine plan and the back-dated pay plan. E1, E4 and E5 can start first.

- **E1. Positions** (O1–O6, O8, O9; company setting, off by default, 2341):
  - **The record:** a position (seat) is a dated record: legal entity, department, location, designation, grade (the valid grades, with one default), FTE, headcount (1 or more), supervisor position, cost centre and a proposed entry salary (pay range check only). Its status is proposed, active, frozen or eliminated. History is dated like assignments: as-of views and "what changed when". New tables `positions` and `position_versions` (RLS, in rls-isolation).
  - **Filling a seat:** an assignment gets an optional position. When positions are on, a hire, transfer or promotion must name a seat with room. Then headcount minus incumbents gives the vacancies, and an empty seat is a vacancy.
  - **Org chart:** the chart can draw by position, so a vacant seat still shows, with its reports rolled up to the next filled seat. The reporting line by person stays the default.
  - **Requisitions (O4):** a requisition is raised against a seat. The seat's open headcount caps its openings. A requisition outside a seat is allowed only with the existing "outside the plan" reason.
  - **Budget (O5):** the headcount plan line gets an optional position. Each seat shows filled vs vacant vs budget, with the cost from the employee cost rates.
  - **Changes and bulk edits (O8):** creating, changing, freezing and eliminating a seat goes through P03 (new request type `org.position.change`, in the editor's list). Mass update (department, cost centre or supervisor for several seats, previewed first) and "copy seat" are included.
  - **Switching positions on:** a wizard builds one seat per current assignment (same designation, grade, location and department; grouped when identical, with headcount = count). Nothing moves until HR confirms the preview. Switching it off again keeps the data and hides it.
  - **Screens:** there are no position designs yet, so they are drawn in the kit first: POS-01 Positions list (filters, vacancies, budget strip), POS-02 Position record (details, incumbents, history, requisitions), POS-03 Switch-on wizard, POS-04 Mass update, plus the "by position" view on the org chart. Menu: People › Positions (shown only when the setting is on), with its yx-nav entry and test. Setting on 1.x Organisation.
- **E2. Approval rules editor** (O24–O26; after the Mythos review; the PLT-12 shape grown, never a second editor):
  - **The shape:** request type → its attributes → ordered rules (conditions → steps) → a fallback rule. This follows Oracle AME's order: transaction type, attributes, conditions, actions.
  - **Attributes (O24):** each request type declares typed attributes, so a company never types a field name. For example: amount, grade, department, legal entity, location, leave type and days, employment type, cost centre, "above the pay range". The engine's payload fields already carry most of them.
  - **Conditions:** these are the P19 conditions the engine already evaluates (skipIf), drawn with the PLT-32 Rule builder (conditions, summary in words, overlap warning).
  - **Approver kinds:** the steps reuse the engine's approvers, plus three new kinds:
    1. Up the manager chain until the approver's grade rank reaches a grade, or their approval limit covers the amount (O26). Approval limits are a new company table: grade → limit per request family, default empty, meaning the rule cannot be saved.
    2. An approver group (O25): a fixed user group (live), or a derived group, "holders of a key in the request's entity / department / location" (for example "the finance head of this entity" = holders of payroll.run.approve scoped to that entity).
    3. The holder of the supervisor position, or of a named position (only when positions are on). A vacant seat goes to the next filled seat up.
  - **Saving and testing:** a policy is versioned (new table `approval_policy_versions`, RLS). In-flight requests keep their snapshot; a change applies to new requests only, as now. Before saving, "Try it" runs the rules on a sample or real past request and shows who would approve (PLT-57 Test preview, PLT-33 Impact preview: how many open requests each rule would have caught). The edit is audited with before and after, and payroll and pay types need step-up.
  - **Floors a company can never remove:**
    - the requester never approves their own request;
    - payroll and pay keep maker-checker;
    - an offer above the grade range keeps its extra step (offer-builder);
    - exits and letters keep their module's minimum step.
    The editor shows these as locked steps.
  - **Request types:** the list grows from 13 to every engine type, grouped by area: People, Time, Expenses, Hiring (`ats.requisition`, `ats.offer`), Pay (revisions, arrears, one-time pay), Lifecycle (exits, letters), Org (headcount plan, `org.position.change`).
  - **How it replaces the old pieces** (2511, 2512 and 2515 already decided the moves; E2 finishes them):
    - **Old approval chains:** the requisition gate moves to `ats.requisition` (2512) and the old offer submit to `ats.offer`. Each company's enabled chain becomes its first rule for that type, step by step:
      - "users" become named users;
      - "reporting_manager" becomes the manager at the same level;
      - "hiring_manager" becomes a new attribute-based approver, the job's hiring manager;
      - a chain's group becomes the same user group.
      The move is re-runnable and keyed on the chain id. Pending `approval_requests` move to P03 at their current step (2511); decided ones stay read-only under the request's history. Then ApprovalsService.submit / decide, the chain endpoints and the four `approval_*` chain tables are dropped. This takes a separate migration after a release with the data move, never in the same one.
    - **The approval-email list** (`approval_email_templates`, 3 rows in the demo data, on Settings 5.4): the engine already sends requested, reminder, escalated, approved, turned down and sent back notices. Those notices get company-editable subject and body per event on 5.4 Notifications, for every request type (merge fields: request, requester, step, link). The 3 old rows are copied onto the matching events for the hiring types, and the old table and endpoints go once nothing reads them.
    - **/v2/approvals** (the old requisition and offer inbox): once pending requests are on P03, they appear in the live YukthiX Approvals inbox and "Everyone's pending" (2500). /v2/approvals then redirects to /yx/approvals, and the page and its old hooks are deleted.
    - **/v2/offer-template:** offer templates become Letters (5.2) offer templates (2515, 2520–2524, 2541–2543; being built on feat/yukthix-offer-issue). Their approval is `ats.offer` in this editor, and letter templates needing the company digital signature stay refused for offers (2543). When that branch merges, /v2/offer-template redirects to the Letters offer templates and is deleted. E2 only adds the redirect test if it is not there yet.
    - **Update after the 26 Nov 2026 integration merge** (feat/yukthix-retire-v2-console, 2433 and 2511-2513, with feat/yukthix-offer-issue): pending `approval_requests` already move into P03 at their step at start-up (the submitter taken off every step, so security fix F4 holds), the older ApprovalsService submit / decide and the `/approvals/requests` read and decide routes are gone (F3 holds in P03), and /v2/approvals and /v2/offer-template already redirect (to /yx/approvals and Settings › Letters). What E2 still does: turn each company's chain (`approval_chains` and steps, still read by `resolveSteps` when a requisition or offer is sent) into its first rule, re-wire Hiring › Approvals to the editor, move the approval-email list onto the engine's notices, then drop the chain and email tables in a later release.
    - **Hiring › Approvals** (the live ApprovalRoutesScreen copy on the old chains API) becomes the editor opened on the two hiring types (a re-wire, 2411), so there is one editor and one engine.
- **E3. Automatic back-dated pay** (O13, O14; after the Mythos review):
  - **Recalculate when (O14):** each pay component gets "recalculate when" switches: salary change, joining date change, LOP change, statutory rule change. The defaults follow the component's flags: Basic and allowances on salary and joining, PF / ESI / PT on the statutory rule.
  - **Triggers:** a back-dated change to a closed month fires a trigger that drafts an arrears worksheet for exactly the components switched on, from the change's date. A drafted worksheet is never paid by itself. It waits in Pay › Arrears with "drafted by the system, from <change>", and goes through the existing maker-checker. Payroll can discard a draft with a reason.
  - **Policy changes (O13):** a back-dated change to a salary template version, pay range or statutory rule (the StatutoryArrearsProposal path) drafts one worksheet per affected person, with an impact preview first (PLT-33 drawer: how many people, the total, the largest change).
  - **Mid-year moves:** a mid-year entity or grade move gets a true-up of the year's PF wage ceiling and tax projection, as a worksheet line kind.
  - **Overlaps:** never two open drafts for the same person, period and component; a newer trigger re-drafts the open draft and keeps its history. Recoveries still need the employee's agreement, as today.
- **E4. Costing** (O19–O22):
  - **GL mapping screen (O19):** a screen for company, entity and cost-centre mappings on the live `ledger-mappings` API. This makes the PAY-16 Accounting mapping step live, plus a Settings › Payroll › Accounting page.
  - **Suspense (O20):** a company setting (default on) sends an unmapped amount to a named suspense account instead of blocking export. The run shows "₹X in suspense" with a fix list, and a re-post moves it once mapped.
  - **Splits (O21):** the per-person cost-centre percentage split is live (assignment_cost_centres). E4 adds a split by project from a date, from the project allocations (ProjectAllocation), as a costing choice per company: by cost centre (default) or by project hours.
  - **Dimensions and formats (O22):**
    - department, location and project are optional dimensions on each journal line;
    - journal reversal is a reversing journal for a voided or reopened run, linked to the original;
    - export formats are the current CSV, plus Tally (already in the ledger export), SAP (IDoc-style flat file) and Oracle GL interface CSV.
    Columns are mapped per format, and the format choice is on the Accounting page.
- **E5. Payroll controls** (O16, O17):
  - **Separate payment and gross-up (O16):** a one-time pay item (special pay) can be "paid separately": its own bank file line and payslip section, same month and same tax year. Gross-up ("the company pays the tax") is a per-item switch: the item's TDS is computed and added as a company-borne perquisite, so the person receives the full amount. Its main use is a joining bonus net of TDS. Gross-up needs the payroll approver and is shown on the payslip.
  - **Cut-off and release dates (O17):** each pay group gets an input cut-off date (the existing cut-off day becomes a date per period, editable for one month) and a payslip release date.
    - Inputs that arrive after the cut-off roll to next month's run with a notice to the person who sent them, and are listed on the run.
    - Payslips stay hidden from employees until the release date, even when published. Publishing early needs a reason.
    - This makes PAY-02 Run readiness live: the pre-flight list before Calculate, with cut-off, missing inputs and blocking checks.
- **Designed, not-live screens made live (2411):**
  - **E2:** PLT-32 Rule builder (conditions), PLT-57 Test preview and PLT-33 Impact preview inside the editor; PLT-34 Lookup tables for the approval limits table; the Hiring ApprovalRoutesScreen live copy re-wired to the editor.
  - **E3:** PLT-33 for back-dated policy changes.
  - **E4:** the PAY-16 Accounting mapping step.
  - **E5:** PAY-02 Run readiness.
  - **Not in this batch:** PLT-24 Request-type builder, PLT-55 / 58 Workflow studio and versions, PLT-36 / 37 Validation rules and Why panel (platform builder tools, at the end per 2411); PLT-54 Payout readiness (needs the payout partner); PAY-43 Group health (benefits partner).
  - **New screens drawn first:** POS-01 to POS-04 for positions, plus the approval limits and suspense screens if the existing designs don't cover them.
- **Order and builder rules:**
  - Order: E1 → E4 → E5 → (Mythos review passed) E2 → E3.
  - Kit first and design story first.
  - Every new table in rls-isolation, with its migration made by hand (never `migrate diff`).
  - Policy choices are company settings with defaults, and each new settings page gets its yx-nav entry and test.
  - P+N tests by the builder and P+N manual tests in manual-tests.json; schema check; heavy steps one at a time.
  - The old chain tables are dropped only in a release after the data move.
- 2640: E2 (approval rules editor) and E3 (back-dated pay) are built only after the Mythos review passes their plans. E1, E4 and E5 go first, in the order E1 → E4 → E5. Suggested answer: yes.
- 2641: positions. One record per seat with headcount 1 or more (not one record per person), dated history, and statuses proposed / active / frozen / eliminated. A hire, transfer or promotion must name a seat with room only when the company setting is on. Suggested answer: yes.
- 2642: switching positions on builds a seat for each current assignment (identical ones grouped), shown as a preview that HR confirms. Switching off keeps the data and hides it. Suggested answer: yes.
- 2643: a requisition outside a seat (when positions are on) is allowed only with the existing "outside the plan" reason, and goes through `ats.requisition`. Suggested answer: yes.
- 2644: the approval rules editor covers every request type in the engine, grouped by area. Payroll and pay types keep maker-checker, offers above the pay range keep their extra step, and exits and letters keep their module's minimum step: these show as locked steps a company cannot remove. Suggested answer: yes.
- 2645: "approve up the chain until a level" (O26) uses grade rank, or an approval limit per grade for amount-based types. The limits are a new company table (Settings 2.4), empty by default, so the rule cannot be saved until limits are set. Suggested answer: yes.
- 2646: derived approver groups are "holders of a key in the request's entity, department or location" (for example payroll.run.approve in this entity = the finance head). No free-form formulas. Suggested answer: yes.
- 2647: old approval chains move into rules re-runnably, keyed on the chain id. "Hiring manager" becomes a new approver kind (the job's hiring manager). The old tables and endpoints are dropped in a later release than the data move. Suggested answer: yes.
- 2648: the approval emails become company-editable notices per event (requested, reminder, escalated, approved, turned down, sent back) on 5.4 Notifications, for every request type. The old approval-email rows are copied onto the hiring types' events. Suggested answer: yes.
- 2649: /v2/approvals redirects to /yx/approvals once its pending requests have moved, and /v2/offer-template redirects to the Letters offer templates when the offer-issue work merges. Both pages are then deleted. Suggested answer: yes. (Updated 7 Dec 2026, answer check: redirects done; the unreachable /v2/approvals page is deleted 7 Dec 2026.)
  - Update (26 Nov 2026 merge): the /v2/approvals and /v2/offer-template redirects and the move of pending requests are already done by the retire-v2-console and offer-issue branches; 2647 and 2648 still stand for E2 (the chains as rules, the approval emails as notices).
- 2650: Hiring › Approvals stays in the Hiring menu, but opens the same editor filtered to requisitions and offers (one editor, one engine). Suggested answer: yes.
- 2651: back-dated pay. Each component gets "recalculate when" switches (salary change, joining date, LOP, statutory rule), with defaults from its flags. A trigger only drafts a worksheet; payroll still checks and approves it (maker-checker), and can discard it with a reason. Suggested answer: yes.
- 2652: a back-dated policy change (template version, pay range, statutory rule) shows an impact preview (people, total, largest change) before drafts are made for everyone affected. Suggested answer: yes.
- 2653: unmapped journal amounts go to a suspense account (company setting, default on) instead of blocking export, and the run shows the amount in suspense with a fix list. Suggested answer: yes.
- 2654: project split. A company chooses cost-centre split (default) or project-hours split for payroll costs. The project split uses approved timesheet hours of the month, else the allocations. Suggested answer: yes.
- 2655: journal formats. Keep CSV and Tally, and add SAP flat file and Oracle GL interface CSV, with department, location and project dimensions. A voided or reopened run gets a reversing journal. Suggested answer: yes.
- 2656: gross-up (company pays the tax) is per one-time pay item, needs the payroll approver, and shows on the payslip as tax paid by the company. A "paid separately" item gets its own bank file line in the same month. Suggested answer: yes.
- 2657: each pay group gets an input cut-off date and a payslip release date per period. Late inputs roll to next month with a notice. Payslips stay hidden until the release date, and publishing early needs a reason. Suggested answer: yes.
- 2658: PLT-24 Request-type builder, PLT-55 / 58 Workflow studio and versions, PLT-36 / 37 Validation rules and Why panel, PLT-54 Payout readiness and PAY-43 Group health stay out of this batch (platform tools at the end; partners not chosen). Suggested answer: yes.
- Founder answers (25 Nov 2026, "ok for all"): 2640-2658 approved exactly as suggested above.
- E1 built (25 Nov 2026, feat/yukthix-enterprise): positions are live behind the company setting org.positions.enabled (off). Seats with dated history; create, change, freeze, activate and eliminate, one or many (mass update), approved through P03 'org.position_change' by another holder of org.position.manage; the two-person switch-on; hires, promotions and transfers name an active seat with room; requisitions capped by the seat's openings (or outside the plan with a reason); headcount-plan lines may name a seat; empty seats on the org chart under the person in the seat above. Screens POS-01 to POS-04. What needs a choice, as questions:
- 2680: with positions on, a restructure (PPL-09) move is a transfer, so each person needs a seat; today the restructure refuses that person with "choose the seat" and moves the others. Suggested answer: add a seat column to the restructure plan in E1 follow-up; until then plan seats first, then restructure.
- 2681: seat changes are approved by another holder of org.position.manage (else the company's admins); HR Admin's template now has the key. Existing companies get it when their unchanged HR Admin role is synced to the template. In the demo company neither the System Admin (no employee.change.approve) nor HR Admin (key not yet synced) could approve the switch-on. Suggested answer: yes; sync the demo HR Admin role.
- 2682: money on seats: the entry salary only with pay.range.view, the plan budget only with ats.headcount.manage. The cost of filled seats comes with E4 costing. Suggested answer: yes.
- 2683: the HR person who approves the switch-on cannot link themselves (no one approves a change about themselves), so they are listed as "could not be given a seat". Suggested answer: add "Give a seat" on the seat page for anyone left without one, done by another HR person (small E1 follow-up).
- 2684: a seat's room is checked on the change's own date only, not on every later day. Suggested answer: keep; check the whole span if seats start being shrunk under scheduled moves.
- 2685: the Positions menu shows for org.position.manage only; org.structure.view holders read seats through the API and see empty seats on the org chart. Suggested answer: keep.
- 2686: seat changes start today or later (never back-dated). Suggested answer: keep.
- 2687: positions and the succession register's critical positions are separate lists. Suggested answer: link a critical position to a seat later, with the succession work.
- Founder answers (25 Nov 2026, "ok for all"): 2680-2687 (Positions) approved exactly as suggested above.
- E4 built (25 Nov 2026, feat/yukthix-enterprise): Pay › Ledger mapping (PAY-62) on the ledger-mapping API, with the suspense account as the mapping of the line "Suspense account"; Settings 4.12 Accounting & costing (suspense on by default, cost-centre split by default, CSV by default); the run journal parks unmapped amounts in suspense and still exports, carries department, location and project on every line, splits by approved project hours when chosen (else allocations, else cost centres), exports SAP flat file and Oracle GL interface CSV besides CSV, Tally and Zoho Books, and offers the reversing journal of a reopened or voided run whose journal went to the books. The cost of filled seats (2682) is on Positions for payroll.cost_rate.view. What needs a choice, as questions:
- 2700: with the suspense setting on but no suspense account mapped, an unmapped line still blocks the export (there is nowhere to park it). Suggested answer: keep; the journal page says to set one.
- 2701: once a line is mapped, the next export carries it to its account; nothing posts a separate "out of suspense" entry for a journal already in the books. Suggested answer: keep; add an automatic transfer journal (suspense to account) only if accountants ask.
- 2702: the reversing journal reverses the last export of the run, and "mark posted" is not offered for it (the accountant posts it). Suggested answer: keep; add "mark reversal posted" with the payroll audit if needed.
- 2703: the SAP file is one generic flat file (posting keys 40 and 50, the dimensions as columns); a company's own upload template may name columns differently. Suggested answer: keep; per-company column names later if asked.
- 2704: the project split keeps each person's main cost centre on every project share. Suggested answer: keep.
- 2680, 2681, 2683 built (26 Nov 2026): the restructure plan has a Seat column for each person when the entity people land in uses positions (the move names it; no seat or a full one is refused for that person); HR Admin holds org.position.manage in the template and the demo seed (the template sync adds it to unchanged copies); "Give a seat" on the seat page sends a dated correction for someone with no seat, approved by another HR person.
- E5 built (26 Nov 2026, feat/yukthix-e5): a one-time earning can be paid separately (its own bank file line, its own "Paid separately" section on the payslip) and grossed up (the company pays its income tax: a taxable "Tax paid by the company" line and the same amount deducted as TDS, found by repeating until it settles; always waits for the payroll approver). Each pay group has a payslip release day next to its cut-off day; one month's cut-off and release dates can be changed with a reason on the run's readiness page. One-time pay sent after its month's cut-off moves to the first month whose cut-off is still ahead; the sender is told on screen, the item says "Late for <month>", and both runs list it. Published payslips stay hidden from employees until the release date and they are told that day; releasing before the date needs a reason. PAY-02 Run readiness is live (dates, inputs after the cut-off, attendance, inputs, checks, then Calculate). Fixed on the way: approving one-time pay above the company's limit failed with an error. What needs a choice, as questions:
- 2770: only one-time pay entered by people (one by one or in bulk) rolls after the cut-off. Items sent by other modules (special pay postings, arrears, referral bonuses, expenses) keep their month. Suggested answer: keep; those postings already have their own month and approval.
- 2771: the notice to the sender of a late item is the answer on screen ("it came after the cut-off for September, so it is paid in October"), the item's "Late for" in the list and the run's "Inputs after the cut-off". No separate email or notification. Suggested answer: keep; the sender is the person acting.
- 2772: a separate payment is its own bank line only for a person paid into one account. With a pay split, or an F&F paid to nominees, the whole net goes as before (not split again). Suggested answer: keep until a company asks.
- 2773: gross-up covers income tax only; PF, ESI, PT or LWF that the item attracts are still the person's deductions. Suggested answer: yes (those are the person's own contributions).
- 2774: the payslip PDF marks the separate lines "(paid separately)" in the earnings list; it has no separate block, because PDF blocks come from the company's payslip layout. Suggested answer: keep; add a layout block if a company asks.
- 2775: cut-off and release dates are for monthly pay groups; weekly and fortnightly groups publish as before. Suggested answer: monthly only for now.

**Builder questions (offer templates into Letters, 18 Nov 2026), each with the default built:**
- 2520: the old {{recruiterName}} became {{signatory_name}} (who signs the letter). Suggested answer: keep it; an offer letter is signed by the entity's signatory, not the recruiter.
- 2521: moved offer letters have "needs approval" off. Suggested answer: keep it; offers already go through the P03 offer route.
- 2522: a moved template is switched on with its preview counted as seen by the system (the database requires a preview before "on"); a name HR already uses in Letters waits as a draft. Suggested answer: keep it, so offers keep their company text the day it moves.
- 2523: the 6.1 Hiring e-sign switches now change the Letters offer templates' "person signs", under the hiring settings key (not letter.template.manage). Suggested answer: keep it until the issue step, then move the switch to Letters only. (Updated 7 Dec 2026, answer check: done: the switch is now in Settings › Letter templates only.)
- 2524: until offers are issued as P05 letters, the offer email is made from the letter's text; letter fields other than the eight offer ones (and sections) drop out of the email. Suggested answer: accept; the next step issues the real letter. (Updated 7 Dec 2026, answer check: done: offers are issued as P05 letters.)

**Builder questions (batch C items 15, 6 and 16, 18 Nov 2026), each with the default built:**
- 2527: answer 2505 says a manager can only ask for a late-mark waiver. No "ask HR to waive" flow is built yet; managers do not see Late marks. Suggested answer: add a small request (the manager picks the days and a reason, HR waives from the same Late marks list) in a later batch.
- 2528: a team calendar dot counts a day as "worked from home" by the company's mixed-day place rule (the same one My attendance uses), not by an approved work-from-home request. Suggested answer: keep it; a day with an approved request and no remote punch shows as present.
- 2529: the Short hours report measures a half day against half the shift, and a day above the last band (for example 8.5 h of a 9 h shift) is in no band. Suggested answer: keep both.

**Builder questions (offers issued as P05 letters, 18 Nov 2026; renumbered from 2530–2532, which clashed), each with the default built:**
- 2541: the candidate signs with the emailed one-time code only when the offer letter template's "The person" is "Accepts it" (founder decision 4); otherwise they accept by the link, as before. M10 D4 said OTP e-accept for every YukthiX offer. Suggested answer: keep it per template, and make "Accepts it" the default for new offer letter templates.
- 2542: a candidate's offer letter is kept on the offer (Hire), not in People › Letters, and is not copied into the joiner's My documents when they join. Suggested answer: show the accepted offer letter and its sealed copy in the joiner's documents after joining (small follow-up).
- 2543: for offers, the letter template's "needs approval" is not asked (the offer's own approval route is the approval), and a template that asks for the company's digital signature (DSC) is refused for offers with a plain message. Suggested answer: keep both.

**Batch D (timesheet) plan, builder (18 Nov 2026).** Order: A3 copy last week → A5 "Not sent" weeks → A8 request leave from the week → B3 billable totals → A14 daily nudge → B1 approval drill-down. Screens: A3, A5, A8 on TIM-15 My timesheet (A3's button is already drawn; A5 a new filter and empty states on the Time summary card, kit first); B3 on the PRJ-01 project page Team table (two columns); A14 on Home with the existing nudge card plus a P04 reminder; B1 on PRJ-02 approvals (a By project / By person Segment and an in-place week → day → task drill-down, kit first). Designed, not-live screens in this area are all phone ones (PRJ-02 phone, the mobile Time tab and approvals, TIM-43 phone): they stay with the mobile work (2411), unless 2540 says otherwise.
- 2533: Copy last week works as drawn: it fills only empty cells, only working days up to today, only projects the person is still allocated to; daily notes are not copied. Suggested answer: yes.
- 2534: "Not sent" lists past weeks with expected hours that were never sent, from the later of the joining day and the day timesheets were switched on; a week in a locked month is shown read-only (it needs a correction). Suggested answer: yes; the last 12 weeks, then "Show older".
- 2535: managers also get a "Not sent" tab on PRJ-02 for their projects' people, with Remind (once a day per person), because payroll needs full weeks. Suggested answer: yes, in batch D.
- 2536: the daily nudge shows on Home from 4 pm on a working day when today has no hours, for people with an active allocation; one reminder goes the day before the weekly cut-off at 10:00. Both are company settings (on by default, the times can change). Suggested answer: yes.
- 2537: B3 totals are approved billable, approved non-billable and total booked hours per person, for a chosen range (this week by default). Suggested answer: yes.
- 2538: B1's By person view shows only the hours the viewer may approve today (the switch regroups, never widens). Suggested answer: yes.
- 2539: "Request leave" on the week opens the existing leave drawer for the picked day; the day shows "Leave requested" until it is decided. Suggested answer: yes.
- 2540: make the PRJ-02 phone layout live together with B1, since the page is rebuilt anyway? Suggested answer: no; keep it with phone approvals (tier 3), as 2411 keeps phone screens to the end.

**Builder questions (batch D B1 and answer 2527, 18 Nov 2026), each with the default built:**
- 2557: B1's week → day → task drill-down is read only; approving, reducing and sending back stay on the cards. In "By person" a person who booked on two projects gets one card per project (each project's approver rules and bulk check stay as they are). Suggested answer: keep both.
- 2558: the manager asks from Time › Muster ("Late marks" button, for the month on screen). "Own team" is the whole reporting line on that day (direct and indirect reports), the same rule as the team calendar dots. Suggested answer: keep.
- 2559: HR can still decline an open request after the month is locked (it changes no pay and closes the request); waiving and asking are refused after the lock. Suggested answer: keep.
- 2560: a declined day can be asked again with a new reason; HR sees it as a new request. Suggested answer: keep.
- Found while building B1: the person's notice for a reduced or rejected timesheet line failed (the bell row's id was the week's date, not a UUID), so nobody was told. Fixed: it now points at the timesheet.

**Batch E built (18 Nov 2026, answers 2550 to 2556).** A4 "Waiting on" on the EXP-01 claim tiles and the Team claims column; A7 past-claim filters on My claims (`GET /expenses/me/claims`, 25 a page, filters in the address); B7 checked (live since batch H E1) with a manual test; the PAY-01 "payroll not set up" first-use piece is live.

**Batch F (performance and helpdesk quick wins) plan, builder (18 Nov 2026).** Items 30, 31, 32, 33, 34 and 13, plus GLPI 4, 8 and 10.
- Item → screen or kit piece:
  - 34 Helpdesk A4 first-response column → HLP-02 Agent desk ticket list (and HLP-07 My cases), a "First response" column from the SLA engine's first-response target (met, due, breached).
  - GLPI 4 requester chase → HLP-03 Ticket workspace (a "Waiting for the requester" pending reason) and the desk settings; a job that reminds in business hours, then solves the ticket.
  - GLPI 8 OLA team targets → desk settings (per team first-response and resolution targets) and HLP-03's SLA panel and HLP-05 SLA dashboard, next to the customer SLA.
  - 33 Helpdesk A7 ask your manager → a category setting "answered by the requester's manager" and HLP-01 Help centre's raise form ("Your manager answers this"); the manager answers from HLP-07 My cases.
  - GLPI 10 rule export and import → desk settings: export a desk's rules as a file; import with a dry-run preview.
  - 30 Performance A4 "no goals" with Remind → PRF-01 home (manager) and PRF-02 team tab: "No goals" and "Not updated" lists with a once-a-day Remind.
  - 31 Performance A2 progress summary → PRF-02 My goals and team tab: an average and status pills with counts on top (kit first).
  - 32 Performance B2 quick actions and private notes → PRF-08 Quick feedback: a quick-actions rail and private notes about a person (a new table).
  - 13 Helpdesk A10 POSH cases live → CMP-11 POSH case workspace, the POSH complaint form and the IC console.
- Designed, not-live screens in this area made live (2411): `PoshCaseScreen`, `PoshComplaintScreen`, `IcConsoleScreen` and their `ErrorCase` / `LoadingCase` states (item 13); the performance live copies `FeedbackTasksScreen` and `PeerFormScreen` re-wired with B2 (feedback area). The other seven live copies wait for the review and comp work; the Engage and Learning screens stay with batch G.
- Order: 34 → GLPI 4 → GLPI 8 → 33 → GLPI 10 → 30 → 31 → 32 → 13.
- 2570: the first-response column shows the target time, then Met or Breached; a ticket with no SLA shows "—". Suggested answer: yes.
- 2571: the requester chase is a desk setting, on by default: a reminder each business day while the ticket waits for the requester, at most 3, then the ticket is solved after 5 business days with no reply; the requester can reopen it within the desk's reopen window. Suggested answer: yes.
- 2572: OLA targets are per team (agent group), off until a desk sets them; they never pause or change the customer SLA, and breaches show on HLP-05. Suggested answer: yes.
- 2573: "Answered by the requester's manager" is a per-category setting; with no manager the ticket goes to the desk; confidential categories (POSH, speak-up, ethics) can never route to a manager. Suggested answer: yes.
- 2574: rule export and import covers a desk's rules, SLA and OLA policies, categories and templates (never people or tickets); import matches by name, shows a dry run first, needs the desk settings key and is audited. Suggested answer: yes.
- 2575: "No goals" is people with no goal in the current goal period; "Not updated" is no check-in for 30 days (a company setting, default 30). Remind goes at most once a day per person. Suggested answer: yes.
- 2576: the progress average uses goal weights where set, else a simple average; the pills count on track, at risk, off track and done. Suggested answer: yes.
- 2577: private notes about a person are seen only by their author (never the person, HR or the next manager), are never used in reviews, can be edited or deleted, at most 1,000 characters, and are included in the person's data-access export when the law needs it. Suggested answer: yes.
- 2578: POSH cases are built on the speak-up case store (a POSH kind), seen only by the company's Internal Committee members, with the POSH Act timers (notice, 90-day inquiry, report, employer action). The IC members are an HR setting per workplace. Suggested answer: yes.
- 2579: re-wire only `FeedbackTasksScreen` and `PeerFormScreen` in batch F; the other seven performance live copies go with the review and comp work. Suggested answer: yes.
- Founder answers (18 Nov 2026, "ok for all"): 2570-2579 approved exactly as suggested above.
- Batch F built (19 Nov 2026): 34, GLPI 4, GLPI 8, 33, GLPI 10, 30, 31, 32 and 13 are live. What was left out, as questions:
- 2590: POSH case workspace. A POSH complaint already opens in the live HLP-08 case workspace (notice, hearings, report, the POSH clocks, recusal), which only committee members can open. Making the separate designed `PoshCaseScreen` (CMP-11) live too would be a second workspace for the same case. Suggested answer: keep HLP-08 as the one POSH workspace and retire `PoshCaseScreen` (and its `ErrorCase` / `LoadingCase` states) from the designs.
- 2591: Internal Committee checks. The app records the committee's roles (presiding, member, external) but not whether a member is a woman or when their 3-year term ends, so the console checks only "a presiding officer" and "one external member". Suggested answer: add "woman" and "term ends" to the committee set-up (Speak-up set-up), required for the committee list only, and check "presiding is a woman", "at least half women" and "term not over" on the console.
- 2592: the committee is one list for the whole company today; 2578 said "per workplace". Suggested answer: one company committee by default, with an optional committee per workplace (a POSH complaint goes to its workplace's committee when there is one, else to the company's).
- 2593: the IC console's Annual report and Awareness log tabs need new records (the yearly report figures and the awareness sessions held). Suggested answer: build them with the compliance work (batch G); until then the live console shows Committee and Complaints only.
- 2594: private notes (item 32) in the data-access export. The app has no data-access export yet to add them to. Suggested answer: add "private notes I wrote" to the export when it is built (the notes are the author's data, never the subject's).
- 2595: the requester chase (GLPI 4) reminds requesters who are employees in the app (a notification). Customers of an external desk have no app login. Suggested answer: they get the reminder by email through the desk's email channel when that channel is set up; otherwise no reminder and no automatic solve.
- 2596: "Answered by the requester's manager" (item 33): the manager is told in the app (My cases › Asked of me) but not by email. Suggested answer: also an email with no details ("You have a question from your team in YukthiX"), like other notices.
- 2597: the POSH complaint form keeps "on her behalf", the late reason and the conciliation wish inside the complaint text (the speak-up record has one text field). Suggested answer: fine for now; give them their own fields when the POSH case work (2590) is done.
- Founder answers (19 Nov 2026, "ok for all"): 2590-2597 approved exactly as suggested above (2593: IC annual report and awareness log go into batch G).

**Batch G (Engage, Learning and compliance) plan, builder (19 Nov 2026).** Batch G is much bigger than F. Engage and Learning have no tables, routes or menu yet: the only survey code is the hiring candidate survey. So G is built in three parts, each with its own commits and report. The rules come from the decided module designs, M09 Engage (25 Sep) and M07 Learning (25-28 Sep). The first part is the POSH follow-ups the founder approved on 19 Nov.
- **G1. POSH and compliance follow-ups** (first; small, no new area):
  - 2591 woman and term end → Speak-up set-up › Internal Committee list (two new member fields, needed for the committee list only) and CMP-09 IC console warnings: "presiding officer is not a woman", "fewer than half are women", "term ended on …".
  - 2592 committees per workplace → Speak-up set-up: one company committee by default plus optional committees per workplace. A POSH complaint goes to its workplace's committee, else to the company's. The console shows the committees the member sits on.
  - 2597 own fields → the POSH complaint gets its own "on behalf of" (her name, relationship), "why late" and "asks for conciliation" fields (a migration on the speak-up report). The CMP-10 form sends them; the HLP-08 case workspace shows them. PoshCaseScreen and its ErrorCase / LoadingCase are dropped from the designs (2590), and the guard list shrinks.
  - 2596 manager email → an email with no details ("You have a question from your team in YukthiX") when a ticket in an "answered by the manager" category reaches them.
  - 2593 IC annual report and awareness log → CMP-09 tabs Annual report and Awareness log live. Two new tables: `posh_awareness_sessions` (date, workplace, topic, attendees count, file) and `posh_annual_reports` (year, figures built from the POSH cases, notes, sent-to-district-officer date, file). Both are seen by committee members only, with RLS and listed in rls-isolation.
  - CMP-02 Statutory set-up (compliance, not live) → stays parked: registrations are live in PAY-16 and the filing mode needs a partner connector (pay-design-map Q1). See 2611.
- **G2. Engage** (items 12, 73, 74, 75, 76, 100; M09):
  - 12 announcements → ENG-03 composer and acknowledgement tracking (audience, publish, pin, expiry, must-acknowledge with reminders).
  - 100 feed and spaces → ENG-01 feed, ENG-02 post composer, ENG-11 moderation queue (team / department / location spaces, company space with approval, blocked words EN / HI / TA / TE, auto-hide after 3 reports).
  - 73 praise wall → ENG-08 give kudos and ENG-09 recognition wall (company values, badges only, which is the M09 default; kudos shown in reviews, never scored, M09 Q6).
  - 74 surveys and 75 polls → ENG-04 surveys list and builder, ENG-05 take survey / pulse / eNPS, ENG-06 results (anonymous by default, no user id stored, groups under 5 hidden), ENG-07 action plans (within 30 days). Polls are one-question posts in the feed.
  - 76 new joiners → automatic celebration posts (new joiners, birthdays without the year, work anniversaries), each with a personal opt-out.
  - Not in G: ENG-10 Rewards and ENG-12 Perks (points, a voucher partner and payroll payout; see 2603).
  - New tables (all RLS, all in rls-isolation): spaces, posts, comments, reactions, reports, moderation actions, surveys, questions, invitations, responses, company values, badges, kudos, celebration settings, action plans. Settings: the moderation and celebration choices (6.x lists).
- **G3. Learning** (item 99; M07):
  - Courses, paths and the player → LRN-03 course builder, LRN-01 My learning and catalogue, LRN-02 course player (video, PDF, link, and a quiz through the assessment engine), LRN-13 My tests.
  - Sessions → LRN-04 sessions and trainers, LRN-05 trainer QR attendance, LRN-06 nomination and enrolment (approvals through the P03 engine; seats and waitlist), LRN-12 session feedback and the 60-day manager check.
  - Mandatory training → LRN-07 assignment rules (population, due in N days, yearly, reminders, then escalation), LRN-08 compliance dashboard (overdue lists, audit export). POSH awareness is a starter course, so the IC awareness log (2593) can count its completions too.
  - Skills → LRN-10 skills profile, LRN-09 team skills matrix, LRN-14 skills library admin, LRN-15 skill suggestions. These build on the existing Skills & competencies, not a second list.
  - Needs → LRN-11 training needs and budgets (department budget per year, warn by default).
  - Certificates → the existing certificate template and public verify page, opened up to any course completion.
  - Not in G: LRN-16 AI course drafts (AI credits; see 2607), SCORM, xAPI, provider connectors, live-class meeting creation, gamification, Open Badges / Credly, LTI, external-trainer login and training bonds (M07 waves 5-6; see 2606).
- Designed, not-live screens made live (2411): G1: CMP-09 Annual report and Awareness log tabs; PoshCaseScreen, ErrorCase, LoadingCase dropped (2590). G2: ENG-01 to ENG-09 and ENG-11 (11 screens). G3: LRN-01 to LRN-15 (15 screens). After G, 4 Engage and Learning screens remain (Rewards, Perks, AI course draft, and MobileLearningScreen with the phone work), plus CMP-02.
- Menu: two new areas, Engage and Learning, in lib/yx-nav.ts and yx-nav.test.ts; each settings page also goes in the 6.x settings lists.
- Order: G1 (2591 → 2592 → 2597 / 2590 → 2596 → 2593) → G2 (12 → 100 → 73 → 74 / 75 → 76) → G3 (courses and player → sessions → assignment rules and compliance dashboard → skills → needs and budgets). Items 14 (reports library) and 21 (company documents) were in the old G; see 2610.
- Builder rules as in F: kit first, design story first, every new table in rls-isolation, policy choices as company settings with defaults, P+N manual tests, schema check, heavy steps one at a time.
- 2600: G is built in three parts (G1 POSH and compliance follow-ups, G2 Engage, G3 Learning), each reported on its own; G1 starts as soon as these answers are in. Suggested answer: yes.
- 2601: who can post. As M09 Q1: team, department and location spaces are open to their members; on the company-wide space, announcers post directly and others after admin approval. Interest groups and the Teams / Slack / WhatsApp mirrors (M09 Q7) wait for later. Suggested answer: yes.
- 2602: announcements need the key `engage.announce` (System Admin and HR by default). "Must acknowledge" reminds after 2 and 5 days, and the composer shows who has not acknowledged. Suggested answer: yes.
- 2603: kudos with badges only in G (the M09 default). Points, rewards, perks and the voucher or payroll payout (ENG-10, ENG-12) wait until a rewards partner is chosen. Suggested answer: yes.
- 2604: surveys. Engagement, pulse and eNPS surveys are anonymous, and the mode is locked after launch. Onboarding and exit surveys may carry names. Results for groups under 5 are hidden (a company setting, 3 to 10). Starter templates: monthly 5-question pulse, quarterly eNPS, yearly engagement. Templates are off until HR launches one. Suggested answer: yes.
- 2605: celebrations. Birthdays (no year), work anniversaries and new joiners are on by default, each with a personal opt-out. Promotions are off until promotion letters are tied in. Directory privacy settings apply. Suggested answer: yes.
- 2606: Learning content in G: video, PDF, link and quiz courses, classroom and online sessions (a meeting link typed in), and certificates. SCORM (decided in M07 Q1) comes right after G3 once its open-source licence is checked. Everything else in M07 waves 5-6 comes later. Suggested answer: yes.
- 2607: LRN-16 AI course drafts use the company's AI (AI credits) and need a named reviewer. They come after G3, with the other AI work. Suggested answer: yes.
- 2608: course scores are Confidential: the learner, their manager chain and L&D (`learning.manage`) see them, and nobody else. Suggested answer: yes.
- 2609: mandatory training. Overdue goes to the manager after 7 days, then to HR after 14 (company settings). A certificate that expires creates a renewal enrolment 30 days before. Suggested answer: yes.
- 2610: items 14 (reports library with scheduled emails) and 21 (company documents in folders with expiry) were in the old batch G. Suggested answer: build them as G4 after Learning, before Enterprise.
- 2611: CMP-02 Statutory set-up stays not live. Registrations are live in Payroll set-up and the filing mode needs a partner connector. Suggested answer: keep it parked with the payroll partner work.
- 2612: 2594 (private notes in the data-access export) and 2595 (email chase for customers of an external desk) stay out of G, as the founder said. Suggested answer: yes.
- Founder answers (19 Nov 2026, "ok for all"): 2600-2612 approved exactly as suggested above.
- G1 built (19 Nov 2026): 2591, 2592, 2597 with 2590, 2596 and 2593 are live. What was left out or needs a choice, as questions:
- 2620: the CMP-09 design also has an HR view of the console (anonymised counts and the actions the committee gave HR). HR already gets interim-relief tasks from the case (HLP-08). Suggested answer: build the HR counts view with the compliance dashboard in G3 (counts only, hidden below 5 complaints).
- 2621: the annual report is counted and moved through its steps in the app, but there is no printable report yet. The presiding officer marks it sent to the employer and the District Officer. Suggested answer: add a PDF in the format the state asks for, with the P07 POSH parameters, after G3.
- 2622: the app does not record seniority, so the presiding officer counts as senior. The set-up asks for "a senior woman employee". Suggested answer: yes, leave it to the System Admin.
- 2623: when a member's term ends, the console and set-up warn, but complaints still reach that member. Suggested answer: keep the warning, remind the System Admin 30 days before a term ends, and stop routing new complaints to a member whose term has ended.
- 2624: the awareness log is typed in by committee members. Suggested answer: when Learning (G3) is live, POSH awareness course completions count in the annual report too, next to the sessions logged by hand.
- 2625: existing committee members can only get their woman and term-end fields by being removed and added again. Suggested answer: add "Edit member" on the Speak-up set-up lists (Internal Committee: woman, term end, role, committee), audited, with the same checks as adding.
- Founder answers (25 Nov 2026, "ok for all"): 2620-2625 approved exactly as suggested above. Also from builder 1's CI report: 2626 add a "Needs your action" home task when an employee nominates 360° reviewers; 2627 fix the wording to "1 anonymous response is held back" (singular/plural); 2628 the improvement-plan HR step stays with HR Admin (holder of perf.pip.manage), as now.
- Plan after answers 2620-2625 (25 Nov 2026): G2 (Engage) first. Then two small G1 follow-ups: 2623 (remind the System Admin 30 days before a committee term ends; new complaints never go to a member whose term has ended) and 2625 (Edit member on the Speak-up set-up lists). 2620 (the HR counts view of the IC console) and 2624 (POSH awareness course completions in the annual report) go with G3. 2621 (the annual report as a PDF in the state's format) comes after G3.
- 2629 (builder 1, CI fix 3): in the last days of a leave year HR could not plan a block-leave at all, because a block must end inside the current leave year. Founder answer (25 Nov 2026, "go ahead"): a block may fall in the next leave year when it starts within the next 60 days; the 60-day limit is a company setting.
- G2 built (25 Nov 2026): items 12, 100, 73, 74, 75 and 76 are live (Engage menu: Feed, Recognition, Announcements, Surveys or Team surveys, Moderation). 2626-2629 were builder 1's, so G2's questions start at 2630. What was left out or needs a choice:
- 2660: announcements go in the app and by email only. Push, WhatsApp and SMS, and the Teams / Slack mirror in the design, need those channels first. Suggested answer: add push and SMS when those channels are live; WhatsApp (company number) and the Teams / Slack mirror with the integrations work (M09 Q7).
- 2661: kudos are not yet shown in performance reviews (M09 Q6: as context, never scored, the person can hide one). Suggested answer: build it with the review work: the review shows the period's kudos by value, with a Hide from review switch for the person.
- 2662: interest groups (spaces people create, with approval) are not built; 2601 left them for later. Suggested answer: the next Engage pass.
- 2663: the composer's Event kind (date, place, RSVP) and photos in posts are not built. Suggested answer: the next Engage pass; photos are scanned and stored like other files.
- 2664: surveys run once and are launched by hand. Repeats (every month or quarter) and the automatic onboarding (after joining) and exit (when a resignation is accepted) sending are not built. Suggested answer: build them next, with the lifecycle events.
- 2665: survey results show no comment themes: anonymous text answers are never listed one by one, and the AI summary in the design needs the company's AI. Suggested answer: summarise anonymous comments with the company's AI (credits), only for groups above the smallest size, never naming anyone.
- 2666: the moderation queue counts an author's earlier actions and says "Tell HR"; the design's Route to HR button is not built. Suggested answer: a button that sends HR a notice naming the author and the count (never the post text).
- 2667: the recognition wall has no leaderboard, because the company thanks with badges only (2603). Suggested answer: keep it off until points are chosen.
- 2668: survey results cannot be exported yet. Suggested answer: a CSV of the shown (above the smallest group) results only.
- 2669: a manager's team in survey results is their direct reports today. Suggested answer: yes; reports further down roll up only into the company and department results.
- 2630-2632 (the 11 /v2 pages with no replacement, builder 1, 25 Nov):
  - 2630: /v2/approvals, /v2/offer-template and the approval-email list stay until the Enterprise approval rules editor (E2) replaces them.
    - Update (26 Nov 2026 merge): /v2/approvals and /v2/offer-template are retired (redirected) by the retire-v2-console and offer-issue branches. Only the approval-email list (Settings 5.4) and the hiring approval chains wait for E2.
  - 2631: /v2 brand, campaigns, settings/easy-apply and settings/pipelines get YukthiX versions in a small hiring-settings batch right after batch G, then the old pages are deleted. (Updated 7 Dec 2026, answer check: brand: no page, /v2/brand deleted (2698); campaigns: redirect only (2699).)
  - 2632: /v2 all-users, organizations, plans, platform-admins and system-logs move into the staff console with the platform screens, then the old pages are deleted.
- Founder answers (25 Nov 2026, "ok for all"): 2630-2632 and 2660-2669 approved exactly as suggested; 2640-2658 (Enterprise plan, on feat/yukthix-retire-v2-settings) approved exactly as suggested.
- G3 built (25 Nov 2026): Learning goes forward on PR #210's build (courses, catalogue, player, course builder, assignment rules, compliance, requests through Approvals, external training, trainers, sessions with QR check-in, the team view and the person's Learning tab); this branch's own G3a/G3b were reverted. Added on top: rating a session and the manager's training check (LRN-12), overdue timing by 2609 (company settings), results visible only per 2608, a classroom course completes only by attending, skills profile and suggestions (LRN-10, LRN-15), team skills (LRN-09), training needs and budgets (LRN-11), the committees' counts for HR (2620) and POSH awareness course completions in the annual report (2624).
- 2670: PR #210 already has training bonds (on external training above a cost) and external trainers (a trainer list entry, no login); 2606 had put these later. Both work and are tested. Suggested answer: keep them; the external-trainer login portal stays later.
- 2671: LRN-14 (skills library admin) would be a second editor of the skills library that Settings › Performance already keeps live (the same company skills). Suggested answer: one library, edited in Settings › Performance; Learning links there; the LRN-14 extras (usage counts per skill) join that page later.
- 2672: a course's skills are names without a level, so a completed course suggests level 2 (working) for each. Suggested answer: add "level gained" per skill in the course builder, as the LRN-03 design shows.
- 2673: employees cannot add a skill themselves yet (the LRN-10 "Add a skill"); skills come from completed courses and the manager. Suggested answer: a self-added skill becomes a suggestion the manager confirms.
- 2674: the committees' counts for HR (2620) show on Learning › Compliance to people with training reports (learning.report.view) for the whole company. Suggested answer: yes; a separate key only if POSH oversight should sit with someone other than training reports.
- 2675: training needs are added by L&D only. The design also raises them automatically (skill gaps, review gaps) and from managers and employees. Suggested answer: managers raise needs for their team from Team skills next; automatic skill-gap needs in a nightly check after that.
- 2676: a department budget counts "spent" as the cost of courses completed in the financial year plus approved external training, and "committed" as the cost of open enrolments assigned in the year. The Finance view and export are not built. Suggested answer: yes; the export comes with G4 reports.
- 2677: LRN-13 (My tests) and LRN-16 (AI course drafts) are not in G3. Suggested answer: My tests with the assessments question bank later; AI drafts with the other AI work (2607).
- 2678: the skills profile shows gaps against the current job title; the design's "next role on path" needs career paths. Suggested answer: add next-role gaps when career paths are built.
- G1 follow-ups built (25 Nov 2026): 2625 Edit member on the Speak-up set-up lists; 2623 an ended committee term takes no new complaint, and the System Admins are reminded once 30 days before a term ends.
- G4 plan (25 Nov 2026; items 14, 21 and 92):
  - Reports library (ANL-06, live): one page listing every live area report the person may open (Payroll, Expenses, Attendance and registers, Performance, Learning compliance, Helpdesk SLAs, Visitors, Hiring costs), grouped by the question it answers, with search and personal favourites; Open goes to the area's own report page. Built now (no answer needed).
  - Scheduled report emails (ANL-08): waits on 2690 and 2691.
  - Export log (ANL-08 second tab): waits on 2692.
  - Team reports for managers (item 92): waits on 2693.
  - Company documents (item 21, People): folders, documents (title, file, optional expiry), counts per folder, download, remove, expiry warning. A design story first (no YukthiX design exists), then live. Built now with the suggested answers 2695-2697 as defaults that can change.
- 2690: scheduled report emails must build each recipient's own copy with their own rights (as the Helpdesk schedules already do). Suggested answer: the first pass schedules the reports that already export CSV (Payroll reports, Expense reports, Attendance reports, Performance reports, Learning compliance); daily, weekdays, weekly or monthly at 07:00 India time; recipients are people who hold that report's key; anyone who has lost it gets nothing.
- 2691: Confidential reports (pay) in an email. Suggested answer: no attachment; the email says the report is ready and links to YukthiX, where the person signs in to download it. Internal reports attach the CSV.
- 2692: the Export log needs one list of every export, but each area audits exports under its own action name (about 25). Suggested answer: an Export log that reads those audit actions, for holders of a new key (System Admin and auditors).
- 2693: team reports for managers (item 92). Suggested answer: the library shows managers the team views that exist (Attendance reports for their team, Learning › My team, Team skills, Team claims); new team reports come later with the metric layer.
- 2694: "New report" (the ANL-05 report builder) is not in G4. Suggested answer: later, with the metric layer (P09).
- 2695: who sees company documents. Suggested answer: a new key company.documents.manage (System Admin and HR Admin) creates folders and uploads; every employee sees folders marked "Everyone"; a folder marked "Document managers only" is seen only by key holders.
- 2696: expiring documents. Suggested answer: the uploader and the document managers are told once, 30 days before expiry (a company setting); an expired document stays listed, marked Expired, until someone removes or replaces it.
- 2697: policies stay in Policies (with acknowledgement); company documents are reference files people read and download, with no acknowledgement. Suggested answer: yes.
- G4 built (25 Nov 2026): Analytics › Report library (ANL-06 live, favourites) and People › Company documents (PPL-51, drawn then live, with expiry reminders) per 2695-2697 as suggested; the budgets export (2676). Scheduled emails, the export log and team reports wait on 2690-2693.
- Hiring settings plan (2631, 25 Nov 2026): the four older /v2 pages get YukthiX homes, then they are deleted (with redirects):
  - /v2/settings/pipelines → Settings › Hiring (6.1): pipelines become editable there (add a pipeline; stages: name, kind, order, remove; the statuses inside a stage; the stage rules that must be met before a candidate enters it: feedback, a passed test, a checklist), in a sheet drawn in the kit first, next to the stage targets.
  - /v2/settings/easy-apply → Hiring › Job boards: an Easy Apply part for LinkedIn and Indeed (the address to give the board, set or change the shared secret, turn off).
  - /v2/campaigns → Hiring › Talent pools (HIR-20 campaigns, where the older drips were already moved, answers 2433, 2512, 2513): a redirect only; see 2699.
  - /v2/brand: see 2698.
- 2698: /v2/brand is the older product's (Workfox) brand guidelines page, not a company setting. YukthiX's brand is its design system (the Storybook foundations and brand/DESIGN-SYSTEM.md). Suggested answer: no YukthiX page; delete /v2/brand and point the web app's notes at the YukthiX design system.
- 2699: the older campaigns could enrol a candidate automatically when they reached a pipeline stage; HIR-20 campaigns send only to a talent pool whose members gave talent-pool consent. Suggested answer: keep HIR-20 as it is (consent first); stage-triggered enrolment later, asking for talent-pool consent at that stage.
- Founder answers (25 Nov 2026, "ok for all"): 2670-2678 approved exactly as suggested above.
- Founder answers (25 Nov 2026, "ok for all"): 2690-2697 approved exactly as suggested above.
- Founder answers (25 Nov 2026, "ok for all"): 2698-2699 (hiring settings) approved exactly as suggested above.
- Engage follow-ups built (25 Nov 2026): 2664 (monthly or quarterly repeats; automatic onboarding and exit sending), 2666 (Route to HR: the author and the count, never the words) and 2668 (results CSV of the shown results only). Learning follow-ups built (26 Nov 2026): 2672 (level gained per course skill, kept with its skill when names are edited), 2673 (a skill a person adds waits for their manager) and 2675 (managers raise training needs from Team skills).
- IT assets plan (26 Nov 2026; GLPI 1, 2, 3, 5, 6 and 7 from the 17 Nov decision, after Enterprise per 2410):
  - What exists: one asset register, People › Assets (PPL-25, `lifecycle/assets`, tables `assets` and `asset_assignments`): add, issue, take back, the person's click to acknowledge, return at exit clearance with a recovery on F&F. Since the 28 Oct founder queue, issuing is IT's job: the IT / Admin coordinator template holds `asset.view` and `asset.manage` (by legal entity or location) and no employee grant; the CI fix of 18 Nov (`70e48d8d5`) gave IT its own person list (`GET lifecycle/assets/people`). The Helpdesk already links a ticket to one of these devices (`asset-pick.ts`, answers 1661, 1662, 1685, 1802). `Asset` has a free-text category, tag, serial, place, purchase date, cost and status (in stock, assigned, in repair, retired, lost). Facilities equipment (`sd_equipment`) is a separate list for the facilities desk and stays separate.
  - Oracle: none of the O-items is about assets. Only costing (O19–O22, the Enterprise batch) touches this batch, through GLPI 7 (costs into budgets).
  - GLPI 1, asset register (L): make the one register deeper; no second CMDB in the Helpdesk. An asset page with tabs (Details, History, Tickets, Licences, Bookings), maker and model, the person in charge, and categories from a company list. Waits on 2710, 2711, 2712 and 2722, except the asset page with Details and History (below).
  - GLPI 2, warranty and finance (M): supplier, invoice number, warranty months with the end date, warranty alerts, depreciation and net book value. The plain fields need no answer; the alerts, the supplier link and depreciation wait on 2713, 2714 and 2716.
  - GLPI 3, booking (M): bookable pool assets (spare laptops, projectors), bookings with repeats, a "free between" search, reminders and a loan report. Waits on 2715.
  - GLPI 5, suppliers and contracts (M): an IT and Admin supplier list; contracts with tacit or express renewal, notice alerts, support hours and covered assets. Waits on 2716 and 2717.
  - GLPI 6, software licences (M): seats per licence, an over-quota switch, expiry alerts, seats given to a person or a device and freed at exit. Waits on 2718.
  - GLPI 7, costs into budgets (M): waits on 2719 (needs Enterprise costing first).
  - Designed, not-live screens in this area (2411): Settings 2.8 Assets (`P2_8` and `P2_8_ReadOnly`: categories, the acknowledgement method, recovery to F&F and its basis) goes live in this batch (waits on 2712). `AssetAcknowledgePhone` (the PPL-25 phone view) stays with the mobile app. `VendorPortalScreen` is the staffing-vendor portal (hiring), not IT, and stays with the portals. No other screen this batch needs (asset page, bookings, licences, suppliers and contracts) has a design yet, so each gets a kit design story first.
  - Built now (no answer needed): the asset page (design story first), opened from the register: Details (with maker, model, invoice number, warranty months and the end date as plain fields) and History (who added, changed, issued and took back, from the audit log), for the same people who see the asset (`asset.view` over its place).
  - Order after answers: 2.8 categories (2712) → the asset page's Tickets tab (2722) → warranty alerts and depreciation (2713, 2714) → suppliers and contracts (2716, 2717) → licences (2718) → booking (2715) → tag numbering (2720) → costs into budgets after Enterprise (2719).
  - Builder rules as before: kit first, design story first, every new table in rls-isolation, every route in endpoint-permissions, menu entries in yx-nav, policy choices as company settings with defaults, P+N manual tests, schema check, heavy steps one at a time.
- 2710: one register. Suggested answer: the IT register is the People asset register made deeper (one `assets` table, one page). IT desk agents with `asset.view` also reach it from the Helpdesk menu as "IT assets". No second list in the Helpdesk.
- 2711: who does what. Suggested answer: `asset.view` and `asset.manage` stay as they are (IT / Admin coordinator, by entity or location); licences, bookings, suppliers and contracts use `asset.manage` too. Money (cost, net book value, contract value) is shown only to `asset.manage` holders and to a new key `asset.finance.view` (Finance), never to employees or managers.
- 2712: categories. Suggested answer: Settings 2.8 goes live: a company category list (name, tracked by, default recovery, useful life in years), starting from the drawn starter list; existing free-text categories become list entries in the migration. Acknowledgement offers "Click to accept" (default) and "None" now; "E-sign" waits for the e-sign partner. Recovery to F&F stays on by default, with the basis "Category default", "Written-down value" or "Decided by HR each time".
- 2713: depreciation. Suggested answer: straight-line over the category's useful life (Companies Act Schedule II style), with a declining-balance option per category. The net book value shows on the asset page and is the "Written-down value" for recovery. It is a management figure, not the tax books (income-tax block WDV stays with the accountant).
- 2714: warranty and contract alerts. Suggested answer: the asset managers of the asset's place are told once, 30 days before a warranty ends, and contract owners at the notice date (both company settings); an ended warranty shows in red on the register.
- 2715: booking. Suggested answer: IT marks assets "bookable"; any employee books one for up to 14 days (company setting), with daily or weekly repeats up to 3 months; no approval by default (a setting can require IT's approval). IT hands it over and takes it back, which records an issue and a return, so the register stays true. The person is reminded the day before it is due back, and IT when it is overdue.
- 2716: suppliers. Suggested answer: a new IT and Admin supplier list (name, contacts, optional GSTIN), separate from hiring's staffing vendors and from contract-labour contractors, which keep their own compliance checks. An asset and a contract may name a supplier.
- 2717: contracts. Suggested answer: type, number, supplier, start and length (the end date follows), tacit or express renewal, notice period, support hours, value, and the assets it covers (with an optional cap). Assigning a Helpdesk ticket to a supplier comes later with the Helpdesk vendor work (M14).
- 2718: licences. Suggested answer: a licence names the software, version, seats, expiry and an "allow over quota" switch. Seats go to a person or a device and are counted (no install scan, as there is no inventory agent). A leaver's seats join the exit clearance list for IT, and clearing the item frees them.
- 2719: costs into budgets (GLPI 7). Suggested answer: build after the Enterprise costing work (O19–O22) merges: ticket time × the team's hourly rate plus fixed or material cost lines on tickets and changes, charged to a yearly IT budget per department (like the training budgets), with spent and left.
- 2720: tag numbering (GLPI gap 27, not in the 17 Nov list, small). Suggested answer: an optional pattern per category (prefix, year and a padded counter, for example LAP-2026-0042); a typed tag still works; tags stay unique.
- 2721: left out of this batch: the inventory agent and import rules (GLPI gap 26; better as an Intune or Jamf connector with the integrations work), consumables stock (gap 24) and the impact graph (gap 25, out of scope in the ITSM plan). Suggested answer: yes, later.
- 2722: the asset's tickets. Suggested answer: the asset page lists the tickets about the device only to people who may see each ticket (agents of its desk); everyone else who sees the asset sees only a count.
- IT assets, part with no answer built (26 Nov 2026): the asset page (People › Assets › an asset's tag): Details with maker, model, invoice number and warranty months with the end date, Edit details for asset managers of its place, and History (added, changed, issued, confirmed, taken back). Everything else waits on 2710-2722.
- Payroll statutory review (26 Nov 2026): `docs/yukthix/reviews/payroll-statutory-review-2026-11-26.md` on branch `review/yukthix-statutory` (7 wrong-money, 2 wrong-filing, 8 missing; failing tests R1–R8). Fix decisions are with the founder.
- Tiers 2 and 3 plan (26 Nov 2026; the next stage after Enterprise and IT assets, per 2410). The lists are "### 2. Depth" (items 35–87) and "### 3. Later" (items 88–106) under "Build order across all areas" above.
  - Already built in earlier batches (not planned again): 35 B6, 36 A9, 37 D12, 38 D10 (batch A); 69 skills profile and matrix (G3 LRN-09, LRN-10); 73 praise wall, 74 surveys, 75 polls, 76 new joiners (G2); 99 learning (G3); 100 feed (G2); 92 team reports (G4, as 2693: the library shows managers the team views that exist); 46 export log (G4, 2692; the import log is still open).
  - Each remaining item is checked against the code before it is built; one found partly live is finished, not rebuilt (see 2753). Comp-off (40 D9) and Home nudges (51 B3) look partly live.
  - Tier 2, grouped into batches by area like tier 1 (sizes as in the list):
    - **T2-A. Attendance, leave and team:** 39 policy gallery, levels, clubbing and request limits (M); 40 comp-off auto credit and expiry (S); 48 leave overview cards (M); 53 peers view (S, the peers part of the team calendar, 2509); 54 manager approves internal moves (S).
    - **T2-B. Pay and expenses:** 63 salary timeline (S); 64 pay summary (S); 65 download the year (S); 66 "Save and add another" on a claim (S); 67 advance rules (S). The statutory review's fixes go here too, once the founder decides.
    - **T2-C. Performance:** 68 "What is expected of me" (M); 70 agenda templates (M; calendar sync with 90, see 2748); 71 goal templates and import (M); 72 bell-curve guide (S). The 5 performance live copies are re-wired to their designed screens in this batch (2411): `CompCyclesScreen`, `PerformanceReportsScreen`, `PerformanceSetupScreen`, `PipsScreen`, `ReviewerBlocksScreen`.
    - **T2-D. Timesheet and projects:** 55 my projects with my hours (S); 56 tasks with assignees and a board (M); 57 actions pending and who is on leave (M); 58 per-project settings (M); 59 second approval level (M); 60 hours reports (M); 61 view switch (S); 62 activity card (S).
    - **T2-E. Approvals and notifications:** 49 filter chips (S); 50 "Decided by me" (S); 51 Home nudges (S); 52 WhatsApp and push choice (M, waits on 2742).
    - **T2-F. Home, people and helpdesk:** 79 choose Home widgets (S); 80 "last used" slot (S); 81 quick create (M); 82 moved-page stubs (S); 86 "Go to top" (S); 87 "About me" (S); 43 onboarding rules by grade and type (S); 77 satisfaction filter (S); 78 bonafide letter template (S). The 2 hiring live copies (`ApprovalRoutesScreen` with the Enterprise approval editor, 2650; `JobBoardsScreen`) are re-wired when their pages are next touched.
    - **T2-G. Admin and platform basics:** 41 modules list, on / off and order (M, 2746); 42 rule-based groups (M, 2745); 44 pick a person per module (M, 2745); 45 scheduled backups (M, 2744); 46 the import log next to the export log (S); 47 headcount and attrition (M, 2747); 83 settings and work-page cross-links (S); 84 renaming terms and Hindi screens (L, 2743, with GLPI 9 notification templates per language).
      - 41 **Built:** Settings › Modules: each module on / off (People, Payroll and Compliance always on) and the rail order; a module that is off leaves the menu, its pages say so and its API answers 403 (one global interceptor); data kept; audited (MT-T2G-MODULES).
      - 42 **Built:** groups worked out from rules (legal entity, location, department with sub-departments, grade, employment type) in Roles & access › Groups, on save and nightly; usable in announcements, surveys, learning rules and approvals; never in hiring's own groups. Tags wait for 2903 (MT-T2G-RULE-GROUPS).
      - 44 **Built:** a named owner per module (Settings › Modules), shown on Home (Who to ask), on the set-up hub cards, and "answered by the module's owner" helpdesk categories (MT-T2G-MODULE-OWNERS).
      - 47 **Built:** People › Headcount and attrition (ANL-04 live, report library): month-end headcount, attrition voluntary / involuntary, split by entity, department, location, grade, groups under 5 hidden, CSV; people.analytics.view (MT-T2G-ATTRITION).
      - 2903 **Built:** person tags (Settings › Structure › Tags; HR edits them on the Job tab; employees cannot) and a Tags rule in rule groups (MT-T2G-2903-TAGS). 2905 **Built:** Settings › People & Access › Groups for people.group.manage (MT-T2G-2905-HR-GROUPS).
      - 84 **Built (part):** 84a the company's own words for 7 terms, singular and plural, on the kit's labels, the menu and every email (MT-T2G-84A-RENAMED-TERMS); 84b Hindi with next-intl: set-up, company switch, the self-service menu, Me › Language and the self-service notification emails (MT-T2G-84B-HINDI); then the page words of Home, Approvals, My leave, My attendance, My payslips, the Help centre and the bell (MT-T2G-84B-HI-*); then (2911) Apply leave, the leave request drawer, the balance cards, the attendance request drawer, Raise a ticket, the payslip query and pay difference, the bell day labels and the phone versions of those pages (MT-T2G-2911-HI-*). Then 2913 the remaining drawers (MT-T2G-2913-HI-DRAWERS), 2914 My requests status words (MT-T2G-2914-HI-REQUEST-STATUS) and 2915 the phone tabs and top bar (MT-T2G-2915-HI-PHONE-SHELL). 2925 help text fixed (MT-T2G-2925-DRIVE-HELP).
      - 2621 **Built:** the IC annual report as a PDF (Rule 14 items, members, status) for the committee's members (MT-T2G-IC-REPORT-PDF).
    - **T2-H. Phone:** 85 Home D8 phone screens live (L): waits on 2741.
      - 85 part 1 **Built:** below 768 px the live pages render their designed phone screens with the same data and calls: bottom tabs Home · Time · Requests · Pay · Me with their landings, Me › More, Settings and security, phone search; My leave, My attendance and its day card, Team today; New request picker, My requests, Approvals, Delegation, timesheet approvals (95). No new API (MT-T2H-PHONE-FRAME, MT-T2H-PHONE-TIME, MT-T2H-PHONE-REQUESTS). Left: see the T2-H part 1 report (2926-2929).
      - 85 part 2 **Built:** Privacy and who accessed my data, Documents with camera upload, Change requests, Help centre (Hindi words), policy and announcement acknowledgement, Resign, Exit interview, Certificate, clearance sign-offs, Expenses with camera receipts (97, nothing read from the photo), Who's away and My shifts. No new API (MT-T2H-PHONE-ME, MT-T2H-PHONE-TIME-2). Left: see the T2-H part 2 report (2930-2931).
  - Tier 3 (after tier 2): 88 me vs team stats (S); 89 leave charts (S); 90 calendar sync (M, 2748); 91 leaderboards (M, off until points, 2667 / 2752); 93 WhatsApp approvals (M, 2742); 94 attach a file to a timesheet (S); 95 phone approvals (M, with T2-H); 96 add several people at once (S); 97 phone receipt capture (M, with T2-H); 98 receipt reading (S, the company's AI credits, 2749); 101 Aadhaar e-sign and 102 background-check vendor (M each, partners, 2749); 103 custom forms, 104 workflows, 105 report builder (L each, platform tools at the end, 2750; 105 is 2694); 106 field-level control (M, 2750).
  - Left over from earlier batches, placed here: 2621 the IC annual report as a PDF (T2-G); 2661 kudos in reviews (T2-C); 2662 interest groups and 2663 events and photos (Engage pass after T2-F); 2665 AI comment themes (with the AI work); 2694 report builder (105); 2699 stage-triggered campaigns (hiring, after T2-F); 2710–2722 IT assets answers (before tier 2, as now).
  - Order suggested (2740): T2-A → T2-B → T2-C → T2-D → T2-E → T2-F → T2-G → T2-H, then tier 3.
  - Builder rules as before: kit first, design story first, every new table in rls-isolation, every route in endpoint-permissions, menu entries in yx-nav, policy choices as company settings with defaults, P+N manual tests, schema check, heavy steps one at a time.
  - **Designed, not-live screens per area (2411; `packages/yx-ui/src/design-live-guard.known.json`, 193 screens plus 7 live copies):**
    - Kit (1): `LinksFrame` → check in T2-F whether a live page should use it; else drop it from the kit.
    - Growth (6): `RewardsScreen`, `PerksScreen` (wait for a rewards partner, 2603); `AiCourseDraftScreen` (AI work, 2607); `MyTestsScreen` (with the assessments question bank, 2677); `SkillsLibraryScreen` (one library in Settings › Performance, 2671: drop or point there); `EnrolmentSheet` → T2-C if Learning is touched, else with the next Learning pass.
    - Hiring (5): `InternalJobsPhone`, `ReferralsPhone`, `ScorecardPhone`, `TimesheetApprovalsPhone` → T2-H (phone); `AiInterviewReviewScreen` → the AI work.
    - Ops (1): `StatutorySetupScreen` (CMP-02) stays parked with the payroll partner (2611). (Updated 7 Dec 2026, answer check: retired by 3023.)
    - Pay (2): `GroupHealthScreen` (PAY-43) and `RunReadinessScreen` stay out with the platform tools and partners (2658).
    - People (11, all phone): `AssetAcknowledgePhone`, `BfsiPhone`, `CertificateRequestPhone`, `ClearancePhone`, `DisabilityPhone`, `ExitInterviewPhone`, `MyDocumentsPhone`, `PreclearancePhone`, `ProfileChangePhone`, `ResignationPhone`, `WhoAccessedPhone` → T2-H.
    - Time (15, phone or kiosk): `AttendanceCalendarPhone`, `DayCardPhone`, `ExceptionsPhone`, `FieldVisitPhone`, `HybridPhone`, `LeaveHomePhone`, `MobileCheckInSheet`, `MyShiftsPhone`, `OpenShiftsPhone`, `PrefillPhone`, `StandbyPhone`, `TeamLeaveCalendarPhone`, `TeamTodayPhone` → T2-H; `HomeClockScreen` (its clock card is already on the live Home, `attendance.tsx:2460`) → T2-A makes the live Home use the screen or drops the wrapper; `D` is a date helper in `time/live/kit.tsx:28` that the guard mistakes for a screen → renamed in T2-A (no screen).
    - Settings (33): the 30 `Mobile…` screens → T2-H; `AccessDeniedState`, `AvailabilityState`, `NotFoundState` → T2-G (the app's 403, maintenance and 404 pages). Also the settings pages drawn but not built (settings design map "Not built": 1.7, 1.8, 2.4, 2.8, 2.11, 4.11, 5.1, 5.6, 5.9, 6.4, 6.5, 7.4, 7.8, 7.9, 8.4, 8.5 and the rest of that row): each goes live with its feature (2.8 with IT assets, 2712).
    - Platform A (24) and Platform B (41): builder tools, billing, trials, copilot, data region and developers → the end (2750). `IntegrationsScreen`, `PoliciesPageScreen` and `CommandPaletteScreen` are checked in T2-G in case a live page should already use them.
    - Portals (39): partner, vendor, trainer, campus, IC member and status-page portals → the end (2411); `CollegeCoordinatorScreen` and `CampusRegistrationScreen` with the next assessment work.
    - Proctoring (15): analytics, planners and the invigilator and candidate apps → with the next assessment work (2411).
- 2740: tier-2 order. Suggested answer: T2-A attendance, leave and team → T2-B pay and expenses (with the statutory fixes) → T2-C performance (with the 5 live copies) → T2-D timesheet → T2-E approvals and notifications → T2-F home, people and helpdesk → T2-G admin and platform basics → T2-H phone; then tier 3. Each batch has its own plan and report, as before.
- 2741: the phone screens (85, about 65 designed phone screens). Suggested answer: first make the designed phone layouts live in the web app at phone width (installable as a web app, with push), for screens whose web page is live; a native app (offline punches, device binding, store listing) is a separate decision after that.
- 2742: WhatsApp and push (52, 93). Suggested answer: push through the installable web app (2741) in T2-E; WhatsApp needs a WhatsApp Business provider account and approved message templates per company, so it waits until the founder picks the provider (Meta's WhatsApp Cloud API directly, or a reseller).
- 2743: Hindi (84, GLPI 9). Suggested answer: Hindi for the employee self-service screens first (Home, Me, leave and attendance, payslips, helpdesk, approvals) and their notifications and emails; admin and payroll set-up screens stay English; renamed terms (company words for "department", "grade" and so on) for every screen. Other languages later, on the same files.
- 2744: scheduled backups (45). Suggested answer: the platform's own database backups stay ours; the company gets a scheduled export of its data (every table it owns, as CSV in an encrypted zip), weekly by default, sent to its own storage (Amazon S3, Azure Blob or Google Drive, connected by the System Admin), each export logged in the export log.
- 2745: rule-based groups and a person per module (42, 44). Suggested answer: one groups feature (rules on entity, location, department, grade, employment type and tags, members worked out daily), usable wherever an audience or approver is picked (announcements, surveys, learning rules, approvals); "a person per module" is a named owner per module (shown on Home and in helpdesk routing), not a new permission.
- 2746: modules on / off (41). Suggested answer: a module switched off hides its menus and pages and its API answers 403, but its data stays; switching it on again brings everything back. Payroll and People cannot be switched off.
- 2747: headcount and attrition (47). Suggested answer: headcount on the last day of each month, attrition = exits in the period ÷ average headcount, split voluntary / involuntary and by entity, department, location and grade; groups under 5 people show no split (like survey results); for People and analytics key holders.
- 2748: calendar sync (70, 90). Suggested answer: a private calendar feed link (read-only ICS: leave, holidays, one-on-ones, sessions) first; two-way Google and Microsoft sync later with the integrations work.
- 2749: partner items in tier 3 (98 receipt reading, 101 Aadhaar e-sign, 102 background checks). Suggested answer: they stay parked until the founder picks each partner; receipt reading uses the company's AI credits when the AI work is built.
- 2750: platform builder tools (103 custom forms, 104 workflows, 105 report builder, 106 field-level control and the platform A / B screens). Suggested answer: at the very end, after tier 2 and the rest of tier 3, as 2411 and 2658 say.
- 2751: designed, not-live leftovers. Suggested answer: as listed above; `SkillsLibraryScreen` is dropped (2671), the `D` helper renamed so the guard stops counting it, and `AccessDeniedState`, `AvailabilityState` and `NotFoundState` go live in T2-G.
- 2752: leaderboards (91). Suggested answer: stay off until points are chosen (2667).
- 2753: items that turn out partly live. Suggested answer: the builder checks each item against the code at the start of its batch, lists the ones already live (with a manual test), and builds only what is missing.
- 2730 (payroll statutory review 26 Nov, docs/yukthix/reviews/payroll-statutory-review-2026-11-26.md): fix now where the law is clear: R1 (PF admin charges on the capped wage), R3 (ESI no employee share at or below Rs 176 a day), R7 (surcharge marginal relief), F1 (Rs 500 PF admin minimum), M2 (Rs 100 minimum bonus), M3 (LWF state applicability), M5 (Tamil Nadu half-yearly PT on actual half-year income), M6 (Madhya Pradesh yearly PT after a mid-year change), M7 (Rs 7.5 lakh employer PF+NPS+superannuation cap). Send to the CA before any fix: R2 (mid-month joiner PF ceiling), R4 (Maharashtra PT for other genders), R5/R6 (international worker and higher pension), F2 (employer NPS 14% cap), the September 2026 PF ceiling split, what the minimum-wage check compares, M8 (tax rounding to Rs 10), M1 (EPS membership worked out).
- Founder answers (26 Nov 2026, "ok for all"): 2710-2722, 2730 and 2740-2753 approved exactly as suggested above.
- T2-A (attendance, leave and team: 39, 40, 48, 53, 54), checked against the code first (2753), 26 Nov 2026:
  - D8 request limits (part of 39): partly live before. Least and most days per request, most days in a month and notice (block or warn) were live. **Built now** (no decision needed; each is off until HR sets it on a leave type): most requests starting in a month, whole days that must pass between two requests of the type, and the weekdays it can be taken on (TIM-27 Rules tab; refused on apply with a plain reason). Not built: "most days in a row across back-to-back requests" (2756).
  - D9 comp-off (40): mostly live before. Expiry (leave.comp_off.expiry_days, default 60, lapse job), credit from approved overtime and from a holiday on a weekly off are live. Not built: crediting weekends and holidays worked without a claim, and "take now, work later" (2757).
  - D2 policy gallery, D3 experience levels, D6 clubbing (39): missing; each needs a decision (2754, 2755, 2758).
  - C6 leave overview cards (48): partly live (pending requests, who else is off, away this week on Team leave). The unplanned-leave and no-leave-taken cards need definitions (2759).
  - C2 peers view (53): missing; needs who counts as a peer and what they see (2760).
  - C11 manager approves internal moves (54): missing; it reverses an earlier founder decision (2761).
- 2754: D2 ready-made leave policies. Suggested answer: a gallery of starter leave types HR can add in one click (casual 12, sick 12, earned 15 with carry-forward 30, maternity 26 weeks and paternity 5 days, comp-off, leave without pay), each marked "starter" and editable; offered on first set-up and from Time › Set-up; state rules (for example Factories Act earned leave of 1 day per 20 days worked) as separate starters with their source.
- 2755: D3 experience levels. Suggested answer: a band changes only the yearly days (and, with answer 2337, the ceiling); service counts from the joining date; a new band applies from the next credit after the anniversary; bands are part of the dated policy version.
- 2756: most days in a row across back-to-back requests (D8). Suggested answer: count requests of the same type that touch each other, with weekly offs and holidays in between counting as joined; refuse above the limit, like the other limits.
- 2757: comp-off without a claim (D9). Suggested answer: keep the claim and the manager's approval for weekends and holidays worked (a punch alone is not proof of work asked for); add a company setting "credit automatically when the day is approved as worked by the roster", off by default. "Take now, work later" stays as a negative balance on the comp-off type.
- 2758: D6 clubbing ("cannot be taken next to"). Suggested answer: a leave type lists the types it cannot touch; weekly offs and holidays in between still count as touching; refused on apply with the other type named.
- 2759: C6 overview cards. Suggested answer: "unplanned" = leave applied on or after its first day (any type); "no leave taken" = no approved leave in the last 90 days (a company setting); managers see counts and names, never the leave type of sick or medical leave.
- 2760: C2 peers. Suggested answer: peers are people with the same manager today; the peers view shows only "away" on a day (no leave type, no times), read-only, for each person's own peers.
- 2761: C11 internal moves. Founder decision 6 (hiring) said the manager is told, not asked. Suggested answer: keep "told" by default and add a company setting "the manager approves releasing a person" (off by default); when on, the manager decides before the offer, through the approvals engine, and no answer in 5 working days goes to HR.
- Founder answers (26 Nov 2026, "ok for all") to the T2-A questions written on feat/yukthix-offer-issue, approved exactly as suggested:
  - 2754: a gallery of starter leave types (casual 12, sick 12, earned 15 with carry-forward 30, maternity 26 weeks, paternity 5 days, comp-off, leave without pay), marked "starter" and editable, offered at first set-up and from Time › Set-up.
  - 2755: a service band changes only the yearly days (and the ceiling, 2337); service counts from the joining date; a new band applies from the next credit after the anniversary; bands are part of the dated policy version.
  - 2756: most days in a row counts back-to-back requests of the same type, with weekly offs and holidays between them counting as joined; refused above the limit.
  - 2757: comp-off keeps the claim and the manager's approval; a company setting "credit automatically when the day is approved as worked by the roster", off by default; "take now, work later" stays as a negative balance.
  - 2758: a leave type lists the types it cannot touch; weekly offs and holidays between still count as touching; refused on apply with the other type named.
  - 2759: overview cards: "unplanned" = applied on or after its first day; "no leave taken" = no approved leave in 90 days (a company setting); managers see counts and names, never the type of sick or medical leave.
  - 2760: peers are people with the same manager today; the peers view shows only "away", read-only.
  - 2761: internal moves: the manager is told by default; a company setting "the manager approves releasing a person" (off by default) sends it through the approvals engine, and no answer in 5 working days goes to HR.
  - 2762 (payroll review M3): a "manager or supervisor" field on the job record, set by HR, used for the Tamil Nadu and Delhi LWF exclusions.
- 2780 (IT assets): the Finance role template holds asset.view as well as asset.finance.view, so Finance sees the whole register including who holds each asset. Founder answer (27 Nov 2026, "all ok"): keep it; Finance needs the holder to chase recoveries and write-offs; a company that wants it narrower makes its own role.
- 2781 (Learning, 27 Nov 2026): founder answer "ok": SCORM goes next for builder 2, right after IT assets and before the rest of T2-A. Scope: SCORM 1.2 and 2004 (xAPI later); a proven open-source player (licence checked first, e.g. scorm-again, MIT); upload a zip that is unpacked and virus-checked; the player in the course page, saving progress, score, completion and resume; LRN-06 enrolment sheet goes live with it. Security: packages run in a sandboxed frame on a separate origin, with zip size, count and path-escape limits, and may only report progress and score.
- Founder answers (27 Nov 2026, "ok for all"): 2770-2775 (E5 payroll controls) approved exactly as suggested above.
- E2/E3 plan review (docs/yukthix/reviews/e2-e3-plan-review-2026-11-27.md), founder answers (27 Nov 2026, "ok for all"):
  - 2785: payroll run, period reopen, correction, payment mode and reports access approvals stay built-in and read-only in the editor; other pay types allow only add-on steps.
  - 2786: "LOP change" is removed from the back-dated pay triggers (changes 2651): late attendance fixes are already paid as one-time pay. Triggers are salary change and joining date.
  - 2787: statutory rule changes do not auto-draft arrears; the existing proposal that a company user accepts stays, with the total and the largest change added.
  - 2788: "holders of a key in this entity" means scoped grants for the entity first, company-wide holders only when there are none; ordered, and "all" or "count" refused on a group that can exceed 25.
  - 2789: before old hiring chains move into rules, each company gets a dry-run of old versus new approvers; only matching companies move, the rest are listed for HR.
  - Cuts agreed: the separate rule-version table (use policyVersion on the request), impact counts on open requests, position-holder approvers until a customer uses positions, custom notice text except the two hiring types, and the mid-year PF/tax true-up. Build order as in the review.
- IT assets built (26-27 Nov 2026, branch feat/yukthix-it-assets; 2719 waits for costing): 2712 categories (Settings 2.8 live), 2720 tag numbering, 2711 money only for asset managers and asset.finance.view, 2710 Helpdesk › IT assets; 2713 depreciation and net book value (the "Written-down value" recovery); 2714 warranty and contract alerts; 2722 the asset's tickets; 2716 suppliers; 2717 contracts with tacit or express renewal; 2718 software licences with seats (freed at exit clearance); 2715 bookings (bookable assets, repeats, optional approval, hand-over and take-back on the register, reminders). Questions from the build, each with the default built:
- 2820: the F&F recovery on "Written-down value" uses the net book value as of today, worked out again each time the settlement is updated. Suggested answer: fix it at the leaver's last working day.
- 2821: contract types are a fixed list (Maintenance (AMC), Support, Lease or rental, Insurance, Subscription, Other). Suggested answer: keep the fixed list; add "edit in Settings 2.8" only if a customer asks.
- 2822: contract support hours are free text. Suggested answer: a weekday-and-time picker with the Helpdesk vendor work (M14), where SLA timing needs it.
- 2823: any site-level asset manager can retire a supplier from the company-wide list. Suggested answer: only company-wide asset managers retire suppliers; site managers add and edit.
- 2824: express contracts have no "Renew" button (a manager changes the start or length). Suggested answer: add "Renew" that adds one more length, recorded and audited.
- 2825: a leaver's licence seat is freed only when its clearance item is cleared, not waived. Suggested answer: waiving frees the seat too (the person has left either way), audited.
- 2826: a person's licence seats show under Me › My assets only. Suggested answer: also on the PPL-03 Assets tab for HR and managers, like their assets.
- 2827: employees can book bookable assets across the company. Suggested answer: yes, company-wide, with the location shown and a location filter (as built).
- Founder answers (27 Nov 2026, "ok for all"): 2820-2827 (IT assets follow-ups) approved exactly as suggested above. To build: 2820 (recovery value fixed at the last working day), 2823 (only company-wide asset managers retire suppliers), 2824 (Renew button on express contracts), 2825 (waiving the clearance item frees the licence seat), 2826 (licence seats on the profile Assets tab for HR and managers). 2821, 2822 and 2827 stay as built.
- SCORM built (27 Nov 2026, branch feat/yukthix-scorm, answer 2781): SCORM 1.2 and 2004 packages as course items (scorm-again 3.5.0, MIT), unpacked and virus-checked file by file, played in a sandboxed frame from a separate content origin (SCORM_CONTENT_ORIGIN) with signed short-lived links and a content security policy; only the allowed progress and score fields are kept; completion follows the normal course completion. LRN-06 enrolment sheet live.
- 2790: all packages share one sandboxed content origin. Suggested answer: keep one origin; a subdomain per package only if packages ever need same-origin storage.
- 2791: a launch link lasts 3 hours. Suggested answer: keep it fixed (not a company setting).
- T2-A build (feat/yukthix-t2a, 27 Nov 2026): 2754, 2755, 2756, 2757, 2758, 2759, 2760 and 2762 built; 2761 not yet. Questions:
- 2830: the "Unplanned leave" card counts requests whose first day is in the current month (applied on or after that day). Suggested answer: keep this month.
- 2831: "No leave in 90 days" leaves out people who joined less than 90 days ago (they could not have taken leave in the whole window). Suggested answer: keep.
- 2832: on Team › Leave, sick and medical leave show as "Leave" everywhere a manager reads the overview (away this week, who else is off); the approval itself still shows the type to the person deciding it. Suggested answer: keep.
- 2833: the earlier suggestion for 2754 also had state rules (Factories Act earned leave, 1 day per 20 days worked) as separate starters; the approved list did not. The factory leave table already applies that minimum at registered factories. Suggested answer: no separate starter; the factory table stays the source.
- 2834: comp-off from the roster (2757) counts a published roster shift on the person's usual weekly off (their location or pattern, without the roster) or a full holiday, worked for at least the half-day minutes, within the claim window (leave.comp_off.claim_within_days, default 30). Suggested answer: keep.
- 2835: the Tamil Nadu (15,000) and Delhi (2,500) supervisor levels are compared with the month's statutory-wage earnings, the same base as Haryana's rate. Suggested answer: keep until the CA says otherwise (rule sets marked verify).
- 2836: 2761's "5 working days" before HR gets the release: Monday to Friday less the company-wide holidays, as answer 973. Suggested answer: yes.
- T2-A follow-up (feat/yukthix-t2a, 27 Nov 2026): founder approved 2830-2836 as suggested. E2e on the real database for 2757, 2759 and 2760 (no fixes needed); the time controller in endpoint permissions; web tests for 2755 and 2762. **2761 built**: company setting hiring.internal.manager_release (off by default, Settings › Hiring › Internal jobs). On: applying for an internal job sends a release request to the current manager through the approvals engine (request type hiring.internal_release); no offer is made until they agree, and none after they refuse. With no decision in 5 working days (answer 2836) the hourly job also gives it to the company's HR Admins (not the manager's manager); either decides. Off: the manager is told, as before. Migration 852. Questions:
- 2837: HR gets the release only once the manager's 5 working days are fully over (asked on a Monday: the manager has Tuesday to the next Monday; HR from the Tuesday after). Suggested answer: keep.
- 2838: "HR" here means the company's HR Admins (people whose profile holds org.settings.manage), the same people the approvals engine uses for its HR step; a company admin by role only is not included. Suggested answer: keep.
- 2839: after the manager (or HR) refuses, the application stays on the hiring board but no offer can be made, and nobody can override it. Suggested answer: keep; add an HR override only if a customer asks.
- 2840: turning the setting off does not cancel releases already waiting; they still need a decision before an offer. Suggested answer: keep.
- 2841: the applicant sees the decision as the usual approval notice, but My applications does not yet show "Waiting for your manager". Suggested answer: add that status line on HIR-13 in the next hiring batch.
- T2-C plan (performance: 68, 70, 71, 72, 2661 and the 5 live copies), checked against the code first (2753), 27 Nov 2026:
  - 68 D3 "What is expected of me" (M): missing for employees. Live: the competency library (PRF-14, HR only: Performance › Competencies, setup routes competencies, import, merge, retire) and values inside review forms. To build: a read-only employee page from the competencies set for their job and the company's core values (2842).
  - 70 B1 agenda templates (M): missing. Live: 1:1s (PRF-11) with agenda items, actions, private notes, rhythm and a suggested agenda. To build: agenda templates picked when a 1:1 is set up (2843). Calendar sync stays with tier 3 item 90 (2748).
  - 71 A3 goal templates and import (M): missing. Live: one goal form, align to a parent, cascade; the competency import is the pattern for a file import (preview, errors per row). To build: templates and a CSV import (2844).
  - 72 C2 bell-curve guide (S): **mostly live**. A calibration session already takes an optional distribution guide (shares per band adding up to 100, a tolerance, notes when a band is off, never blocks sign-off; calibration-rules spec). Missing: a company default (2845). Manual test to add for the live part.
  - 2661 kudos in reviews (M): missing. Kudos are live in Engage (kudos.service); the review screens show none. To build: the period's kudos on the review by value, as context, never scored, the person can hide one (2846).
  - The 5 live copies to re-wire to their designed screens (2411; design-live-guard.known.json liveCopies): CompCyclesScreen (Performance › Comp), PerformanceReportsScreen (Reports), PerformanceSetupScreen (Settings › Performance), PipsScreen (PIPs), ReviewerBlocksScreen (Reviewer blocks). Each page renders the designed screen with `live`, the copy is deleted, and the guard's known list shrinks; parts of a design with no API yet are left out, not faked (2847).
  - Order: the 5 re-wires first (no new answer needed), then 72's company default, 2661, 68, 70, 71. Each item: API, kit story first for any new need, web, P+N tests, endpoint permissions, new tables in rls-isolation, Settings pages in yx-nav, a manual test.
- 2842: 68 "What is expected of me": what it shows and where. Suggested answer: under Performance › What is expected of me, read-only: the competencies set for the person's designation (or grade), each with its weight and behaviours, then the company's core values; no ratings; the manager sees the same page for each report. (Updated 7 Dec 2026, answer check: competencies carry no weight (2880): the page shows the expected level and behaviours.)
- 2843: 70 agenda templates: who makes them. Suggested answer: HR makes company templates in Settings › Performance; a manager may save their own; picking one fills the 1:1's agenda, which stays editable.
- 2844: 71 goal templates and import: who uses them. Suggested answer: HR keeps goal templates (by department or designation) that anyone adding a goal can start from; a CSV import of goals for many people is for holders of the goal-setting key in scope, with a preview and a reason per refused row, like the competency import.
- 2845: 72 the bell-curve guide as a company setting. Suggested answer: a company default guide (Settings › Performance, off by default) that fills a new calibration session's guide, still changeable per session; it never blocks sign-off.
- 2846: 2661 kudos in reviews: which ones and when they can be hidden. Suggested answer: kudos received in the review period, grouped by value, shown to the person and their reviewers; the person can hide any one until the manager submits the review; hidden ones are never shown to reviewers; never scored.
- 2847: a designed screen whose parts have no API yet (for example report kinds not built). Suggested answer: when re-wiring the 5 live copies, show only the live parts of the designed screen and list the missing parts in the batch report, as 2411.
- E2 approval rules editor built (27 Nov 2026, branch feat/yukthix-e2-engine, parts 1-7): every engine request type in Settings › Approval policies by area (pay run types built in; other pay types, exits and letters add-on steps only; hiring, plans and positions fully editable), rules with conditions and an otherwise route, approver kinds (named people, groups, key holders, up the chain to a grade or the approval limit, hiring manager), Settings › Approval limits, "Try it" on the engine's own route, the hiring-route dry run and move, Hiring › Approvals on the same editor, and requisition and offer notice text.
- 2812: Hiring › Approvals now shows for those who may see the approval policies (the settings key, or HR who read the structure), not for the old approvals:configure key. Suggested answer: yes, one editor, one set of keys.
- 2813: changing loan approvals needs payroll.loan.approve (the key loans are approved with), not payroll.run.approve. Suggested answer: yes.
- 2814: on one-time pay and loans a company may add only named people, groups, HR Admins or holders of the pay key, so everyone is checked for the key when the policy is saved; managers and "up the chain" are refused there. Suggested answer: yes.
- 2815: once a company has its own requisition or offer policy, hiring stops reading the old route, and every requisition goes through the policy (no more opening at once when there is no route). Suggested answer: yes.
- 2816: "Reassigned to you" notices use the company's "Approval needed" text. Suggested answer: yes; add a separate "Reassigned" text only if a customer asks.
- 2817: the move of old hiring routes runs per company from Hiring › Approvals, and for every company with `npm run hiring:move-chains`. Suggested answer: run the command once after this release; companies that do not match see the differences in Hiring › Approvals until HR sets their rules.
- Founder answers (27 Nov 2026, "ok for all"), approved exactly as suggested:
  - 2790: one shared sandboxed content origin for all SCORM packages; a subdomain per package only if packages ever need their own storage.
  - 2791: the SCORM launch link lasts 3 hours, fixed (not a company setting).
  - 2810: IT cost lines get a date field: not in the future and not before the ticket was opened.
  - 2811: removed IT cost lines show struck through, with who removed them and why, to the desk's agents only.
  - 2812-2817: approval rules editor (E2) answers as suggested in the E2 report: Hiring › Approvals follows the editor's keys; loans need payroll.loan.approve to edit; one-time pay and loan add-on steps allow only named people, groups, HR Admins or pay-key holders; with its own policy hiring never reads the old route and a requisition never opens without approval; "reassigned to you" uses the "Approval needed" text; run npm run hiring:move-chains once after release.
  - 2818: the rule editor may scroll (an editing screen, an exception to the no-scroll rule); the move card's table of differences on Hiring › Approvals is collapsed by default so that page fits.
  - 2850: whoever approved the salary change cannot approve its arrears either (a third person approves).
  - 2851: a joining-date correction flow later, using the same trigger.
  - 2852: template version and pay-range re-pricing through a bulk salary revision with its own preview, when a customer asks.
  - 2853: a newer trigger draft replaces an older one; drafts made by hand are never replaced.
- Founder answers (27 Nov 2026, "ok for all"): 2830-2836 (T2-A) approved exactly as suggested: unplanned = first day this month; "no leave in 90 days" leaves out joiners under 90 days; sick and medical show as "Leave" across Team › Leave (the approver still sees the type); no separate Factories Act starter; roster comp-off counts a published shift on the weekly off or a full holiday, worked at least the half-day minutes, within the claim window; the Tamil Nadu and Delhi supervisor levels compare the month's statutory wage until the CA says otherwise; 5 working days = Monday-Friday less company-wide holidays.
- E3 back-dated pay built (27 Nov 2026, branch feat/yukthix-e3, on top of the arrears fixes already on test main): per-component "recalculate when" switches (salary change, joining date; LOP removed, 2786); a back-dated salary change or a joining date that reaches a paid month drafts arrears as a BullMQ job keyed on the change (maker = who asked for the change); statutory proposals get a worked-out impact (people, total, largest change) before they can be accepted, and acceptance drafts in chunks on the same job (2652, 2787); ESI on arrears keeps the coverage the period really had; a newer trigger draft keeps bases confirmed by hand; company setting payroll.arrears.auto_draft (default on).
- 2850: the arrears drafted after a back-dated salary change count the person who asked for the change as their maker (so they cannot approve them); whoever approved the change still can. Suggested answer: also bar the change's approver from approving its arrears.
- 2851: YukthiX has no way to correct an existing person's joining date, so the joining-date trigger runs when a person is added with a joining date in a month already paid (it drafts once a salary exists). Suggested answer: add a "correct joining date" change later; it uses the same trigger.
- 2852: a new salary template version or pay range does not re-price salaries already set, so the impact preview runs on statutory rule changes (and each salary change drafts on its own). Suggested answer: re-price through a bulk salary revision, with its own preview on the same job, when a customer asks.
- 2853: a newer draft from a trigger or rule replaces an older one over the same months (bases confirmed by hand are carried over); a draft payroll made by hand is never replaced, and the trigger lists that person as "not drafted" with why. Suggested answer: yes.
- Founder answers (27 Nov 2026, "ok for all"): 2837-2847 approved exactly as suggested above (internal-move release 2837-2841; T2-C performance 2842-2847).
- 2848 (T2-C): four performance list pages with no drawn design (Reviewer blocks, PIPs, Comp cycles, Reports) became kit design screens as they were. Founder answer (27 Nov 2026, "ok for all"): keep them; redraw only if the founder wants a different look.
- Founder answers (27 Nov 2026, "ok for all"): 2860-2864 (T2-B) approved exactly as suggested: 2860 the own-salary-history API leaves out pending or turned-down requests and names too; 2861 the advance limit is per advance; 2862 advances off refuses new ones and settles existing ones; 2863 one zip, single-use 60-second link, no password; 2864 the pay summary stays at the top of Me › Payslips.
- T2-B (pay and expenses: 63, 64, 65, 66, 67), checked against the code first (2753), 27 Nov 2026:
  - B3 salary timeline (63): partly live. The API already lets a person read their own salary history and the salary in force (the PAY-12 history, self allowed); only HR had a screen. **Built:** Me › My pay › My salary: the salary in force marked "Current", a later approved one marked "Starts on …", then earlier salaries newest first, each opening its breakdown (monthly and yearly per component). Shows approved salaries only (2860).
  - B1 pay summary (64): live. Me › Payslips opens on the latest payslip with net, gross, deductions, payment status, paid days and unpaid days, and the PDF (2864). Manual test MT-T2B-64-PAY-SUMMARY only.
  - B4 download the year (65): missing. **Built:** "Download the year" on Me › Payslips: one zip of that tax year's published payslips, each PDF drawn and watermarked as today, from a single-use 60-second link (2863).
  - A2 "Save and add another" (66): missing. **Built:** on a new claim line, "Save and add another" saves the line and opens a fresh form of the same kind.
  - A6 advance rules (67): partly live (approval route, settle days, recovery instalments). **Built:** company settings "Expense advances" (on by default) and "Most one advance can be" (off by default, can differ per legal entity and per grade). Off: no new advance, on its own or on a trip, with a notice on the Advances page (2862); the cap is checked on each advance asked for (2861).
  - Built on branch feat/yukthix-t2b-pay-expenses (27 Nov 2026), one commit each, manual tests MT-T2B-63 to MT-T2B-67. Also fixed on the way: Me › Payslips saved the PDF link's text instead of the PDF; it now follows the link.
  - Statutory review (2730): every "fix now" item is on test main (M2, the Rs 100 minimum bonus, is in the bonus rules; M3 came with T2-A). Nothing left for T2-B.
- 2860: B3 the employee's salary timeline shows approved salaries only; pay requests still waiting or turned down, and the names of who asked and who approved, are left out. Today the API's own-history answer still includes them. Suggested answer: approved only on the screen, and the API leaves requests and names out of a person's own history too.
- 2861: A6 the advance cap is checked on each advance asked for (on its own or on a trip), not on all open advances together; an approver may still approve less. Suggested answer: per advance, as built; a cap on all open advances together only if a customer asks.
- 2862: A6 with advances switched off, new advances (on their own or on a trip) are refused and the Advances page says so; advances already asked for or paid carry on and settle as usual. Suggested answer: yes.
- 2863: B4 "Download the year" gives one zip of the tax year's published payslips (regular and off-cycle), each watermarked with the person's name and the time, from a link used once within 60 seconds. Suggested answer: yes; no password on the zip (payslip passwords were dropped earlier).
- 2864: B1 the pay summary is the top of Me › Payslips (the latest payslip opens first), so no separate summary card is added. Suggested answer: keep as is.
- T2-D (timesheet and projects: 55-62), checked against the code first (2753), 27 Nov 2026:
  - A10 / A11 my projects with my hours (55): missing (the week's picker lists projects; no page of them). **Built:** a "My projects" tab on Me › My timesheet: each project I am or was allocated to, with my role, allocation dates and %, the project's status and manager, and my hours booked and approved on it. No new answer needed.
  - A9 / C4 tasks with assignees and a board (56): missing. Tasks have a budget and burn but no assignees, stages or board; needs answers on stages and on what an assignee changes (2865, 2866).
  - C2 actions pending and who is on leave (57): missing on the project page. "Actions pending" needs a definition (2867); who is away needs what the project manager may see of leave (2868).
  - C10 per-project settings (58) and B4 second approval level (59): missing; company-wide rules only, and one approval level (project manager, then the client if set). They go together: what a project may change and who the second approver is (2869, 2870).
  - C11 hours reports (60): partly live (capacity board, cost export, payroll feed); no hours reports. Needs which reports and who sees them (2871).
  - A2 view switch (61): partly live (the week turns into day cards only on narrow screens). **Built:** a Grid / Day cards switch on the week, remembered on the person's device.
  - A6 activity card (62): partly live (the audit log only). **Built:** an "Activity" card under the week: sent, recalled, each line approved, reduced or rejected, and the week's outcome, with who and when. Recalling a week is now audited too.
  - Built on branch feat/yukthix-t2d (27 Nov 2026), one commit each, manual tests MT-T2D-55, MT-T2D-61, MT-T2D-62. 56-60 wait on 2865-2871.
  - **Built (part 2, branch feat/yukthix-t2d2-t2e, 27 Nov 2026, after 2865-2871):** 56 task stages (To do, In progress, Done and up to 3 of the company's own in Settings › Projects), assignees from the team and a List / Board switch (drag or Move to; a Done task takes no new hours; my tasks first on my week); 57 actions pending for the project manager and who on the project is away in the next 14 days (Away with the days, never the leave type); 58 a Settings tab per project (who may book, daily comments, billable by default; anything left follows the company); 59 an optional second approver after the project manager, line by line, nobody approving their own hours, the client step last; 60 Projects › Hours reports (by person and by task, filters, CSV; PMs their projects, the new projects.reporting key all). Manual tests MT-T2D-56-TASK-BOARD, MT-T2D-57-PENDING-AND-AWAY, MT-T2D-58-59-PROJECT-SETTINGS, MT-T2D-60-HOURS-REPORTS. Question 2900.
- 2865: 56 task stages for the board. Suggested answer: a fixed list per company (To do, In progress, Done, plus up to 3 of the company's own in Settings › Projects); a task moves by drag or a menu; Done tasks take no new hours.
- 2866: 56 what a task's assignees change. Suggested answer: assignees are shown on the task and on the person's week (their tasks first in the picker); anyone allocated to the project can still book to any task; the project manager assigns.
- 2867: 57 "actions pending" on the project page. Suggested answer: for the project manager only: weeks waiting for their approval, people on the project with weeks not sent, resource requests waiting, and billing periods ready to invoice, each with a link.
- 2868: 57 who is on leave, on the project page. Suggested answer: people on the project away in the next 14 days, shown as "Away" with the days, never the leave type (as 2759 and 2760), for the project manager and the project's members.
- 2869: 58 per-project settings. Suggested answer: a Settings tab on the project for its manager: who may book (everyone allocated, or named people), daily notes required or not (overriding the company rule), billable by default, and the approval levels (59); anything not set follows the company rule.
- 2870: 59 the second approval level. Suggested answer: off by default; when on for a project, a named person (for example the delivery head) approves after the project manager, through the approvals engine, line by line as now; nobody approves their own hours; the client step stays last.
- 2871: 60 hours reports. Suggested answer: two reports in Projects › Reports: hours by person (week by week, billable and not, per project) and hours by task (budget, booked, approved), each filtered by project, client and dates, with CSV export; project managers see their projects, holders of the projects reporting key see all. The payroll feed stays as it is.
- Founder answers (27 Nov 2026, "ok for all"): 2865-2871 (T2-D part 2) approved exactly as suggested.
- T2-C built (27 Nov 2026, branch feat/yukthix-t2c): the 5 re-wires; 72 the company bell-curve guide (three company settings on Settings › Performance, off by default, fills a new calibration session's guide only when it names the cycle's scale bands); 2661 kudos in reviews (by value, never scored, the person hides one until the manager submits); 68 What is expected of me (PRF-18, the person and their manager chain); 70 1:1 agenda templates (company ones by HR, a manager's own; new table one_on_one_templates); 71 goal templates by department or designation and a CSV goal import with a preview (new table goal_templates); 2841 "Waiting for your manager" on HIR-13. Missing parts (2847): a competency weight is not kept anywhere (68 shows the expected level and behaviours); the goal import takes KPI goals only.
- 2880: 68 "What is expected of me" was to show each competency's weight, but competencies carry no weight (a review template weights the whole competencies section). Suggested answer: show the expected level and its behaviours as now; add a per-designation weight to the competency links only if the review starts scoring competencies one by one.
- 2881: 71 the goal CSV takes KPI goals only; an objective needs key results with start and target numbers, which make a file hard to fill. Suggested answer: keep KPI only in the file; objectives are added on the Goals page or from a goal template.
- 2882: 71 imported goals come in as drafts, so each person sends them to their manager as usual (the goal approval setting still applies). Suggested answer: keep drafts; if HR wants imported goals agreed at once, add a company setting later ("imported goals start as approved").
- 2883: 70 a manager's own 1:1 templates are seen only by that manager, and are not listed in Settings. Suggested answer: keep them private; HR shares good ones by making a company template.
- Founder answers (27 Nov 2026, "ok for all"): 2880-2883 (T2-C follow-ups) approved exactly as suggested.
- T2-F plan (home, people and helpdesk: 79, 80, 81, 82, 86, 87, 43, 77, 78), checked against the code first (2753), 27 Nov 2026:
  - 79 D2 choose Home widgets (S): **drawn, not live**. The kit's DashboardGrid has the drawn "Edit home" (show, hide, order, size); the live Home (RoleHomeScreen live) is fixed, and nothing stores a person's layout. To build: Edit home on the live Home, the layout kept per person (2884). **Built:** the drawn DashboardGrid Edit home on the live Home (remove, add back, order, size, Undo, Reset to company layout); the layout is kept per person in YukthiX (home_layouts, RLS), so it follows them to any device; pinned widgets (Needs your action, Attendance today, the nudge) cannot be hidden or moved. Who may personalise is the drawn 2.2 Home page setting "Roles that may personalise their own home" (off for every role by default, as drawn; question 2920) (MT-T2F-79).
  - 80 D3 "last used" slot (S): **partly live**. Ctrl K keeps Recent (yx-recent, per person and company, this browser only); the rail is fixed. No drawn "last used" slot. To build: one rail slot under the areas showing the last area used that is not already on the rail (2885). **Built:** the slot under the areas (above Settings): the last area opened that is not on the person's rail, opening the page last used there; kept in this browser like Ctrl K Recent (cleared on sign-out); nothing until one is used (MT-T2F-80).
  - 81 D5 quick create (M): **designed only**. PLT-05 request sheet (RequestSheetScreen, type picker and forms) is not live; Home quick actions and Ctrl K exist. To build: a "+ New" in the top bar opening the drawn PLT-05 type picker; each type opens its live form (2886). **Built:** New in the top bar opens the drawn PLT-05 type picker (RequestSheetScreen live) with only the types the person may raise, by the same rules as their menu: leave, attendance correction, expense claim, helpdesk ticket, letter or certificate, and a job request with the key to raise requisitions (the design gained the Help and Hiring groups); each opens its live form. Not in support sessions (MT-T2F-81).
  - 82 D6 moved-page stubs (S): **partly live**. Old addresses redirect silently (next.config redirects, /v2 and in-app moves); the not-found page says a page may have moved. To build: in-app moves show a short stub ("This page moved to …" with the link) instead of a silent redirect (2887). **Built:** the 9 in-app moves (Me › letters, hiring scorecards and duplicates, performance cycles and reviews, the 4 retired settings pages) show the 6.3 Moved page stub for 6 months from their move day, with the link, and open the new page after 5 seconds; then straight through. /v2 and outside links redirect at once as before (MT-T2F-82).
  - 86 A2 org chart "Go to top" (S): **missing**, needs no answer. PPL-02 has Show me, zoom, fit, find. To build: a "Go to top" button next to Show me that jumps to the top of the chart (the first person with no manager; several: the first of them).
  - 87 A7 "About me" (S): **missing**. No field on the person. To build: an optional About me on PPL-03 (2888). **Built:** an About me card on the record's Overview: the person writes it (500 characters at most, no approval), anyone who can open the record reads it, HR with employee.profile.edit clears it with a reason (audited); not in any export (MT-T2F-87).
  - 43 B2 onboarding rules by grade and type (S): **partly live**, needs no answer for grade and type. Journey templates match legal entity, location and department (most specific wins). To build: grade and employment type on a template and in the match (each as specific as a department). Reusable rule groups (admin A3) come later (2889).
  - 77 A5 satisfaction filter (S): **partly live**. Ratings after closing (sd_ratings, score 1–5, reason) are in the ticket report export; the ticket list has no rating filter (2890). **Built:** a Satisfaction filter on the ticket list (Low 1-2, Neutral 3, High 4-5, Not rated; any of them), on top of what the agent already sees; saved views and the export keep it (MT-T2F-77).
  - 78 B1 bonafide letter template (S): **missing**, needs no answer. PPL-31 self-service certificates are salary, address proof, employment and NOC. To build: a Bonafide certificate starter (instant, HR can switch on approval per template like the others) in the certificate list.
  - Also: `LinksFrame` (812) is the story-only app frame around design stories; no live page should use it. To do: mark it story-only in the design-live guard instead of "not live". The 2 hiring live copies (ApprovalRoutesScreen, JobBoardsScreen) stay for when their pages are next touched.
  - Order: 86, 78, 43 and the LinksFrame guard first (no answer needed), then 79, 80, 81, 82, 87, 77 after the answers.
- 2884: 79 where a person's Home layout is kept. Suggested answer: in YukthiX per person (a small table, so it follows them to any device), with "Reset to company layout"; the company layout stays the role default; pinned widgets cannot be hidden.
- 2885: 80 the rail's "last used" slot. Suggested answer: one slot below the areas with the last area opened that is not on the person's rail; kept in this browser like Ctrl K Recent; nothing shown until one is used.
- 2886: 81 what "+ New" offers. Suggested answer: the drawn PLT-05 type picker with the request types the person may raise (leave, attendance correction, expense claim, helpdesk ticket, letter or certificate, and for managers a job request); picking one opens that type's live form; the full inline sheet with every form waits for the approvals pass. (Updated 7 Dec 2026, answer check: built for holders of the requisition key, not only managers.)
- 2887: 82 moved pages. Suggested answer: in-app pages that moved show a stub for 6 months ("This page has moved to …", the link, and it opens the new page after 5 seconds); /v2 and outside links keep redirecting at once.
- 2888: 87 About me. Suggested answer: optional, up to 500 characters, written by the person on their profile (no approval), seen by everyone who can open their profile; HR can clear it with a reason; never on exports.
- 2889: 43 reusable rule groups (admin A3). Suggested answer: build grade and employment type now; when A3 groups exist, a template may also name a group.
- 2890: 77 who uses the satisfaction filter and how. Suggested answer: on the ticket list for desk agents and desk managers who already see those tickets: Low (1–2), Neutral (3), High (4–5), Not rated; the person who rated is shown as today (no new exposure); the rating comment stays in the report.
- 2891: 43 a joining checklist cannot be picked by grade: a joiner has no grade until they join (the joiner form has a designation and an employment type, not a grade). Built: employment type (joining and leaving) and the place, now editable in the checklist editor ("Applies to"; before, only the API could set the place). Suggested answer: add an optional grade to the joiner form, then grade on checklists, in the A3 rule-group pass (2889); leaving checklists could use grade now but wait so both work the same.
- Founder answers (27 Nov 2026, "ok for all"): 2884-2891 (T2-F rest) approved exactly as suggested; 2891 the optional joiner grade and grade on checklists come with the A3 rule-group pass.
- T2-E (approvals and notifications: 49, 50, 51, 52), checked against the code first (2753), 27 Nov 2026:
  - A6 filters (49): partly live. Approvals has tabs (Waiting for me, Delegated to me, Sent by me, Team history, Everyone's pending), the kind of request as a joined Segment, and Type and Due filters with search. Missing: filters by who asked and by status (2872).
  - A4 "Decided by me" (50): partly live. The API already returns what I decided (my last 50 decisions) but no screen shows it. A "Decided by me" tab is small; it waits only on the period and what it lists (2873).
  - B3 Home nudges (51): partly live. Home shows one feature nudge (C-8) and the "no hours logged today" timesheet card. Missing: cards for a window that is closing (2874).
  - B2 WhatsApp and push choice (52): missing. Notification settings per kind are email on or off with a digest; approval cards for Teams, Slack and a phone push are built but the push service is a go-live line (nothing sends). Push needs the installable web app first (2741): a manifest, a service worker, keys, a subscription per device and a choice per kind (2875-2878). WhatsApp waits on the provider (2742, 2879).
  - Nothing in T2-E is built yet: each item needs an answer first. 50 can be built the same day 2873 is answered.
  - **Built (branch feat/yukthix-t2d2-t2e, 27 Nov 2026, after 2872-2879):** 50 "Decided by me" (30 days, 3 months by default, 12 months; present status; delegation marked); 49 Asked by (a person, my direct team, my whole team) and Status filters; 51 Home reminder cards (at most 2, Not today for the day, each kind a company setting on Settings › Notifications); 52 push through the installable web app (manifest, a service worker that caches nothing, web-push with keys only from server config, one subscription per device removed on sign-out or when gone, neutral titles, a Push column with Pause push and quiet hours 21:00-08:00, the company switch, the iPhone Home Screen hint). 2879 WhatsApp: nothing built. Manual tests MT-T2E-49-50-APPROVAL-FILTERS, MT-T2E-51-HOME-REMINDERS, MT-T2E-52-WEB-PUSH. Questions 2901, 2902.
- 2872: 49 the extra approval filters. Suggested answer: two filters in the filter bar (not chips): "Asked by" (a person, or "My direct team" / "My whole team") and "Status" on Sent by me and Team history (waiting, approved, not approved, sent back, withdrawn). Waiting for me has no status filter (all are waiting).
- 2873: 50 "Decided by me". Suggested answer: a tab listing every request I approved, did not approve or sent back, newest first, with the request's present status and a link to its trail; the period is a Segment (30 days, 3 months, 12 months), 3 months by default; decisions made for someone else (delegation) are included and marked.
- 2874: 51 which closing windows get a Home card. Suggested answer: the tax declaration window and the proof window (from 7 days before they close), the regime choice cut-off, an open self-review or manager review due in 3 days, an open survey closing in 2 days, and a sent-back request of mine waiting on me; at most 2 cards at once, each dismissable for the day; each kind can be turned off by the company.
- 2875: 52 push through the installable web app (2741). Suggested answer: YukthiX becomes installable (a web manifest and a service worker that caches nothing private); push uses the standard Web Push protocol with the web-push library (MIT) and company-independent keys held in server config; each signed-in device that allows notifications is one subscription, removed on sign-out or when the browser says it is gone.
- 2876: 52 what a push shows. Suggested answer: the same neutral rule as the approval cards: a short title only ("A leave request is waiting for you"), never pay figures, names of sensitive requests or ticket content; tapping it opens the page in the app after sign-in.
- 2877: 52 the person's choice. Suggested answer: in Me › Notifications, a Push column next to Email per kind (on by default for approvals waiting and decisions on my requests, off for the rest), plus "Pause push" with quiet hours (default 21:00-08:00 IST, the digest rule); the company can switch push off.
- 2878: 52 phones without the installed app (iPhone Safari needs it added to the Home Screen). Suggested answer: show "Add YukthiX to your Home Screen to get push" on iPhone, and keep email as the fallback; no native app now (2741).
- 2879: 52 WhatsApp. Suggested answer: wait for the provider choice (2742); when chosen, WhatsApp is one more column in Me › Notifications for the same neutral messages, with the company's approved templates, opt-in per person (phone number confirmed by a code).
- Founder answers (27 Nov 2026, "ok for all"): 2872-2879 (T2-E) approved exactly as suggested.
- 2900: T2-D 57 team members without a Projects key cannot open the project page, so they never see who is away. Suggested answer: show "Who is away" per project on their Me › My timesheet › My projects tab.
- 2901: T2-E 52 the push title is the notification kind's label; kinds not on the registered list get a generic title. Suggested answer: keep it, and add the timesheet-line kinds to the list so they get their own neutral title and a Push switch.
- 2902: T2-E 51 Home reminders are worked out each time Home opens. Suggested answer: keep it; add caching only if Home gets slow.
- 2920: T2-F 79 who may use Edit home: the Settings 2.2 design has "Roles that may personalise their own home", off for everyone; built as a company setting with that default. Suggested answer: keep off by default; turn on Employee and Manager in the demo company for testing.
- 2921: T2-F 79 the recruiter home has no option in that setting (the design lists Employee, Manager, HR, Finance). Suggested answer: add Recruiter when the setting is next touched.
- 2922: T2-F 81 "+ New" links to each type's existing form; the inline form per type waits for the approvals pass. Suggested answer: keep it so (as 2886).
- Also on merge (27 Nov 2026, lead): push endpoints are accepted only on the browsers' push services (FCM, Mozilla, Apple, Windows), because the server posts to them; any other address is refused.
- Founder answers (27 Nov 2026, "ok for all"): 2900-2902 and 2920-2922 approved exactly as suggested; 2900, 2901 and 2921 go into the next builder pass (T2-G), 2920 the demo company turns Edit home on for Employee and Manager.
- **Built (branch feat/yukthix-t2g2, 27 Nov 2026, T2-G part 2):** the app's 404 (designed Not found inside the frame, with its reference), 403 (the client record page's AccessDeniedState with the app's Request access) and maintenance page (during a planned window once the API stops answering); CommandPaletteScreen counted as the live frame's palette, IntegrationsScreen and PoliciesPageScreen left for the integrations and builder work (2750); 46 import log next to the export log (same key); 45 scheduled company data export (S3, Azure Blob or Google Drive, secrets encrypted, AES zip, weekly by default, logged, failures to the System Admins); 83 settings Related links to live work pages only; 2900 who is away on My projects; 2901 the timesheet-line kinds registered; 2921 Recruiter in the Home setting; 2920 demo seed. Manual tests MT-T2G-STATE-PAGES, MT-T2G-46-IMPORT-LOG, MT-T2G-45-SCHEDULED-EXPORT, MT-T2G-83-SETTINGS-CROSS-LINKS, MT-T2G-FOLLOWUPS-2900-2921. Questions 2923-2925.
- 2903: T2-G 42 group rules on tags: people have no tags. Suggested answer: add a short HR-edited tag list on the person record, then a "Tags" rule.
- 2904: 2621 the IC annual report follows the Act's Rule 14 layout. Suggested answer: keep it; a state's own form only when a customer's state asks for it.
- 2905: T2-G 42 HR without the access key cannot reach Groups (under Roles & access). Suggested answer: Settings › People & Access › Groups for `people.group.manage` holders.
- 2923: T2-G 46 the import log uses the export log's key (`exports.log.view`). Suggested answer: yes, as built.
- 2924: T2-G 45 a failed scheduled export is tried again once a day until it goes through, the System Admins told each time. Suggested answer: yes, as built.
- 2925: T2-G 45 Google Drive needs a service account and a shared-drive folder (a service account cannot store files in a personal My Drive). Suggested answer: keep it, and say so in the drawer's help text.
- Also on merge (27 Nov 2026, lead): attrition splits never leave exactly one group hidden (secondary suppression); a company under 5 people still sees its whole-company total (its HR sees every record anyway).
- Founder answers (27 Nov 2026, "ok for all"): 2903-2905 and 2923-2925 approved exactly as suggested; 2903 and 2905 go into the next builder pass, 2925's help text is checked there too.
- 2926: T2-H ExceptionsPhone "Remind" needs an API the desk exceptions page does not have. Suggested answer: yes, a new endpoint for attendance view key holders, at most one reminder a day per person, in the next phone part.
- 2927: T2-H MobileCheckInSheet as the phone check-in page (`/yx/time/attendance?view=today`). Suggested answer: yes, reusing the live clock card's punch logic (location, WFH, on duty), in the next phone part.
- 2928: T2-H first-run steps on a phone (language, notifications, add to Home Screen). Suggested answer: yes, shown once after the first phone sign-in; skip the code sign-in and phone-linking steps (phone linking waits on the native-app decision).
- 2929: T2-H "Sign out of all devices" on a phone signs out the other devices only; this phone stays signed in. Suggested answer: keep it that way.
- 2906: 2903 who sees a person's tags. Suggested answer: HR who may open the record only; not the person or their manager.
- 2907: 84b email kinds without a Hindi template (mainly hiring and admin). Suggested answer: they stay English; add templates as more Hindi screens arrive.
- 2908: 84b a Hindi email uses the kind's Hindi line plus the details and link, not a translation of the English email's own wording. Suggested answer: keep it.
- 2909: 84b people who choose Tamil or Telugu see English screens. Suggested answer: yes, until those languages are written.
- 2910: 84a renamed terms in sentences inside screens, not only labels. Suggested answer: no, labels only, to avoid odd grammar.
- 2911: 84b dialogs and drawers opened from the translated self-service pages (Apply leave, request details, regularise, raise ticket, payslip query). Suggested answer: yes, next, Apply leave and the request details first.
- 2912: 84b bell kinds without a Hindi line show their English text. Suggested answer: keep it; add each kind's Hindi line as its page is translated.
- 2913: 84b the remaining drawers (Cancel some days, Extend, leave history, comp-off, encashment, optional holidays, the day card, the approval decision sheet). Suggested answer: yes, next, in that order.
- 2914: 84b My requests status words come from the server in English. Suggested answer: map the known statuses to Hindi in the kit, as for the leave statuses.
- 2915: 84b on a phone, the live app's top bar and tab labels are outside the translated screens. Suggested answer: translate them in the phone shell next.
- 2930: T2-H MobileProfileScreen needs section links into the person record. Suggested answer: yes, add them when the profile page is next touched.
- 2931: T2-H an employee Open shifts page using the existing claim API, with its phone screen. Suggested answer: yes, in the next time batch.
- Founder answers (2 Dec 2026, "ok for all"): 2906-2915 and 2926-2931 approved exactly as suggested; 2913-2915 (the rest of Hindi) and 2926-2928, 2930, 2931 go into the next builder pass; 2906-2912 and 2929 stay as built.
- Founder decision (2 Dec 2026, "ok"): design-live count 150 not live (guard passing, no live copies). Order: T2-H phone part 3 (in progress: check-in, exceptions Remind, open shifts, first run, profile) -> phone part 4: the 24 remaining phone screens (hiring 3: InternalJobsPhone, ReferralsPhone, ScorecardPhone; people 4: AssetAcknowledgePhone, BfsiPhone, DisabilityPhone, PreclearancePhone; time 4: FieldVisitPhone, HybridPhone, PrefillPhone, StandbyPhone; settings Mobile 13: Careers, CustomRequest, Growth, Kudos, Learning, MyExit, PresenceConsent, ProbationReview, Rewards, SpeakUp, TeamMember, Todos, Visitors), first those whose desk page is live -> tier 3 -> small leftovers (growth 5, StatutorySetupScreen, GroupHealthScreen, AiInterviewReviewScreen) -> platform tools (55), portals (39), proctoring (14), plans and billing last. Not real gaps: MobileDocumentsScreen, MobileTimesheetApprovalsScreen, RequestSheetPhone (duplicates), D (date helper), HomeClockScreen (wrapper).
- 2950: 84b the profile menu and accessibility menu in the top bar are still English. Suggested answer: translate them next. Built: kit namespaces profileMenu and a11y (en + hi) through useYxT, Hindi stories, web nav words (feat/yukthix-84b-followups 710cd5c12).
- 2951: 84b the "where it is" lines on My requests (e.g. "Approved on 3 Dec") are worded in English by the web. Suggested answer: the web passes the parts (status, date, step) and the kit words them in the reader's language. Built: RequestWhere parts from the web, useRequestWhere (en + hi) on the desk list, phone list and phone Requests tab (feat/yukthix-84b-followups 97c864cf6).
- 2952: tests that depend on today's date (fixed months in fixtures). Suggested answer: one quick sweep for fixed-month fixtures, each fixed the same way. Built: sweep with the test clock moved (web jest, kit vitest) and by search (api e2e, Playwright); 4 tests fixed to India time (feat/yukthix-84b-followups).
- Founder answer (2 Dec 2026): "ok for 2950-2952" (suggested answers accepted).

T2-H phone part 4 questions (builder 2) and 84b follow-up questions (builder 1), 2 Dec 2026:
- 2990: BfsiPhone is a code-of-conduct sign-off by one-time code, which the desk BFSI page lacks. Suggested answer: add the sign-off to the desk BFSI page first (desk item), then make the phone screen live.
- 2991: FieldVisitPhone: the employee's own field day has endpoints but no live page. Suggested answer: build the employee field-day page on the existing endpoints, phone first.
- 2992: StandbyPhone: no "my standby" call. Suggested answer: add a read-only "my standby" call and view.
- 2993: MobileGrowth: no single desk page covers goals, reviews, PIP and 1:1s. Suggested answer: the phone Growth screen is a hub of links to Goals, Reviews and 1:1s.
- 2994: MobileMyExit: the leaver cannot see their own clearance or assets to return. Suggested answer: add a read-only "my clearance and assets to return" call. Built: GET /lifecycle/me/exit (own only, no notes or amounts) and MobileMyExitScreen live on Me › Resign on a phone (feat/yukthix-exit-team-nightly).
- 2995: MobileTeamMember: no manager page for one team member. Suggested answer: a manager-only summary page, with no salary or personal fields. Built: GET /time/team/:employeeId/summary (the manager chain only, else 404) and MobileTeamMemberScreen live at /yx/people/team/<id>, opened from Home › Team (feat/yukthix-exit-team-nightly).
- 2996: MobileTodos: no full to-do page. Suggested answer: Home's to-do list becomes the full list; the design's filter chips become the single-choice Segment control.
- 2997: MobileCareers and MobileSpeakUp duplicate live screens (internal jobs + referrals phone; the speak-up form's own phone layout). Suggested answer: retire both designs as duplicates.
- 2998: MobileRewards and MobileCustomRequest: points / catalogue and custom request types are not live. Suggested answer: keep both parked until their features are built.
- 3010: step names typed by HR (e.g. "Finance review") in Hindi. Suggested answer: no, keep them as typed.
- 3011: a nightly run of web and kit tests with the clock moved, as the 2952 sweep did. Suggested answer: yes, in the nightly full run, at month start and on a Sunday. Built: .github/workflows/nightly-clock.yml (feat/yukthix-exit-team-nightly).
- Founder answer (2 Dec 2026): "ok for 2990-2998 and 3010-3011" (suggested answers accepted).

Tier 3 part 1 questions (builders 1 and 2), 2 Dec 2026:
- 3012: when Projects is off, the Approvals inbox shows "Files: N attached" on a timesheet week with no way to open them. Suggested answer: add "Open" links for the files in the inbox request. Built: the inbox request lists a timesheet week's files with Open for its approver (GET /time/timesheets/:id/files, the same check as Projects › Timesheet approvals) (feat/yukthix-t3-followups).
- 3013: the me-vs-team strip and leave chart are desk only. Suggested answer: add the strip (not the chart) to the phone pages in the next phone pass.
- 3014: the leave chart runs January to December. Suggested answer: follow the company's leave year setting (leave.year_start_month). Built: months in leave-year order, label "2026-27" across January, ?year= is the leave year starting then (feat/yukthix-t3-followups).
- 3030: the calendar link is shown once (only its hash is stored); to see it again, make a new one. Suggested answer: yes, keep it so.
- 3031: pending leave in the calendar feed. Suggested answer: no, approved leave only.
- 3032: a typed grid on Add employee for a few people, besides People › Import. Suggested answer: no.
- Founder answer (2 Dec 2026): "ok for 3012-3014 and 3030-3032" (suggested answers accepted).

Exit, team member and leave-year questions (builder 1), 2 Dec 2026:
- 3015: the desk resignation page lacks the leaver's clearance and assets to return (the phone My exit has them). Suggested answer: yes, a read-only card on the desk resignation page, designed in the kit first. Built: ExitStepsCard (kit, stories) on Me › Resign from GET /lifecycle/me/exit (feat/yukthix-3015-3017).
- 3016: no desk team member summary. Suggested answer: My team rows open the same summary in a side drawer. Built: TeamMemberDrawer (kit, stories) from GET /time/team/:employeeId/summary; 'Open full record' goes to the person (feat/yukthix-3015-3017).
- 3017: the phone team member "Send a nudge" button is not wired. Suggested answer: wire it to the existing check-in nudge, shown only when the person is not in yet. Built: Send a nudge on the phone page (POST /time/people/:id/nudge), toast when sent, the server's reason when refused (feat/yukthix-3015-3017).
- 3018: the leave chart follows leave.year_start_month only, not a mid-year leave-year change record. Suggested answer: leave as is until a company changes its leave year; the year-end wizard covers that case.
- Founder answer (2 Dec 2026): "ok for 3015-3018" (suggested answers accepted).

Small leftovers (builder 1) and phone-5 (builder 2) questions, 2 Dec 2026:
- 3019: RewardsScreen and PerksScreen wait for a rewards partner (2603); no points, catalogue or voucher APIs. Suggested answer: keep parked until the partner is chosen.
- 3020: MyTestsScreen (LRN-13): employee tests need assessments linked to Learning (2677). Suggested answer: build it as a "test" course item in a later Learning pass.
- 3021: AiCourseDraftScreen (LRN-16): courses hold only PDF, video, link or SCORM items. Suggested answer: do it with 3020 (new item types, player changes), on the company's AI credits.
- 3022: AiInterviewReviewScreen (HIR-08): no AI video interview feature behind it. Suggested answer: its own feature decision (vendor and recording, India data residency, consent), not a leftover.
- 3023: StatutorySetupScreen (CMP-02) duplicates Payroll set-up and the statutory page; filing mode needs a partner connector (2611). Suggested answer: retire CMP-02; add filing mode to Payroll set-up when the partner exists. Built: CMP-02 removed with its stories and sample data, in the design-live guard's retired list; Settings links open Payroll set-up (PAY-16) (feat/yukthix-3023-3025).
- 3024: GroupHealthScreen (PAY-43) needs an insurance broker partner (2658). Suggested answer: keep parked with the partner work.
- 3025: Learning has no link to the one skills library (2671). Suggested answer: a "Skills library" entry in the Learning menu, only for people who can edit it in Performance. Built: Learning › Skills library opens Performance › Skills & competencies, with perf.setup.manage only (feat/yukthix-3023-3025).
- 3033: the BFSI sign-off follows the code-of-conduct policy's method; plain confirmation has no one-time code. Suggested answer: HR's code-of-conduct template defaults to one-time code.
- 3034: a real back arrow in the live phone frame instead of in-page buttons. Suggested answer: later, kit-wide, once every sample BackButton has an action.
- 3035: seed a compliance officer, a BFSI designation, a code of conduct and a panelled interview in the demo data. Suggested answer: yes.
- Founder answer (2 Dec 2026): "ok for 3019-3025 and 3033-3035" (suggested answers accepted).

Platform tools plan (docs/yukthix/reference/competitor-notes/platform-tools-plan.md) and demo data questions, 2 Dec 2026:
- 3036: the workflow script step (PLT-61) in the first release? Suggested answer: leave it out until a sandbox security review.
- 3037: custom object storage. Suggested answer: one generic JSONB table with RLS and scope generated from the object definition; a design note first.
- 3038: field-level control has no drawn screen. Suggested answer: draw it in the kit first; any loosening needs a second person; Special and statutory fields have a floor.
- 3039: data regions and region moves (PLT-45, PLT-46). Suggested answer: park until a customer needs a second region.
- 3040: build order: help/growth screens and access states -> rules and validation -> request types and forms -> integrations and developers -> field-level control (design first) -> workflow studio -> custom objects -> metric layer then report builder (2694) -> copilot -> DSAR; data region and billing when needed. Suggested answer: yes.
- 3041: demo compliance officer hr@ (compliance@ cannot sign in until it sets up a second step). Suggested answer: keep hr@.
- 3042: a "v2" code of conduct to re-try the sign-off. Suggested answer: no; designate another person instead.
- Founder answer (2 Dec 2026): "Ok for all" (suggested answers accepted).

Platform tools parts 1-5 questions (builders 1 and 2), 3 Dec 2026:
- 3043: PLT-18 "access denied" and "not found" duplicate the existing no-access state (Request access, 946) and the Not found page. Suggested answer: keep the existing ones and retire those two kinds as duplicates; only "not turned on" is live from PLT-18.
- 3044: PLT-31 (Time & Leave policy points) belongs to the rules engine work. Suggested answer: build it with group 3 (builder 1).
- 3045: voting on feature requests would show colleagues each other's requests. Suggested answer: keep them private, no voting.
- 3046: the chat app (PLT-29) needs Slack and Teams apps registered under YukthiX's developer accounts and pairs with WhatsApp approvals (2742). Suggested answer: park until the founder creates those accounts and picks the WhatsApp provider.
- 3047: partners (PLT-30) and the EOR connector (PLT-49) need a chosen partner. Suggested answer: keep parked under 2749.
- 3048: the older single company API key. Suggested answer: switch it off 90 days after named keys ship, with a notice on Developers.
- 3060: field access "Edit" — change a field directly, or only raise the existing change request? Suggested answer: only the request; the existing approvals stay.
- 3061: field access for custom fields. Suggested answer: built-in fields first; custom fields in the batch straight after the live built-in page (about a day later).
- Founder answer (3 Dec 2026): "ok for all" (suggested answers accepted), after asking when "next batch" is.

Workflow studio questions (builder 2, platform part 6), 3 Dec 2026:
- 3062: multi-step workflows (waits, branches, approval steps, retries with backoff, idempotent steps). Suggested answer: a separate runner that reuses the engine's record types, triggers, conditions and actions with its own run tables (steps, waits, retry budget, idempotency key per step); a design note first (like 3037); no change to the existing single-step automations.
- 3063: Retry on the run log for failed runs. Suggested answer: yes, later, opt-in per action (only actions that declare themselves safe to repeat).
- Founder answer (3 Dec 2026): "ok for 3062-3063" (suggested answers accepted).

Field access questions (builder 2) and the security review, 3 Dec 2026:
- 3064: letters merge the person's address and email. Revised after the independent security review: the issuer's field access applies at preview and issue (blocked below View), because issued letters stay in the register HR can download; the employee still gets their own address in their letter.
- 3065: payroll and statutory outputs (payslips, filings, bank files) are processing, not viewing; payroll keys govern them. Suggested answer: keep.
- 3066: with many roles the field access matrix hides columns. Suggested answer: a role picker above the matrix.
- Security review of 1b0672d7e: an opening could pass as a closing, a pending opening blocked closings, ungated returns (updatePersonal, persons.primary_*, the people list and CSV, same-person, the request queue), a weak readers guard, uncapped acting/no-profile viewers, roles cancelling caps, an approve race, and over-revealing masks. All are being fixed before merge, each with a failing-then-passing test, plus an every-endpoint e2e.
- Founder answer (3 Dec 2026): "Ok for all" (3064 revised, 3065, 3066 accepted).

Field access follow-ups (builder 2) and the verification review, 3 Dec 2026:
- 3067: document scans (PAN card, Aadhaar, address proof) are not under field access. Suggested answer: add them in their own batch.
- 3068: the Service Desk shows a requester's main email (often the personal one) to agents. Suggested answer: gate it per row (being fixed with the verification review).
- 3069: birthdays show day and month on celebrations when date of birth is capped; pay-equity groups can have a single member. Suggested answer: hide birthdays when date of birth is capped, and suppress groups of fewer than 5.
- 3070: a System Admin with no role is capped by the strictest role's row. Suggested answer: a "System Admin" audience row on the field access page (being built with the verification review).
- Founder answer (3 Dec 2026): "ok for all" (suggested answers accepted).

Workflow runner build (3 Dec 2026):
- 3071: build the multi-step workflow runner in the five parts of `workflow-runner-design.md` (3062)? Suggested answer: yes, after the custom objects design note.
- Founder answer (3 Dec 2026): "ok for 3071".

Custom objects design note (`custom-objects-design.md`, 3037) questions, 3 Dec 2026:
- 3072: Special values in custom objects are encrypted, so they can never be searched, sorted or reported on. Suggested answer: yes, as Aadhaar works today.
- 3073: may people add their own custom-object records (e.g. "my certifications")? Suggested answer: per object, off by default.
- Founder answer (3 Dec 2026): "ok for 3072-3073".

Field access follow-ups (builder 2), 4 Dec 2026:
- 3080: company (custom) fields have no Special class, so only Confidential takes the floor. Suggested answer: add Special to the PPL-03 classes in a later batch, with its own key.
- 3081: acting sessions can't read any employee record, not even the acted-for person's own. Suggested answer: keep it.
- 3082: the re-verification due list names document types even where the field is hidden. Suggested answer: filter it the same way.
- 3083: HR with a Masked PAN cap can still upload a new version of that document. Suggested answer: refuse uploads below View.
- 3084: the whole-company data export (System Admin) includes the personal-details rows. Suggested answer: keep it as the company's own data portability and say so on the export screen.
- Founder answer (4 Dec 2026): "ok for all" (suggested answers accepted).

Custom objects part 1 questions (builder 2) and the security review, 4 Dec 2026:
- Security review of 776f056a5: owner-model create/edit/delete without keys, titleField repointable to a Special field after publish, title not field-access gated, Confidential needing less than Personal, acting seeing Personal values, the whole-company export reading records directly, unchecked location/department moves. All fixed in a671dc726 with failing-then-passing tests; re-verification before merge.
- 3085: when an admin acts for a person, what of that person's own "follows the person" records? Revised suggested answer (after the review found acting could view): acting can view only what the acted-for person could, never Special, and never write.
- 3086: a menu section listing the custom objects a user can open (GET /objects/available). Suggested answer: yes, in part 2.
- 3087: the plural name defaults to name + "s". Suggested answer: keep the default but show the plural field in the New object dialog.
- Founder answer (4 Dec 2026): "ok for all" (suggested answers accepted).

Report builder design note (`report-builder-design.md`, item 105) questions, 4 Dec 2026:
- 3074: minimum group size. Suggested answer: 5; a company may raise it, never lower it.
- 3075: who builds and shares reports by default. Suggested answer: as the note proposes (HR and System Admins build; sharing follows each viewer's own rights).
- 3076: export cap. Suggested answer: 50,000 rows.
- 3077: a cap on report runs per person. Suggested answer: yes.
- 3078: schedules go only to people inside the company. Suggested answer: yes.
- 3079: a read replica. Suggested answer: not in the first release; a seam for later.
- Founder answer (4 Dec 2026): "ok for all" (suggested answers accepted).

Copilot design note (`copilot-design.md`, plan group 9) questions, 7 Dec 2026 (answers as in the note's last section):
- 3090: the copilot runs on the company's AI and credits; Ask YukthiX help stays on YukthiX's account. Suggested answer: yes.
- 3091: off by default; a System Admin switches it on for the company. Suggested answer: yes.
- 3092: version 1 allow-list per section 4.1 (own leave, attendance, requests, policies; apply / withdraw leave, regularise, raise a request, draft a claim). Suggested answer: yes.
- 3093: no pay figures to the model in version 1. Suggested answer: yes.
- 3094: keep conversations 30 days after the last message (company setting 7 to 90). Suggested answer: yes.
- 3095: YukthiX staff never read copilot conversations. Suggested answer: yes.
- 3096: 30 turns an hour and 150 a day per person, company-adjustable within a range. Suggested answer: yes.
- 3097: only providers that don't train on the data and process in an allowed region (India by default). Suggested answer: yes.
- 3098: in chat apps, confirm only read answers and leave applications; everything else opens the app. Suggested answer: yes.
- 3099: managers may ask who in their team is off, never why. Suggested answer: yes.
- Founder answer (7 Dec 2026): "ok for all", after asking what the copilot is.


## Answer check (7 Dec 2026; founder asked to re-check every recorded answer against the code; founder answers 3100 to 3112, "ok")

Three read-only reviewers checked about 480 answers (2004 to 3099) against test/yukthix-main; main findings confirmed in the code. 0 answers built wrong; 2 answers wrong (2594, 2657), 5 conflicts, 11 stale lines (updated above), plus items to confirm.

- 3100 (2323): the API refuses `notifyUserIds` on the HR apply-for-someone route; only the person applying for themselves may notify colleagues. Built (builder 1, feat/yukthix-answer-fixes, 7 Dec 2026).
- 3101 (2657, wrong): a payslip release date may not be later than the day before pay day; refused when saved, on the pay group and on one month's dates (wage-slip rules). Built (builder 1, feat/yukthix-answer-fixes, 7 Dec 2026).
- 3102 (2541): build it: a new offer letter template starts on "Accepts it". Built (builder 1, feat/yukthix-answer-fixes, 7 Dec 2026).
- 3103 (3074): Headcount and attrition uses the company minimum group setting (`analytics.min_group`), the same as the metric explorer; a company under the minimum sees its own whole-company total but no splits, on both pages. Built (builder 1, feat/yukthix-answer-fixes, 7 Dec 2026).
- 3104 (3097, replaces it): a platform list of approved AI providers, each recorded with no-training terms and processing region; by default any listed provider is allowed; a company may turn on "India only" (then no copilot until an India-hosted provider is listed). The default provider is not India-hosted.
- 3105 (3098): chat-app copilot cards stay neutral (2876): "Leave request, 2 days", never the leave type.
- 3106 (3078): scheduled reports go only to a work email; a recipient without one is skipped and the report owner is told. Builder checks how logins are set up first. Built (builder 1, feat/yukthix-answer-fixes, 7 Dec 2026).
- 3107 (2439): candidate erasure also removes their survey answers, including copies in the bin. Built (builder 1, feat/yukthix-answer-fixes, 7 Dec 2026).
- 3108 (2592): Settings warns when a workplace with 10 or more people has no committee of its own; the lawyer confirms POSH section 4(1). Built (builder 1, feat/yukthix-answer-fixes, 7 Dec 2026).
- 3109 (2577 vs 2594; 2594 wrong): the PPL-33 "my data" export exists. The author gets "private notes I wrote" in their export now; whether the subject must get them is a lawyer question, until then they do not. Built (builder 1, feat/yukthix-answer-fixes, 7 Dec 2026).
- 3110 (2870): the timesheet second approver stays inside timesheet line approvals (not the approvals engine), no while-away handover unless a customer asks.
- 3111 (2360): a one-time recovery code may be used for the salary step-up. Keep.
- 3112 (2510): no real company data exists anywhere yet, so removing the /v2 holiday script was safe.
- For the CA: the PF ceiling ₹25,000 from 17 Sep 2026 still needs an official source; checklist item 56 reworded (FBP claims not taxed until the CA confirms).
- Founder answer (7 Dec 2026): "ok for 3100-3112".

## Plans and billing answers (7 Dec 2026; founder answer "ok for 3113-3136")

Checked against the website (apps/site pricing, calculator, switch pages), the 4 Dec usage-control and company-onboarding briefs, and research on Zoho, Keka, greytHR, Freshworks, HubSpot, Workable, Greenhouse, HackerRank, TestGorilla and the RBI 2026 e-mandate rules. Design note: plans-billing-design.md.

- 3113: HR stays one product at ₹96, everything included. Separate HR app prices only after a website and brand change, with 6 months' notice and no customer losing a feature.
- 3114: an automatic discount when a company holds 2 or more products, shown on the pricing page first. Replaces the 18 Nov "one price for everything" (Hire is per recruiter, Assess per attempt). The name "One" needs a brand decision.
- 3115: wording "Switch to YukthiX One"; never "plan". A refusal says "... is not switched on for your company".
- 3116: Assess is charged per test attempt started, full price; proctoring has no extra charge. Bought attempts end at month end, no rollover; an invitation still open at month end keeps its place into the next month (site promise).
- 3117: pay in advance; the invoice shows the quantities bought, not a list of people.
- 3118: ₹96 per recruiter seat for every company, HR included. Hiring managers who only raise requisitions or review, and interviewers who only give feedback, are free. Posting jobs or moving candidates needs a seat.
- 3119: Service Desk hidden and not charged until its price is on the website.
- 3120: monthly by default, no lock-in; yearly prepay by bank transfer at the same price, no yearly discount (site promise; competitors give 16-20%).
- 3121: staff-recorded bank transfers first; e-NACH ready when paid switch-on opens. Card/UPI autopay only up to ₹15,000 a debit (RBI 2026, above that each debit needs approval), 24-hour pre-debit notice. US dollars through Razorpay international first; Stripe only if India access is granted (invite only). Reverses answer 1971.
- 3122: remove the old plan code, the "Consider upgrading your plan" email, the old candidate limit and staff plan routes; keep the plans table only for the AI usage limit.
- 3123: trial of an extra product: 30 days, once per product.
- 3124: the first-month minimum is charged only for the days live.
- 3125: update PLT-19 in the kit first (HR, Hire, Assess at ₹96, quantities, buy more, payment method, no "plan"), then make it the one live billing page.
- 3126: due 7 days after the invoice date; the invoice email is the first reminder; then on the due date, +3 and +7 days.
- 3127: greytHR switch page said recruiting was in the ₹96. Fixed 7 Dec 2026 (recruiting is Hire, ₹96 a recruiter seat).
- 3128: test attempts are always full price (see 3116); the site fine print says so.
- 3129: one price for every payment method; no card surcharge, no 2% bank discount; remove "no card fee" from the calculator.
- 3130: band pricing, the yearly discount and the ₹799 Service Desk founding offer are retired.
- 3131: lowering numbers: monthly payers from the next month; yearly payers at renewal, no cash refund. Buying more mid-year is charged for the months left.
- 3132: a "one product only" design (Hire-only and Assess-only home, menu and settings in the kit first; users without employee records; the hired handover; adding HR later). Built with billing steps 0b and 2.
- 3133: when a company drops back to one product, the multi-product discount ends from the next month.
- 3134: customers may deduct TDS; record the amount kept back and close the invoice when the TDS certificate arrives, so reminders don't go out wrongly.
- 3135: Hire-only hired handover: a webhook to the customer's HR system plus a download, both keeping the candidate id, with a duplicate check; when HR is added later, "convert to employee".
- 3136: a product the company does not hold is refused by the server (APP_NOT_HELD), not just hidden in menus.
- For the CA: TDS section (s.393 entry 6(iii)) and rate 2% or 10%; SAC code (998314 / 998315 / 997331); place of supply; invoice number at most 16 characters, new series each financial year; credit notes by 30 Nov of the next year; e-invoicing above ₹5 crore turnover; how long to keep billing records. For Razorpay: the e-NACH limit.

## One-product answers (7 Dec 2026; founder answer "ok for 3137-3143")

Design note: one-product-design.md (3132). Code claims spot-checked (offer-builder.dto.ts templateVersionId, recruiter-key.ts, yx-nav.ts:692, growth-screens.tsx:291).
- 3137: each custom object has a "send changes to your webhook" switch, on by default (Public and Internal fields only, never files).
- 3138: a System Admin of a Hire company uses a recruiter seat; an admin without a seat gets a role without recruiting rights.
- 3139: Assess gets its own menu area beside Hire for every company that holds Assess (replaces 2001, "Hire › Assessments").
- 3140: after a product is switched off, its data stays readable and exportable, read-only, for as long as the company is a customer; candidate retention rules keep running.
- 3141: a Hire-only company makes a simple offer: annual CTC plus up to 10 typed lines, with the offer letter template and today's approvals (no Payroll salary template needed).
- 3142: no number limit on free hiring managers and interviewers; they are limited by what they can do (no posting jobs, no moving candidates).
- 3143: buying more mid-year is one bill sent at once for the months left, with the current month counted by days.

## Billing and product-separation gap answers (7 Dec 2026; founder answer "ok for 3144-3163")

From an independent gap check against Stripe, Razorpay, Zoho, Atlassian, Chargebee and HubSpot practice; claims spot-checked (PriceCalculator.tsx:17-24 currency switch, content.ts:101-108 paid extras, plans-billing-design.md:101-103 invoice columns, content.ts:42 contract labour, no product check in jobs/scheduled-sweeps.worker.service.ts).
- 3144: the billing country sets the currency (India = rupees); it locks at the first invoice, staff-only change with a reason; dollar billing waits for LUT export invoices (YX-BILL-16/17), moved into billing part 4.
- 3145: each invoice copies the buyer's name, GSTIN, address and state at issue; a GSTIN change applies forward only; past invoices fixed by credit note plus new invoice; GSTIN format and checksum checked on save.
- 3146: card and e-NACH payers get the tax invoice on the 1st; yearly and bank-transfer payers get a numbered proforma, then the tax invoice (or receipt voucher) on payment; each issued PDF stored once with a checksum, kept at least 8 years; a written-off invoice gets a credit note. CA to confirm.
- 3147: invoice lines for usage, add-on and one-time charges (SMS, storage, AI use, Priority Support, custom work), each with its SAC and unit; a staff one-off invoice with step-up sign-in and a second approver.
- 3148: dispute events mark the invoice disputed, alert staff and pause the unpaid-bill steps; a lost dispute reopens it; overpaid or unmatched money becomes customer credit; cash refunds staff only, with a second approver, a credit note and a reason.
- 3149: count active employments from the joining date; long leave and suspended count; consultants paid that month count (YX-BILL-10); contract labour does not count (sold inside the ₹96); admins see the counted list; the count on the 1st is kept.
- 3150: after HR is switched off, while the company is a customer, every employee and former employee keeps their own payslips, Form 16 and letters.
- 3151: several billing profiles from the start; each product billed to a chosen profile; a separate invoice per GSTIN (YX-BILL-19).
- 3152: closing raises a final invoice, then 30 days read-only with full export, then deletion with a certificate; after non-payment suspension data is kept 90 days, then the same; yearly closure has no refund and use runs to the end of the paid year; one line added to the site fine print.
- 3153: an attempt counts at the first question shown; a retake is a new attempt; an abandoned attempt counts; a proctoring flag changes nothing; a reset for our technical fault is free (with a reason); an invitation carried over counts in the month the attempt starts; practice attempts are flagged and never charged.
- 3154: Assess trials get 50 attempts (staff can change), then "Talk to us" (site fine print changes); HR and Hire trials have no number limit; a second sign-up from the same email domain or GSTIN needs staff approval.
- 3155: read-only stage: no new jobs, test invitations or campaigns, but anything already scheduled still happens; suspended stage: the careers page shows neutral wording, API keys answer 403, webhooks pause. Written as a table per product.
- 3156: a Razorpay virtual account per billing profile, printed on the invoice; the daily settlement report is imported (gateway fees and their GST); unmatched money goes to the console queue.
- 3157: no custom prices ever, only the published multi-product discount; a quote is a dated calculator printout with GST, valid 30 days; PO numbers supported; longer payment terms only by staff exception with a reason and an expiry.
- 3158: yearly payers keep their price for the paid year, including buy-more; renewal notices 30 and 7 days before; the 90-day price notice also goes to billing contacts; rupee and dollar prices change separately.
- 3159: a console Revenue tab: monthly recurring revenue per product and currency; new, more, less and lost; receivables ageing; TDS certificates awaited. Staff billing-view permission only.
- 3160: every scheduled job, outgoing email and webhook checks held products first; a guard test lists every job and fails if one does not check; the product cache is cleared across servers (Redis) or kept at most 15 seconds.
- 3161: a second approver for every write-off, refund, staff quantity below use, or unpaid-bill override longer than 30 days; each audited with the reason and shown to the company's admins.
- 3162: a "Billing" role for every company type: billing view (optionally manage), no recruiter seat, no employee record needed; billing contacts can be any email, confirmed by a link; a bounced invoice email alerts the System Admin.
- 3163: help, Ask YukthiX sources and the integrations list are filtered by held products; each custom object and report records its product and follows the held-products check; emails use the company's brand with the product name in the subject.
- For the CA: LUT export invoices (3144), proforma before payment (3146), invoice record retention (3146).

## DSAR and portals answers (8 Dec 2026; founder "ok for 3164-3188" after a recheck against the code)

Design notes: `dsar-design.md` (3164-3173) and `portals-design.md` (3174-3188). Before sign-off every answer was rechecked against test/yukthix-main; 9 were reworded (marked "reworded"). The design notes are updated to match.

- 3164: the DSAR tracker is off by default (`privacy.dsar.enabled`), switched on by the System Admin; Me › Privacy "Download my data" keeps working unchanged.
- 3165: 30 days for rights requests and 30 for grievances, company settings; the grievance setting is capped at the DPDP Rules' outer limit (lawyer confirms the limits and commencement).
- 3166: no public anonymous request form in version 1; requests come from signed-in channels, or are logged by the privacy officer and verified by a code to the contact on record. Anyone with no channel (a former employee past `alumni.access_years`, a candidate with no link) writes to the privacy officer's contact, which the company publishes on its careers site and portals.
- 3167: responses only through the signed-in download, never in an email body or attachment, kept 30 days.
- 3168: a second person approves erasure, nominee and deceased-person requests and refusals; new keys `privacy.request.handle` and `privacy.request.approve` (added to `access/role-templates.ts`).
- 3169 (reworded): erasure keeps one statutory keep list shared with company deletion (1975), and never erases the record of a person still working here. An erasure request uses the `ErasureService` per-person path without the `special_years` waiting period: only what the law or a legal hold requires is kept. The company's retention periods apply to the automatic sweep, not to a request (DPDP Act s.8(7), s.12(3)).
- 3170: the access pack's "how we use your data" summary is a company text the privacy officer keeps in Settings, not generated.
- 3171: notes others wrote about the person (e.g. private performance notes) stay out of the access pack until the lawyer decides (3109).
- 3172: an employee's Service Desk erasure goes through the HR erasure flow of the tracker, settling the desk's DECISION NEEDED (their name stays while HR keeps the record).
- 3173 (reworded): candidate requests use the existing actions (`POST hiring/data-requests/lookup`, `GET candidates/:id/export`, `POST hiring/candidates/:id/consents/withdraw`, `POST candidates/:id/erase` (refused under a legal hold), `PUT hiring/candidates/:id/legal-hold`) and are only logged and answered in the tracker.
- 3174: the compliance calendar (PTR-02), client switcher (PTR-09) and directory moderation (YX-08) are parked with the partner screens.
- 3175: the cost-per-company screen comes after billing part 3, as a console finance screen.
- 3176 (reworded): one shared `portal_sessions` table for trainer, IC member, chair and referee; the 7 existing portal session tables (alumni, pre-boarding, pay, consultant, desk, staffing client, contractor) stay; vendors use the contractor portal sign-in (3180).
- 3177: an external trainer signs in by a code to the email on their trainer record and sees feedback only as counts and averages; only trainers with an email on record can be invited.
- 3178 (reworded): the POSH IC external member and an outside audit chair get portal access, never staff accounts, with two factors: an email code plus a mobile code by SMS. This needs a working SMS route (the company's or YukthiX's shared account with a DLT-approved template); without one the IC and chair portals cannot be switched on, and Speak-up setup says why.
- 3179: retire `AnonymousCaseScreen` (and its stories, test and known-list entry); the live check page keeps `CheckReportScreen`.
- 3180 (reworded): the vendor portal uses the agency's contacts and the existing contractor-portal code sign-in (`contractor_contacts`, `contractor_portal_sessions`), extended to hiring jobs and submissions. The old plain-text agency token link works until the agency has a contact who has signed in; then the token is cleared.
- 3181: reference checks and the referee questionnaire come with the next hiring work; the link is single-use for 7 days.
- 3182: identity verification is parked until a face-match vendor is chosen.
- 3183 (reworded): the automation notice is a `consent_notices` purpose (`automation`) with its version and text; the candidate's agreement is a `candidate_consents` row (notice, version, source, hashed IP), not `resolveConsentStamp`.
- 3184: the candidate request screen uses the existing alternative-process route (`public/applications/:statusToken/alternative-process`); deletion requests go to the DSAR tracker (3173).
- 3185: of YukthiX's public sites, the status page and developer docs come first (docs cover the 3 read scopes and the per-object `obj.<name>.*` scopes); roadmap, calculators and academy later.
- 3186 (reworded): an outside uptime service probes the public health page and alerts on-call staff, who open the incident in the console with their security key; no automatic incident creation in version 1.
- 3187 (reworded): AI governance comes with the copilot parts. First step: add `copilot` to the console feature list (`platform/features.ts`) so the existing kill switch covers it; the approved-provider list (3104) is the provider registry; a model registry, evals and a promotion gate are new work.
- 3188 (reworded): the phone first run comes with T2-H (2741): mobile OTP, language, notifications, install. Device binding waits for the native-app decision (2741).
- Found in the recheck: `sd_portal_sessions`, `staffing_portal_sessions` and `contractor_portal_sessions` have forced RLS but are missing from the rls-isolation e2e list; to be added.
- For the lawyer: DPDP grievance time limit and commencement date (3165); erasure without waiting period (3169); notes by others in the access pack (3171).

## Proctoring answers (8 Dec 2026; founder "ok for 3189-3203 and fix the bugs first" after a recheck against the code)

Design note: `proctoring-design.md` (docs/yukthix-portals-design). 10 answers were reworded after the recheck (marked "reworded").

- 3189 (reworded): AnalyticsHome (ANL-01), DashboardBuilder (ANL-03) and AskAnalytics (ANL-09) are later report-builder items, not proctoring work; this replaces the 2411 example ("proctoring analytics with the next assessment work") for these three screens; ANL-01 and ANL-09 get added to report-builder-design.md.
- 3190: Ask analytics follows the copilot rules: company AI and credits, no pay data to the model, the model only picks metric, split, filter and period, figures pass the minimum-people guard, refused while acting for someone or in a support session.
- 3191: the candidate app is the existing candidate pages plus a booking step; no new sign-in.
- 3192 (reworded): outside invigilators sign in through the shared `portal_sessions` table as a fifth kind `invigilator` (added to 3176's list); a code to their email on the centre's list; one centre and that day's slots only; never staff accounts unless already staff; they see name, booking and seat, with no candidate photo in version 1.
- 3193 (reworded): when webcam AI review is on (the default "AI-only" and "Record & review" modes) or screen capture is on, the consent screen gets an "AI review" row (webcam pictures and/or screenshots checked by an AI model, provider and country named; a person reviews every flag). The Screen row is corrected to "Screenshots of your whole screen about every minute, and when a rule is broken". The agreement is stored as a `candidate_consents` row with the notice version (as 3183), not only `attempts.consent_at`. No webcam or screen AI review runs on an attempt without that recorded row.
- 3194 (reworded): one retention setting (`asmt.retention`, 30-365 days, default 30) for every recording, ID decision and face record; evidence is kept longer only for an open incident or appeal, or a candidate legal hold (`candidates.legal_hold_at`), which the proctoring and face sweeps and the candidate's own erase must respect.
- 3195 (reworded): one reviewer may clear an identity check; refusing needs a second, different reviewer; the manual identity check moves to the ID review queue; until the face model is installed, "skipped" checks do not enter the queue.
- 3196 (reworded): ID document images are never stored in version 1; the invigilator only marks "ID seen"; storing ID images is parked with identity verification (3182) and needs the lawyer (Aadhaar: masked copies only).
- 3197 (reworded): slots and bookings are new tables; a booking takes a seat with one conditional update; `assessment_slots` takes over the timing role of `drive_sessions` (one slot model, never two).
- 3198: version 1 centres are rooms with internet, covered by the existing offline minutes; a centre server with offline sync is parked.
- 3199: proctor planning covers the company's own proctors; YukthiX-provided proctors are parked.
- 3200: fairness is also shown by centre and by slot, under the same minimum group size.
- 3201 (reworded): new tables get a required company id, forced RLS with the support-session exclusion, and go on the rls-isolation list; the same support-session exclusion is added to the existing `proctoring_events`, `face_enrolments` and `attempts`, with `organization_id` made NOT NULL there after a check for nulls.
- 3202 (reworded): candidate booking in exam-runtime under the per-candidate `MODERATE_ATTEMPT_THROTTLE`; invigilator code and verify in apps/api under `STRICT_AUTH_THROTTLE` and the shared OTP service's send and check limits, so a Redis outage does not remove the code-guess limit.
- 3203 (reworded): invitation tokens are stored as SHA-256 now, as a security fix; resend issues a new token; the walk-in reply returns the token once; the Safe Exam Browser start URL and check stop reading the database token; old tokens hashed by a migration.
- Fix first (before DSAR part 1), found in the recheck: (1) consent screen does not name webcam AI (on by default) or the per-minute screen AI, and the Screen row understates it; (2) consent stored as one yes/no without the notice version; (3) evidence views not audited on two paths (reports candidate detail, attempts-admin events); (4) support sessions can read `proctoring_events` and `face_enrolments`; (5) a candidate legal hold does not stop evidence deletion; (6) invitation tokens in plain text (also in `/start?token=` URLs); (7) the face photo's consent says "to check it is still you" while automatic matching cannot run: say a person compares it until the model lands.
- For the lawyer: no age check before webcam or screen monitoring at walk-in and campus drives (DPDP s.9(3)); which privacy rules apply now to webcam and face data (IT Act SPDI Rules until the DPDP Rules fully commence); Aadhaar copies (3196).

## Copilot chat and name (8 Dec 2026; founder "ok for agent screen" and chose "One bot: Ask YukthiX")

- The floating chat window (launcher bottom right, 386 x 562 window, hidden under 768px) is approved as shown in the 11 kit screenshots. The full /yx/copilot page goes away.
- No "Copilot" name: Microsoft uses it. There is ONE assistant, called **Ask YukthiX**, in the floating window. It answers how-to questions (grounded in help articles, with the feature-request hand-off and the staff answer review kept) and prepares actions (cards, confirm before anything is done). The separate Help-tab assistant is merged into it.
- Help drawer: on desk widths the Ask YukthiX tab opens the window; on phones the merged chat stays in the drawer.
- Same rules as before, whichever is stricter: not shown to staff or while acting as someone, own session only, the company's AI settings and limits apply.
- Internal code names (routes, tables, API paths) keep "copilot"; only visible text changes.
- Name check (8 Dec 2026): founder first asked for "Ask Agent X"; after the check showed other AI-agent trademark filings and an AgentX product, founder kept **Ask YukthiX**. The visible name is one constant, so the lawyer can still change it.
- Founder "add all the 3" (8 Dec 2026), for the later Ask YukthiX parts (after the chat window is live):
  1. **Manager questions about their team** (who is on leave tomorrow, pending approvals, team attendance), only within the manager's existing permissions and reporting line.
  2. **HR questions about company numbers** (joiners this month, headcount, leave taken), only from reports the person can already open; same row limits and redaction as the report builder; never pay figures.
  3. **Approve or reject from the chat** for managers, as a card the manager checks and confirms, calling the same approvals engine; built last because it is the riskiest. Never pay, payroll or offer approvals from chat.
  The rules in the action agent (cards only, own-session, no pay figures, audit of every confirm) carry over to all three.

## Design-live batch 1 (8 Dec 2026)
- 3204: retire three phone screens as duplicates of live designed phone screens: MobileDocumentsScreen (live: PPL-30 MyDocumentsPhone on /yx/me/documents), MobileTimesheetApprovalsScreen (live: PRJ-02 TimesheetApprovalsPhone on /yx/projects/approvals), MobileCustomRequestScreen (live: PLT-05 RequestSheetPhone on /yx/me/requests/new/[id]). Founder: "yes".
- 3205: remove the top-bar "+ New" quick create (reverses 2886 / T2-F item 81). It repeats Home quick actions and Ctrl K, offers only employee request types (nothing for admins), and was not in the original design. Keep the PLT-05 request-type picker where Home or other live pages use it. Founder: "yes" (8 Dec 2026).

## Founder answers (8 Dec 2026, evening)
- 3206: put the new logo (brand direction A, docs/yukthix/brand/logo) on the website and the app now, before the trademark filing. Founder: "now do it".
- 3207 (answers 2132): help-centre writers reach the Ask YukthiX review tab without the feature-requests key. Founder: "give them access".
- 3208: privacy requests from people with no sign-in (former employees, pre-boarding hires) confirm identity with a one-time code to the phone or email on record; DSAR part 3. Founder: "yes".
- 3209: the HR product keeps the name YukthiX HR (not YukthiX People). Founder: "hr".
- 3210: YukthiX Assess is for both companies and colleges. Founder: "both".
- 3211: everything still branded Prudent Hire / Prudent Consulting in the app (root title, candidate header fallback, old sign-in and get-started, error and not-found pages, StaffSidebar mark, job-feed publisher) becomes YukthiX. Founder: "yes make YukthiX".
- 3212: on dark backgrounds the logo is the all-white version (letters, X and dot white): kit Logo tone="inverse". Founder: "in the black background make it white letters".
- 3213: approve the three W-020 email-link page drafts (consent guardian/sourced, survey, unsubscribe; story 'W-020 · Email-link pages'): wire them live and drop the DRAFT label. Founder: "yes looks right".
- 3214: Home keeps the designed layout: the whole page moves together; each column shows its top few items with a "See all" link, no separately scrolling columns (fits the no-page-scroll rule). Founder: "i am also 2" (9 Dec 2026).
- 3215: approve the candidate practice step (story "W-020 · Practice step"): two practice questions before the test, not scored or saved, timer not started, Skip practice; wire it behind the PRC-22 "Try the practice test" button. Fixes first: question 2 sits in the same card as question 1, and question 2 also has Mark for review. Founder: "yes" (9 Dec 2026).
- 3216: build the kit design guard: any change that adds something visible to packages/yx-ui/src/components (a new export, a prop that changes what is drawn, a visible CSS class) must cite a founder answer number or a design ID that exists in the recorded decisions; editing DESIGN-SYSTEM.md in the same change does not count as approval; pure refactors use a "kit-ok: <reason>" trailer that the coordinator reviews. Checks changes from now on; the 12 earlier unrecorded additions (design audit 9 Dec, screenshots in docs/yukthix/review/design-audit-2026-12-09) wait for a separate decision. Founder: "go head" (9 Dec 2026).
- 3217: approve all 12 kit additions found by the 9 Dec design audit, as they are: (1) FilterToggle on/off filter pill with tick, (2) ListRow clickable list row, (3) RowButton, (4) RichTextEditor extra tools (strikethrough, highlight, text colour, font size, quote, code, More formatting), (5) NoticeBar one-line "Secure your account" with hide until tomorrow, (6) x on each chosen multi-select chip, (7) Stepper "4 of 6 signed off" state, (8) tree-table elbow lines, bold parents, "N under it", (9) PdfPages, (10) one-click Approve in Needs your action on Home, (11) DayDate weekday as a small muted label, (12) side panel bold section headers that open and close. Screenshots in docs/yukthix/review/design-audit-2026-12-09. Founder: "all 12 is ok for me" (9 Dec 2026).
- 3218: restore the assessment gaps found by W-022, in this order: (1) W-022c the old per-test settings (availability window, shuffle, release mode, feedback, certificate on/off, IP range, Safe Exam Browser, face check, strike limit) plus Unpublish and Archive, and Sections/Blueprint no longer "Done" with 0 sections; (2) W-022d release or hold one candidate outside an integrity decision, staff download a candidate certificate, and the score chart shows a 0 % score instead of "No data for this period"; (3) W-022e staff set extra time on one invitation, and CSV upload-and-invite. Founder: "yes, 1-2-3" (9 Dec 2026).
- 3219: whether a test added to a drive is listed on the public walk-in page is the company's choice: a company setting "List new drive tests on the walk-in page automatically" (default: off, so new tests stay link-only until ticked), and each test on a drive can still be listed or unlisted from its row menu. Founder: "i want both depends on the situation company will decide how to conduct" (9 Dec 2026).

3220. Chat messages (Teams, Slack, WhatsApp) go to Ask YukthiX first. It answers or prepares the action (chat-safe tools only, 3098; neutral cards, 3105). When it cannot help, or the person asks for a human, it offers "Raise a help desk request" with one tap, which creates the desk ticket with the message. Founder, 9 Dec 2026.

3221. Phone check-in for proctored tests, like Pearson OnVUE (PRC-25 designed screens): the laptop shows a QR code; the phone opens a secure page for that one attempt (no app) and takes the selfie, the ID (front and back, blur check) and 4 room photos, uploaded to the attempt with the same retention; then tells the candidate to put the phone away. A reviewer queue (approve, reject, ask again). Company setting with a per-test choice: no ID check (default), ID checked by a person, or ID check required before the test starts. Webcam fallback when there is no phone. Automatic fake-ID checks by a vendor later. Built after the builders' current jobs. Founder, 9 Dec 2026.

3222. Refines 3221 against 3196: the ID photo is never kept. The phone sends it, a reviewer looks at it during check-in, and it is deleted as soon as they approve or reject (and when check-in is abandoned or times out); only "ID checked by <reviewer> at <time>, approved/rejected" is kept. Aadhaar is accepted only with the number covered (the candidate is told before the photo). Selfie and room photos follow asmt.retention (3194). Founder, 10 Dec 2026.
3223. D-059/D-100 bot check: Cloudflare Turnstile (already built, auth/bot-challenge.ts) is turned on at go-live by setting its keys in server config; off until then.
3224. D-019: no import tool for data from the old SQL Server product unless a live customer needs it; YukthiX starts fresh on PostgreSQL.
3225. D-069: company IP allow-lists do not apply to candidates and outside portals, nor to a phone app until one exists.
3226. D-076: a company's own single sign-on does not count as the second sign-in step yet (the provider's MFA claim is not trusted); a YukthiX factor is still required.
3227. D-082: HR can set a field worker's mobile number; it is used for sign-in only after the person confirms it with a one-time code.
3228. SECOPS-07: technical system logs (system_events) are kept 1 year, then deleted (was 30 days).
3229. SECOPS-06: the outside penetration test stays on the go-live list; when to do it is decided later.
3230. SEC-28: builders build the legal-documents mechanism (versioned texts, acceptance, re-acceptance after a material change) with marked placeholder texts; the lawyer writes the real texts (founder to-do).
3231. PRC-09 big drives: a drive above the size threshold (platform setting, default 1,000 expected candidates) is never blocked; YukthiX support gets an automatic alert with the drive's waves so servers can be prepared. No YukthiX approval step.
3232. PRC-14 proctor pool: companies roster their own proctors now; a paid YukthiX proctor service (YukthiX staff watch candidates for the customer) is a planned future offer, recorded for the billing/plans work; nothing built now and no Request/Buy buttons until then.
3233. Leave law: HR chooses the earned-leave rule per company: OSH Code 2020 s.32 (180 days, 1 per 20, refused leave carries over uncapped, encashment on request) or the old Factories Act s.79. New companies default to the OSH Code; choosing the old rule shows a warning that it may not meet current law. (14 Dec 2026, functional review 01)
3234. Leave build order after e2e green: OSH Code fixes, opening-balance import (CSV), state-minimum warning, then easy wins (balance explanation line, apply leave in Ask YukthiX, election-day quick add, optional Karnataka menstrual leave off by default). (14 Dec 2026)
3235. State leave minimums are verified by us from official sources (India Code, state gazettes and labour department sites); only figures still in conflict go to the CA/lawyer. (14 Dec 2026)
3236. Attendance law fixes (no choice needed): OT rounding per OSH Central Rules r.69, OT on daily or weekly excess whichever is higher (s.27), OT consent recorded, FORM XIV register kept 5 years, face-data consent at kiosk enrolment and erasure on exit, tracking stops at clock-out, per-state hours/OT caps table. (14 Dec 2026, functional review 02)
3237. Biometric machines: direct link for eSSL and ZKTeco (push protocol) and Matrix, plus CSV punch import for any other machine. (14 Dec 2026)
3238. Missing punch: remind the employee next morning; if not fixed in N days (setting) HR resolves. Company setting to auto-close at shift end instead (full shift or half day, HR chooses). (14 Dec 2026)
3239. Late-mark pay cut stays off by default; when HR turns it on show the Code on Wages fine warning and never cut more than 3% of monthly wages. (14 Dec 2026)
3240. Selfie on phone punch: company setting, off by default, employee consent recorded, photos kept a short time (default 90 days). (14 Dec 2026)
3241. Minimum wage, professional tax and LWF figures are collected for all states and UTs from official sources (section, link, last-checked date) and loaded as updatable dated tables; only unclear items go to the CA. (14 Dec 2026, functional review 03)
3242. Payouts: launch with bank and challan files; direct salary/statutory payment through a partner (RazorpayX, Cashfree, ICICI or similar) after launch, once the founder picks and signs the partner. (14 Dec 2026)
3243. One combined CA/lawyer question list (leave, attendance, payroll) is prepared as a Word document now, for the founder to send this week. (14 Dec 2026)
3244. Add voluntary PF (VPF) and the year-end PF/tax true-up. (14 Dec 2026)
3245. Minimum wages: ship the all-state table with source and last-checked date per figure; HR can override their state rate with a reason (audited); the below-minimum warning stays on; a labour-law update service subscription is added later (founder decides when). (14 Dec 2026)
3246. The experience letter is the legal service certificate and is never held: issued on time (about 10 days from exit, figure on the CA list) even with clearance pending; other letters may still be held. (14 Dec 2026, functional review 04)
3247. Pause: new employee status with company-set reasons (sabbatical, long absence, suspension and similar); payroll, leave accrual and access follow company settings; return-to-work tasks on coming back. Also closes EMP-06 and LC-25 sabbatical. (14 Dec 2026)
3248. Partners: one Indian e-sign provider with Aadhaar eSign (Leegality, Digio or SignDesk; founder picks after a price comparison I prepare) and SpringVerify for background checks; the founder signs up. (14 Dec 2026)
3249. Joining-date correction: HR corrects with a reason, a second person approves; once a payroll has run on it, only an arrears-aware correction. (14 Dec 2026)
3250. People API: read-only employee API with company-issued keys plus joiner, mover and leaver webhooks. (14 Dec 2026)
3251. Leave: late-mark penalty can take leave first, then pay; HR chooses, default leave first (leave-feature-matrix Q1). (14 Dec 2026)
3252. Leave: absent days stay loss of pay by default; automatic change to leave from the balance before the month locks is an HR setting (Q2). (14 Dec 2026)
3253. Leave: sandwich rule can apply only above N days, a number per leave type, default no threshold (Q3). (14 Dec 2026)
3254. Leave: the backdated limit (fixed 60 days today, time/leave.service.ts:274) becomes an HR setting, 7-90 days, default 30 (Q4). (14 Dec 2026)
3255. Leave: add quarterly and half-yearly credit (Maharashtra credits casual leave quarterly) (Q5). (14 Dec 2026)
3256. Leave: joiners keep day-by-day pro-rata by default; 'after day X of the month, no credit that month' is an HR setting (Q6). (14 Dec 2026)
3257. Leave: carried-forward leave may expire on a per-type date, off by default, never on leave the law protects (Q7). (14 Dec 2026)
3258. Leave: optional minimum and maximum age on a leave type (Q8). (14 Dec 2026)
3259. Leave: approve from the email with the same single-use link as Teams and Slack, on by default (Q9). (14 Dec 2026)
3260. Leave: keep the six fixed leave reports now; add leave to a general report builder after the build (Q10). (14 Dec 2026)
3261. Attendance: late-mark, early-out and short-hours penalties may take leave first, then pay; all off by default; the 3% cap and warning from 3239 still apply. (14 Dec 2026)
3262. Attendance: attendance month start day per legal entity (e.g. 26th to 25th), default the 1st. (14 Dec 2026)
3263. Attendance: employees may request a shift or weekly-off change through the manager and the roster law checks; defaults 2 requests a month, 24 hours notice. (14 Dec 2026)
3264. Attendance: check-in reminder 15 minutes after shift start, on by default; manager late-arrival digest, off by default. (14 Dec 2026)
3265. Attendance: shift (night) allowance set by HR per shift, optionally by hours worked, fed to payroll; none until HR sets one. (14 Dec 2026)
3266. Attendance: roster upload from Excel with a preview and the roster law checks before saving. (14 Dec 2026)
3267. Attendance: liveness check wherever face is used, on by default; pick a face provider that supports it. (14 Dec 2026)
3268. Attendance: regularisation hard limit and how-far-back limit as settings; today's behaviour is the default. (14 Dec 2026)
3269. Attendance: small attendance-only phone app after the biometric link. (14 Dec 2026)
3270. Payroll: the filing partner also files returns after launch, each return switched on per legal entity by Finance, off by default. (14 Dec 2026)
3271. Payroll: bank account check (penny drop) through the payout partner once signed; typed reference until then; HR picks automatic, manual or both per entity. (14 Dec 2026)
3272. Payroll: build our own Windows USB-DSC signing helper for Form 16/130 before April 2027 (first Form 130 due 15 Jun 2027). (14 Dec 2026)
3273. Payroll: payslips on WhatsApp as a secure link, off by default, HR turns it on, each employee opts in. (14 Dec 2026)
3274. Payroll: load the IT Rules 2026 perquisite and flexi tables (car, house, etc.); HR override with a reason, audited. (14 Dec 2026)
3275. Payroll: EDLI ceiling (ours 15,000): find the official EPFO/Gazette notice first; if it says 25,000, fix and propose arrears for Sep-Nov 2026; if not found, wait for the CA (item 46). Same check for the loan perquisite exemption (ours 20,000; competitors say 2,00,000 from 1 Apr 2026). (14 Dec 2026)
3276. Payroll figures (statutory/payroll-figures-check-2026-12.md): fix now, marked 'to verify', with official notice numbers: EDLI ceiling 25,000 from 2026-09-17 (arrears Sep-Nov proposed); loan perquisite exemption 2,00,000 from 2026-04-01 (Rule 15, IT Rules 2026); September 2026 PF split by days at 17 Sep; September 2026 ECR due 31 Oct; HRA 50% for 8 metro cities from the rented city; employer NPS cap 10% old regime / 14% new regime for private employers. CA confirms; car perquisite table per 3274; gratuity 240-day 5th year waits for the CA. (14 Dec 2026)
3277. Hiring E1: screening and knockout questions; a failed must-have goes to a 'did not meet a must-have' list a person reviews; automatic rejection is an HR setting, off by default. (14 Dec 2026)
3278. Hiring E2: job templates per designation (description, skills, scorecard, pipeline, tests) plus 'copy a job'. (14 Dec 2026)
3279. Hiring E3: job-ad wording check before publishing (Code on Wages s.3(2)); starter word list the company can extend; HR may publish anyway with a recorded reason. (14 Dec 2026)
3280. Hiring E4: staff-added candidates (referral, manual, CSV) get our notice and a consent link; no AI parsing, pools or campaigns until they agree; erased after the 30-day window if no answer (DPDP s.5-6). (14 Dec 2026)
3281. Hiring E5: consent notice translations per version, Hindi first; the record keeps the language shown. (14 Dec 2026)
3282. Hiring E6: hiring watch card with the apprentice band and a vacancy-return export (SS Code s.139), after the gazette check. (14 Dec 2026)
3283. Hiring E7: candidate email replies through a reply-to address per company, reusing the service desk inbound mail. (14 Dec 2026)
3284. Hiring E8: Ask YukthiX for recruiters: read tools first, then confirmed actions; never ranks candidates in chat. (14 Dec 2026)
3285. Hiring E9: careers as an embeddable widget on the company's own site now; full custom domain later. (14 Dec 2026)
3286. Hiring build list also gets: Naukri posting with the customer's own key, bulk resume upload, Zoom interviews. (14 Dec 2026)
3287. Performance E1: when the manager is blocked (POSH complaint), the review, improvement plan, 1:1s and calibration row move to the next manager up or a reviewer HR names (POSH Act s.12(1)(c), Rule 8(a)). (14 Dec 2026)
3288. Performance E2: the data-access pack includes everything the person can already see (goals, shown feedback, shared 1:1 notes, PIPs, disputes); a leaver's performance data is kept 3 years (HR setting 2-8), then anonymised or erased. (14 Dec 2026)
3289. Performance E3: exit after a failed PIP shows an evidence checklist (acknowledged, check-ins held) that warns but does not block, and attaches a frozen copy of the PIP to the exit case. (14 Dec 2026)
3290. Performance E4: outcomes by group (ratings, merit %, promotions by gender, disability) as an advisory panel in calibration and pay review; gender on by default. (14 Dec 2026)
3291. Performance E5: AI writing help for self reviews, feedback and goal suggestions, off by default. (14 Dec 2026)
3292. Performance E6: Slack and Teams notifications through the existing connected apps first; a full bot later. (14 Dec 2026)
3293. Performance E7: goal progress by CSV import first; Jira and Sheets connectors with the integrations work. (14 Dec 2026)
3294. Help desk E1: at a workplace with 20+ workers every grievance goes to the Grievance Redressal Committee (IR Code s.4) unless HR marks the person 'not a worker'; setting grc.worker_rule, default everyone. Committee make-up checks (equal sides, rotating chair, max 10, women in proportion) to be built per M08 C1. (14 Dec 2026)
3295. Help desk E2: company setting 'vigil mechanism under s.177', off by default; when on, the fraud/ethics form offers 'send straight to the audit committee chair'; the outside portal (3178) lets the chair and POSH external member in without a staff login. (14 Dec 2026)
3296. Help desk E3: closed tickets kept 36 months then text and files removed unless legal hold (HR setting 12-96 months); speak-up and POSH cases keep 8 years (M08 Q7), to be built. (14 Dec 2026)
3297. Help desk E4: a person's own named speak-up reports and messages go in their data-access pack, never committee notes or the other side's words; only after the lawyer answers 3171. (14 Dec 2026)
3298. Help desk E5: AI help for agents (suggested reply, summary, suggested category), never on sensitive/private tickets; setting desk.ai.agent_help, default off. Also on the build list: Ask YukthiX reads the desk's own help articles (M08 s.3), article/desk visibility by group or entity, ticket API. (14 Dec 2026)
3299. From the Zoho hands-on check (14 Dec 2026), add all as company settings, off by default: (a) Bradford absence score as a report and warning only, never an automatic penalty, with maternity, POSH and other protected leave never counted; (b) quarter-day leave; (c) leave in hours per type; (d) maximum leave requests per week or month per type -- (a)-(d) go into the Leave build. (e) office vs remote day rule (which punches count as office; any office punch / any remote punch / office hours at least X / most hours / first / last punch); (f) late-night hours tracked separately for pay per location -- (e)-(f) go into the Attendance build. (g) help desk ticket reopens on a poor rating, per desk; (h) password-protected exports with the password sent by email -- later. Notes: docs/yukthix/review/zoho-hands-on-settings-2026-12-14.md. (14 Dec 2026)
3300. From the Zoho hands-on (Part 3), add to the build list, each with a default and an HR setting, off by default where it changes behaviour: (1) custom employee statuses with company reasons (per 3247); (2) employee ID pattern per legal entity (prefix, number width, optional location code; default stays prefix + next number); (3) shift allowance only after N hours worked; (4) automatic shift from check-in time, today only; (5) weekly timesheet minimum/maximum hours, warn or block, per location; (6) hours logged on holidays or leave days: warn / block / allow, default warn; (7) pay in another currency per employee (INR default); (8) pay-change reasons list (hike, promotion, mid-year, adjustment, correction) HR can edit; (9) exit interview questions HR can edit; (10) private document locker, HR sees only count, size cap; (11) learning categories (editable starter list) and learning plans (ordered courses with due dates); (12) Ask YukthiX custom instructions box and allowed roles setting. Skipped: client billing, timers, web forms per service, course discussions/letter grades, overtime from timesheets. (14 Dec 2026)
3301. From the Zoho hands-on (Part 4), add to the build list, each with an HR setting: (1) automatic check-in reminder N minutes after shift start, off by default; (2) attendance.mode assumed_present also by grade and named people (default stays punch); (3) timesheet week auto-submitted at the cut-off, off by default; (4) company documents archived N days after expiry, off by default; (5) transfer, redesignation and promotion in the approval rules editor (default stays one approval step); (6) per-desk on/off switch for each requester and agent notification, all on by default, mandatory ones locked on; (7) managers and department heads may send surveys to their own people, off by default, small-group rule still applies. Skipped: field permissions on leave/attendance/travel forms; per-module IP/geo rules. (14 Dec 2026)
3302. From the Zoho Recruit hands-on (14 Dec 2026), add to the Hiring build list, each with a default and an HR setting, off by default where it changes behaviour, under the consent rule (3280) and the no-auto-reject rule (3277): (1) candidate notes with company note types and free tags (on; masking, retention, erasure apply); (2) job alert emails only to people who ticked 'send me job alerts' (own consent purpose; send window, daily cap, unsubscribe); (3) recruiter sends a shortlist to the hiring manager who answers yes / no / maybe with a logged reason; (4) candidate, application and job triggers in the automation builder, never rejecting; (5) recruiter follow-up tasks with reminders on Recruiter Home; (6) resume inbox address via the 3283 inbound mail, treated as staff-added (notice and consent first, no AI parsing before consent); (7) check and fix parsed fields before saving on bulk resume upload (3286); (8) jobs for a candidate, AI consent only, advisory, off by default, bias-audit rule; (9) careers page and job text translations per entity, English always shown (extends 3281); (10) cooling-off period: no reapplying or referral for N months after the last application, separately for career site, referrals, agencies; (11) attachment categories per record (resume, cover letter...) with mandatory and show-on-career-site / employee-portal flags and per-role view/download. Skipped: US-only compliance, overseas boards, resume-database boosters, auto-rejecting bots, email open-rate tracking, parser field mapping, password candidate accounts. Notes: docs/yukthix/review/zoho-recruit-hands-on-2026-12-14.md. (14 Dec 2026)
3303. From the Zoho Expense hands-on (14 Dec 2026), add to the Expenses build list, each with a default and an HR setting, off by default unless said: (1) block withdrawing a claim once any approver has approved (today claims.service.ts withdraw allows it while still 'submitted'; setting default 'allowed'); (2) flag claim lines dated outside the trip dates with N grace days; (3) per diem line created from the trip legs and city tiers (above the exempt limit stays a taxable perquisite); (4) add 'refuse' to the old-bill setting so GST input credit stays inside the return window (default stays finance check); (5) weekly reminder for saved but unclaimed spends; (6) trip notice window, domestic and international separately, late trips flagged not blocked; (7) office petty cash box with a named holder, top-ups, spends with bills, monthly reconcile; (8) optional attendees on meals and entertainment; (9) 'description required' per category; (10) claim PDF with bills and GST split for the audit file (always available); (11) forex mark-up % (bank mark-up plus GST) on foreign-currency spend; (12) per diem supplements and per-diem-or-actuals per category (default per diem only); (13) WhatsApp for approve / reject / paid, employee opts in. Skipped: VAT reclaim, CO2, ScanSnap, foreign ERP connectors (Tally only on demand), direct bank APIs, Uber/Bolt, live FX feed, custom-field/layout platform, scheduled auto-claims, comment threads, passport travel profile, self-approval, expense AI until real data. Notes: docs/yukthix/review/zoho-expense-hands-on-2026-12-14.md. (14 Dec 2026)
3304. Payroll bugs from the Zoho Payroll code check (14 Dec 2026), Builder 1 next after the pay-figures branch: (a) a missing PT or LWF rule for an employee's state must stop the pay run with a clear message, not give zero silently (calc.ts:293 'if (ptRs)'; states without rules today: PT Kerala, Bihar, Jharkhand, Meghalaya, Tripura, Manipur, Nagaland, Puducherry; LWF Haryana, Kerala, Goa, MP, Chhattisgarh); (b) the monthly statutory bonus must test the 21,000 eligibility limit on the salary rate, not the month's earned wage after loss of pay (calc.ts:328 passes earned('bonusWage'); evaluator.ts bonus()), matching the yearly bonus (payroll.bonus.eligibility_rate_on). Tests for both.
3305. From the Zoho Payroll hands-on (14 Dec 2026), add to the Payroll build list, each with a default and an HR setting, off by default where it changes pay; CA to confirm the items marked (CA): (1) pay day on a holiday per pay group: previous working day (default) / next / no change (A5); (2) employee asks for extra TDS a month, never below the calculated amount (CA: 24Q and Form 16); (3) 'yet to submit proofs' list with a reminder button; (4) payroll liability summary report (net pay, PF, ESI, PT, LWF, TDS owed / paid / due per month and entity); (5) loan perquisite summary and projection report; (6) HR adds a reimbursement claim for someone without a login; (7) bulk salary revision letters (reuse bulk letters); (8) notice banner with an end date on employee pay pages; (9) optional TDS AO code on the legal entity (CA); (10) employer PF share on actual or capped wage, default same as employee (CA); (11) reduced 10 % PF rate per legal entity where the law allows, dated (CA); (12) PF ceiling pro-rated by loss-of-pay days, default off = today (CA); (13) bonus rate locked for the bonus year, changes apply next year; (14) PT and LWF rules for the missing states (D4/D5; CA to confirm each slab); (15) 'director / person with substantial interest' flag on the employee, used for perquisite and tax rules (CA); (16) unused LTA carried to the end of the 4-year block (CA); (17) professional tax off for one employee with a reason (e.g. exempt category); (18) unclaimed reimbursement handling at year end (taxable in the last run or carried, company setting; CA). Skipped: MCP access for outside AI tools on pay data, Giving, Zoho/bank payouts (3242), seven payslip designs, per-module record locking and buttons, separate contractors module, portal on/off. Notes: docs/yukthix/review/zoho-payroll-hands-on-2026-12-14.md. (14 Dec 2026)
3306. From the Zoho People Performance hands-on (14 Dec 2026), add to the Performance build list, each with a default and an HR setting, off by default: (1) goal weight rule none / at most 100 / exactly 100, checked when goals go to the manager (default none); (2) anonymous quick feedback: author hidden from the person, manager and HR, week only (no time), shown only once 3 or more people gave, author revealed only through the existing audited reveal; (3) company feedback categories (default praise and suggestion); (4) leave people on notice or probation out of a cycle, HR can override with a reason (today notice-period people are included); (5) reason and optional file for a skill level raise, audited; (6) tell the person when calibration changed their rating, with the reason and the existing disagreement/dispute route; (7) supporting files on goal check-ins and self-review goal answers; (8) one daily email per reviewer listing all reviews waiting; (9) hike entered as an amount, converted to % (default % only); (10) company names for the 9-box boxes; (11) company words for Goals/KRA, 360 and Hike. Skipped: attendance and leave on the review page (bias against protected leave), potential computed from skills, automatic reopen, final reviewer closing early, monthly rated reviews, blocking upward feedback, look-up-field access and goal field permissions, e-sign on appraisal letters. Notes: docs/yukthix/review/zoho-hands-on-settings-2026-12-14.md Part 5. (14 Dec 2026)
3307. Bug (Zoho Offboarding check, 14 Dec 2026), Builder 1 after the PT/LWF/bonus guard (3304): on a death in service the family letter and the no-dues certificate are issued on the deceased's own record and letters.service.ts afterIssue sends 'Your ... is ready' by bell and email to that person's own login (notifications.service.ts does not skip closed logins). Fix as a guard that is always on: nothing ever goes to a deceased person's account; notices go to the family contact; letters and dues go to nominees or legal heirs. Also fix exit-extras.service.ts:89 storing the company id as entityId. Test both. (14 Dec 2026)
3308. From the Zoho People Offboarding hands-on (14 Dec 2026), add to the Exit build list, each a default plus HR setting: (1) a second HR person confirms a death record before login closes and dues go to nominees (off by default); (2) company-editable exit reasons, each marked voluntary or involuntary (default today's 10); (3) company-editable exit interview form with intro/thank-you text and versions, answers encrypted and HR-only (default today's form); (4) company-editable clearance list: items, owner team, due day from the last working day, overdue reminders, reopen a signed-off item with an audited reason (default today's 5 items due on the last working day); (5) last working day on a week-off or holiday: no change (default) / previous / next working day; (6) HR records a resignation received by email or paper with the file attached, the employee can dispute it (off by default); (7) notices 'clearance complete' to leaver, manager and HR, and 'staff login closes after your last day, use alumni sign-in' (on); (8) exits list shows withdrawn and rejected cases with filters for status, exit type and year. Skipped: custom fields/buttons on exit forms (custom-fields work and 3250 cover it), separate flows per exit type, notice from a person field, hiding the last day until approval, exit date on approval, workflow logs. Notes: zoho-hands-on-settings-2026-12-14.md Part 6. (14 Dec 2026)
3309. Bug (Zoho Learn check, 14 Dec 2026), Builder 1 queue after 3307: learning.service.ts markDone/itemDone block only 'requested' and 'cancelled', so a refused request, declined nomination, no-show, failed or waitlisted enrolment can mark an item done, move to in_progress, complete and get a certificate. Fix: item progress only from 'enrolled' or 'in_progress', with that status filter in the update too. P+N tests. (14 Dec 2026)
3310. From the Zoho Learn hands-on (14 Dec 2026), add to the Learning build list, each a default plus HR setting: wiki side (1) share one article or policy outside via a 1/7/30-day link plus password or email code, stop at once, every open audited, Special-class data never (off); (2) 'public help spaces' switch with a second approver (off); (3) HR starter templates (SOP, how-to, onboarding page) with draft and published; (4) employee 'Saved' list for articles, policies, courses; (5) knowledge activity report, counts only, readers unnamed; (6) audited CSV export of the article list; (7) AI-drafted article summary checked by the author (off); (8) shared tags across articles, courses, policies, company documents. Course side (9) per-course report: status, average progress, per-item completion, started-to-completed funnel, audited CSV; (10) 'not started' reminder N days after enrolment (off); (11) items in order (off); (12) 'show in catalogue' (on); (13) assign named people with a due date, audited; (14) help article or policy as a course item; (15) course rating after finishing (off); (16) signatory name and logo on the certificate. With the test item (2677/3020): (17) attempt limit, default 3; (18) per-question explanation and show answers after submit (off; never for hiring banks); (19) fill-in-the-blank type in the shared bank; (20) must pass to complete (on for new test items). Skipped: custom domain, per-space branding, badges (2603), archived articles in search, print/export block, a second chat or AI, per-person reading tracking, time spent, exam-grade quiz controls, drip release, lesson discussions, public courses. Notes: zoho-hands-on-settings-2026-12-14.md Parts 7, 7b, 7c. (14 Dec 2026)
3311. From the full Zoho People hands-on (employee, manager, organisation, operations, reports, company-wide settings; 14 Dec 2026), add to the build list, each off by default with an HR setting: (1) consecutive-absence alert: absent N days in a row with no leave or regularisation, manager and HR alerted, plus a report; HR can start the existing 'absconding' exit from it, never automatic; (2) absence-pattern (Bradford) score over a set period, visible to HR and the person's manager only, shown with the absences behind it, never used by any automatic rule; (3) saved employee groups by rule (location, department, employment type, grade, designation), membership updates when the person changes, reusable in policies, announcements, forms, surveys and access instead of per-feature pickers; existing pickers keep working; (4) Ask YukthiX company settings: company instructions (tone, extra guidance, checked by the same safety rules) and which roles may use it (default: everyone). Already in YukthiX (checked in code): approval delegation, hide birthday and anniversary, profile change approval, report schedules, masked IDs, sign in again for pay, DKIM/DMARC check, eNPS, nine-box, scheduled full export. Skipped: chat bar, marketplace and FTP, per-form developer API, bring-your-own AI key, wedding anniversary widget, learner notes. Notes: zoho-hands-on-settings-2026-12-14.md Part 8. (14 Dec 2026)
3312. Correction to 3311 item (2): the absence-pattern (Bradford) score is already built in the Leave work as answer 3299 (a) (company setting, off by default, warns at 250, report plus approver warning, never a penalty), so 3311 (2) needs no new work. Builder note for review: a Friday and the next Monday count as two spells. Recruit working screens read 15 Dec 2026 (test job made and fully deleted; no candidate made because the company requires PAN and Aadhaar): nothing new to add; YukthiX already asks for no ID numbers at application, which is kept. (15 Dec 2026)
3313. From the Zoho Expense working screens (15 Dec 2026), add to the Expenses build list, each off by default with an HR setting: (1) spend budgets per category, department, cost centre or person for a period, warn at a set percent (default 80) and optionally block new claims when used up (default warn only); finance and the manager see budget vs actual; (2) itemize one bill across categories (e.g. hotel = room + food + laundry), each line with its own GST and policy check, total must equal the bill; (3) bulk add several spends in one grid and save together, each line checked as if added alone. Already in YukthiX (checked in code): future-date warning, batch reimbursement, card import and matching, approval delegation and out-of-office, ready expense reports. Skipped: submitter picks the approver, self-approval. Notes: zoho-expense-hands-on-2026-12-14.md working screens. (15 Dec 2026)
3314. From the Zoho Payroll demo pay run (15 Dec 2026), add a wage-payment deadline warning on regular pay runs and on the payroll dashboard: deadline from the rule pack (Code on Wages: by the 7th of the next month for monthly pay, the 10th where the establishment has 1,000 or more workers; CA to confirm in the statutory check), shown when the run's pay date or today is past it; warning only, never blocks; company setting for a stricter day. Reuse the working-day logic of lifecycle/exit-rules.ts wagesDueBy. Already in YukthiX (checked in code): missing-PAN warning on the run, withhold and skip a person, reopen or void with a reason, accounting export, payslips after payment. Notes: zoho-payroll-hands-on-2026-12-14.md fifth pass. (15 Dec 2026)
3315. From Zoho Analytics (HR sample workspaces only, 15 Dec 2026), add to YukthiX reports: (1) workforce metrics: hires, net growth rate, retention rate, early turnover (people who leave within their first N months; N a company setting, default 6); (2) the same period last year beside every metric tile and report figure, with the change; (3) breakdowns by age band and length of service, bands a company setting, small-group hiding as in metrics/shown-sets.ts; (4) Ask YukthiX builds a report from a plain-words question, always showing how it read the question (measure, filters, period, breakdown) for the person to correct before the figures are trusted, only within the person's report access, using the Ask YukthiX key. Already in YukthiX (checked in code): headcount, exits, attrition and voluntary attrition; department, grade, location and gender breakdowns; custom and scheduled reports; birthday and work-anniversary lists. Notes: docs/yukthix/review/zoho-analytics-hands-on-2026-12-15.md. (15 Dec 2026)
3316. From the Zoho Analytics create-and-delete pass (15 Dec 2026), add: (1) metric alerts: HR sets a rule on a metric (for example monthly attrition above 3 percent), checked daily, notifying only people whose access already shows that figure, small-group hiding kept, off by default, company setting; (2) written findings under charts: plain sentences worked out from the figures (largest share, highest vs lowest, change), no AI needed, never naming a group too small to show. Already better in YukthiX (checked in code): each scheduled recipient's copy is built with their own access by default (library/report-schedules.service.ts), row limits come from access scope instead of a hand-typed rule, CSV and Excel export, rows behind a figure. Skipped: auto-built dashboards from a table (Zoho's output was mostly meaningless). Notes: docs/yukthix/review/zoho-analytics-hands-on-2026-12-15.md second pass. (15 Dec 2026)
3317. From the Zoho Analytics alert form and its Recruit and greytHR samples (15 Dec 2026), add: (1) exit insight: attrition by leaving reason (from lifecycle/exit-dto.ts reasonCode) and length of service at exit as report breakdowns, plus a 'regrettable exit' tick HR sets on the exit case (feature off by default, company setting; never shown to the leaver); (2) job filling: days to fill per job (opened to filled) and idle openings with no candidate activity for N days (company setting, default 14), beside the existing pipeline analytics; (3) leave utilisation (days taken vs entitled, by leave type) and headcount on probation as metrics; (4) for the 3316 metric alerts: 'only alert if the result changed' and a chosen check day and time. Small-group hiding (metrics/shown-sets.ts) applies to every new breakdown. Already in YukthiX (checked in code): hiring funnel, time to hire, hires by source, per-job conversion, late arrivals. Skipped: alert delivery to Slack, Teams or webhooks. Notes: docs/yukthix/review/zoho-analytics-hands-on-2026-12-15.md third pass. (15 Dec 2026)
3318. From Zoho Sign (settings read 15 Dec 2026), add to YukthiX letters: (1) every letter waiting for acceptance (not only offers) gets automatic reminders every N days and an accept-by date; when the date passes HR is told and the letter shows as overdue (company settings, defaults every 3 days and 14 days; offers keep hiring.offer.expiry_days); (2) the one-time code for accepting a letter can also go by SMS to the person's verified mobile (company setting; email stays the default; same OTP rate limits). Already in YukthiX (checked in code): company DSC signing and signed-PDF check, I accept plus one-time code with a sealed acceptance copy and certificate page, accept or decline, public verify page, offer expiry, bulk offers and offer reminders, Aadhaar eSign seam. Skipped: several signers in order; blockchain and long-term archival time stamps. Notes: docs/yukthix/review/zoho-sign-hands-on-2026-12-15.md. (15 Dec 2026)
3319. From Zoho Connect (settings read 15 Dec 2026), add to YukthiX Engage: (1) events: a post kind with date, time, place or online link and Going / Not going / Maybe replies, an optional seat limit and reply-by day, shown in the feed and the company calendar, with a reminder the day before to people going (closes 2663); (2) repeating surveys every month or quarter, plus automatic onboarding surveys after joining (N days, default 30) and exit surveys when a resignation is accepted (closes 2664); (3) ideas box: staff share ideas, others upvote, HR sets a status (new, under review, planned, done, not now) with a reply; anonymous posting is a company setting, off by default, and moderation and blocked words apply as in the feed; (4) ask-leadership Q&A sessions: HR opens a session with a start and end, staff post and upvote questions, the named leaders answer in writing, unanswered questions are listed when it closes; anonymous questions are a company setting, off by default; (5) interest groups people ask to start, HR approves, people join freely, each with its own feed space; company setting, off by default (closes 2662). Already in YukthiX (checked in code): announcements with audience, pin, schedule, email, must-acknowledge and reminders; moderated feed spaces with blocked words and reports; kudos badges; birthday and anniversary wishes; polls; anonymous eNPS / pulse / engagement surveys with a smallest group; policy acknowledgement per version; help articles. Skipped: points and leaderboard (2667 stands), forums, team chat, tasks, custom apps, dynamic group rules. Notes: docs/yukthix/review/zoho-connect-hands-on-2026-12-15.md. (15 Dec 2026)
3320. From Zoho Shifts (hands-on 15 Dec 2026 in the founder's demo login), add to YukthiX Attendance / roster: (1) punch reminders: when a rostered shift started N minutes ago with no clock-in, or ended with no clock-out, remind the person, and alert the manager after a further N minutes (company settings, defaults 15 and 30 minutes; in-app and push only, once per shift); (2) staff availability: people mark recurring or one-off times they cannot work, changed at least N days ahead (company setting, default 7); the auto roster respects it and a manager placing a shift over it sees a warning (not a block); (3) give away a shift: offer a shift to any colleague who meets the shift's licence and rest rules, or drop it at least N hours ahead (default 24); a colleague picks it up and the manager approves through the approval engine like swaps (company setting, off by default); (4) clock-in window (no clock-in more than N minutes before the shift, default 30) and auto clock-out N hours after the shift end (default 4), both company settings off by default; an automatic clock-out is flagged for the manager to check and never counts as overtime by itself. Already in YukthiX (checked in code): shifts, patterns, publish, copy week, auto roster, open shifts, swaps with colleague and manager approval, rest / consecutive-day / night-work guards, licences with expiry, geofence, kiosk, late mark, missed-punch regularisation, overtime plans, comp-off. Skipped: labour cost on the roster and planned-vs-worked report; punch rounding (Indian hours use actual time). Notes: docs/yukthix/review/zoho-shifts-hands-on-2026-12-15.md. (15 Dec 2026)
3321. From Zoho Desk (settings read 15 Dec 2026), add to YukthiX help desk: a setting "Reopen the ticket on a bad rating", off by default. When on, a rating of Poor or Very poor (CSAT 1-2) on a solved ticket reopens it, tells the assigned agent and the team lead (the existing low-rating alert stays), and records the reopen in the ticket history. It is set per desk by HR or the desk admin. A closed ticket is never reopened; the rating starts a follow-up instead. Skipped: Blueprint-style process flows (YukthiX lifecycles cover it).
3322. From Zoho Bookings (settings read 15 Dec 2026), add to YukthiX interview self-booking, each a company hiring setting with a default: (1) buffer after each interview (default 15 minutes, 0 to 60) and an optional buffer before (default 0), counted per panelist when slots are built; (2) minimum notice before a slot can be booked (default 4 hours, replacing the fixed 60 minutes in booking-slots.ts) and how far ahead a candidate can book (default 14 days); (3) a cut-off for the candidate to reschedule or cancel (default 4 hours before; inside it the page says to contact the recruiter); (4) a limit on interviews per interviewer per day (off by default; full interviewers drop out of slot building), and a No-show mark on an interview (recruiter or panelist), which records it in the candidate timeline and can send a message to the candidate (off by default). Workerly: nothing to add; the contract-labour module covers the employer side and agency rate cards are out of scope.
3323. From Zoho People (Performance and Offboarding, demo hands-on 15 Dec), add to YukthiX two configurable rules: (1) review cycle eligibility rule 'People serving notice' - Skip (default) or Include, set per cycle by HR; a person with an accepted resignation whose exit date is still ahead is left out with the reason 'serving notice' in the pre-flight list, like new joiners under the months cutoff (today they get the rule included and a full review, performance/review-rules.ts eligibilityFor); (2) company setting 'If the last working day falls on a weekend or holiday' - Keep as is / Previous working day (default) / Next working day, using the person's holiday calendar; applies to the standard last working day from the notice period (lifecycle/exit-rules.ts standardLwd), never makes anyone serve longer by default, and HR can still edit the date. Skipped: monthly continuous review, mandatory self-review document, manager raising a resignation for a reportee.
3324. From Zoho Learn (People LMS) and Zoho Connect (demo hands-on 15 Dec), add to YukthiX, each a default plus HR setting: (1) managers enrol their own reportees on a published course with a due date, audited, counted in the same reports and reminders as HR assignments (company setting, on by default; today assigning needs learning.manage, learning-assign.service.ts); (2) per course, an optional test before and after (off by default) using the shared assessment engine, the course report shows each person's before and after score and the average change; (3) per course, an optional manager rating N days after completion (default 30, off by default): the manager gets a task to rate 1 to 5 whether the person uses what they learned, with a note, shown in the course report; (4) announcements: 'pin until' date, after which the pin drops off by itself (today a pin stays until removed, engage/announcements.service.ts). Skipped: course cost per learner (budgets exist), blended course type, disable comments per post, convert or move posts, gamification (2667 stands).
3325. From Zoho Sign (demo hands-on 15 Dec: test document sent only to the founder, recalled, deleted), add to YukthiX letters, each audited with an HR setting: (1) recall an issued letter that is not yet accepted, with a reason; the person sees it as recalled and can no longer accept it (today only drafts can be discarded, documents/letters/letters.service.ts discard; offers keep their own withdraw, PPL-15); (2) extend the accept-by date of a waiting letter, working with the reminders in 3318; (3) upload a scanned paper-signed copy against a letter, virus-scanned like other files and marked 'signed on paper'. Skipped: correcting a document after sending (recall and reissue instead), witness and in-person signer roles, several signers in order (3318 stands), payment and formula fields.
3326. Plans and apps (parked work, yukthix-plans-and-apps-parked): founder liked the Zoho pattern (15 Dec 2026). Features outside a company's plan stay visible but locked, with a short 'available in <plan>' note and an upgrade or ask-your-admin link, instead of being hidden. Details to settle when the plans work starts: which roles see locked items (admins and HR only, never employees), locked items never show data or counts, and a company setting to hide locked items. Seen in Zoho Desk automation, Sign editions and People editions.
3327. Several signers in order, small version (founder, 15 Dec 2026, from Zoho Sign; replaces the 'several signers in order' skip in 3318). Per letter template, off by default: after the company signs (approval and DSC as today) and the person accepts (I accept plus one-time code as today), up to 2 more signers sign in a fixed order set on the template, for example a guarantor on a service bond, a witness, or a second company signatory. Each extra signer is named by HR when the letter is issued (name, email, mobile, role label), gets an email link only when the one before has signed, and signs with I accept plus an email one-time code (same rate limits); they see only that letter, never anything else in YukthiX. Each signature is added to the sealed acceptance copy's certificate page (name, role, time, IP, method); the issued file is never touched. A decline at any step stops the letter and tells HR, with the reason. Reminders, accept-by date, recall and extend (3318, 3325) apply to every step. Extra signers are external people: their details are kept only with the letter, under the same retention and erasure rules. Skipped: in-person signing on HR's device, parallel signing, more than 2 extra signers, signer-filled fields.
3328. Rich text everywhere it fits (founder, 15 Dec 2026, inspired by Zoho's full editor in every long text box). (A) Where: every long, document-like box uses the kit RichTextEditor (packages/yx-ui/src/components/editor.tsx, Tiptap; today only 14 screens use it, about 199 use plain TextArea): job descriptions, goals and check-ins, review and feedback comments, PIP plans, course and module descriptions, case, candidate and interview notes, email and letter texts, exit interview answers, survey long answers, help and policy text. Stay plain: short reasons (reject, decline, withdraw), one-line notes, anything sent by SMS or WhatsApp, and values that feed payroll, statutory files or exports. A kit rule (in the design system) plus a guard test lists which fields are rich and fails a new long-text TextArea that is not on the plain list. (B) New editor tools, each in the kit first: (1) simple tables (insert, add or remove rows and columns; no merged cells); (2) paragraph and heading alignment left, centre, right; (3) @mention: type @ to pick a colleague, only people the writer is allowed to see (same scope as the people picker), the person gets a notification with a link, no mention of people outside that scope ever resolves; (4) emoji picker; (5) pasted or dropped images: uploaded as files, virus-scanned before showing, size and type limits as attachments, never remote image links (tracking pixels). (C) Safety: one shared server cleaner (today service-desk/rich-text.ts cleanHtml and htmlToText) moves to a shared place and its allow-list grows only for these tools (table tags, a fixed text-align class, a mention tag with a person id, an image tag that points only to YukthiX files); everything is cleaned on save; exports, search, emails' text part and SMS use htmlToText. Existing plain text stays valid (shown as paragraphs); no bulk rewrite of old data. Skipped: font family, merged table cells, embedded video, file embeds inside text.
3329. Rich text, more tools (founder, 15 Dec 2026; adds to 3328 and removes its skips): in every RichTextEditor, wherever the editor is used: (1) font choice from a fixed company-safe list (default font plus about 6, including Noto Sans so Hindi, Telugu, Tamil and other Indian scripts show correctly; a serif and a monospace), applied as a fixed class, never free font names or downloaded fonts; emails and PDFs fall back to the nearest safe font; (2) tables gain merge and split cells; (3) embedded video: either a video file uploaded to YukthiX (virus-scanned, size limit, played by the YukthiX player) or a link from an allow-listed provider (YouTube via youtube-nocookie.com, Vimeo; company setting can switch providers off) shown in a sandboxed frame with no access to YukthiX; any other link stays a plain link; in emails and exports a video shows as a link; (4) files placed inside the text: a file chip (name, type, size) linking to a YukthiX file, virus-scanned before it can be opened, same type and size limits and the same access rules as the record it sits on. The shared server cleaner allows only these exact forms. Each tool is added to the design kit first with positive and negative tests.
3330. Founder (15 Dec 2026): drop embedded video from 3329 point (3). The editor has no video: no uploaded video player and no YouTube or Vimeo frames; a video link stays a plain link. Font choice, merged table cells and files inside text (3329 points 1, 2, 4) stay.
3331. Build order (founder, 15 Dec 2026): when builders restart, the editor work (3328, 3329 as cut by 3330) goes first, before the other Zoho items. Builder 2 first finishes its open Leave branch (3299, post-merge checks), then the editor work goes to the first free builder. Order inside it: kit editor tools (tables with merged cells, alignment, font list, emoji, @mention, pasted images, files inside text) with the shared server cleaner and Storybook stories and P+N tests; then the guard test and the switch of long-text boxes to the editor, area by area.
3332. From Zoho People customisation (founder, 15 Dec 2026). Already in YukthiX (checked in code): custom fields, custom objects with packages and public API, request types (company forms with approval routes and versions), permission profiles with field rights, role templates (HR, payroll, hiring, desk, facility, integrations admin), field access preview, per-user effective access (access/users/:id/effective), workflows and automations with the Why panel, rule-based user groups. Add, each off by default: (1) custom buttons: a System Admin adds a button to a record page (employee, case, custom object record) that starts a chosen published workflow (new 'manual' trigger in workflows/definition.ts) for that record; who sees it is set by permission profile and the clicker must still be allowed to open the record; optional 'Are you sure?' text; every click audited with who, when and the run id; the run follows the clicker's rights, never more; (2) web forms: a public link or website embed that creates a custom object record or a request type entry; spam check (rate limit plus challenge), files virus-scanned before anyone opens them, consent and privacy text required (DPDP), an end date or response limit, no login; every entry lands as 'to review' and HR accepts or rejects before it becomes real data; no lookups of company data on the public form. Reverses the 3300 skip of web forms.
3333. Founder (15 Dec 2026): competitor research stops; build now. No more competitor passes unless the founder asks. Queue: Builder 2 finishes the Leave branch (3299 plus post-merge checks), then the editor (3328-3331), then the other Zoho items by area as in zoho-decisions-status.md, with custom buttons and web forms (3332) after the editor. One builder at a time under the weekly budget lines.
3334. Founder (15 Dec 2026): build every decision from the research one by one, each merged before the next starts. Order and builder split: zoho-decisions-status.md 'Build queue'.
3335. Absconding start (founder, 15 Dec 2026): HR starts the absconding timeline, never the system. Remove the automatic start from attendance absences in lifecycle/exit-extras.service.ts abscondingSweep (keep the sweep for the steps of timelines HR already started). The consecutive-absence alert (3311 (1)) tells the manager and HR after N absent days in a row with no leave or regularisation, with a link to start the timeline; HR checks first (illness, accident, attendance error). Builder 2 does this in the Attendance build.
3336. Founder (15 Dec 2026): build everything first, then check. YukthiX Assess is added to the build queue: (1) the 4 designed proctoring screens not live yet (AnalyticsHomeScreen, AskAnalyticsScreen, DashboardBuilderScreen, CandidateAppScreen; design-live-guard.known.json) go to Builder 1 right after the rich text editor; (2) the certification-style features (exam owners, paid booking, YukthiX proctor service; decisions 1335, 3232) are no longer waiting for a customer: the parts that need no payment come after the Builder 1 queue, the paid parts go with the plans and billing work. The full walk of Assess as every role (recruiter, proctor, invigilator, candidate) and the tracker update happen after all building, with the rest of the checking.
3337. Founder (15 Dec 2026): full deep competitor research on exam and proctoring now (not after the Monday reset), to see how strong YukthiX Assess is and what is missing. Builds on the Sept 2026 research (design/research/research-proctoring.md, pricing-exam-proctoring.md, pricing-assessment.md, T06-T08). Groups: A hiring assessment platforms, B proctoring vendors, C certification and test-centre networks plus HR suites' assessment parts, D YukthiX Assess today from the code; one shared feature checklist so the tables line up; then one strengths-and-gaps report with a suggested build list for the founder to choose from. Public pages, help centres, release notes, reviews and demo videos only: no sign-ups, trials, forms or logins. Output files assess-deep-*.md in reference/competitor-notes.
3338. Founder (15 Dec 2026), on the Assess deep report (assess-deep-REPORT-2026-12-15.md section 8): build in this order, starting Monday 21 Dec 2026 (after the weekly reset), one item at a time, each merged before the next: (1) all of A (A1-A13, fixes to what we have); (2) B1 starter content library, B2 data kept in India, B3 load test for large drives with a published figure, B5 project and repo coding tasks, B7 aptitude and cognitive tests then personality with norms; C2 live phone camera, C3 audio checks, C6 Aadhaar / DigiLocker ID check, C7 publish our trust facts; (3) then D (certification parts without payment; paid parts with billing, as 3336). Not now: B4, B6, B8-B12, C1, C4, C5, C8-C10, E (government exams). B2 and B3 need the founder's hosting choices; B4 ISO is a process the founder runs, not code.
3339. Founder (15 Dec 2026), from the five-sites check (assess-five-sites-2026-12-15.md, AI-Proctor): take two ideas into the Assess list from Monday. (1) A4 changes: face match runs on the candidate's device (in the browser); the face photo and face data never leave the device, only the match result and its score are sent; the same model checks the selfie against the ID photo before start. Licence of the model must allow this. (2) New A14: three named exam modes per test - Locked down (Safe Exam Browser required, which the per-test settings already support, plus full screen, no copy or paste and tab-switch blocking), Watch only (no lock, everything recorded and flagged for review) and Open book (no lock, notes and outside pages allowed, still camera and ID checked); each mode sets sensible defaults for the existing proctoring settings, the company can change them, and the candidate sees the mode on the consent and ready-to-start pages. Built from the kit; positive and negative tests. Order: A4 and A14 stay inside the A block (A1-A14).
3340. Founder (15 Dec 2026): add the lockdown blocked-app names to A14. From assess-lockdown-blocked-apps-2026-12-15.md: (1) add macOS rules (bundle identifiers) to the SEB config, which today blocks on Windows only, for the apps already blocked plus the new ones; (2) add the 21 new names (remote access, screen recorders, virtual cameras, messaging and meetings, AI desktop apps such as ChatGPT, Claude and Perplexity, AI cheating tools such as Cluely, VM products), with each Windows name tested on a real machine before it goes in, and no low-confidence generic names (for example pmodule) that could kill unrelated programs; (3) the blocked list becomes a company-editable list with our default, so new tools can be added without a code change. What SEB cannot catch (hidden overlays, renamed tools, second devices) stays with C1 for later.
3341. Founder (15 Dec 2026): add C1a overlay detector to the Assess list, right after C2 and C3: a small helper app for Windows and Mac (a cut-down C1) that the candidate runs with the test. It finds windows hidden from screen capture (Windows display affinity, Mac window sharing state), always-on-top see-through windows and programs by publisher signature, not only by name, so renamed tools are still found; it reports to the test as integrity flags for human review (never an automatic fail). Testing against real tools (Cluely and similar) happens on a separate test machine that the founder or the team sets up; Claude does not download or install those tools. Marketing stays honest: we may say 'detects hidden AI overlay windows on Windows and Mac' only after it is built and tested, we publish what we catch and what we do not (inside C7), and never 'cheat-proof'. Second devices are handled by C2, C3, gaze, timing and B9 signals, not claimed as blocked.
3342. Founder (15 Dec 2026), for the Assess list: (1) hosting is decided later, so B2 is built as code only: settings and checks that keep every file, backup, search index and log in one chosen region, the region named in config, a startup check that refuses a non-India region for Indian companies, and the sub-processor list; no real servers yet. (2) B3 drive size: YukthiX promises 5,000 candidates taking a test at the same moment; the load test runs above that (for example 6,000 to 7,500), on a staging setup, and we publish 5,000 once it passes; it can be raised later.
3343. WhatsApp (16 Dec 2026): no WhatsApp for now. Payslips on WhatsApp (3273), WhatsApp approvals (93) and the WhatsApp half of 52 stay waiting; email and phone push only. Help desk WhatsApp (already built, company's own account) is unchanged.
3344. Receipt reading (16 Dec 2026): use our own PaddleOCR worker (apps/ocr-worker), no outside vendor and no AI credits; a company setting, off by default; answer 98 is done by turning it on in production and adding the setting.
3345. SMS (16 Dec 2026): YukthiX's own default route is an Indian DLT gateway (MSG91 or similar) through the existing generic SMS connection; YukthiX registers its sender ID and templates on DLT once; a company may still use its own SMS account. Founder to-do: DLT registration and the gateway account.
3346. Face match (16 Dec 2026): our own open face model on our servers (and on the device for Assess A4), with a licence that allows paid commercial use, checked before use; no outside face vendor; answer 3182 no longer waits for a vendor.
3347. Phone app (16 Dec 2026): build the store app now, in this build (Android and iOS): attendance first (punch with background location for field staff, offline punches, device binding 3188, biometric unlock), then self-service screens; it reuses the web app's screens and API.
3348. Points and leaderboards (16 Dec 2026): no points, as 2667; recognition stays; answer 91 and gap K3 (punctuality board) are dropped.
3349. Signing and background checks (16 Dec 2026): launch with click-and-SMS-code acceptance; the founder collects price quotes from Leegality, Digio, SignDesk and SpringVerify, and the chosen ones are connected before the first customer who needs them (3248 stays waiting until then).
3350. Phone app (founder, 16 Dec 2026; adds to 3347): build for both Android and iOS; every screen fits every phone and tablet size: small phones (320 wide) to Pro Max, foldables folded and open, iPad mini to iPad Pro and Android tablets; portrait and landscape; safe areas (notch, home bar); system text up to 200%; touch targets at least 44 px; tablets get a wider layout, not a stretched phone. Tested by a size matrix on every phone and tablet screen, Android emulator and iOS simulator.
3351. Phone app quality bar (founder, 16 Dec 2026): security to OWASP MASVS v2 L2 plus resilience, checked with the OWASP MASTG tests (hardware-backed keys, device-bound sign-in, no cleartext, certificate pinning with backups, screenshot block on pay and ID screens, integrity checks, MobSF scan clean); positive and negative tests on every screen on Android and iOS, offline and failure cases, crash-free runs, measured speed budgets; modern design from the kit following Apple and Material guidelines, WCAG 2.2 AA, screen readers. New screens are shown to the founder before they are built.
3352. Security scanners (founder, 16 Dec 2026): after the builders finish their current work, add to the automatic checks on every change: CodeQL and Semgrep code scanning, a Trivy container and dependency scan, and an OWASP ZAP attack scan of the running app. Serious findings fail the build. Then a second full security review of everything added since 25 Nov; an outside penetration test before launch. Founder to make the GitHub repository private.
3353. Phone app screens (founder, 16 Dec 2026): the 8 new designs are approved (phone link waiting/approved/lost, fingerprint or face unlock and not recognised, offline check-in waiting/none/too old). Final screens show the app header and footer: signed-in screens inside the app shell with the bottom tab bar; first-run and unlock screens with the first-run header and step footer.
3354. Open YukthiX: integrations (founder, 16 Dec 2026). Customers connect any tool themselves. Build all four, each off by default and turned on per company, always following each person's own access rights (RLS, field access, scopes), audited: (1) a full public API for every module including hiring (ATS) and proctoring: OpenAPI spec, versioned, OAuth2 client credentials plus API keys, scopes per module, rate limits, audit log (extends 3250 People API); (2) a reporting feed for Power BI, Tableau and Excel (OData v4, their built-in connectors) plus an optional scheduled export to the customer's own data warehouse; (3) a YukthiX MCP server (remote, OAuth) so Claude, ChatGPT and other AI tools read data and prepare actions, every change confirmed by a person; (4) the existing webhooks and Zapier for the rest. Pay data: the company decides separately for the API, the BI feed and MCP, each off by default (replaces the 14 Dec 'no MCP on pay data' in 3305). Specific tools (Tally, banks, devices, ERP) are added when customers ask.
3355. Integrations widened (founder, 16 Dec 2026; adds to 3354): (1) not only Power BI and Tableau: any reporting or BI tool must be able to connect, through open standards: OData v4 (Power BI, Excel, Tableau, Qlik, SAP Analytics), a REST and JSON API with CSV feeds (any tool), a Google Sheets and Looker Studio connector, and scheduled exports to the customer's own warehouse or storage (Snowflake, BigQuery, Redshift, Databricks, PostgreSQL, Amazon S3, Azure Blob, Google Cloud Storage), which Looker, Metabase, Superset, Zoho Analytics, Domo and the rest all read. (2) The company decides exactly what data goes out: per connection (API key, BI feed, MCP client, export), per module, per data set and per field, with masking of personal fields; everything off until HR turns it on; a 'data leaving YukthiX' page lists every connection and what it can see; every pull audited. (3) Hiring: post jobs to many job boards, not only LinkedIn and Indeed (built): Naukri, foundit (Monster), Instahyre, iimjobs, hirist, Shine, Apna, WorkIndia, Cutshort, Wellfound, Glassdoor, plus Google for Jobs and an XML job feed (built) for any other board; applications flow back into the ATS with the source recorded; each board connected per company with its own account. Also connect video interviews (Zoom, Google Meet, Microsoft Teams), background checks and assessment tools through the same open API.
3356. Company brand kit (founder, 16 Dec 2026): one place in Settings where each company (and each legal entity it has) sets its letterhead and brand once, and every document and page YukthiX makes uses it: header and footer images or a Word letterhead, logo, brand colour, registered address, CIN, GSTIN, authorised signatory with signature and company seal images (used only with the signer's consent and audited). Used on: offer, appointment, experience and relieving letters and every letter template; payslips, Form 16 and statutory forms where the law allows; learning certificates; PDF and Excel reports and exports; emails; the careers site and job posts; the candidate and proctoring pages; the phone app's sign-in and splash; documents shared outside. The app screens show the company logo but keep the YukthiX design colours (accessibility and contrast). Uploaded files are checked (type, size, virus scan). Already built and reused: company logo, email branding, Word letter templates that keep their own letterhead, certificate logo.
