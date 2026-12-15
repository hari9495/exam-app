# Helpdesk feature matrix: YukthiX vs Keka, greytHR, Zoho People, Darwinbox, with Freshservice as a reference (14 Dec 2026)

Inputs: `functional-review-07-helpdesk.md` (this folder) and, in `../reference/competitor-notes/`: `helpdesk-deep-keka.md`, `helpdesk-deep-greythr.md`, `helpdesk-deep-zoho.md`, `helpdesk-deep-darwinbox.md`, `helpdesk-deep-freshservice.md`.

**How this was built**
- **YukthiX column:** each row checked in the code, read-only, on branch `test/yukthix-main` at commit 28c16aee0 (14 Dec). Paths are relative to the repo root `C:\D-drive\exam-app-org`:
  - `API` = `apps/api/src` (a bare file name in a row means `API/service-desk/`)
  - `REG` = `apps/api/src/org-structure/settings-registry.ts` (line numbers)
  - `MIG` = `apps/api/prisma/migrations` (`speakup_filing` = `20261640000000_speakup_filing/migration.sql`, `case_steps` = `20261650000000_case_steps/migration.sql`)
  - `WEB` = `apps/web/app/yx/(app)`
- **Competitor columns:** taken only from the "Matrix inputs" section of the five research notes, which use public help centres and product pages, with no sign-ups or logins. Each cell carries its first source in brackets; the full source list and the note behind each cell are in the same-numbered row of that file's "Matrix inputs".
  - **Keka:** a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`. Keka's helpdesk help is thin (35 articles against 335 for Performance), so many cells are "?".
  - **greytHR:** a help slug (`hs/` = Helpdesk settings, `rh/` = Request Hub, `rhu/` = Request Hub use cases, `ess/` = employee web help, `mob/` = mobile help, `mu/` = monthly updates, `wf/` = workflows); the full URLs are in `helpdesk-deep-greythr.md`.
  - **Zoho People:** a short tag (CAT, CRE, OPS ...). The tag list with full URLs is in the "Method and sources" table of `helpdesk-deep-zoho.md`.
  - **Darwinbox:** the page the claim comes from (`pp/` = darwinbox.com product pages, `xp/` = explore.darwinbox.com).
  - **Freshservice:** a support.freshservice.com article id (`fs/`). It is a best-of-breed service desk, **not an Indian HR suite**. It is shown as a yardstick and is left out of the "behind / ahead" judgement against the HR suites.
- **Values:** Yes / Partial / No / ?.
  - "?" means the public material says nothing either way. It is not a "No".
  - **(pp)** marks a Darwinbox product-page claim. Darwinbox has no public help centre, so read these as claims. They count as Yes or Partial in the totals.
  - "(search excerpt)" in a Freshservice or Darwinbox source means only a search-result snippet was seen, not the page.

## Matrix

| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho People | Darwinbox | Freshservice (reference) |
|---|---|---|---|---|---|---|---|
| **Tickets and intake** | | | | | | | |
| 1 | Employee raises a ticket on the web (self-service) | Yes: raise to a desk service-desk.controller.ts:683 (`desk/my`); requester.service.ts:161-195; WEB/desk/help | Yes [49047360912145] | Yes [ess/quick-help/create-view-helpdesk-tickets] | Yes [CRE] | Yes (pp) [xp/org/ph/darwinbox-hrms; pp/products/employee-helpdesk] | Yes [fs/50000003768] |
| 2 | Categories and sub-categories | Yes: categories with a parent service-desk.controller.ts:217-224; desks.service.ts:186 | Yes [48866672049681] | Partial [hs/create-help-desk-category] | Yes [CAT] | Yes (pp) [pp/products/employee-helpdesk] | Yes [fs/156459] |
| 3 | Custom form / fields per category | Yes: desk fields service-desk.controller.ts:189-196, ticket values :498, ticket-fields.ts; catalogue forms esm.controller.ts:78-118 | Partial [39946827890833] | Partial [rh/manage-approval-workflows] | ? [CRE] | Yes (pp) [pp/products/employee-helpdesk] | Yes [fs/50000003768; fs/156459] |
| 4 | Priorities (set by employee or agent, or automatic) | Yes: impact × urgency matrix service-desk.controller.ts:259, desk-org.service.ts:285; category default priority desks.service.ts:186 | Yes [48866672049681] | Partial [ess/quick-help/create-view-helpdesk-tickets] | Yes [CRE] | Partial (pp) [pp/products/employee-helpdesk; xp/org/ph/darwinbox-hrms] | Yes [fs/156457] |
| 5 | Attachments on tickets | Yes: service-desk.controller.ts:535-544; files through the virus scan (attachments.service.ts) | Yes [49047360912145] | Yes [ess/quick-help/create-view-helpdesk-tickets] | Yes [CRE] | Yes (pp) [xp/resources/employee-service-platform] | ? |
| 6 | Raise on behalf of another employee (agent or manager logs it) | Yes: `requestedForPersonId` dto.ts:668, 724; the person it is for sees it requester.service.ts:76 | ? | Partial [ess/reviews/manage-team-requests-greythr] | Yes [CRA] | ? | Yes [fs/199785 (search excerpt)] |
| 7 | Followers / CC / watchers on a ticket | Yes: watchers and collaborators service-desk.controller.ts:551-572 (collaborators are free, M14 Q10) | Yes [39946710748049] | Yes [ess/quick-help/create-view-helpdesk-tickets] | Yes [WL] | ? | Yes [fs/50000000448 (search excerpt)] |
| 8 | Configurable statuses (open, on hold, awaiting employee, resolved, closed) | Yes: own statuses on fixed system states service-desk.controller.ts:245-252 | Partial [39946848514321] | Partial [ess/quick-help/create-view-helpdesk-tickets] | Partial [GLO] | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/156452] |
| 9 | Reopen after resolve/close (with a window) | Yes: reopen window per desk dto.ts:130; reopen counted tickets.service.ts:820, 888 | Partial [49047844287249] | Partial [rh/manage-approval-workflows] | Partial [CUS] | ? | Yes [fs/50000000385 (search excerpt)] |
| 10 | Auto-close after resolution when the employee does not reply | Yes: `autoCloseDays` dto.ts:142, job every 15 min desk-jobs.service.ts:55; requester chase requester-chase.ts (answer 2571) | ? | Partial [hs/customize-help-desk-options] | ? | Yes (pp) [pp/products/employee-helpdesk] | Yes [fs/50000000428 (search excerpt)] |
| 11 | Service catalogue / request templates (pre-filled request types) | Yes: service catalogue esm.controller.ts:78-180, 293-331; request templates service-desk.controller.ts:867-901 | Partial [48866672049681] | Yes [rh/manage-approval-workflows] | ? [CAT] | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/50000003768] |
| **Routing and teams** | | | | | | | |
| 12 | Agent teams / groups per category | Yes: groups service-desk.controller.ts:203-210; default group per category desks.service.ts:186 | Yes [48866672049681] | Partial [hs/add-help-desk-reviewer-manager] | Yes [CAT] | Partial (pp) [xp/resources/employee-service-platform] | Yes [fs/50000003768] |
| 13 | Assignment rules (by category, location, entity, department) | Yes: rules on requester department and location desk-automation.ts:109-110; category default group | Partial [48866672049681] | Yes [hs/add-help-desk-reviewer-manager] | Partial [CAT] | Yes (pp) [xp/resources/employee-service-platform; pp/products/employee-helpdesk] | Yes [fs/232139 (search excerpt)] |
| 14 | Round-robin or load-balanced auto-assign | Yes: round robin or fewest open assignment.ts:6, 43-51 | ? | ? | ? | Yes (pp) [pp/products/employee-helpdesk] | Yes [fs/157134; fs/50000011530 (search excerpt)] |
| 15 | Skill-based routing | Yes: skills and language first, then fallbacks with the reason assignment.ts:96-115 | ? | ? | ? | ? | Partial [fs/50000011530 (search excerpt)] |
| 16 | Route a category to the reporting manager | Yes: category "answered by the requester's manager" requester.service.ts:201-208; never a sensitive or private category desks.service.ts:437; manager's inbox public-desk.controller.ts:88-100 | ? | Yes [hs/add-help-desk-reviewer-manager] | Yes [CAT] | ? | Partial [fs/50000011144 (search excerpt)] |
| 17 | Transfer / reassign between agents or teams | Yes: assign service-desk.controller.ts:473; move to another desk esm2.controller.ts:152 (desk-org.service.ts:12-14); share :166 | Yes [39946710748049] | Yes [mob/review-requests/review-helpdesk-requests] | Yes [OPS] | ? | Yes [api] |
| 18 | Agent availability / out-of-office handling | Yes: away, busy, offline and shifts assignment.ts:18-30; half-day leave :57; shifts esm3.controller.ts:155-177 | ? [53420567541649] | Partial [wf/delegate-workflow-employee] | ? | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/50000011434 (search excerpt)] |
| 19 | Agent queues, views, saved filters | Yes: saved views service-desk.controller.ts:622-642; ticket-lists.service.ts | Partial [39946710748049] | Partial [ess/reviews/review-workflow-requests] | Partial [OPS] | ? | Partial [fs/156452; fs/50000003768] |
| **SLA and escalation** | | | | | | | |
| 20 | First-response SLA | Yes: metric `first_response` sla-engine.ts:7 | Yes [48866672049681] | Partial [hs/create-help-desk-category] | ? [CAT] | Yes (pp) [pp/products/employee-helpdesk] | Yes [fs/156457] |
| 21 | Resolution SLA | Yes: metric `resolution` sla-engine.ts:7; next response and time to assign too | Yes [48866672049681] | Partial [hs/create-help-desk-category] | Yes [CAT] | Yes (pp) [pp/products/employee-helpdesk] | Yes [fs/156457] |
| 22 | SLA by priority and/or category | Yes: minutes per P1-P4 sla-engine.ts:18-19; scope by priority, category, type, channel, group, VIP sla-engine.ts:32 | Yes [48866672049681] | Partial [hs/create-help-desk-category] | Yes [CAT] | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/156457; fs/156459] |
| 23 | Business hours and holidays in SLA time | Yes: dated hours, holidays, half days business-time.ts:4, 22, 53-63; calendars service-desk.controller.ts:317-351 | Partial [48866672049681] | ? | Partial [CAT] | Partial (pp) [xp/resources/employee-service-platform] | Yes [fs/156457; fs/156463 (search excerpt)] |
| 24 | SLA pause (awaiting employee / on hold) | Yes: pause states per policy version sla.service.ts:279, 335-340 | Partial [48866672049681] | ? | Partial [API-LIST] | ? | Yes [fs/156452] |
| 25 | Breach alerts and warnings before breach | Yes: 75 % warning then breach sla-engine.ts:24-27; at-risk point (default 80) sla.service.ts:46-56 | Partial [48866672049681] | ? | Yes [CAT] | Partial (pp) [pp/products/employee-helpdesk] | Partial [fs/156457] |
| 26 | Multi-level escalation (escalation matrix) | Yes: milestone actions: tell group or desk leads, raise priority, move to a group sla-engine.ts:11; escalate service-desk.controller.ts:917; "idle" recipe desk-automation.ts:33 | Partial [48866672049681] | Partial [hs/customize-help-desk-options] | Yes [CAT] | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/156457; fs/156459] |
| 27 | SLA status shown on ticket list | Yes: first-response and resolution clocks on the list ticket-lists.service.ts:61 (answer 2570) | ? | ? | Partial [API-LIST] | ? | Partial [fs/156455 (title)] |
| **Channels** | | | | | | | |
| 28 | Email-to-ticket (send an email, get a ticket) | Yes: mail-in.service.ts:28-35 (SPF, DKIM, DMARC; spoofed mail never trusted); mailboxes channels.controller.ts:73-145 | ? | ? | ? | Partial [pp/products/employee-helpdesk; Darwinbox marketplace (search excerpt)] | Yes [fs/154123 (search excerpt)] |
| 29 | Email replies thread back into the ticket | Yes: signed token, In-Reply-To, then the number for a proven sender mail-in.service.ts:31-32 | ? | ? | ? | ? | Yes [fs/50000000448 (search excerpt)] |
| 30 | Mobile app: raise and track | Partial: phone layouts for Help and My tickets (T2-H, answer 2741); agent phone API mobile.service.ts:8-10, esm3.controller.ts:235-266; no store app | Yes [39946833578641] | Yes [mob/explore-more-mobile-app/helpdesk-support-requests] | Yes [MOB] | Yes (pp) [pp/innovations/mobile-hrms; xp/resources/employee-service-platform] | Partial [fs/50000008911] |
| 31 | Slack / Microsoft Teams | Yes: messaging.ts:20; channels esm3.controller.ts:69-90; Ask YukthiX answers first copilot/copilot.service.ts:74-78 (answer 3220) | ? | ? | Partial [SLK] | Partial (pp) [pp/products/employee-helpdesk; blog/introducing-the-advanced-darwinbox-hr-service-management] | Yes [fs/50000000656; fs/50000003324 (search excerpt)] |
| 32 | WhatsApp | Yes: messaging.ts:20, 244; esm3.controller.ts:332-347 (the company's own provider account, M14 D6) | ? | ? | ? | Partial (pp) [xp/lp/us/darwinbox-for-employee-experience; pp/innovations/mobile-hrms] | ? |
| 33 | Chatbot / live chat | Yes: live chat queues and sessions esm2.controller.ts:478-620; web widget esm3.controller.ts:101-122, 356-366 | Partial [52711896556433] | Partial [greythr-navos/navos-ai-assistant-greythr] | Partial [ZIA] | Yes (pp) [pp/products/employee-helpdesk; xp/resources/employee-service-platform] | Yes [fs/50000011728] |
| 34 | Phone / walk-in logged by agent | Yes: interactions logged and promoted to a ticket esm2.controller.ts:451-471 | ? | ? | Yes [CRA] | ? | ? |
| **Confidential and law** | | | | | | | |
| 35 | Confidential / restricted-visibility tickets or categories | Yes: sensitive and private tickets desk-access.ts:179-216; private by default per category desks.service.ts:186; a move keeps privacy desk-org.service.ts:13-14 | Partial [48866672049681] | Partial [rhu/sexual-harassment-reporting-workflow] | Partial [KH] | Partial (pp) [xp/resources/employee-service-platform] | Yes [fs/50000003479; fs/50000005659] |
| 36 | Anonymous reporting | Yes: reply code, no identity stored API/speakup/speakup-rules.ts:7-29; REG:218 (all / ethics only / off); never for POSH | No [39946848514321] | ? [ess/employee-activities/engage-write-posts-polls-kudos] | ? | ? | ? |
| 37 | POSH complaint workflow (Internal Committee) | Yes: POSH to the workplace's committee API/speakup/speakup.service.ts:150-163; case workspace API/cases/cases.service.ts:35, 136-147; IC set-up with woman and term end speakup.service.ts:665-673 | ? | Partial [rhu/sexual-harassment-reporting-workflow] | ? | ? | ? |
| 38 | POSH timelines (90-day inquiry etc.) tracked | Yes: rule sets IN.POSH and IN.POSH.INQUIRY (MIG speakup_filing :128-130, case_steps :56); clocks cases.service.ts:136-147; appeal 90 days :910 | ? | ? | ? | ? | ? |
| 39 | POSH annual report | Yes: API/speakup/speakup.controller.ts:92-99, PDF posh-report-pdf.ts; awareness log :86 | ? | ? | ? | ? | ? |
| 40 | Grievance Redressal Committee workflow (IR Code s.4, 30 days) | Partial: 30-day clock from IN.GRC (MIG speakup_filing :132-134; speakup.service.ts:165-166), but the grievance team is a plain list (speakup/dto.ts:21) that falls back to the ethics team (speakup-rules.ts:38); no GRC make-up check, no 20-worker check, no appeal path for a grievance | ? | Partial [rhu/employee-complaint-workflow-setup] | ? [MKT] | ? | ? |
| 41 | Whistleblower / vigil mechanism (audit committee access) | Partial: ethics team, then the audit committee chair cases.service.ts:839-849; a report about an officer goes to the escalation list speakup-rules.ts:37-43; the chair needs a staff login (portal, answer 3178, not built) and the reporter cannot pick the chair | ? | ? | ? | ? | ? |
| 42 | Identity masking / retaliation protection | Yes: the officer a report is about never sees it speakup-rules.ts:37-43; fear of retaliation makes it Serious API/cases/case-rules.ts:16-17; content-free outside messages (YX-CASE-06) | No [39946848514321] | ? | ? | ? | ? |
| **Knowledge and self-service** | | | | | | | |
| 43 | Knowledge base articles | Yes: spaces, articles, versions, review, retire insights.controller.ts:63-221 | ? [39946779679505] | Partial [know-more-greythr/feature-comparison-starter-essential] | Yes [CAT] | Yes (pp) [xp/lp/us/darwinbox-for-employee-experience] | Yes [fs/50000003768] |
| 44 | Article categories and visibility by group (location, entity, role) | Partial: audience agents / requesters / public only dto-kb.ts:17; no audience by location, entity or group | ? | Partial [know-more-greythr/feature-comparison-starter-essential] | Partial [CAT] | Partial [Darwinbox marketplace (search excerpt); xp/resources/employee-service-platform] | Yes [fs/156540 (search excerpt)] |
| 45 | Article suggestions while raising (deflection) | Yes: suggestions while typing public-desk.controller.ts:57; the email acknowledgement suggests articles mail-in.service.ts:33; self-service funnel reports.service.ts:111 | ? | ? [[marketing]] | Partial [CRE] | Partial (pp) [pp/products/employee-helpdesk] | Yes [Admin > Customer Portal (search excerpt)] |
| 46 | Article feedback ("was this helpful") | Yes: public-desk.controller.ts:75; article health score kb.service.ts:71, 302 | ? | ? | ? | ? | ? |
| 47 | Policy documents with acknowledgement | Yes: versioned policies with acknowledgement API/policies/policies.controller.ts:187 | ? | Yes [know-more-greythr/feature-comparison-starter-essential] | Partial [ZIA] | ? | ? |
| 48 | Multi-language articles | Yes: articles in en, hi, ta, te with translations kb.service.ts:25, dto-kb.ts:120; Hindi raise form (answer 2743); chat language guess language.ts | ? | ? [mob/get-started-ess-mobile-app/greythr-mobile-app-languages] | ? | ? [pp/innovations/artificial-intelligence-in-hr/super-agent] | Yes [fs/50000003719 (search excerpt)] |
| **Agent tools** | | | | | | | |
| 49 | Canned replies / macros | Yes: desk and personal canned replies service-desk.controller.ts:266-294; scenarios (macros) :301-313, 513 | Yes [39946592186385] | ? | Partial [OPS] | ? | Yes [fs/50000008911; fs/50000003768] |
| 50 | Internal (private) notes | Yes: note right desk-access.ts:21; notes never shown to the requester tickets.service.ts:1232; side conversations service-desk.controller.ts:818-832 | Partial [39946710748049] | ? [ess/employee-activities/track-workflow-requests-greythr] | ? [ZIA] | ? | Yes [fs/50000014404 (search excerpt); api] |
| 51 | Merge tickets | Yes: service-desk.controller.ts:803 | ? | ? | ? | ? | Yes [fs/234445; fs/154811 (search excerpt)] |
| 52 | Split a ticket | Yes: service-desk.controller.ts:811 | ? | ? | ? | ? | ? |
| 53 | Link related tickets / parent-child | Yes: links and parent service-desk.controller.ts:775-796 | ? | ? | ? | ? | Yes [fs/50000009857 (search excerpt)] |
| 54 | Bulk actions on tickets | Yes: service-desk.controller.ts:452; right `desk.ticket.bulk` desk-access.ts:23 | Yes [39946710748049] | ? [mu/april-2026-release-updates] | ? | ? | Partial [MSP "Manage actions on multiple tickets" (title)] |
| 55 | Collision detection (two agents on one ticket) | Yes: presence every 15 s presence.service.ts:5-7; service-desk.controller.ts:608 | ? | ? | ? | ? | Yes [fs/50000008911] |
| 56 | Approvals inside a ticket | Yes: request approvals and ad-hoc approvals esm.controller.ts:179-187 | Partial [39946725231249] | Yes [rh/manage-approval-workflows] | ? [APPR] | ? | Yes [fs/50000011144 (search excerpt)] |
| 57 | Tasks / sub-tasks inside a ticket | Yes: service-desk.controller.ts:840-860 | ? | Yes [rh/manage-approval-workflows] | Yes [GLO] | ? | Yes [fs/50000008911; api] |
| 58 | Ticket raised from another module (e.g. payslip or leave query) | Partial: categories answered by a module's owner desks.service.ts:439, requester.service.ts:239-250; payslip queries go to Payroll outside the desk API/payroll/payslips.service.ts:431-441 | ? | Partial [rh/salary-revision-workflow-greythr] | ? | Partial (pp) [pp/products/employee-helpdesk] | No |
| **Satisfaction** | | | | | | | |
| 59 | CSAT rating after close | Yes: rating on close in the app, portal or a one-use email link surveys.service.ts:15-18; public-desk.controller.ts:107, 236-253; a low score gives the lead a task | Partial [39946838983569] | ? | Yes [FB] | Yes (pp) [pp/products/employee-helpdesk; pp/innovations/mobile-hrms] | Yes [fs/50000010576] |
| 60 | CSAT report / filter | Yes: rating filter ticket-lists.service.ts:97-101 (answer 2890); ratings report reports.service.ts:110 | Partial [39946838983569] | ? | Yes [RPT] | ? | Yes [fs/50000004253 (search excerpt)] |
| **Reports** | | | | | | | |
| 61 | Helpdesk dashboard (open, overdue, by category) | Yes: insights.controller.ts:305 | Yes [39946838983569] | Partial [rh/manage-approval-workflows] | Yes [RPT] | Yes (pp) [pp/products/employee-helpdesk; xp/org/ph/darwinbox-hrms] | Yes [fs/50000003768] |
| 62 | SLA compliance report | Yes: service-desk.controller.ts:1003; insights.controller.ts:312; monthly targets sla.service.ts:36 | Partial [39946611826321] | ? | Yes [RPT] | Yes (pp) [xp/resources/employee-service-platform] | Yes [msp Agent Performance (search excerpt)] |
| 63 | Agent / team performance report | Yes: Agent 360 and Team 360 reports.service.ts:107-108 | Partial [39946611826321] | ? | Partial [FB] | ? | Yes [msp Agent / Group Performance (search excerpt)] |
| 64 | Export (CSV / Excel) | Yes: tickets export service-desk.controller.ts:436; report CSV insights.controller.ts:330-332 | Yes [39946828721681] | Partial [mu/august-september-2026-product-updates-greythr] | ? | ? | Yes [search excerpt (analytics)] |
| 65 | Custom reports / report builder on tickets | Yes: custom reports and schedules insights.controller.ts:354-405; wallboards :413 | ? | Partial [reports/create-custom-reports-query-builder] | ? [PRC] | ? | Yes [fs/50000008911] |
| **Automation and integration** | | | | | | | |
| 66 | Event rules (if X then Y) on tickets | Yes: rules on the shared engine desk-automation.ts:13-17; dry run esm.controller.ts:203-251 | ? | ? [general-settings/add-edit-event-notification] | Yes [AUT] | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/232139 (search excerpt)] |
| 67 | Time-based rules (reminders, nudges) | Yes: two time triggers desk-automation.ts:15; recurring and sequences esm2.controller.ts:375-428; requester chase | Partial [48866672049681] | Partial [hs/customize-help-desk-options] | Partial [CAT] | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/50000000385 (search excerpt)] |
| 68 | Public API / webhooks for tickets | Partial: automation webhooks esm.controller.ts:259-274; SCIM for people; the public API has no ticket calls (API/public-api) | Partial [39946827890833] | ? [know-more-greythr/greythr-plan-comparison] | Yes [API-ADD] | Partial [pp/innovations/extensibility (see performance notes); marketplace (search excerpt)] | Yes [api; fs/50000008911] |
| **AI** | | | | | | | |
| 69 | AI answers from the knowledge base (bot / assistant) | Partial: Ask YukthiX answers from published policies (API/copilot/copilot-tools.ts:149) and YukthiX help (:71) and prepares a ticket (copilot-actions.ts:213-238); the desk's own articles are not searched | ? | Partial [greythr-navos/navos-ai-assistant-greythr] | Yes [ZIA] | Yes (pp) [blog/introducing-the-advanced-darwinbox-hr-service-management; pp/products/employee-helpdesk] | Yes [fs/50000011728] |
| 70 | AI suggested reply for agents | **No**: no AI in API/service-desk | ? | ? | ? | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/50000011728; fs/50000014404] |
| 71 | AI ticket summary | **No**: no AI summary; the HR summary is a facts panel desk-org.service.ts:101-108 | ? | ? | ? | ? | Yes [fs/50000011728; fs/50000014403] |
| 72 | AI auto-categorise / route | **No**: routing is rules, skills and language (assignment.ts), no AI | ? | ? | ? [ZIA] | Partial (pp) [pp/products/employee-helpdesk] | Partial [fs/50000011728; fs/50000008911] |
| 73 | AI sentiment / urgency detection | **No**: none | ? | ? | ? | ? | Yes [fs/50000014403 (search excerpt)] |
| **Data, audit, scale** | | | | | | | |
| 74 | Audit trail / activity log of ticket actions | Yes: timeline service-desk.controller.ts:593; read audit :935; unmask audited :926; audit on each step | Partial [49047844287249] | Yes [ess/employee-activities/track-workflow-requests-greythr] | ? [ALOG] | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/232444 (search excerpt); api] |
| 75 | Retention / deletion rules for tickets | Partial: ticket retention job with legal hold privacy.service.ts:190-231, off until a company sets months; speak-up and case records have no keep period (8 years decided in M08 Q7, not built) | No [39946710748049] | Partial [rh/manage-approval-workflows] | Partial [RB] | ? | Partial [fs/233145 (search excerpt)] |
| 76 | Data-protection requests handled (DPDP / GDPR grievance officer) | Yes: desk privacy requests public-desk.controller.ts:113-124; tickets in the People access pack API/people/data-request-modules.ts:140-144; grievance days REG:453 | ? | ? [greythr-navos/data-privacy-security-navos] | Partial [GDPR] | ? [pp/products/employee-helpdesk] | Partial [fs/233145 (search excerpt)] |
| 77 | Multi-entity / location-scoped helpdesks | Partial: many desks per company, rules on requester location and department desk-automation.ts:109-110, a POSH committee per workplace; no legal-entity condition, and every employee desk is open to all staff desks.service.ts:90 | Partial [48866672049681] | Partial [hs/customize-help-desk-options] | Partial [CAT] | Partial [xp/org/ph/darwinbox-hrms; pp/products/employee-helpdesk] | Yes [fs/50000005659; api] |
| 78 | Role-based agent permissions | Yes: about 30 `desk.*` keys desk-access.ts:19-70; desk roles admin, lead, agent | Yes [39946742389521] | Partial [hs/add-help-desk-reviewer-manager] | Yes [HDO] | Partial (pp) [pp/products/employee-helpdesk] | Yes [fs/50000003479; fs/50000008911] |
### Totals (78 rows)

| Product | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 65 | 9 | 4 | 0 |
| Keka | 16 | 22 | 3 | 37 |
| greytHR | 12 | 29 | 0 | 37 |
| Zoho People | 25 | 19 | 0 | 34 |
| Darwinbox | 16 | 24 | 0 | 38 |
| Freshservice (reference) | 54 | 10 | 1 | 13 |

Read the totals with care:
- A competitor "?" means only that the public help says nothing. Keka has 35 helpdesk articles, greytHR's helpdesk articles all date from Sep 2024, Zoho's HR Help Desk section has 14, and Darwinbox has no help centre. So the Indian suites have many "?" cells, and some of them may be built but not documented.
- Rows 35-42 test Indian law (POSH, grievance committee, vigil mechanism, identity protection). No competitor documents these as product features, except greytHR's POSH and complaint templates in Request Hub. That lifts the YukthiX Yes count.
- YukthiX's Service Desk was built as a full ITSM / ESM desk (M14), so it is compared fairly only with Freshservice. Against it, YukthiX is ahead on Indian law rows and level on most service-desk rows. Freshservice is ahead on AI (70-73) and on knowledge audiences (44).
- A fairer view is the 42 **buyer-basics rows** every HR buyer compares: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 16, 17, 19, 20, 21, 22, 23, 25, 26, 28, 29, 30, 31, 33, 35, 43, 45, 49, 50, 54, 56, 59, 61, 62, 64, 66, 69, 74, 78. On those rows:

| Product | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 40 | 2 | 0 | 0 |
| Keka | 16 | 15 | 0 | 11 |
| greytHR | 9 | 20 | 0 | 13 |
| Zoho People | 21 | 10 | 0 | 11 |
| Darwinbox | 16 | 14 | 0 | 12 |
| Freshservice (reference) | 36 | 5 | 0 | 1 |

On the basics, YukthiX is ahead of every Indian HR suite and level with Freshservice. Its two Partial basics are the store mobile app (30) and AI answers from the desk's own articles (69). The four YukthiX "No" rows are all AI for agents (70-73): suggested replies, summaries, auto-categorising and sentiment. Only Freshservice documents these (as a paid add-on), and Darwinbox claims part of them. Outside the basics, the gaps that matter are the Grievance Redressal Committee (40, law), the audit committee chair's direct access (41, law), the keep period for tickets and cases (75, law), knowledge audiences by group (44), legal-entity routing (77) and a ticket API (68).
