# Attendance / Time: research for the functional review (14 Dec 2026)

Scope: what the main Indian HR products do for attendance, and what Indian law requires as of Dec 2026.
Method: public web pages and help centres only. No sign-ups, logins or forms. The central legal texts (OSH Code 2020, OSH Central Rules 2026 G.S.R. 345(E), Code on Wages 2019, DPDP Act 2023) were downloaded and read directly. State Shops & Establishments (S&E) figures come mostly from law-firm notes, so treat them as Medium or Low until checked against the state gazette.
Confidence: **High** = read in the official text. **Medium** = consistent law-firm or official secondary sources. **Low** = single or conflicting secondary source.

Related files: `compare-attendance-leave.md` and `attendance-and-leave.md` in this folder (earlier notes; this file adds law and Dec 2026 updates).

---

## Part A: competitors

### A1. Feature grid (public claims)

| Area | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|
| Web clock-in | Yes ("remote clock-in"), IP restriction | Yes, web sign-in, IP-based access control | Yes, IP restriction | Yes, IP restriction |
| Mobile + selfie | Selfie with one-time face registration; re-asks when the match is poor | "Manual mobile selfie sign-in", Visage (face) | Facial recognition on web/mobile ("AI-verified") | AI face recognition with liveness check |
| Geo-fence | Yes, per geo-location assigned to employees | Geofencing, GeoMark, geofence **auto sign-in** (app in background) | Yes | Geo-fencing and geo-tagging (marketplace app) |
| Kiosk / face | Facial recognition devices | Visage | **People Kiosk** face matching | Contactless face check-in |
| Biometric devices | 4 documented methods: SQL, SDK, **push**, API; claims 200+ to 3000+ devices; brands not named publicly | Third-party hardware via an always-on "attendance server"; brands not named | Biometric integrations (not detailed) | Yes (not detailed) |
| Offline | Device logs recovered after disconnection | Not stated | Not stated | Not stated |
| Shifts | Shift boards, automatic rotation, 24x7 cover | Multiple shifts, rotation plans, **auto shift detection** | Shift margins (early/late window), **auto shift assignment** by check-in time | Shift blocks, auto shift assignment, rostering |
| Roster / swap | Shift boards; swap not described | Rotation plans; swap not described | **Shift swap** (off by default, support enables it; both shifts must apply to both people) | Rostering; swap not described |
| Late / early penalties | Penalisation policy: late count per week/month, cumulative late hours, early-leaving, missing swipe, shortfall; deduct leave or LOP; "ignore late if hours completed"; alerts only (deduction 0); sandwich rule for no-attendance | Late-in, early-out, shortfall, absence handled in policy; "Attendance Penalty Leave" setting | Late/early reports, grace period, LOP in reports | Configurable policies |
| Missing punch | "Missing swipe" penalty, partial-day request | Daily alerts to employees on attendance problems | Regularise missed entries | Yes |
| Regularisation / OD / WFH | Regularisation requests; partial day; reviewers say WFH marking is clumsy | Regularisation with reviewer, cut-off date, mandatory reason; approval clears the penalty | Regularisation; "On duty" status for outside work | Regularisation |
| Overtime | Configurable OT rules, automatic calculation | OT policies, OT payslips, bulk/individual OT application, OT register | OT calculation, pay periods | OT, comp-off |
| Lock / payroll link | Syncs to payroll; lock not stated | Attendance cut-off date, month-end finalisation | Pay period settings, muster roll, payroll data | Payroll link |
| Field force | GPS tracking for field and client sites | **GPS live tracking** (app in background, one device per user) | GPS points between check-in and check-out | Location footprints |
| AI | Little that is specific to attendance | greytHR MCP (connects to AI assistants); "AI attendance" marketing | Zia (general) | Face recognition with liveness; voice bot |

Sources: [Keka attendance](https://www.keka.com/attendance-management-system), [Keka integration methods](https://help.keka.com/hc/en-us/articles/39946668716817-A-Simple-Guide-to-Supported-Integration-Methods), [Keka penalisation policy](https://help.keka.com/hc/en-us/articles/39946747232529-Setting-up-a-Penalization-Policy), [Keka early-leaving release](https://help.keka.com/hc/en-us/articles/49983867942929-Release-Notes-Early-Leaving-Penalisation), [Keka sandwich for no-attendance](https://help.keka.com/hc/en-us/articles/39946737693713-How-to-Configure-Sandwich-policy-for-No-attendance-penalties), [greytHR attendance](https://www.greythr.com/attendance), [greytHR marking methods](https://www.greythr.com/help-admin/attendance-management/employee-attendance-marking-methods/), [greytHR settings](https://www.greythr.com/help-admin/attendance-settings/configure-attendance-settings/), [greytHR GPS live tracking](https://www.greythr.com/help-ess-mobile/attendance-updates/gps-live-tracking-attendance), [greytHR biometric requirements](https://greythr.freshdesk.com/support/solutions/articles/1060000049837-what-are-the-mandatory-requirements-for-integrating-biometric-to-greythr-), [Zoho People attendance](https://www.zoho.com/people/attendance-management-system.html), [Zoho shift swap](https://help.zoho.com/portal/en/kb/people/administrator-guide/shifts/settings/articles/shift-swap-zoho-people), [Zoho auto shift](https://help.zoho.com/portal/en/kb/people/administrator-guide/shifts/settings/articles/auto-shift-assignment), [Darwinbox shift management](https://explore.darwinbox.com/org/ae/employee-shift-management-system), [Darwinbox geo-fencing app](https://marketplace.darwinbox.com/en-US/apps/405338/geo-fencing-geo-tagging/features).

**Device brands.** No vendor names eSSL, ZKTeco or Matrix on its public pages. In practice the Indian market runs on ZKTeco/eSSL (eSSL sells rebadged ZKTeco hardware) using the **ADMS/iclock push protocol** (the device posts punches to a cloud URL, so no static IP or polling is needed). Matrix COSEC and older units use SQL or SDK pulls through an on-site connector. Keka's four methods (SQL, SDK, push, API) are the reference pattern. ([ZKTeco push SDK notes](https://github.com/xeechaun/ZKTecoPushSDK), [ERPNext ZKTeco ADMS connector](https://webkul.com/blog/erpnext-zkteco-attendance-integration/)) Confidence: Medium.

### A2. Strengths worth matching
- **Keka:** the most detailed penalty engine: counts and cumulative minutes, a "hours completed" override, alerts without deduction, a set window to regularise before the deduction lands, and early-leaving as its own rule.
- **greytHR:** SME defaults. Approved regularisation cancels the penalty automatically. Cut-off date. Geofence auto sign-in. Multi-point geofence advice for basements.
- **Zoho:** shift margins and auto shift assignment from the check-in time, shift swap with an eligibility check, and a kiosk.
- **Darwinbox:** liveness on face check-in, rostering at large scale (customer reports full automation for 4,300 staff).

### A3. What buyers complain about (publicly visible)
- Mobile check-in fails or needs retries: weak GPS indoors or in basements, the "out of location" error, background-app limits on Android ([greytHR troubleshooting](https://greythr.freshdesk.com/support/solutions/articles/1060000049234-why-there-is-lag-to-mark-attendance-every-time-when-employee-enters-or-exits-geofence-location-), [GetApp Keka reviews](https://www.getapp.com/hr-employee-management-software/a/keka/reviews/)).
- Attendance adjustment and WFH marking feel clumsy, and policy setup is rigid ([Capterra Keka](https://capterra.com/p/149253/Keka/reviews/), [G2 Keka](https://www.g2.com/products/keka-hr-payroll-software/reviews)).
- Penalties that do not fire, or fire wrongly. Keka's help centre carries several "why isn't the penalty applied" articles, which shows how opaque the rules are.
- Biometric sync breaks (connector PC switched off, static IP), and support is slow around payroll dates.
- Reddit and independent review signals were thin in search, so this list leans on vendor help pages that describe known failure modes. Confidence: Medium.

---

## Part B: Indian law (as of 14 Dec 2026)

**Status.** The four Labour Codes have been in force since **21 Nov 2025**. Central Rules were notified on **8 May 2026**: OSH Central Rules = **G.S.R. 345(E)**, Wages (Central) Rules = **G.S.R. 343(E)**, short title corrected by G.S.R. 629(E) on 15 Jul 2026. State rules under the Codes are still uneven. State **S&E Acts were not repealed** and still govern shops and offices.

### B1. Central figures

| Topic | Rule | Source (section + URL) | Conf. |
|---|---|---|---|
| Daily cap | Not more than **8 hours a day**. Intervals and spread-over are "as may be notified by the appropriate Government". | OSH Code s.25(1)(a),(b) [PRS copy](https://prsindia.org/files/bills_acts/bills_parliament/2020/Occupational%20Safety,%20Health%20And%20Working%20Conditions%20Code,%202020.pdf) | High |
| Weekly cap | Not more than **48 hours a week**. | OSH Central Rules r.64(1) [egazette G.S.R. 345(E)](https://egazette.gov.in/WriteReadData/2026/272379.pdf) | High |
| Normal working day (wages) | **8 hours** for daily-rated workers. For other wage periods, daily hours are fixed so the week stays within **48 hours**. | Code on Wages s.13. Wages Rules 2026 ([PRS summary](https://prsindia.org/files/bills_acts/bills_parliament/2026/Wages_Rules_2026.pdf)) | High / Medium |
| 4-day week, 12-hour days | Ministry of Labour (X post, Dec 2025): optional, by mutual agreement, total 48 h, other 3 days paid holidays. Not in the rule text. Many state rules and S&E Acts still cap the day lower. | [People Matters](https://www.peoplematters.in/news/economy-policy/four-day-work-week-not-mandatory-in-india-labour-ministry-clarifies-47737) | Medium |
| Spread-over | **No figure in the Central Rules.** The appropriate Government notifies it. Commentators cite 12 h, and states mostly use 12 h. | OSH Code s.25(1)(b); r.64 is silent | High (that it is left open) |
| Rest interval | Max **5 hours continuous work, then at least 30 minutes rest** (central notification S.O. 2517(E), 13 May 2026, under s.25(1)(b)). | [Taxmann](https://www.taxmann.com/post/blog/govt-notifies-maximum-continuous-working-hours-under-oshwc-code/) (gazette not fetched) | Medium |
| Weekly holiday | No work on more than **6 days a week**. Weekly holiday notice displayed, electronic boards allowed. Relays shown when the day differs. | OSH Code s.26(1); r.67 | High |
| Compensatory holiday | Given within the month due or the following 2 months. No more than 2 per week. Notice by month-end. Changes 3 days ahead. Given before discharge. | s.26(3); r.68 | High |
| No more than 10 days without rest | Rest day normally Sunday; employer may fix another day. Working a rest day = substitute rest day + OT pay. | Wages Rules 2026 ([PRS](https://prsindia.org/files/bills_acts/bills_parliament/2026/Wages_Rules_2026.pdf)) | Medium |
| OT rate | **Twice the rate of wages**, on a daily or weekly basis, **whichever is more favourable** to the worker. Needs the worker's **consent**. | OSH Code s.27; Code on Wages s.14 ("not less than twice") | High |
| OT trigger (Central Rules) | Daily wager: over 8 h in a day. Others: over **48 h in a week**. Paid at the end of the wage period. | r.69(1) | High |
| OT rounding | 15 to 30 min counts as **30 min**. Over 30 min counts as **1 hour**. | r.69(2) | High |
| OT wage base | Monthly-paid: daily wage = **1/26 of the monthly wage**. | r.69(3) | High |
| Quarterly OT cap | **144 hours in any quarter.** The proviso sits in r.69(4), the exceptions list for dock, mine and construction work. Most firms read it as the general cap, but strictly it is tied to r.69(4). States set their own caps (mostly 144 now). | r.69(4) proviso | High (text) / Medium (scope) |
| Night shift date rule | Shift past midnight: weekly holiday = 24 h from shift end; **hours after midnight count to the previous day**. | OSH Code s.28 | High |
| Women at night (before 6 am / after 7 pm) | Written **consent**; maternity rules respected; **pick-up and drop** transport; lit workplace and paths; toilets near the workplace with **CCTV on the way**; safe conditions; emergency numbers displayed at the site and in vehicles; POSH compliance. | OSH Code s.43; r.83 | High |
| Registers | Employee register FORM XIII; **attendance register-cum-muster roll FORM XIV** (shift, in/out times per day, days worked, OT hours, tour/outside-duty details); wages/OT/deductions FORM XV. **"Maintained electronically or otherwise."** English or Hindi **and the local language**. Keep for **5 calendar years** from last entry. Kept within 3 km of the workplace. Wage registers under the Wages Code count as compliance. Annual return FORM XVII/XVIII by end-Feb on the portal. | r.72(1)-(5), FORM XIV | High |
| Notice of periods of work | FORM XII on a notice board or electronic board; copy sent to the Inspector. | r.71; s.31 | High |
| Fines (e.g. late-coming fines) | Only for acts on a **pre-approved, displayed list**; show-cause first; total **≤ 3% of wages per wage period**; recovered within 90 days. | Code on Wages s.19 [PRS copy](https://prsindia.org/files/bills_acts/bills_parliament/2019/Code%20on%20Wages,%202019.pdf) | High |
| Deduction for absence | Only for actual absence, and **in proportion** to the time absent in the wage period. | Code on Wages s.18(2)(b), s.20(1)-(2) | High |

**What this means for "3 late marks = half-day LOP".** Deducting more pay than the time actually missed is not a proportional absence deduction under s.20. It works like a **fine**, so it needs an approved list, show-cause and the 3% cap under s.19. Safe design: (a) deduct leave balance, not pay, and say so; or (b) deduct pay only for the minutes actually missed; or (c) model it as a fine with those controls. This is my reading, not tested in court. Confidence: Medium. It is a real legal exposure for every competitor that offers penalty-to-LOP, and Keka, greytHR and Zoho all do.

**Applicability.** OSH Code hours apply to establishments of **10+ workers** (s.2(1)(u)). S&E Acts cover smaller shops and offices, and several states moved their S&E threshold to **20+** in 2025-26.

### B2. State S&E Acts (shops and offices): compact table

| State | Daily | Weekly | Spread-over | Rest | OT cap | Opening / night | Source | Conf. |
|---|---|---|---|---|---|---|---|---|
| Karnataka (1961 Act; Amendment Act 2026 in force 4 Sep 2026) | 9 h (8 h in the 24x7 order) | 48 | 12 h | 1 h after 5 h (s.9) | Total ≤10 h/day incl. OT; **50 h per 3 months** (24x7 order). The 2025 proposal of 10 h/day and 144 h was **not confirmed** in the 2026 Act. | 24x7 allowed for 10+ staff with conditions | [Act PDF](https://prsindia.org/files/bills_acts/acts_states/karnataka/1962/1962KA8.pdf), [JSA Oct 2024](https://www.jsalaw.com/newsletters-and-updates/jsa-prism-employment-october-2024-2/), [India Briefing 2026 Act](https://www.india-briefing.com/news/karnataka-shops-commercial-establishments-amendment-act-2026-47072.html/) | Medium (rest High; OT Low) |
| Maharashtra (2017 Act; Ordinance 1 Oct 2025) | **10 h** | 48 | **12 h** | 30 min after **6 h** | **144 h / 3 months** | Applies to 20+ staff; 24x7 allowed | [Khaitan](https://www.khaitanco.com/thought-leadership/Maharashtra-promulgates-key-ordinance-to-amend-shops-and-establishments-law) | Medium-High |
| Tamil Nadu (1947 Act) | **8 h** (shops, s.9) | 48 | 12 h | per Act | OT at 2x (s.31); cap per Act and notifications | Open all days, permission extended 3 years in 2026 | [Act PDF](https://indiacode.nic.in/bitstream/123456789/13171/1/tn-shops-and-establishments-act_1947.pdf), [TN gazette 2026](https://www.stationeryprinting.tn.gov.in/extraordinary/2026/356_Ex_II_2_2026.pdf) | Medium |
| Telangana (1988 Act; G.O. 5 Jul 2025) | 8 h; **10 h for commercial establishments (not shops)** | 48 | 12 h | per Act | **144 h / quarter** | Exemption from ss.16-17, revocable | [DLA Piper](https://knowledge.dlapiper.com/dlapiperknowledge/globalemploymentlatestdevelopments/2025/telangana-extends-daily-working-hours-for-commercial-establishments) | Medium-High |
| Delhi (1954 Act; Amendment Act 2026) | **10 h incl. breaks** | 48 | **12 h** (shops and offices) | Max 6 h continuous | 60 h/week total; **144 h / quarter** | 20+ staff; women at night with consent, CCTV, transport, POSH | [DLA Piper 2026](https://knowledge.dlapiper.com/dlapiperknowledge/globalemploymentlatestdevelopments/2026/delhi-enhances-operational-flexibility-for-establishments-and-provides-conditional-permission-for-women-to-work-at-night) | Medium |
| Gujarat (2019 Act; Ordinance 16 Dec 2025, Act Feb 2026) | **10 h** | 48 | per Act | per Act | **144 h / quarter** | Women 9 pm-6 am with consent, transport, creche | [Khaitan](https://khaitanco.com/thought-leadership/Gujarat-promulgates-key-ordinance-to-amend-shops-and-establishments-law) | Medium |
| West Bengal (1963 Act; notification 29 May 2026) | **8.5 h** | 48 | ≤12 h incl. OT | per Act | **144 h / quarter** | Flexible opening for registered establishments; no work after closing time | [TeamLease](https://teamleaseregtech.com/updates/article/56682/west-bengal-govt-notified-regarding-the-flexible-working-hours-for-sho/) | Medium |
| Uttar Pradesh (1962 Act; Ordinance 19 Nov 2025, Act 2026) | **9 h** | 48 | per Act | per Act | Up to **11 h/day** incl. OT | 20+ staff; women 7 pm-6 am with consent and transport | [Khaitan](https://www.khaitanco.com/thought-leadership/Uttar-Pradesh-passes-key-bill-to-amend-shops-and-establishments-law), [India Briefing](https://www.india-briefing.com/news/uttar-pradesh-shops-establishments-update-employer-guide-42642.html/) | Medium |

Product rule: limits must be **data per state (and per establishment type: shop vs commercial establishment vs factory)**, with an effective date, and the **stricter** of the Code, state OSH rules and S&E applies. Never hard-code them. This matches the "company policy is configurable" rule.

### B3. Biometric, face and location data (DPDP)

| Point | Detail | Source | Conf. |
|---|---|---|---|
| Timeline | DPDP Rules notified 13/14 Nov 2025. Rules 3 and 5-16 (notice, security, breach, retention, rights) start **18 months later, about 13 May 2027**. | [PIB backgrounder](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf) | High |
| Until then | **IT Act SPDI Rules 2011 still apply.** Biometric data is "sensitive personal data", and collecting it needs **written consent** (email counts) plus a privacy policy. Do not keep it longer than needed. | PIB backgrounder (SPDI continues 18 months) | Medium-High |
| Ground for processing | **Legitimate use "for the purposes of employment"** (s.7(i)) allows processing without consent. Attendance is an employment purpose. | DPDP Act s.7(i) [MeitY PDF](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf) | High (text) |
| But | Purpose limitation and data minimisation are core principles (PIB). Face templates are high-risk. Best practice, and what large buyers will ask for: a **clear notice**, a **non-biometric alternative** (PIN, QR, web), and storing a template, not the photo. Selfie photos kept only for a short review window. | PIB; my recommendation | Medium |
| Erasure | Erase **when the purpose is no longer served** (on exit plus any dispute period), and make processors (device vendors) erase too. | s.8(7)(a),(b) | High |
| Security / breach | Reasonable safeguards (penalty up to Rs 250 crore). Breach notice to affected people and to the Board (within 72 h under the Rules). Access logs kept 1 year. | Act s.8(5), (6), Schedule; Rules r.6-7 | High (penalty) / Medium (72 h, 1 yr) |
| Rights | Access, correction, erasure; answer within **90 days**; publish a contact point. | PIB backgrounder | High |
| Location tracking | Lawful under s.7(i) **only while it serves an employment purpose**: during shift or field duty. Tracking after clock-out or on days off falls outside it and conflicts with the Puttaswamy proportionality test. Design: track only between clock-in and clock-out, a visible indicator, interval set by the employer, and a notice. | s.7(i); Puttaswamy (2017) | Medium |

---

## Must-have for India (legal)

- [ ] Weekly hours cap (48) and daily cap per state and establishment type, with an effective date. Alert before a roster breaks them.
- [ ] Max 6 working days a week and max 10 days without rest; rest-day work gives a substitute rest day + OT.
- [ ] Rest-interval check (5 h + 30 min centrally; 6 h in Maharashtra and Delhi) and spread-over check (12 h typical), per state.
- [ ] OT at 2x, daily or weekly **whichever favours the worker**; r.69(2) rounding; 1/26 daily wage base for monthly-paid staff; paid in the same wage period.
- [ ] OT consent recorded per instance or standing; quarterly OT counter with a hard stop at the state cap (144 / 50 Karnataka).
- [ ] Night shift: hours after midnight count to the shift's start day (s.28); weekly off = 24 h from shift end.
- [ ] Women on night shift: written consent captured and stored; transport flag; blocks rostering without consent (r.83).
- [ ] Compensatory holiday tracking (r.68 timelines) and weekly holiday notice per relay (r.67).
- [ ] FORM XIV attendance-cum-muster roll (shift, in/out, days, OT hours, outside duty) and FORM XV OT register exports, English or Hindi + local language, kept 5 years, never hard-deleted.
- [ ] Penalties: deduct leave, or deduct pay only for time missed; any pay "fine" goes through an approved fine list, show-cause and a 3% cap (Wages Code ss.19-20).
- [ ] Biometric/face: written consent until May 2027 (SPDI), notice, non-biometric fallback, template-only storage, erase on exit, vendor (processor) erasure.
- [ ] Location only between clock-in and clock-out, with notice; data-retention setting per company.
- [ ] Audit trail on every punch edit, regularisation and lock override (who, when, why).

## Expected by buyers

- [ ] Capture: web (IP allow-list), mobile with geofence (multi-point, radius), selfie with liveness, kiosk/face on a shared tablet, **offline punch with later sync**.
- [ ] Biometric: ZKTeco/eSSL **ADMS push** native (no connector PC), plus a SQL/SDK connector for Matrix and older units; device health and "last sync" alert.
- [ ] Shifts: fixed, flexible (core hours), night, split, rotation plans, **auto shift detection** from punch time, shift margins and grace.
- [ ] Roster board with drag-drop, publish, shift swap with eligibility check and manager approval.
- [ ] Late/early/short-hours rules: counts and cumulative minutes, grace count per month, "hours completed overrides late", alert-only mode.
- [ ] Missing punch: auto-flag, daily nudge, regularise within N days, auto-convert to absent/leave after the cut-off.
- [ ] Regularisation, on-duty, WFH and partial day as simple request types; an approved request clears the penalty automatically.
- [ ] OT request and approval (pre or post), comp-off option, OT pushed to payroll.
- [ ] Attendance cut-off and **lock** per pay period; post-lock corrections flow as arrears into the next payroll.
- [ ] Field force: visit check-ins, route trail during duty, client-site geofences.
- [ ] Dashboards: today's presence, late trend, missing punches, OT vs cap, roster coverage gaps.

## Standout ideas (6-8)

1. **Compliance guard on the roster.** As the manager builds a roster, show live chips: "breaks 48 h", "7th day in a row", "OT 138/144 this quarter", "woman on night shift, no consent on file". Competitors check after the fact. We prevent it.
2. **Lawful-penalty mode by default.** Late rules deduct leave, or pay for minutes missed only; the fine path enforces the s.19 list, show-cause and 3% cap. Sell it as "penalties that survive a labour inspection".
3. **One-click inspection pack.** FORM XIV / XV / XII PDFs per establishment and month, bilingual, plus the weekly-holiday and comp-off notices, ready for the Shram Suvidha or state inspector.
4. **State rule packs as data.** A table per state and establishment type (daily, spread-over, rest, OT cap, night rules) with effective dates and a source link shown in the UI, so HR sees why a limit applies. Updating a pack updates every tenant.
5. **Privacy-first face attendance.** On-device template match, no stored photos after 7 days, a built-in consent and notice screen, PIN/QR fallback, and auto-erase at exit. A DPDP checklist badge in Settings. Good for enterprise and procurement buyers.
6. **"Why was I marked late?" explainer.** Every attendance status shows the rule and the punches behind it, plus a one-tap fix request. This targets the top complaint category (opaque penalties).
7. **Zero-PC biometric onboarding.** Paste our ADMS URL into the eSSL/ZKTeco device and it shows up in Settings with a health light. No static IP, no connector service.
8. **Ask YukthiX for attendance.** Plain-language queries ("who is close to the OT cap this quarter?", "missing punches in Pune yesterday") and an anomaly digest (buddy-punch patterns, the same device used for many staff, impossible travel between geofences).

---

### Not checked / caveats
- The S.O. 2517(E) rest-interval notification and the 4-day-week clarification were not read in the gazette or PIB original. The Karnataka 2026 Act's hours clauses were not confirmed. Tamil Nadu, Gujarat and UP spread-over and rest figures were not verified.
- Whether the r.69(4) 144-h proviso applies to all establishments or only to the listed exceptions is debatable. Use the state cap where one exists.
- DPDP Rules r.6/r.7 figures (1-year logs, 72-h Board notice) come from memory of the Rules, consistent with commentary. The Rules PDF was not re-read.
- Competitor features are from marketing and help pages. Nothing was tested hands-on.
