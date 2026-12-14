# Keka: Helpdesk, deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins or forms were used.

## Method and sources
- **Help centre.** The pages at help.keka.com sit behind a Zendesk sign-in or a Cloudflare 403. The public Zendesk Help Center API (`https://help.keka.com/api/v2/help_center/en-us/articles.json`) does work. On 14 Dec 2026 it listed **2,440 articles** in 278 sections and 3 categories (25 pages of 100).
- **Selection: 35 articles, all read in full.** The selection was:
  - every article in the HelpDesk root section and its child sections: Helpdesk Management (7) and HelpDesk FAQS (6);
  - Admin Actions > Helpdesk (2), Employee's User Guide > Helpdesk (2), Mobile App > Helpdesk (2);
  - there is **no** Manager Actions > Helpdesk or FAQs > Helpdesk section; the HelpDesk root has no articles of its own;
  - feature-update notes: only **one** helpdesk note exists, "HELPDESK: ESM" (Feb 2026), plus the Notification Bell note (June 2025) that names Helpdesk;
  - every other article whose title or body says "helpdesk" or "help desk": Helpdesk module APIs, Keka MCP Connector, Understanding User Roles, Real-time notifications, Billing Portal (add-on pricing), Employee Self-Service Document Generation (two copies), Automating Timesheets (helpdesk links), mobile homepage;
  - related reads for context: RBAC Visibility tab (alpha), Delegation of Pending Items on Exit (beta, two copies, the only "SLA" hits in the corpus), and three Keka-support articles (Create/Escalate Support Tickets, Chat with Us, In Product Support). These three describe **Keka's own customer support**, not the Helpdesk module; they are used only to avoid mixing the two up.
- **Stubs: 2.** Both are video pages that hold only "click here" / "You can find the article here": 39407971909265 "Configuring & Managing Helpdesk - Video" (Upd 2025-10-15) and 39946872998929 "Raising and following an internal ticket - Video" (Upd 2026-05-12). Two more are short FAQ step lists, not stubs (39946616639377, 39946592186385).
- **Duplicates.** 43667872415249 = 43667823822993; 53420567541649 = 53420594310289.
- **Off-topic hits.** Keyword matches on "ticket" also found Air Ticket benefits (GCC payroll), expense/travel "tickets", and Keka support tickets. Matches on "anonymous" and "confidential" outside the selection are about anonymous surveys/pulse (Engage), confidential documents (Core HR) and confidential candidates/jobs (Hire). None is about helpdesk tickets.
- **India law and privacy check.** A full-text search of the 35 selected bodies (and, for the law words, of all 2,440 articles) for DPDP, POSH, harass, grievance, whistle, vigil, retention, anonym, confidential found:
  - **DPDP, POSH, harass, grievance, whistle, vigil: no hits at all, in the selection or anywhere in the 2,440 articles.** (GDPR: also no hits anywhere.)
  - **retention: 0 hits** in the selection (22 elsewhere, none about ticket data).
  - **anonym: 1 hit**, and it is a "no": "Keka Tickets always include the requester and cannot be submitted anonymously" (39946848514321 Upd 2026-12-07).
  - **confidential: 0 hits** in the selection (26 elsewhere: confidential documents, candidates, jobs).
  - **privacy: 2 articles**, the MCP connector security section and a one-line claim that the Helpdesk gives "timely resolutions with privacy and clarity" (39946632743697 Upd 2026-04-10).
  - So Keka's public helpdesk pages give **no guidance at all** on POSH complaints, Internal Committee routing, grievance redressal committees, vigil mechanisms, anonymous reporting or DPDP requests. The only related statement is that tickets cannot be anonymous and cannot be archived.
- **Citations.** A bare number is a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`. "Upd" is the date the article was last updated, not the release date. "feat" = monthly feature-update post. No marketing pages were used.
- **Plans.** Helpdesk is a paid add-on with its own price line (39946727389073; 39946632743697). No price figure is stated.
- **Thin coverage.** The Helpdesk docs are small: 19 section articles, two of them video stubs, compared with 335 for Performance. Many matrix rows are "?" because the public pages are silent, not because the feature is known to be missing.

## Quick map (navigation)
- **Helpdesk (left navigation, admin / agent).** Moved to the left menu in Feb 2026; opening it from the older Org location shows a banner pointing to the new place (44654926336017 feat Upd 2026-03-11; 39946710748049 Upd 2026-10-05).
  - **Summary** (landing tab): status tiles, analysis widgets, graphs (39946838983569 Upd 2026-04-10).
  - **Tickets:** Open Tickets, Closed Tickets; filters, search, column sort, bulk actions (39946710748049).
  - **Reports:** eight ticket reports (39946611826321 Upd 2026-04-10).
  - **Settings:** Ticket Categories (default tab), Canned Responses, Closing Responses (39946725231249 Upd 2026-07-20).
- **Helpdesk (employee).** Open Tickets, Closed Tickets, Raised by Me, Following; "+ New Ticket". One article gives the path Helpdesk > Tickets > Raised by Me (49047360912145 Upd 2026-07-27; 39946848514321 Upd 2026-12-07).
- **Mobile app.** Home > Quick Access > Raise (Internal Helpdesk) Ticket; Helpdesk tab with active tickets, Ticket History and Following; helpdesk admin section on the homepage with Open / Closed tabs (39946833086481 Upd 2025-10-14; 39946833578641 Upd 2025-10-15; 39946849654289 Upd 2025-10-15).
- **Roles.** Global Settings > Roles & Permissions > User Roles > "Help Desk Manager" (predefined), plus custom roles with scope by department or location (39946742389521 Upd 2025-12-22).
- **Notifications.** Notification Bell on the top bar, real-time alerts named for Helpdesk, Pulse and Announcements (39946823531409 Upd 2025-12-18; 39946785952657 feat Upd 2025-10-14).
- **Integrations.** Helpdesk APIs (39946827890833 Upd 2025-10-16); Settings > Keka MCP for the Claude connector (52711896556433 Upd 2026-12-03).
- **Not the Helpdesk module.** The "?" Help icon, chat bot, "View Tickets" customer portal and Knowledge Base on the Keka dashboard are **Keka's own support** for its customers (39946828836881 Upd 2026-10-01; 39946779679505 Upd 2026-04-13; 40380481463441 Upd 2026-03-06).

---

## 1. Tickets: raise, categories, forms and fields, priorities, statuses, followers, reopen, auto-close
- **Raise (web).** Helpdesk > + New Ticket > pick a category (and sub-category if any) > title > description > optional attachments (documents, screenshots, images) > Raise Ticket. A confirmation shows, then the ticket details page: ticket number, status, category and sub-category, assigned representative, conversation. The employee can add follow-up comments and attachments (49047360912145 Upd 2026-07-27; 39946848514321 Upd 2026-12-07).
- **Use cases named by Keka.** IT, Admin, Facilities, HR, Payroll; e.g. report an issue, asset replacement, meeting-room booking, stationery request (49047360912145; 39946632743697 Upd 2026-04-10).
- **Categories** (Settings > Ticket Categories > Add category). Two ways: "Create from scratch" or "Choose from predefined categories" (Keka's ready-made templates) (48866672049681 Upd 2026-07-17). Fields in "Create from scratch":
  - Category name and description.
  - **Audience:** All Employees, Select employees, or Select groups (who can raise tickets in it).
  - **Category head** and **Business hours** (e.g. Default 24x7; response and resolution times are counted in these hours).
  - **Enable On Hold status** toggle; **Allow employees to re-open closed tickets** toggle.
  - **Sub-categories:** "Do you want to split this category further?" Yes lets each sub-category have its own priority values and assignees.
  - **Who can change priority:** Ticket assignee, Category head, Employee.
  - **Category assignees:** a role or an employee (examples: Location Head, HR Manager, IT Admin); toggle to add assignees as followers.
  - **Ticket prioritisation** and **escalation** (see section 3).
  (48866672049681 Upd 2026-07-17; 39946725231249 Upd 2026-07-20; 39946616639377 Upd 2026-07-17.)
- **Category actions.** Edit (title, description, assignee, or **approval chain**), Clone, Disable/Enable (39946725231249).
- **Forms and fields.** The employee form shown is fixed: category, sub-category, title, description, attachments (49047360912145). The API article says "the data you send in the request body will vary based on the category chosen", which hints at category-specific fields, but no article shows a custom-field builder (39946827890833 Upd 2025-10-16).
- **Priorities.** High, Medium, Low; each can be switched on or off per category; a default priority per category; who may change it is a setting (48866672049681). Mobile lists "High, Medium, and Closed" priorities, likely a typo (39946849654289 Upd 2025-10-15).
- **Statuses.** Open, In Progress, Closed (39946848514321; 39946525466257 Upd 2026-04-13); On Hold if switched on per category (48866672049681; 39946838983569). No custom statuses are described.
- **Closing.** Agent picks a status and Update, or Close Ticket from the row menu, or "Send" then Close via the arrow next to Send; a **closing reason** is chosen in an overlay (39946525466257; 39946710748049 Upd 2026-10-05). Admins write reusable **Closing Responses** (title + message) (39946725231249).
- **Followers.** Agents can Add Followers on a ticket; employees have a Following tab (web and mobile) for tickets they did not raise; category assignees can be auto-added as followers (39946710748049; 49047360912145; 39946833578641 Upd 2025-10-15; 48866672049681).
- **Reopen.** Employee: Raised by Me > Closed Tickets > Reopen Ticket, then add comments or files; "possible only if enabled by your organization's system settings" (per-category toggle). Agents can reopen from Closed Tickets; mobile admins too (49047844287249 Upd 2026-07-22; 39946710748049; 39946849654289). No reopen time window is described.
- **Auto-close.** Not described.

## 2. Routing: teams, assignment rules, round-robin, transfer, manager routing
- **Who gets a ticket.** On raise, "the ticket will be assigned to the appropriate department and person" from the category set-up (39946833578641 Upd 2025-10-15).
- **Category head** oversees the category; **Category representatives / assignees** resolve tickets; sub-categories can have their own assignees (39946725231249 Upd 2026-07-20; 48866672049681 Upd 2026-07-17; 39946623217809 Upd 2026-07-17).
- **Role as assignee.** An assignee can be a role such as Location Head, HR Manager or IT Admin (48866672049681). Keka roles can be scoped by department or location ("+Add new scope") (39946742389521 Upd 2025-12-22). How a role-based assignee picks one person for a given ticket is not described.
- **Round-robin, load balancing, skills, reporting-manager routing:** not described.
- **Transfer.** Agents edit Assigned To, Category and Sub-Category on the ticket; bulk "Change Category"; mobile admins change category, followers and ownership; the MCP tool "Manage helpdesk ticket" can reassign (39946710748049 Upd 2026-10-05; 39946849654289 Upd 2025-10-15; 52711896556433 Upd 2026-12-03).
- **Agent away / exit.** The beta "Delegation of Pending Items on Exit" moves pending **inbox** items of a leaving employee and keeps "due date and SLA". It lists many modules but not Helpdesk by name, and does not cover transfers or long leave (53420567541649 Upd 2026-11-26). No out-of-office handling for agents is described.
- **Queues.** Open / Closed tabs with filters, search and column sort; employees see Raised by Me and Following (39946710748049; 49047360912145). No saved views are described.

## 3. SLA and escalation: first response, resolution, business hours, holidays, pause, alerts, escalation levels
- **SLA targets** sit on the category (or sub-category): turn on "Ticket prioritisation enabled", then for each priority (High / Medium / Low) set **First Response time** and **Expected resolution time** (48866672049681 Upd 2026-07-17; 39946725231249 Upd 2026-07-20).
- **Business hours.** Chosen per category (e.g. "Default 24x7"); "Response and resolution times will be calculated based on these hours" (48866672049681). Holidays are not mentioned.
- **Pause.** "Enable On Hold status if you want assignees to pause a ticket temporarily while waiting on inputs" (48866672049681). The reports show "On Hold Stats by Category" (average wait on hold) (39946611826321 Upd 2026-04-10). Whether the SLA clock stops on hold is not stated.
- **Escalation.** Two toggles: escalate when tickets are **not responded** in time, and when **not resolved** in time. "Set the time duration and the employee to whom the escalation should be directed" (48866672049681). Only one target per toggle is described; no multi-level matrix, no warning before breach.
- **SLA display.** No article shows an SLA timer or breach flag on the ticket list. The dashboard shows average first response and resolution times (39946838983569 Upd 2026-04-10).
- **Do not confuse** with Keka support's "Escalate" button on its own customer portal (40380481463441 Upd 2026-03-06).

## 4. Channels: web, email-to-ticket, mobile, Slack/Teams, WhatsApp, chat
- **Web:** yes (section 1).
- **Mobile app:** employees raise (category, title, description, attachments), view Ticket History and Following; admins see Open / Closed, change status, category, followers, ownership, close and reopen (39946833578641 Upd 2025-10-15; 39946849654289 Upd 2025-10-15; 39946833086481 Upd 2025-10-14).
- **AI assistant (Claude) via Keka MCP:** tools "Get helpdesk categories and closing reasons", "Get my assigned tickets", "Create helpdesk ticket", "Manage helpdesk ticket" (reply, close, reassign). Follows Keka permissions; asks the user to approve before an action. India region available; US, Europe, SEA, UAE, Qatar "Coming Soon". ChatGPT and others "will be added in future iterations" (52711896556433 Upd 2026-12-03).
- **API:** create tickets from other systems (section 10).
- **Email-to-ticket, email reply threading, Slack, Microsoft Teams, WhatsApp, phone/walk-in logging:** not described.
- **Notifications:** in-app real-time bell with sound and browser prompt (39946823531409 Upd 2025-12-18). Email notifications for tickets are not described.

## 5. Confidential and sensitive tickets: POSH, grievance, whistleblower, anonymous, restricted visibility
- **Anonymous: no.** "Keka Tickets always include the requester and cannot be submitted anonymously" (39946848514321 Upd 2026-12-07).
- **Restricted category audience: yes.** A category can be open to all, to selected employees, or to selected groups (48866672049681 Upd 2026-07-17). This limits **who can raise**, not who can see.
- **Restricted visibility of ticket content:** not described. Agents with Helpdesk admin access see the Tickets tab across categories (39946710748049); the "Help Desk Manager" role "handles helpdesk tickets and employee queries" (39946742389521 Upd 2025-12-22).
- **POSH, Internal Committee, grievance redressal committee, whistleblower / vigil mechanism, identity masking:** no mention anywhere in the 2,440 articles.
- **Other "confidential" features in Keka** (not helpdesk): confidential documents access control (39946816875537), confidential candidates and jobs in Hire (51130534246417; 50498913528721). Anonymous surveys and pulse exist in Engage (52824968346001). None is linked to helpdesk tickets.

## 6. Knowledge base and self-service deflection
- **No internal knowledge base for the Helpdesk module is described.** No articles, article categories, suggestions while raising, or "was this helpful" for a company's own content.
- **Self-service that removes tickets:** employees generate Salary Certificates, NOCs and Experience Letters from My Profile > Documents > Generate Documents "without raising tickets or emailing HR"; "Reduced dependency on Helpdesk" (43667872415249 Upd 2026-02-09).
- **Keka's own help centre** has a knowledge base, chat bot with article suggestions, thumbs-down feedback and "Talk to an agent" (English only). This is Keka's support for its customers, not a feature customers configure (39946828836881 Upd 2026-10-01; 39946779679505 Upd 2026-04-13).
- **Timesheet policy** can show "Available helpdesk links or internal support" as resources (39946723863185 Upd 2025-12-23).

## 7. Agent tools: canned replies, notes, merge/split/link, bulk, approvals, tasks
- **Canned responses:** title, message, linked category; responses for the ticket's category are "prioritized and displayed at the top" when replying; edit and delete (39946592186385 Upd 2026-07-15; 39946725231249 Upd 2026-07-20).
- **Closing responses** and **closing reasons** (39946725231249; 39946525466257 Upd 2026-04-13).
- **Ticket view actions:** Add a Note; Upload a Document, "tagging employees as needed"; Export Conversation; Send, or Send and Close (39946710748049 Upd 2026-10-05). Whether a note is hidden from the employee is not stated.
- **Bulk:** select many tickets, then Close (with reason) or Change Category (39946710748049; 39946525466257).
- **Approvals:** category Edit includes "approval chain" (39946725231249). How approvals run inside a ticket is not described.
- **Merge, split, link, parent-child, tasks, collision detection:** not described.
- **Raise from another module:** not described.

## 8. Satisfaction (CSAT)
- The Summary shows a **CSAT Score** ("Average Customer Satisfaction rating (0–5 scale)") and a **CSAT Trend** line ("scale of 1–5") over recent months, filterable by category and date range (39946838983569 Upd 2026-04-10).
- How and when the employee is asked to rate, and whether a comment is captured, is not described. No CSAT report appears in the Reports list (39946611826321 Upd 2026-04-10).

## 9. Reports and dashboards
- **Summary dashboard** (39946838983569 Upd 2026-04-10):
  - Tiles: Open Tickets, Incoming Today, Closed Today, On Hold, each compared with yesterday.
  - Widgets: Incoming, Closed, First Response Time (average), Resolution Time (average), CSAT Score; Category and Date Range filters.
  - Graphs: Total Open vs Closed (monthly), Top Category-wise Open Tickets (coloured by priority High / Medium / Low / NA), First Response Time by Category, Resolution Time by Category, CSAT Trend.
- **Reports tab, 8 reports:** All Tickets, Closed Tickets, Ticket Aggregates by Category, Ticket Aggregates by Assignee, Monthly Trends of Tickets Created, Average First Response Time by Category, Average Resolution Time by Category, On Hold Stats by Category (39946611826321 Upd 2026-04-10).
- **Run and export:** pick date range (and for All Tickets: Ticket Status, Category), Run, download, or **schedule for email delivery** (39946828721681 Upd 2026-04-15; 39946611826321).
- **Not described:** SLA breach / compliance % report, per-agent quality metrics beyond counts, custom report builder for tickets.

## 10. Automation, API, webhooks
- **Helpdesk APIs:** Get All Helpdesk Categories, Add Helpdesk Ticket (category, priority, assignee and category-specific body), Get All Helpdesk Tickets (open, closed, pending) (39946827890833 Upd 2025-10-16).
- **Not described:** update / close via API, webhooks, event rules ("if X then Y") on tickets, reminders. Automation is limited to the time-based escalation in section 3.
- **MCP connector** can update tickets (reply, close, reassign) on the user's behalf (52711896556433 Upd 2026-12-03).

## 11. AI
- **Claude connector (MCP):** employees raise tickets in chat ("Raise a helpdesk ticket: my laptop charger isn't working"); agents see assigned tickets and reply, close or reassign. Included "with all the plans right now". Keka logs every request in the Admin Audit Log; Keka does not store chats; rate limits 20,000 / min per org, 200 / min per user (52711896556433 Upd 2026-12-03).
- **Not described inside the Helpdesk module:** AI answers from a knowledge base, AI suggested replies, ticket summaries, auto-categorise / route, sentiment or urgency detection.
- The "Keka Chat Bot" that suggests articles is Keka's own support bot (39946828836881).

## 12. Audit, retention, permissions, multi-entity
- **Retention:** "At this time, it is not possible to archive a ticket. Tickets must remain available in the system and cannot be moved to an archived state" (39946710748049 Upd 2026-10-05). Deletion or retention rules are not described.
- **Audit:** the employee's ticket page shows conversation history and status updates (49047844287249 Upd 2026-07-22). A separate ticket activity log is not described. MCP connector requests are in the Admin Audit Log (52711896556433).
- **Permissions:** predefined "Help Desk Manager" role; custom roles per module with chosen privileges; scopes by department or location; only Global Admins manage roles (39946742389521 Upd 2025-12-22). An alpha "Users" tab and "View My Permissions" show effective permissions (41029545376913 Upd 2025-12-22). Category-level rights: category head, assignees, who can change priority (48866672049681).
- **Multi-entity:** category audience by groups and role scopes are the only scoping tools described. No per-entity helpdesk is described.
- **DPDP / data-protection requests:** not described.

## 13. Plans and price
- Helpdesk is an **add-on** with its own pricing line in the billing portal (Add-Ons "such as Timesheet or Helpdesk") (39946727389073 Upd 2025-10-22; 39946632743697 Upd 2026-04-10).
- The Feb 2026 note adds "PLG prompts" in the "conversational interface and agent console" to show "advanced capabilities and upgrade options" and "advanced ESM capabilities", which suggests a higher Helpdesk / ESM tier. The tier contents are not described (44654926336017 feat Upd 2026-03-11).
- MCP connector: "included with all the plans right now" (52711896556433).
- No price figures are stated.

## 17. Known limits (things the vendor's own pages say cannot be done)
- **No anonymous tickets.** Tickets always include the requester (39946848514321).
- **No archiving.** Tickets cannot be archived and must remain in the system (39946710748049).
- **Reopen only if allowed.** Employees can reopen only when the category setting allows it (49047844287249; 48866672049681).
- **Fixed priority set.** Only High, Medium, Low; each can be on or off (48866672049681).
- **MCP connector limits.** Only four action tools (leave, WFH, create ticket, manage ticket); approvals and admin tasks still happen in Keka; only the India region is live; Claude only for now; Claude "can misread a question or pick the wrong tool" (52711896556433).
- **Exit delegation (beta)** is exit-only, not retroactive, and does not cover transfers, manager changes or long leave; Helpdesk is not named in its list (53420567541649).
- **RBAC Visibility tab** is alpha, for selected customers only (41029545376913).
- **Keka's own chat bot** understands English only (39946828836881); this is Keka support, not the Helpdesk module.

## 18. Matrix inputs

| # | Feature | Keka value | Source | Note |
|---|---|---|---|---|
| 1 | Employee raises a ticket on the web (self-service) | Yes | 49047360912145, 39946848514321 | + New Ticket: category, title, description, files |
| 2 | Categories and sub-categories | Yes | 48866672049681, 39946725231249 | Sub-categories with own priority values and assignees; predefined category templates |
| 3 | Custom form / fields per category | Partial | 39946827890833, 49047360912145 | API body "varies by category"; UI form shown is fixed; no field builder described |
| 4 | Priorities (set by employee or agent, or automatic) | Yes | 48866672049681 | High/Medium/Low; default per category; assignee, head or employee may change (setting) |
| 5 | Attachments on tickets | Yes | 49047360912145, 39946833578641 | Web and mobile; also on follow-ups and reopen |
| 6 | Raise on behalf of another employee (agent or manager logs it) | ? | - | Not described |
| 7 | Followers / CC / watchers on a ticket | Yes | 39946710748049, 49047360912145, 48866672049681 | Add Followers; Following tab; assignees auto-followers toggle |
| 8 | Configurable statuses (open, on hold, awaiting employee, resolved, closed) | Partial | 39946848514321, 48866672049681 | Open, In Progress, On Hold (toggle), Closed; no custom statuses |
| 9 | Reopen after resolve/close (with a window) | Partial | 49047844287249, 48866672049681 | Per-category toggle; no time window described |
| 10 | Auto-close after resolution when the employee does not reply | ? | - | Not described |
| 11 | Service catalogue / request templates (pre-filled request types) | Partial | 48866672049681, 49047360912145 | "Predefined categories" templates; request examples (asset, room, stationery); no catalogue form |
| 12 | Agent teams / groups per category | Yes | 48866672049681, 39946725231249, 39946623217809 | Category head + representatives/assignees; per sub-category |
| 13 | Assignment rules (by category, location, entity, department) | Partial | 48866672049681, 39946742389521 | By category/sub-category; role assignee (e.g. Location Head); role scopes by dept/location |
| 14 | Round-robin or load-balanced auto-assign | ? | - | Not described |
| 15 | Skill-based routing | ? | - | Not described |
| 16 | Route a category to the reporting manager | ? | - | Assignee can be a role; reporting manager not named |
| 17 | Transfer / reassign between agents or teams | Yes | 39946710748049, 39946849654289, 52711896556433 | Edit Assigned To / category; bulk change category; mobile; MCP reassign |
| 18 | Agent availability / out-of-office handling | ? | 53420567541649 | Only exit-time inbox delegation (beta); Helpdesk not named |
| 19 | Agent queues, views, saved filters | Partial | 39946710748049, 49047360912145 | Open/Closed tabs, filters, search, sort; no saved views |
| 20 | First-response SLA | Yes | 48866672049681 | Per priority level |
| 21 | Resolution SLA | Yes | 48866672049681 | "Expected resolution time" per priority |
| 22 | SLA by priority and/or category | Yes | 48866672049681, 39946725231249 | Set inside each category (or sub-category) per priority |
| 23 | Business hours and holidays in SLA time | Partial | 48866672049681 | Business hours per category; holidays not mentioned |
| 24 | SLA pause (awaiting employee / on hold) | Partial | 48866672049681, 39946611826321 | On Hold to "pause a ticket"; clock stop not stated |
| 25 | Breach alerts and warnings before breach | Partial | 48866672049681 | Escalation after time passes; no pre-breach warning |
| 26 | Multi-level escalation (escalation matrix) | Partial | 48866672049681 | "Escalation matrix" for response and resolution; one time + one employee each; levels not shown |
| 27 | SLA status shown on ticket list | ? | - | Not described |
| 28 | Email-to-ticket (send an email, get a ticket) | ? | - | Not described |
| 29 | Email replies thread back into the ticket | ? | - | Not described |
| 30 | Mobile app: raise and track | Yes | 39946833578641, 39946849654289, 39946833086481 | Employee raise/history/following; admin manage, close, reopen |
| 31 | Slack / Microsoft Teams | ? | - | Not described |
| 32 | WhatsApp | ? | - | Not described |
| 33 | Chatbot / live chat | Partial | 52711896556433 | Claude MCP connector creates/updates tickets; Keka chat bot is Keka's own support only |
| 34 | Phone / walk-in logged by agent | ? | - | Not described |
| 35 | Confidential / restricted-visibility tickets or categories | Partial | 48866672049681 | Category audience (all / employees / groups) limits who raises; visibility of content not described |
| 36 | Anonymous reporting | No | 39946848514321 | "cannot be submitted anonymously" |
| 37 | POSH complaint workflow (Internal Committee) | ? | - | No POSH mention in 2,440 articles |
| 38 | POSH timelines (90-day inquiry etc.) tracked | ? | - | Not described |
| 39 | POSH annual report | ? | - | Not described |
| 40 | Grievance Redressal Committee workflow (IR Code s.4, 30 days) | ? | - | No "grievance" in 2,440 articles |
| 41 | Whistleblower / vigil mechanism (audit committee access) | ? | - | No "whistle"/"vigil" in 2,440 articles |
| 42 | Identity masking / retaliation protection | No | 39946848514321 | Requester always included; retaliation protection not described |
| 43 | Knowledge base articles | ? | 39946779679505 | Only Keka's own help-centre KB; no customer KB in Helpdesk |
| 44 | Article categories and visibility by group (location, entity, role) | ? | - | Not described |
| 45 | Article suggestions while raising (deflection) | ? | - | Keka support bot does it for Keka's KB only (39946828836881) |
| 46 | Article feedback ("was this helpful") | ? | - | Not described for customer content |
| 47 | Policy documents with acknowledgement | ? | - | Not in helpdesk pages |
| 48 | Multi-language articles | ? | - | Not described |
| 49 | Canned replies / macros | Yes | 39946592186385, 39946725231249 | Per category, shown first; plus closing responses |
| 50 | Internal (private) notes | Partial | 39946710748049 | "Add a Note" in ticket view; private to agents not stated |
| 51 | Merge tickets | ? | - | Not described |
| 52 | Split a ticket | ? | - | Not described |
| 53 | Link related tickets / parent-child | ? | - | Not described |
| 54 | Bulk actions on tickets | Yes | 39946710748049, 39946525466257 | Bulk Close (with reason) and Change Category |
| 55 | Collision detection (two agents on one ticket) | ? | - | Not described |
| 56 | Approvals inside a ticket | Partial | 39946725231249 | Category edit includes "approval chain"; flow not described |
| 57 | Tasks / sub-tasks inside a ticket | ? | - | Not described |
| 58 | Ticket raised from another module (e.g. payslip or leave query) | ? | - | Not described |
| 59 | CSAT rating after close | Partial | 39946838983569 | CSAT score 0–5 on dashboard; how the employee rates not described |
| 60 | CSAT report / filter | Partial | 39946838983569 | CSAT trend graph, category and date filters; no CSAT report in Reports |
| 61 | Helpdesk dashboard (open, overdue, by category) | Yes | 39946838983569 | Tiles, FRT/resolution, category charts by priority; "overdue" not a tile |
| 62 | SLA compliance report | Partial | 39946611826321 | Average first response and resolution by category; no breach % |
| 63 | Agent / team performance report | Partial | 39946611826321 | Ticket Aggregates by Assignee (open/closed counts) |
| 64 | Export (CSV / Excel) | Yes | 39946828721681, 39946611826321, 39946710748049 | Download, scheduled email; export conversation; file format not named |
| 65 | Custom reports / report builder on tickets | ? | - | Not described |
| 66 | Event rules (if X then Y) on tickets | ? | - | Not described |
| 67 | Time-based rules (reminders, nudges) | Partial | 48866672049681 | Time-based escalation only; no reminders described |
| 68 | Public API / webhooks for tickets | Partial | 39946827890833 | Get categories, add ticket, get all tickets; no update/webhooks |
| 69 | AI answers from the knowledge base (bot / assistant) | ? | - | Not for customer helpdesk |
| 70 | AI suggested reply for agents | ? | - | Not described |
| 71 | AI ticket summary | ? | - | Not described |
| 72 | AI auto-categorise / route | ? | - | Not described |
| 73 | AI sentiment / urgency detection | ? | - | Not described |
| 74 | Audit trail / activity log of ticket actions | Partial | 49047844287249, 52711896556433 | Conversation + status history on ticket; MCP requests in Admin Audit Log |
| 75 | Retention / deletion rules for tickets | No | 39946710748049 | "not possible to archive a ticket"; tickets must remain |
| 76 | Data-protection requests handled (DPDP / GDPR grievance officer) | ? | - | No DPDP/GDPR mention in 2,440 articles |
| 77 | Multi-entity / location-scoped helpdesks | Partial | 48866672049681, 39946742389521 | Category audience by groups; role scopes; no per-entity helpdesk |
| 78 | Role-based agent permissions | Yes | 39946742389521, 48866672049681, 41029545376913 | Help Desk Manager role, custom roles + scopes; category head/assignee rights |
