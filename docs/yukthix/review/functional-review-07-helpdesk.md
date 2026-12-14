# Functional review 07: Help desk (HR service desk) (14 Dec 2026)

Sources:
- **Code inventory:** read-only, 14 Dec, branch `test/yukthix-main` at 28c16aee0. Main files:
  - apps/api/src/service-desk (tickets, desks, categories, fields, SLA and OLA engine, business hours, assignment, email in and out, WhatsApp, Teams, Slack, live chat, catalogue, knowledge base, surveys, reports, rules, privacy and retention, ITSM; about 32,800 lines)
  - apps/api/src/speakup (grievance, whistleblower and POSH filing, committees, annual report) and apps/api/src/cases (case workspace, POSH clocks, chair routing)
  - apps/api/src/policies (policies with acknowledgement) and apps/api/src/copilot (Ask YukthiX)
  - apps/web/app/yx/(app)/desk (39 pages)
  - settings in apps/api/src/org-structure/settings-registry.ts (REG) lines 90, 156, 192-236, 449-453; most desk settings live on the desk itself (dto.ts:130-142)
- **Matrix:** `helpdesk-feature-matrix.md` (this folder). It has 78 rows, each with code evidence and competitor sources.
- **Research:** in docs/yukthix/reference/competitor-notes:
  - `helpdesk-deep-keka.md`: all 35 helpdesk-related help articles read in full through the public Zendesk API (2,440 listed; 2 stubs).
  - `helpdesk-deep-zoho.md`: 43 pages, including all 14 HR Help Desk admin articles (read through the Zoho Desk portal API).
  - `helpdesk-deep-greythr.md`: about 98 help, release-note and product pages (Helpdesk and Request Hub).
  - `helpdesk-deep-darwinbox.md`: product pages, explore pages and blogs only (11 pages, low confidence).
  - `helpdesk-deep-freshservice.md`: 13 support articles in full plus excerpts; a best-of-breed reference, not an HR suite.
- **Earlier decisions read, not asked again:**
  - M08-helpdesk-cases-policies.md: Q1-Q8, E16, E20, C1 (Grievance Redressal Committee), J4, J6, R18, YX-HD-01 to 05, YX-CASE-01 to 18, YX-POSH-01 to 06.
  - M14-itsm-service-desk.md: Q1-Q10 and D1-D8 (price, HR bundle, AI on BYO key or credits, collaborators free).
  - compare-helpdesk-engage.md (A1-A10), and these lines of compare-summary.md: 628-653 (batch F: 2570-2597), 663-667, 704-711 (2620-2625), 740, 780-792 (IT assets), 996 and 1006 (2890), 1020 (2876), 1143 (3068), 1207 (3108), 1225 (3119), 1236, 1286 (3165), 1293 (3172), 1299 (3178), 1311, 1369 (3220).

## Verdict
The help desk is the deepest area we have reviewed. It is a full service desk, far beyond the Indian HR suites, and close to Freshservice. It has:
- **Tickets:** many desks (HR, Payroll, IT, Admin, Facilities), categories with sub-categories, custom fields and a service catalogue, an impact × urgency priority matrix, raise on behalf, watchers and free collaborators, own statuses, a reopen window, auto-close and a requester chase.
- **Routing:** teams, round robin or fewest open, skills and language with stated fallbacks, away and shift awareness (half-day leave too), rules on department and location, "answered by the requester's manager" or by a module's owner (never for sensitive categories), move and share between desks.
- **SLA:** first response, next response, resolution and time to assign; dated business hours with holidays and half days; pause states; a warning at 75 % and an at-risk point at 80 %; escalation steps that tell leads, raise priority or move the ticket; team targets (OLA); breach reasons and approved exclusions; compliance reports.
- **Channels:** web, email-to-ticket with SPF/DKIM/DMARC checks and safe threading, WhatsApp, Teams, Slack (Ask YukthiX answers first, answer 3220), live chat, a web widget, walk-in and phone logging, and phone layouts.
- **Confidential matters:** sensitive and private tickets; a separate speak-up route for grievances, fraud and ethics, and POSH; anonymous reports with a reply code; POSH committees per workplace with the legal clocks, the appeal window and the annual report as a PDF; routing to the audit committee chair; a report about an officer never reaches that officer.
- **Self-service and agents:** a versioned knowledge base in four languages with review dates, suggestions while typing, feedback and a health score; policies with acknowledgement; canned replies and macros; internal notes and side conversations; merge, split, link and parent tickets; bulk actions; collision warnings; approvals and tasks inside a ticket.
- **Measurement:** ratings on close with a low-score follow-up, a satisfaction filter, dashboards, SLA, agent and team reports, custom reports with schedules, wallboards, an audit timeline and read audit.

What is missing:
- **Three legal gaps and one open legal question:**
  - The grievance route is not a Grievance Redressal Committee under the IR Code (A1). This was decided in M08 C1 but not built.
  - The audit committee chair has no outside login, and the reporter cannot go straight to the chair (A2).
  - Speak-up cases have no keep period (decided, not built), and tickets are kept forever unless a company sets one (A3).
  - A person's own speak-up reports are not in their data-access pack (A4).
- **Buyer basics we lack:** AI help for agents (suggested reply, summary, suggested category), Ask YukthiX reading the desk's own articles, and a store app.
- **Smaller gaps:** knowledge and desk audiences by group or legal entity, and a ticket API.

## A. Must fix (law)
| # | Gap | Today | Law | Fix |
|---|---|---|---|---|
| A1 | The grievance route is not a Grievance Redressal Committee | A grievance goes to a "grievance team", a plain list of people (API/speakup/dto.ts:21), or to the ethics team when that list is empty (speakup-rules.ts:38). Every grievance gets the 30-day clock from the rule set IN.GRC (MIG speakup_filing :132-134; speakup.service.ts:165-166). Nothing records the committee's make-up, checks it, ties it to an establishment of 20+ workers, or shows the worker where to go after a decision or after 30 days. The case workspace shows an appeal date for POSH only (API/cases/cases.service.ts:910) | **Industrial Relations Code 2020 s.4** (in force 21 Nov 2025): every establishment with **20 or more workers** has one or more Grievance Redressal Committees; **equal** employer and worker members; the chair **alternates** between the two sides; **at most 10** members; **women** in proportion to women workers (High: Act text). A worker applies within **one year** of the cause; the committee completes its work within **30 days** (High on 30 days, Medium on one year). A worker unhappy with the decision, or not decided in time, may go to the **conciliation officer** (Medium: secondary sources). The Code applies to "workers", which leaves out managers and supervisors above a pay limit (s.2(zr); Medium) | Build M08 C1 (YX-CASE-12) as decided: a GRC per establishment (workplace) with sides, chair and dated terms, and a validity banner like the POSH committee check (answer 3108). A worker's grievance at a workplace of 20+ workers goes to that workplace's GRC; other grievances keep today's route. Keep the 30-day clock, warn on a filing more than a year after the event, and show the worker the conciliation path on the decision and on day 31. Default: on. HR setting: who counts as a worker (see E1) |
| A2 | The audit committee chair is not reachable from outside, and not directly | An ethics officer can route a fraud or ethics report to the chair (cases.service.ts:839-849), and a report about an officer goes to the escalation list (speakup-rules.ts:37-43). But every list member is a staff user (speakup.service.ts:665-673), so an independent director needs a staff account. The outside portal for the chair and the POSH external member is decided (answer 3178) but not built (`IcMemberPortalScreen` is not live). The reporter cannot choose to go straight to the chair | **Companies Act 2013 s.177(9) and (10)** with **Companies (Meetings of Board and its Powers) Rules 2014 rule 7**: listed companies, companies that take public deposits and companies that borrowed over ₹50 crore from banks and public financial institutions must have a vigil mechanism with safeguards against victimisation and **direct access to the chair of the audit committee in appropriate or exceptional cases** (High on s.177; Medium on the rule's thresholds). **SEBI LODR Reg 22** says the same for listed entities (Medium). **POSH Act s.4(2)(c)**: one committee member from an NGO or a person familiar with the issue (High) | Build answer 3178 (portal access with email code plus SMS code) for the chair and the POSH external member. Add a company setting "vigil mechanism under section 177". When it is on, the fraud and ethics form offers "Send straight to the audit committee chair", and the report skips the ethics team. Default: off. HR setting: see E2 |
| A3 | No keep period for speak-up cases; tickets kept forever by default | The desk's retention job blanks closed tickets' words and files after a company's period, with a legal hold (privacy.service.ts:190-231), but the period is empty until a company sets one, so tickets are kept forever. Speak-up and case records (POSH, grievance, ethics, disciplinary) have **no** keep period and no erasure. M08 Q7 decided 8 years with a legal hold; it is not built | **DPDP Act 2023 s.8(7)**: erase personal data once the purpose is served, unless a law requires keeping it (High: Act text; duties from about **13 May 2027** under the DPDP Rules 2025, Medium). No statute sets a keep period for POSH or grievance records (Medium). Claims can come late: a worker may go to the Tribunal within 2 years (IR Code; Medium) and most civil claims have 3 years (Limitation Act 1963; Medium) | Build Q7 for cases as decided: 8 years from closure, then archived; a legal hold stops it; the company can extend. Give tickets a starting keep period instead of "forever" (see E3). Both jobs are audited and skip anything on legal hold |
| A4 | A person's own speak-up reports are not in their access pack | The People access pack includes the person's tickets and ratings (API/people/data-request-modules.ts:140-144), but nothing from speak-up or cases, even for a named reporter or a respondent | **DPDP Act s.11(1)(a)**: on request, a summary of the personal data processed (High). **POSH Act s.16**: the complaint, the identities, the inquiry and the recommendations must not be published or made known to the public, press or media (High). Whether s.16 limits what goes back to the complainant herself is for the lawyer (Low) | Add the person's **own** named reports to the pack: what they filed, dates, status, the outcome told to them, and the messages they sent or received. Never committee notes, witness names or the other party's reply. Anonymous reports are never linked to anyone. A respondent gets only the notice and their own reply. The lawyer confirms it with the open question 3171. See E4 |

Checked and in order:
- **POSH (Sexual Harassment of Women at Workplace Act 2013 and Rules; High: Act text):**
  - a committee per workplace of 10 or more, with a warning when one is missing (s.4(1); answer 3108; speakup.service.ts:635-649);
  - a woman presiding, at least half women, an external member and terms of up to 3 years are recorded and checked (s.4(2)-(3); speakup.service.ts:665-673), and an ended term takes no new complaint (answer 2623);
  - the clocks come from dated rule sets, never from code: filing within 3 months plus 3 (s.9), notice in 7 days and reply in 10 (Rule 7), inquiry in 90 days (s.11(4)), report in 10 days (s.13(1)), employer action in 60 days (s.13(4)) and an appeal window of 90 days (s.18) (MIG speakup_filing :128-130; MIG case_steps :56);
  - a POSH complaint is never anonymous and is never routed to a manager (speakup-rules.ts:27; desks.service.ts:437);
  - with no committee, the form says to go to the district Local Committee (s.6; speakup.service.ts:160-163);
  - the annual report and awareness log, with a PDF (s.21 and Rule 14; speakup.controller.ts:86-99).
- **Confidentiality:**
  - case access is by membership only, never by role, and never for the System Admin or YukthiX support (M08 Q4);
  - messages outside the app carry no details (YX-CASE-06; answer 2876);
  - sensitive and private tickets reach only the desk's agents (desk-access.ts:179-216), are left out of AI content (M08 Q2) and keep their privacy when moved (desk-org.service.ts:13-14);
  - unmasking a hidden value is audited (service-desk.controller.ts:926).
- **Whistleblower basics:** anonymous reports with a one-time reply code and no identity stored (speakup-rules.ts:7-29; M08 E20); fear of retaliation marks a report Serious (case-rules.ts:16-17).
- **DPDP rights and grievances:** desk and People data requests, a grievance clock of 30 days by default, capped at the DPDP Rules' outer limit (REG:449-453; answer 3165; the DPDP Rules 2025 rule 14 gives at most 90 days, Medium). An employee's desk erasure goes through HR (answer 3172).

## B. Should add (buyers expect it)
| # | Item | Why |
|---|---|---|
| B1 | **AI help for agents**: suggested reply, ticket summary, suggested category (matrix 70-72) | Freshservice sells it (Freddy, a paid add-on), and Darwinbox claims part of it. Keka, Zoho and greytHR document none, so this is a lead we can take. See E5 |
| B2 | **Ask YukthiX reads the desk's own articles** (69) | Already decided: M08 §3 makes knowledge articles a source for the assistant, next to policies. Today Ask YukthiX reads policies and YukthiX help only (copilot-tools.ts:71, 149). Zoho's Zia searches FAQs, Darwinbox's bot raises a ticket when it cannot answer, and Freshservice's assistant answers from articles. Build it: published articles the person may see, cited by title |
| B3 | **Store app** for raising and tracking (30) | Keka, Zoho, greytHR and Darwinbox all have one. Same gap as People B11 and Performance B8; today there are phone layouts and an agent phone API |
| B4 | **Audiences by group and legal entity** for desks and articles (44, 77) | Article audiences are agents, requesters or public only (dto-kb.ts:17), and every employee desk is open to all staff (desks.service.ts:90). A group of companies wants each entity's desk and articles seen only by its staff. The rule-based groups feature (answer 2745: "usable wherever an audience is picked") is the tool, so no new decision is needed. Add "requester legal entity" to the rule fields too (desk-automation.ts:109-110) |
| B5 | **Ticket API** (68) | Keka has list and create; Zoho has add, list and view. Ours has automation webhooks only. Same as People E5 and Hiring B11 (the public API) |
| B6 | **Payslip and other module queries in the desk** (58) | A payslip query today goes to Payroll handlers outside the desk (payroll/payslips.service.ts:431-441), so it has no SLA, rating or report. Show it as a ticket in a Payroll desk category "answered by the module owner", keeping Payroll's own handlers |

## C. Ideas, later
- **"Is this harassment or a complaint?" link** on the raise form: a fixed line under the category picker that points to the speak-up route, so a POSH matter is not typed into an ordinary HR ticket. No text scanning.
- **Sentiment and urgency detection** (73): only Freshservice has it. Low value for HR and a risk of misreading Indian English and Hinglish; park it.
- **Grievance analytics for the works committee:** counts by topic and month, never names, using the small-group suppression rule.
- **WhatsApp message templates** for "your ticket is solved, rate us", reusing the CSAT link.
- **EU whistleblower clocks** (M08 R18) wait for the first EU customer with 50+ staff, as decided.

## D. Known open items
- **Manual tests:** docs/yukthix/tracker/manual-tests.json has 178 tests in the help desk areas (HLP-01 to HLP-14, ITSM, batch F and G items). None has a recorded status, so the founder's page-by-page pass has not started here.
- **Design wiring:** the design-live guard lists one help desk screen as not live: `portals: IcMemberPortalScreen` (waits for answer 3178). There are no live copies. Duplicates already retired: `PoshCaseScreen` (2590) and `MobileSpeakUpScreen` (2997).
- **Decided, not built:** the Grievance Redressal Committee (M08 C1), the case keep period (M08 Q7), the outside portal for the IC member and the chair (3178), and the desk's articles in Ask YukthiX (M08 §3).
- **Selling:** the Service Desk is hidden and not charged until its price is on the website (3119). The HR helpdesk stays inside the HRMS price (M14 Q2). Competitors: Keka sells Helpdesk as a paid add-on, Zoho only on Enterprise or as an add-on (about ₹29 per user per month, inferred), and greytHR's Helpdesk is on Essential and up.
- **Freshservice cells to recheck:** rows 5 (attachments) and 34 (phone tickets) are "?" only because the reader did not check them.

## Where we are behind and where we are ahead
**Behind** (a competitor has it and we do not, or only in part):
- **AI:** Zoho's Zia raises, looks up, updates and reports on cases from Cliq; Darwinbox's bot answers and raises tickets (pp); Freshservice drafts replies, summarises and detects sentiment. We have Ask YukthiX on policies and actions only.
- **Reach:** store apps (Keka, Zoho, greytHR, Darwinbox) and small ticket APIs (Keka, Zoho).
- **Audiences:** Freshservice restricts articles by group, and Zoho keeps FAQs per category and agents per location.

**Ahead** (we have it; competitors' public material is silent or says they cannot):
- **Indian law:** POSH committees with legal clocks, appeal window and annual report; anonymous whistleblowing with a reply code; routing to the audit committee chair; a report about an officer kept from that officer. Keka says tickets "cannot be submitted anonymously" (Upd 2026-12-07); greytHR has a POSH template with no clock, no anonymity and CC allowed; Zoho and Darwinbox document nothing.
- **SLA depth:** business hours with holidays and half days, pause states, warnings before breach, multi-step escalation and team targets. Keka has one escalation per clock; greytHR counts in days only; Zoho has no first-response SLA and no holidays.
- **Channels:** email-to-ticket with sender checks, WhatsApp, Teams and Slack. None of the Indian suites documents email-to-ticket, and only Zoho reaches Cliq through Zia.
- **Agent tools:** merge, split, link, parent tickets, collision warnings, side conversations and macros. No Indian suite documents merge or split.
- **Data:** a keep period with legal hold and a recycle bin. Keka says a ticket cannot be archived and must stay in the system.
- **Routing:** skills and language routing, away and shift awareness, and manager or module-owner categories.

## E. Decisions for the founder
Every option below keeps company policy configurable: a starter default plus an HR setting per company.

**E1. Who counts as a "worker" for the Grievance Redressal Committee (law A1)**
- Option 1: at a workplace with 20 or more workers, every grievance goes to that workplace's committee unless HR has marked the person "not a worker" (manager or supervisor above the pay limit). Default: everyone is a worker. Setting: `grc.worker_rule` (all_unless_marked / only_marked), with the "not a worker" mark on the person.
- Option 2: only people HR marks as workers go to the committee; everyone else uses today's grievance team.
- Option 3: send every grievance to the committee, whatever the person's role.
- **Recommendation: Option 1.** A worker is never left out by a missing flag, and managers still have the grievance team. It reuses the "worker" People field the labour lawyer is asked to confirm in Performance E3.

**E2. Direct access to the audit committee chair (law A2)**
- Option 1: a company setting "vigil mechanism under section 177". When it is on, the fraud and ethics form offers "Send straight to the audit committee chair", which skips the ethics team; the chair signs in through the outside portal (3178). Default: off. Setting: `speakup.vigil.direct_to_chair` (off / on).
- Option 2: keep routing to the chair as an ethics officer's step only.
- Option 3: send every fraud and ethics report to the chair as well.
- **Recommendation: Option 1.** Section 177(10) asks for direct access "in appropriate or exceptional cases", which the reporter judges. Companies outside s.177 keep today's flow.

**E3. Starting keep period for closed tickets (law A3)**
- Option 1: closed tickets keep their words and files for 3 years after closing, then are blanked (number, dates, category and rating stay for counts). A legal hold always wins. Default: 36 months. Setting: the desk privacy setting `retentionMonths` (12-96, or "keep" with a reason that is audited).
- Option 2: keep today's "forever until a company sets it".
- Option 3: 8 years, as for cases.
- **Recommendation: Option 1.** Three years covers the 2-year Tribunal window and the 3-year limit for most claims. Cases keep their decided 8 years.

**E4. Speak-up records in the access pack (law A4)**
- Option 1: the pack adds the person's own named reports (what they filed, dates, status, the outcome told to them, and the messages they sent or received), and for a respondent only the notice and their own reply. Never committee notes, witness names or the other party's words; anonymous reports never. Default: on once the lawyer agrees. Setting: none (it is a right, not a policy).
- Option 2: leave speak-up out of the pack until the lawyer answers 3171.
- Option 3: include the whole case file.
- **Recommendation: Option 1, held behind the lawyer's answer on 3171.** It gives the person what they already see in the app and nothing more, which keeps POSH s.16 safe.

**E5. AI help for agents (B1)**
- Option 1: "Suggest a reply" from the desk's published articles and canned replies, a ticket summary when a ticket is moved or handed over, and a suggested category the agent confirms. Never on sensitive or private tickets (M08 Q2), never sent without the agent's click, names masked before the call, through the company's own key or credits (M14 Q9). Default: off. Setting: `desk.ai.agent_help` (off / summary only / all).
- Option 2: summary only.
- Option 3: none.
- **Recommendation: Option 1, off by default.** No Indian HR suite documents it, so it is a lead, and it reuses the masking and credits already built for Ask YukthiX. Sentiment detection stays parked (C).

---
Not checked:
- I did not run the app, open the screens or run tests, so "built" means the API and the page exist.
- The IR Code s.4 details (one-year filing, conciliation path, the "worker" pay limit), the Companies Act rule 7 thresholds, SEBI LODR Reg 22 and the DPDP Rules' 90-day limit and start date come from secondary sources and are Medium. Confirm them with the labour lawyer and the gazette before code uses them.
- Whether POSH s.16 limits what goes back to the complainant in an access pack is a legal question (Low).
- Darwinbox cells are product-page claims, and the Freshservice merge and parent-child rows rest on search excerpts.
- Keka's marketing pages and the greytHR community forum were not read.
