# Freshservice (HR service management / ESM): Helpdesk, deep reference notes

**Reference, not an Indian HR suite.** Freshservice is an IT and enterprise service management tool from Freshworks. HR teams use it through "workspaces" and "business agents". It has no payroll, leave or POSH modules. It is here as the best-of-breed bar for ticketing, not as a direct competitor.

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms or downloads were used.

## Method and sources
- **Confidence: medium to high** for ticketing mechanics (public help articles with "modified on" dates). **Low** for anything India-specific (none exists).
- **Citations.** `fs/<id>` means `https://support.freshservice.com/support/solutions/articles/<id>`. `api` means `https://api.freshservice.com/`. Facts seen only in search snippets of fs articles are marked **(search excerpt)**.
- **Read in full (13 pages):**
  - fs/50000003768 Get started onboarding your HR teams (modified 18 Nov 2025)
  - fs/50000003479 Restricted groups for confidential data (19 Nov 2025)
  - fs/50000005659 Restricted workspaces (22 Jan 2026)
  - fs/156457 Default SLA policy (18 Nov 2025)
  - fs/156459 Multiple SLA policies (18 Nov 2025)
  - fs/156452 Custom ticket statuses (18 Feb 2025)
  - fs/50000011728 Freddy AI feature overview (6 Mar 2026)
  - fs/50000008911 Features for business agents (23 May 2024; older, check)
  - fs/50000010576 Surveys (23 Feb 2026)
  - api (API v2 reference, first third read)
  - fs/154811 and fs/234445 merge, fs/50000009857 child tickets: read through search excerpts
- **Search excerpts used (titles and snippets from support.freshservice.com):** business hours and holidays (fs/156463), round robin (fs/157134), assignment policies and agent availability (fs/50000011530, fs/50000011434), email-to-ticket and threading (fs/154123, fs/50000000448), knowledge base visibility and multilingual (fs/156540, fs/50000003719), supervisor rules and auto-close (fs/50000000428, fs/50000000385), workflow automator (fs/232139), approvals and "requested for" (fs/50000011144, fs/199785), Teams/Slack Servicebot and Freddy AI Agent (fs/50000000656, fs/50000003324, fs/50000003917), audit log and GDPR (fs/232444, fs/233145), analytics and exports (fs/50000004253, msp Agent Performance), Freddy Copilot summary, reply and sentiment (fs/50000014403, fs/50000014404).
- **Could not read:** `freshservice.com/hr-service-management` returned 502. Zoho Desk was **skipped** (time); no note.
- **Plan gating:** many features depend on plan (Starter, Growth, Pro, Enterprise). Freddy Copilot is a paid add-on (fs/50000009477, search excerpt). Freddy AI Agent on Teams is Enterprise only.

## Quick map (navigation)
- **Workspaces:** one per department (IT, HR, Facilities…). Each has its own agents, groups, SLA, catalogue and portal content. A workspace can be **restricted** (fs/50000005659).
- **Business agents:** cheaper licence for non-IT teams (HR). They can work cases in business workspaces but cannot own IT incidents (fs/50000008911).
- **Admin paths seen:** Admin > User management > Groups; Admin > Service management > Service request management > Service catalog; Admin > Field Manager > Ticket Fields > Status; Admin > Workplace > Surveys; Admin > Customer Portal (auto-suggest).
- **HR starter kit (fs/50000003768):** HR catalogue (letters, address proof, record updates), Employee Onboarding module, offboarding bundle, canned responses, HR knowledge base, HR SLA policies, business rules on forms, team dashboards, Virtual Agent on Teams/Slack (Enterprise).

---

## 1. Tickets: raise, categories, forms and fields, priorities, statuses, followers, reopen, auto-close
- **Raise.** Through the requester portal, email, Slack/Teams Servicebot, or the service catalogue (fs/50000003768).
- **On behalf.** Catalogue items can allow "request for someone else" by entering their email (fs/199785, search excerpt). One request cannot cover several people at once.
- **Categories and forms.** Service categories and service items; SLA can match them (fs/156459). Business rules show HR agents only the fields they need (fs/50000003768).
- **Priorities.** Set by admins or automated with Workflow Automator (fs/156457).
- **Statuses.** Built-in Open, Pending, Resolved, Closed; custom statuses with a separate requester-facing name ("Waiting for Your Response") (fs/156452).
- **Followers / CC.** People on CC can reply into the ticket (fs/50000000448, search excerpt).
- **Reopen and auto-close.** Supervisor rules: a ready-made "close resolved tickets after 48 hours" rule (ships **inactive**); a "reopen when requester replies within a window" use case. Supervisor rules run hourly and only look at tickets updated in the last 30 days (fs/50000000428, fs/50000000385, search excerpt).
- **Closure rules** can block close until conditions are met; automations can override them (search excerpt).

## 2. Routing
- **Groups** per team; restricted groups for HR (fs/50000003768).
- **Round robin** per group ("Automatic Ticket Assignment"); tickets only, not tasks (fs/157134, search excerpt).
- **Ticket Assignment Policies:** filter by availability, then rank by load, skill, or a weighted mix; ties go to the agent assigned longest ago. Skills-based routing was a **private beta on Enterprise** at the time of the article (fs/50000011530, search excerpt).
- **Availability / time off** feeds round robin automatically (fs/50000011434, search excerpt).
- **Rules by field** (category, department, location, any field) via Workflow Automator (fs/232139).
- **Move** a ticket between workspaces (api "Move").
- **Reporting manager** is used for approvals, not assignment (section 7).

## 3. SLA and escalation
- **Targets:** first response and resolution per priority in a "time-priority matrix" (fs/156457).
- **Several policies:** conditions on ticket fields, custom fields, service item, service category; "all or any"; first match wins. Workspace policies first, then global, then default (fs/156459).
- **Hours:** business or calendar hours per policy (fs/156457). Several business-hour calendars with a yearly holiday list, importable by country; holidays are skipped in SLA time (fs/156463, search excerpt).
- **Pause:** turn off the SLA timer on Pending or any custom status; such tickets show as "On Hold" (fs/156452).
- **Escalation:** after breach, up to **4 levels** for resolution and **1** for response, each with its own time and recipients. No escalation email if an agent set the due date by hand (fs/156457, fs/156459). One article also says "up to 3 levels"; the docs conflict.
- **Before breach:** reminders were **not found** in the articles read.

## 4. Channels: web, email, mobile, Slack/Teams, WhatsApp, chat
- **Email-to-ticket:** forward your mailbox to the Freshservice address. Group addresses can fail silently (Gmail). Mail between two configured mailboxes does not create tickets (loop guard) (fs/154123, fs/50000006027, search excerpt).
- **Threading:** a reply joins the ticket if it has the ticket tag `[#INC-123]` or the right Message-ID / In-Reply-To headers, **and** comes from the requester, an agent, someone on CC or an approver (fs/50000000448, search excerpt). Email AI Agent can answer emails (fs/50000014362, title).
- **Slack / Teams:** Servicebot lets requesters raise tickets, get notifications, see their tickets, and approve requests in one click; approvers need not be agents (fs/50000000656, fs/50000005699, search excerpt). Freddy AI Agent in Teams is **Enterprise only**; Teams set-up needs a Microsoft Global Admin (fs/50000003917, search excerpt).
- **Mobile:** Android and iOS apps (listed for business agents) (fs/50000008911).
- **Chat:** Freddy AI Agent in the portal, Slack, Teams, email and Microsoft 365 Copilot (fs/50000011728).
- **WhatsApp:** not found.

## 5. Confidential / sensitive: POSH, grievance, whistleblower, anonymous
- **Restricted groups (fs/50000003479):**
  - Tickets of a restricted group are hidden from everyone outside it, **even admins** with "across all groups" access, and from department-wide viewers.
  - Admins cannot "assume identity" of agents in the group.
  - Each group needs a group leader. Optional "group leader approval" for adding members, removing restriction or deleting the group. All such actions go to the Audit Log.
  - Deleting the group un-assigns its tickets and **makes them visible** to all-groups agents (a trap).
  - Covers tickets only, not problems, changes or projects.
- **Restricted workspaces (fs/50000005659):** only listed members see the workspace; account-wide admins lose access unless added. Published catalogue items and articles still follow their own visibility settings.
- **Not found:** anonymous reporting, POSH / Internal Committee workflow, POSH timelines or annual report, grievance committee, whistleblower route, identity masking. Freshservice has no India statutory features; these would have to be built from workflows and custom objects.

## 6. Knowledge base and deflection
- Three-level hierarchy: category > folder > article (fs/156521, title).
- **Visibility** per folder by portal and by agent group (fs/156540, search excerpt).
- **Multi-language** articles linked to a primary article, with "mark other translations as outdated" (Growth plan and above) (fs/50000003719, search excerpt).
- **Deflection:** "auto-suggest" solutions in the portal before submit; agents use "Suggest Solutions" in a ticket (search excerpt).
- **Not found:** article "was this helpful" feedback, policy acknowledgement.

## 7. Agent tools
- **Canned responses** and **agent collision detection** (fs/50000008911; fs/50000003768).
- **Private notes** (fs/50000014404, search excerpt).
- **Merge:** pick a primary; the others are closed with a note and their conversations moved over. Secondary requesters must be added to CC by hand once. Works across workspaces (fs/234445, fs/154811, fs/50000011520, search excerpt). No merge endpoint in the API.
- **Parent-child:** create or link child tickets; any type can be a child; closing a parent closes its children (fs/50000009857, search excerpt).
- **Split:** not found. Tasks are the nearest option.
- **Tasks**, **time tracking** (fs/50000008911).
- **Approvals:** on service requests; approvers can be people, teams or the reporting manager; rules Everyone / Anyone / Majority / First responder; hierarchical approvals via Workflow Automator. Approvals fail with "Approver not present" if the manager field is empty (fs/50000011144, fs/211198, search excerpt).
- **Bulk actions:** "Manage actions on multiple tickets" (MSP help article, title only).
- **Raise from another HR module:** not applicable; Freshservice has no payslip or leave screens.

## 8. Satisfaction
- Survey builder (questions, skip logic, themes); event-triggered (e.g. after resolve) or scheduled; send every Nth ticket per requester; up to 3 reminders (1, 4, 7 days); link expiry; by email, Slack or portal (fs/50000010576).
- CSAT reporting in Analytics; CSAT in the Agent Performance report (fs/50000004253, search excerpt).

## 9. Reports
- **Team dashboards** (fs/50000003768). Analytics with custom and scheduled reports and "Ask Freddy" (fs/50000008911).
- **Agent Performance** curated report: resolution SLA compliance, first contact resolution, CSAT, per agent, by category and priority; export CSV or XLSX (search excerpt).
- **Scheduled exports** hourly to monthly by email or API link; PDF export limited to 200 records (search excerpt).
- Analytics reports **cannot be placed on the main dashboard** (search excerpt).

## 10. Automation, API
- **Workflow Automator:** event > conditions > actions, with timer and expression nodes. A timer node does not work for "days after close"; use an expression node (fs/232139, search excerpt).
- **Supervisor rules:** time-based, hourly, last 30 days only (section 1).
- **Business rules** for forms; **Scheduler**; **webhooks** available to business agents (fs/50000008911).
- **API v2 (api):** create, view, filter, list, update, move, delete, restore tickets; child tickets; conversations (reply, note); tasks; time entries; CSAT; approvals; `workspace_id` on tickets. API key or OAuth 2.0 with scopes. Rate limits 100 to 500 calls a minute by plan; 429 with Retry-After.

## 11. AI
- **Freddy AI Agent** (fs/50000011728): multi-language, multi-turn, "formless" conversations, cites its sources; searches the knowledge base, SharePoint, Google Drive, Confluence; can pre-fill a ticket from the chat (search excerpt).
- **Freddy Copilot** (paid add-on): reply suggester (also multi-language), writing assistant, ticket summariser, resolution-notes generator, similar-ticket suggester, field-autofill suggester, translator, help-article generator (fs/50000011728).
- **Sentiment:** the summary can include requester sentiment (negative / neutral / positive, with trend) and urgency (fs/50000014403, search excerpt).
- **Gap for HR:** the 2024 business-agent list says business agents do **not** get the solution-article suggester, canned-response suggester or ticket-field predictions (fs/50000008911). Check current state.

## 12. Audit, retention, permissions, multi-entity
- **Audit log:** kept **6 months** on all plans; also via API (fs/232444, search excerpt). Business agents cannot see audit logs (fs/50000008911).
- **GDPR "Forget User":** removes personal data and deletes that requester's tickets and notes, except core records such as approvals (fs/233145, search excerpt). Deleting a ticket also deletes its activity log; customers must keep their own log copies for retention duties (HIPAA guide, search excerpt).
- **No ticket retention or auto-delete rules** were found.
- **Permissions:** agent roles, group access ("across all groups", group only), restricted groups, workspace admins (fs/50000003479, fs/50000003768).
- **Multi-entity:** many workspaces, several requester portals, per-workspace SLA and business hours; MSP mode per client (fs/50000013959, title; api).

## Known limits (things the vendor's own pages say cannot be done)
- Supervisor rules only process tickets **updated in the last 30 days**; the 48-hour auto-close rule ships inactive.
- Round robin works on **tickets, not tasks**; round robin ignores skill and load (use assignment policies).
- Skills-based routing: private beta on Enterprise (at the time of the article).
- Escalation email is not sent when the due date was set by hand.
- Deleting a restricted group makes its tickets visible to all-groups agents.
- Restricted groups cover tickets only, not problems, changes, projects.
- Freddy AI Agent on Teams: Enterprise only. Copilot: paid add-on. Business agents miss some Freddy features.
- One service request cannot be raised for several people at once.
- Audit log kept 6 months only; deleting a ticket deletes its activity log.
- Analytics reports cannot sit on the main dashboard; PDF export max 200 records.
- No merge endpoint in API v2; no split feature found.
- **Not an Indian HR suite:** no POSH, grievance committee, whistleblower, DPDP or HR-module links.

## Matrix inputs

| # | Feature | Freshservice value | Source | Note |
|---|---|---|---|---|
| 1 | Employee raises a ticket on the web (self-service) | Yes | fs/50000003768 | Requester portal and catalogue |
| 2 | Categories and sub-categories | Yes | fs/156459 | Service category and service item; category fields |
| 3 | Custom form / fields per category | Yes | fs/50000003768; fs/156459 | Catalogue item forms; business rules show/hide fields |
| 4 | Priorities (set by employee or agent, or automatic) | Yes | fs/156457 | Manual or via Workflow Automator |
| 5 | Attachments on tickets | ? | - | Not checked in pages read |
| 6 | Raise on behalf of another employee (agent or manager logs it) | Yes | fs/199785 (search excerpt) | "Request for someone else"; not for several people at once |
| 7 | Followers / CC / watchers on a ticket | Yes | fs/50000000448 (search excerpt) | CC can reply into the ticket |
| 8 | Configurable statuses (open, on hold, awaiting employee, resolved, closed) | Yes | fs/156452 | Custom statuses with requester-facing names |
| 9 | Reopen after resolve/close (with a window) | Yes | fs/50000000385 (search excerpt) | Supervisor rule: reopen if reply within a window |
| 10 | Auto-close after resolution when the employee does not reply | Yes | fs/50000000428 (search excerpt) | 48-hour rule, ships inactive; 30-day scan limit |
| 11 | Service catalogue / request templates (pre-filled request types) | Yes | fs/50000003768 | HR catalogue, onboarding, offboarding bundle |
| 12 | Agent teams / groups per category | Yes | fs/50000003768 | Agent groups, restricted groups |
| 13 | Assignment rules (by category, location, entity, department) | Yes | fs/232139 (search excerpt) | Workflow Automator on any field |
| 14 | Round-robin or load-balanced auto-assign | Yes | fs/157134; fs/50000011530 (search excerpt) | Round robin; policies rank by load |
| 15 | Skill-based routing | Partial | fs/50000011530 (search excerpt) | Private beta, Enterprise |
| 16 | Route a category to the reporting manager | Partial | fs/50000011144 (search excerpt) | Reporting manager used as approver, not assignee |
| 17 | Transfer / reassign between agents or teams | Yes | api | Reassign group/agent; "Move" across workspaces |
| 18 | Agent availability / out-of-office handling | Yes | fs/50000011434 (search excerpt) | Time off adjusts round robin |
| 19 | Agent queues, views, saved filters | Partial | fs/156452; fs/50000003768 | "On Hold" view, team dashboards; saved views not read |
| 20 | First-response SLA | Yes | fs/156457 | Time-priority matrix |
| 21 | Resolution SLA | Yes | fs/156457 | Time-priority matrix |
| 22 | SLA by priority and/or category | Yes | fs/156457; fs/156459 | Priority matrix; conditions on service category/fields |
| 23 | Business hours and holidays in SLA time | Yes | fs/156457; fs/156463 (search excerpt) | Several calendars, holiday lists by country |
| 24 | SLA pause (awaiting employee / on hold) | Yes | fs/156452 | SLA timer off per status |
| 25 | Breach alerts and warnings before breach | Partial | fs/156457 | Escalation emails on breach; pre-breach reminders not found |
| 26 | Multi-level escalation (escalation matrix) | Yes | fs/156457; fs/156459 | Up to 4 levels resolution, 1 response |
| 27 | SLA status shown on ticket list | Partial | fs/156455 (title) | "Due by" times; list display not read |
| 28 | Email-to-ticket (send an email, get a ticket) | Yes | fs/154123 (search excerpt) | Mailbox forwarding |
| 29 | Email replies thread back into the ticket | Yes | fs/50000000448 (search excerpt) | Ticket tag or headers + known sender |
| 30 | Mobile app: raise and track | Partial | fs/50000008911 | Android/iOS for agents; requester app not read |
| 31 | Slack / Microsoft Teams | Yes | fs/50000000656; fs/50000003324 (search excerpt) | Raise, track, approve; AI Agent on Teams Enterprise only |
| 32 | WhatsApp | ? | - | Not found |
| 33 | Chatbot / live chat | Yes | fs/50000011728 | Freddy AI Agent on portal, Slack, Teams, email |
| 34 | Phone / walk-in logged by agent | ? | - | Not checked in pages read |
| 35 | Confidential / restricted-visibility tickets or categories | Yes | fs/50000003479; fs/50000005659 | Restricted groups hide tickets even from admins |
| 36 | Anonymous reporting | ? | - | Not found |
| 37 | POSH complaint workflow (Internal Committee) | ? | - | Not found; not an Indian HR suite |
| 38 | POSH timelines (90-day inquiry etc.) tracked | ? | - | Not found (SLA could be used) |
| 39 | POSH annual report | ? | - | Not found |
| 40 | Grievance Redressal Committee workflow (IR Code s.4, 30 days) | ? | - | Not found |
| 41 | Whistleblower / vigil mechanism (audit committee access) | ? | - | Not found |
| 42 | Identity masking / retaliation protection | ? | - | Not found |
| 43 | Knowledge base articles | Yes | fs/50000003768 | Solutions: category > folder > article |
| 44 | Article categories and visibility by group (location, entity, role) | Yes | fs/156540 (search excerpt) | Folder visibility by portal and agent group |
| 45 | Article suggestions while raising (deflection) | Yes | Admin > Customer Portal (search excerpt) | Auto-suggest before submit |
| 46 | Article feedback ("was this helpful") | ? | - | Not found |
| 47 | Policy documents with acknowledgement | ? | - | Not found |
| 48 | Multi-language articles | Yes | fs/50000003719 (search excerpt) | Linked translations; Growth plan+ |
| 49 | Canned replies / macros | Yes | fs/50000008911; fs/50000003768 | Canned responses |
| 50 | Internal (private) notes | Yes | fs/50000014404 (search excerpt); api | Private notes |
| 51 | Merge tickets | Yes | fs/234445; fs/154811 (search excerpt) | Across workspaces; no API endpoint |
| 52 | Split a ticket | ? | - | Not found; tasks are nearest |
| 53 | Link related tickets / parent-child | Yes | fs/50000009857 (search excerpt) | Closing parent closes children |
| 54 | Bulk actions on tickets | Partial | MSP "Manage actions on multiple tickets" (title) | Detail not read |
| 55 | Collision detection (two agents on one ticket) | Yes | fs/50000008911 | Agent collision detection |
| 56 | Approvals inside a ticket | Yes | fs/50000011144 (search excerpt) | Service requests; manager, team, hierarchical |
| 57 | Tasks / sub-tasks inside a ticket | Yes | fs/50000008911; api | Tasks, time entries |
| 58 | Ticket raised from another module (e.g. payslip or leave query) | No | - | No HR modules; standalone ESM |
| 59 | CSAT rating after close | Yes | fs/50000010576 | Event-triggered survey after resolve |
| 60 | CSAT report / filter | Yes | fs/50000004253 (search excerpt) | CSAT in Analytics, Agent Performance |
| 61 | Helpdesk dashboard (open, overdue, by category) | Yes | fs/50000003768 | Team dashboards |
| 62 | SLA compliance report | Yes | msp Agent Performance (search excerpt) | Resolution SLA compliance |
| 63 | Agent / team performance report | Yes | msp Agent / Group Performance (search excerpt) | Curated reports |
| 64 | Export (CSV / Excel) | Yes | search excerpt (analytics) | CSV/XLSX; scheduled exports |
| 65 | Custom reports / report builder on tickets | Yes | fs/50000008911 | Custom and scheduled reports |
| 66 | Event rules (if X then Y) on tickets | Yes | fs/232139 (search excerpt) | Workflow Automator |
| 67 | Time-based rules (reminders, nudges) | Yes | fs/50000000385 (search excerpt) | Supervisor rules, hourly; 30-day limit |
| 68 | Public API / webhooks for tickets | Yes | api; fs/50000008911 | API v2, OAuth scopes; webhooks |
| 69 | AI answers from the knowledge base (bot / assistant) | Yes | fs/50000011728 | Freddy AI Agent with citations |
| 70 | AI suggested reply for agents | Yes | fs/50000011728; fs/50000014404 | Reply Suggester (add-on) |
| 71 | AI ticket summary | Yes | fs/50000011728; fs/50000014403 | Ticket Summariser (add-on) |
| 72 | AI auto-categorise / route | Partial | fs/50000011728; fs/50000008911 | Field Autofill Suggester; not for business agents (2024) |
| 73 | AI sentiment / urgency detection | Yes | fs/50000014403 (search excerpt) | Sentiment and urgency in summary |
| 74 | Audit trail / activity log of ticket actions | Yes | fs/232444 (search excerpt); api | Audit log 6 months; ticket activity API |
| 75 | Retention / deletion rules for tickets | Partial | fs/233145 (search excerpt) | Forget User deletes; no retention rules found |
| 76 | Data-protection requests handled (DPDP / GDPR grievance officer) | Partial | fs/233145 (search excerpt) | GDPR "Forget User"; no DPDP |
| 77 | Multi-entity / location-scoped helpdesks | Yes | fs/50000005659; api | Workspaces, several portals, per-workspace SLA |
| 78 | Role-based agent permissions | Yes | fs/50000003479; fs/50000008911 | Roles, group scope, restricted groups |
