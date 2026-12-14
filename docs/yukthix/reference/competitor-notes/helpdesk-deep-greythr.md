# greytHR: Helpdesk and Request Hub, deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms or downloads were used.

## Method and sources
- **greytHR has two separate things that cover "helpdesk".**
  - **Helpdesk** (ESS > Helpdesk): a simple ticket desk. Employees pick a category, write a subject and description, attach a file, add a CC and set a priority. Reviewers per category accept, forward or resolve. Category settings hold a response time, an escalation period and an escalation point, all in days. Tickets auto-close after a set number of days.
  - **Request Hub** (ESS > Request Hub, launched about Dec 2024): a no-code request workflow builder. Admins define request types, initiators, tasks with custom forms, up to 5 reviewer levels, auto-forward days, an escalation point, reopen and auto-close. greytHR publishes 16 "use cases" built on it, including **sexual harassment reporting** and **employee complaint submission**.
  - It does **not** show, as far as the public pages go: SLA clocks with business hours, breach warnings, email-to-ticket, Slack/Teams/WhatsApp, an HR knowledge base with deflection, canned replies, merge/split, CSAT, a helpdesk dashboard or AI on tickets.
- **Help centre.** The admin help centre (`https://www.greythr.com/help-admin/`), the ESS web help (`https://www.greythr.com/help-ess-web/`) and the ESS mobile help (`https://www.greythr.com/help-ess-mobile/`) are public and server-rendered. Pages were fetched with curl and read as text.
  - **Helpdesk Settings** (`help-admin/helpdesk-settings/`, a category not linked from the admin home page, found through the sidebar) lists **3 articles. All 3 were read:** add-help-desk-reviewer-manager, create-help-desk-category, customize-help-desk-options. All say "Updated in September 2024".
  - **Request Hub** (`help-admin/request-hub/`) lists **3 articles. All 3 were read:** manage-approval-workflows, salary-revision-workflow-greythr, setup-shift-change-workflow.
  - **Request Hub Use Cases** (`help-admin/request-hub-use-cases/`) lists **16 articles. All 16 were read:** business-card-request-workflow, employee-complaint-workflow-setup, employee-referral-workflow-setup, employee-suggestion-workflow-setup, id-card-replacement-request, income-tax-deduction-workflow, manage-family-addition-requests, reward-nomination-workflow-setup, setup-access-card-workflow, setup-contact-change-workflow, setup-creche-facility-request, setup-maternity-leave-policy, setup-training-request-workflow, sexual-harassment-reporting-workflow, shift-allowance-payment-workflow, workstation-request-workflow-setup. The 14 that are not POSH or complaint use the same set-up template word for word; their own lines (scenario, parties, tasks) were read, and the shared template once.
  - **Workflows** (`help-admin/workflows/`) lists **16 articles. All 16 were fetched.** The ones that bear on routing were read in full: add-workflow-reviewer-type, add-workflow-reviewer-type-greythr, delegate-workflow-employee, setup-workflow-levels-modules. The rest (attendance, resignation, POI, Form 16, onboarding, employee creation, DeviceDetect, reimbursement) were scanned for helpdesk or Request Hub text; there was none.
  - **Workflows – Use Cases** (`help-admin/workflows-use-cases/`): **5 articles fetched and scanned**; none mention helpdesk.
  - **ESS web:** quick-help index (**3 articles, all read:** create-view-helpdesk-tickets, employee-ess-faqs-help, ess-video-help-resources); reviews index (review-helpdesk-requests-ess, review-workflow-requests, manage-team-requests-greythr, delegate-your-responsibilities read); employee-activities (apply-requests-greythr-hub, track-workflow-requests-greythr, view-create-tasks-ess, engage-write-posts-polls-kudos read); get-started (ess-home-page-guide, employee-self-service-portal-guide read).
  - **ESS mobile:** explore-more-mobile-app/helpdesk-support-requests, review-requests/review-helpdesk-requests, get-started-ess-mobile-app/greythr-mobile-app-homepage and greythr-mobile-app-languages were read. The mobile indexes were checked: **there is no Request Hub article for mobile.**
  - **Release notes.** All 16 monthly digests in `help-admin/greythr-monthly-update/` (Jun 2025 to Oct 2026; Aug–Sep 2026 is one digest) were fetched and searched for helpdesk, Request Hub, ticket, escalation, notification, NAVOS, chatbot, WhatsApp, Slack and Teams items. Every hit is cited below. No November 2026 digest is listed.
  - **Related articles read:** general-settings/add-edit-event-notification, general-settings/add-task-template-greythr, general-settings/create-api-users-guide, general-settings/manage-multiple-company-info, employee-settings/configure-mail-event-handlers, employee-settings/assign-roles-employee, reports/create-custom-reports-query-builder, reports/generate-download-reports-guide, get-started-with-greythr-admin-portal/engage-employee-involvement and search-actions-admin-tasks, greythr-pro/manage-support-tickets-greythr, greythr-navos/navos-ai-assistant-greythr, greythr-navos/data-privacy-security-navos, new-releases/connect-greythr-to-claude-chatgpt-mcp-connector, know-more-greythr/feature-comparison-starter-essential and greythr-plan-comparison.
  - **[marketing]:** `https://www.greythr.com/employee-self-service-portal/`, `https://www.greythr.com/hr-software/`, `https://www.greythr.com/greythr-navos/`, `https://www.greythr.com/pricing/`, the greytHR listicle `https://www.greythr.com/list/best-hr-helpdesk-software/` (published by greytHR, 12 Oct 2026, ranks itself first) and the video page `https://www.greythr.com/videos/how-to-ess/helpdesk-request-greythr-ess/` (title and one line only). All fetched 14 Dec 2026. The site map (`/sitemap/sitemap-0.xml`) was used to find them. **There is no stand-alone helpdesk product page.**
  - **In total 98 pages were fetched and read** (articles, digests and marketing pages), plus about 27 index pages.
- **Citations.**
  - `hs/<slug>` means `https://www.greythr.com/help-admin/helpdesk-settings/<slug>/`.
  - `rh/<slug>` means `https://www.greythr.com/help-admin/request-hub/<slug>/`.
  - `rhu/<slug>` means `https://www.greythr.com/help-admin/request-hub-use-cases/<slug>/`.
  - `wf/<slug>` means `https://www.greythr.com/help-admin/workflows/<slug>/`.
  - `mu/<slug>` means `https://www.greythr.com/help-admin/greythr-monthly-update/<slug>/`.
  - `ess/<path>` means `https://www.greythr.com/help-ess-web/<path>/`.
  - `mob/<path>` means `https://www.greythr.com/help-ess-mobile/<path>/`.
  - Other paths are under `https://www.greythr.com/help-admin/` unless given in full.
- "Upd" is the "Updated in" month shown on the article.
- **Plans and price.** The Helpdesk is listed under the **Essential** plan on the pricing page ("Helpdesk", with "Employee Workflows for Process Automation (4)" marked **Limited** on Essential) [marketing]. **Advanced Workflows** ("multi-step approval processes for tasks like transfers, role changes, and internal requests") start on **Growth** (know-more-greythr/greythr-plan-comparison, Upd May 2026). The Starter plan has "No workflow automation". No public page names Request Hub by plan. Prices conflict: the help article says Essential ₹2,495 / month for 50 employees + ₹45 each, Growth ₹4,495 + ₹85; the pricing page (14 Dec 2026) says Essential **₹3,495** and Growth **₹5,495**, same per-employee add-on [marketing]. The helpdesk itself has **no per-agent fee** [marketing, listicle].

## Quick map (navigation)
- **Admin set-up (Helpdesk):** Settings icon > System Settings > Help Desk > **Help Desk Category**, **Help Desk Reviewers**, **Help Desk Options** (hs/create-help-desk-category; hs/add-help-desk-reviewer-manager; hs/customize-help-desk-options). Each page warns: "We recommend you to contact the greytHR support team before making any changes in settings."
- **Admin set-up (Request Hub):** 9 dots > Workflow > Setup > Workflow Levels > Add Workflow Levels > Workflow Type "Request Hub". Four steps: General Settings > Workflow Levels > Workflow Policy > Review and Submit, then Activate (rh/manage-approval-workflows, Upd Dec 2024).
  - Admin review: Workflow > Review > Request Hub (rh/salary-revision-workflow-greythr). Admins can also raise requests from 9 dots > Request Hub.
  - Reviewer types: Workflow > Setup > Workflow Reviewers Types. Delegates: Workflow > Setup > Workflow Delegates (wf/add-workflow-reviewer-type-greythr; wf/delegate-workflow-employee).
- **ESS employee:** Home > **Helpdesk** (Active and Closed tabs, New Request) and **Request Hub** (Pending and Closed tabs) (ess/quick-help/create-view-helpdesk-tickets; ess/employee-activities/apply-requests-greythr-hub).
- **ESS reviewer / manager:** To Do > Review > Helpdesk or Request Hub (Active and Closed tabs). Also Home > My Tasks > Request Hub (ess/reviews/review-helpdesk-requests-ess; rhu/employee-complaint-workflow-setup).
- **Mobile:** Explore > Helpdesk (Apply, Pending, History tabs); managers: Explore > To Do > Review > Helpdesk card (mob/explore-more-mobile-app/helpdesk-support-requests; mob/review-requests/review-helpdesk-requests). Request Hub "isn't currently available in the greytHR mobile app. It is under development" (rh/manage-approval-workflows, Upd Dec 2024).
- **Words greytHR uses:** "Helpdesk is a greytHR internal ticketing system that helps an employee to raise a ticket to solve the queries" (ess/quick-help/create-view-helpdesk-tickets). Reviewers are "Help Desk Reviewers" or "managers", not agents.

---

## 1. Tickets / requests: raise, categories, forms and fields, priorities, statuses, followers, reopen, auto-close
- **Raise (Helpdesk, web).** ESS > Helpdesk > New Request. Fields: **Category** (dropdown), **Subject**, **Description**, **Attach File**, **Add CC** (team member) and **Priority** (dropdown). Submit shows a success message (ess/quick-help/create-view-helpdesk-tickets, Upd Sep 2024).
- **Raise (Helpdesk, mobile).** Explore > Helpdesk > Apply: Category, Subject, Description, Priority and Upload File. "The **Assigned To** field automatically pops-up and displays the designated reviewer" (mob/explore-more-mobile-app/helpdesk-support-requests, Upd Sep 2024).
- **Categories.**
  - Admin adds a category with a **Description**, a **Response Time** (days), an **Escalation Period** (days), **Escalation Points** and an **Enabled** check box. Categories can be edited, deleted, and paused or played to hide them from employees (hs/create-help-desk-category).
  - Examples: Employee Information, IT department, Income Tax, Loan; mobile lists HR, Payslips, Loans, Income tax, IT and Employment Information.
  - **No sub-categories** are described for the employee helpdesk. (The NAVOS "Raise a Support Ticket" form has Category and Sub-category, but that ticket goes to greytHR's own support team; see section 11.)
- **Forms.** The Helpdesk form is fixed. **Request Hub** has custom forms: "Click Add Form ... drag and drop the required fields from the Search Field List to customize the form", per task, for initiators and reviewers. Each task can carry up to 5 attachments and a "Make Attachments Mandatory for Reviewer" flag (rh/manage-approval-workflows).
- **Request types (service catalogue).** Request Hub request types can be added or edited ("Click the Edit icon to add/edit the request types"). Each policy has an employee filter. greytHR publishes 16 ready set-ups (section list in Method), for example access card, ID card replacement, business card, workstation, training, creche, maternity leave, family addition, contact change, income-tax deduction, referral, reward nomination, shift allowance, suggestion, complaint and sexual harassment (rhu/*). Salary revision and shift change are built-in Request Hub types (rh/salary-revision-workflow-greythr; rh/setup-shift-change-workflow).
- **Priorities.** Set by the employee (Helpdesk and Request Hub "Priority Level"). No agent-set or automatic priority is described, and the priority values are not listed.
- **On behalf.**
  - Helpdesk: **not described**.
  - Request Hub: managers can "initiate requests for your team members", including several at once ("The system raises separate requests for each selected team member") (ess/reviews/manage-team-requests-greythr, Upd Jan 2025). Since Mar 2026 **Admin** is a default initiator (mu/march-2026-release-updates). Admins can raise salary revisions for many employees (rh/salary-revision-workflow-greythr; mu/january-2026-releases-greythr).
- **Followers.** "Add CC" on both Helpdesk and Request Hub. No watcher list or follow button is described.
- **Statuses.**
  - Helpdesk tabs: **Active** ("still pending for solution") and **Closed** ("resolved/withdrawn"); mobile: Apply / Pending / History. Reviewer actions: Accept, Forward, Resolve; employee action: Withdraw (ess/quick-help/create-view-helpdesk-tickets; ess/reviews/review-helpdesk-requests-ess).
  - Since Jun 2025 admins also have **Close Ticket** "with the existing Accept and Reject options", with "confirmation prompts, audit logging, user notifications, and restrictions to prevent re-closing already resolved tickets" (mu/june-2025-release-updates).
  - Request Hub: Pending and Closed; closed covers "withdrawn, approved, or rejected" (ess/employee-activities/apply-requests-greythr-hub).
  - **Statuses are fixed.** No custom statuses (on hold, awaiting employee) are described.
- **Comments.** The **Application Timeline** on each ticket shows history and lets users "post a comment with an attachment in the ticket" (ess/employee-activities/track-workflow-requests-greythr; ess/reviews/review-workflow-requests).
- **Reopen.**
  - Helpdesk: **not described**.
  - Request Hub: policy option "Initiator can reopen the workflow". "If your admin enables the Reopen Request option you can also reopen your request" (rh/manage-approval-workflows; ess/employee-activities/apply-requests-greythr-hub). No reopen window is described.
- **Auto-close.**
  - Helpdesk: "**Auto close tickets after** spin box, enter or select the days after which you want to close the tickets" (hs/customize-help-desk-options).
  - Request Hub: "Enable auto-close" with a duration counted "from the request initiation date". "**Auto-close automatically rejects the request**" (rh/manage-approval-workflows). So it is a timeout on an open request, not a close-after-resolved rule.

## 2. Routing: agents, teams, assignment, round-robin, transfer, manager routing
- **Reviewers per category.** Help Desk Reviewers > +Add Ticket Reviewer: pick a **Help Desk Category** and a **Designation**, then a **Reviewer** and a **Manager**. Each can be a **Named User** (manager, payroll admin, IT Admin, HR admin) or a specific **Employee** (hs/add-help-desk-reviewer-manager).
- **Different reviewers by ticket type or employee category.** Help Desk Options has "Need multiple reviewers based on ticket type or employee category" and an Employee Category dropdown (hs/customize-help-desk-options).
- **Manager routing.** "manager" is a Named User choice, and managers review their team's helpdesk tickets in ESS (ess/reviews/review-helpdesk-requests-ess).
- **Teams.** There are no agent teams or groups. A category maps to one reviewer/manager pair (per designation).
- **Request Hub routing.** 1 to 5 reviewer levels, each set to a reviewer type. Reviewer types can be Category Based (one reviewer per value, for example each designation or department), Category Based Admin, Employee Specific, Named User, Manager's manager, or Self, each with an effective date (wf/add-workflow-reviewer-type-greythr, Upd Nov 2026).
- **Round-robin, load balancing, skill-based routing:** **not described.**
- **Transfer.** Reviewers can **Forward** a ticket to another employee with a reason (mob/review-requests/review-helpdesk-requests; ess/reviews/review-helpdesk-requests-ess). Request Hub has "Approve & Forward" to the next level.
- **Absence.** **Workflow Delegates** (admin or the reviewer in ESS) hand a workflow to a delegate for a date range, and "the system sends a notification to the delegate" (wf/delegate-workflow-employee; ess/reviews/delegate-your-responsibilities). Helpdesk is not named in the workflow list there, but it is one of the Review categories.
  - Since Apr 2026, when a manager leaves, pending workflows **auto-transfer to the skip-level manager** "(or an alternate approver if needed) once the manager's LWD is completed" (mu/april-2026-release-updates).
- **Queues and views.** The reviewer's Review page has Active and Closed tabs; the Closed tab has a date range and an employee search (ess/reviews/review-workflow-requests). Mobile shows a count of helpdesk requests on the card. No saved views or custom filters are described.

## 3. SLA and escalation
- **Per category, in days:** Response Time, Escalation Period and Escalation Points (hs/create-help-desk-category).
- **Global switch:** "Escalate tickets option to escalate the ticket to the next level if not solved in the defined timelines" (hs/customize-help-desk-options).
- **Request Hub:** "Auto-forward Due Days" per reviewer level ("the task automatically moves to the next-level reviewer"), plus an **Escalation Duration and Escalation Point** for the final reviewer (rh/manage-approval-workflows). Shift change also has "Auto Approve After Days" (rh/setup-shift-change-workflow).
- **Not described:** hours-based SLAs, business hours or holiday calendars in SLA time, pause while waiting for the employee, warnings before breach, SLA by priority, and SLA status on the ticket list. The help pages do not say how "Response Time" is measured or shown.
- The greytHR listicle itself says: "If you need heavy, ITSM-grade SLA and workflow tooling, a dedicated service desk will go deeper" [marketing].

## 4. Channels: web, email, mobile, Slack/Teams, WhatsApp, chat
- **Web (ESS):** Helpdesk and Request Hub (section 1).
- **Mobile app:** Helpdesk raise, track, withdraw, and manager accept/forward/resolve (mob/*). **Request Hub is not on mobile** (rh/manage-approval-workflows, Dec 2024). The app UI comes in 12 languages, including Hindi, Kannada, Tamil, Telugu, Gujarati, Marathi, Malayalam, Bengali and Odia (mob/get-started-ess-mobile-app/greythr-mobile-app-languages).
- **Email:** no email-to-ticket or reply-by-email is described. Event Notification sends mail, mobile push or SMS per module event (modules named: Payroll, Core HR, Attendance, Leave), with "only one unique template ... per event and receiver type" (general-settings/add-edit-event-notification, Upd Jul 2025). **Helpdesk events are not named.** The Close Ticket release says "user notifications" (mu/june-2025-release-updates).
- **Slack / Teams / WhatsApp:** **nothing found** for the employee helpdesk. "Message us on WhatsApp" on greytHR's website is its own sales line.
- **Chat:** NAVOS has a chatbot, and "Bella" is named in marketing as "the friendly chatbot & employee helpdesk" [marketing, hr-software]. In the help centre, Bella and NAVOS raise tickets **to greytHR's support team**, not to the company's HR helpdesk (greythr-navos/navos-ai-assistant-greythr; greythr-pro/manage-support-tickets-greythr). See section 11.

## 5. Confidential / sensitive: POSH, grievance, whistleblower, anonymous, restricted visibility
- **Sexual harassment reporting (rhu/sexual-harassment-reporting-workflow, Upd Feb 2025).**
  - A Request Hub policy with Request Type "Report Sexual Harassment". Parties: Employee, **Internal Complaints Committee (ICC)**, HR team, Legal team (optional).
  - Suggested initiator tasks: describe the incident (dates, times, places), names, evidence. Suggested ICC tasks: acknowledge or verify, interviews, more evidence.
  - Up to 5 levels, auto-forward days, escalation point, reopen and auto-close, like any Request Hub policy.
  - Employee adds remarks, sets a priority and **can add a CC**. "The report is routed confidentially to the Internal Complaints Committee (ICC) for review." ICC members review in ESS > To Do > Review > Request Hub, see the Event Timeline, and Accept or Reject.
  - **Not described:** how confidentiality is enforced (who else can see it, whether admins see it), the POSH Act 90-day inquiry clock, the annual report, interim relief, or anonymity. It uses the word "ICC", the pre-2013 term; the Act says "Internal Committee".
- **Employee complaint submission (rhu/employee-complaint-workflow-setup, Upd Feb 2025).** Same template; reviewer is Manager/HR, optional committee. It says employees can "submit complaints confidentially", without a described control. No Grievance Redressal Committee (IR Code s.4) or 30-day rule.
- **Employee suggestion workflow** (rhu/employee-suggestion-workflow-setup): named, not anonymous.
- **Whistleblower / vigil mechanism:** **nothing found.**
- **Anonymous:** the only anonymity found is "Make voters' identity anonymous" on Engage polls (ess/employee-activities/engage-write-posts-polls-kudos).
- **Restricted visibility.** Since Mar 2026, Event and Request Hub attachments "are accessible without global access and are restricted to only authorized tasks, ensuring proper role-based access and data privacy" (mu/march-2026-release-updates). No restricted or private helpdesk category is described.

## 6. Knowledge base / FAQ and deflection
- **No company HR knowledge base for the helpdesk is described.** The ESS "FAQs" page links to greytHR's own product FAQs; the ESS videos page links to greytHR how-to videos (ess/quick-help/employee-ess-faqs-help; ess/quick-help/ess-video-help-resources).
- **Company Policies and Forms** (Starter and Essential): "Publish all company policies and employee handbook"; Essential adds "Group-wise targeting of published documents" and forms and templates (know-more-greythr/feature-comparison-starter-essential, Upd Jun 2026).
- **Acknowledgement.** "Publishing and acknowledgment of policies" (Essential; listed under Employee Self Onboarding). Dec 2025 added a pill on the onboarding approval page showing whether the policy acknowledgement is done (mu/december-2025-releases-greythr).
- **Deflection:** none is described while raising a ticket. The listicle claims "an FAQ and in-app help to deflect common questions" and NAVOS can "Surface the right workflow the moment you need it without raising a ticket" [marketing].
- **Multi-language articles, article feedback:** not described.

## 7. Agent tools: canned replies, notes, merge/split/link, bulk, approvals, tasks
- **Comments with attachments** on the Application Timeline (section 1). Whether a comment can be internal-only is **not described**.
- **Canned replies, merge, split, link, collision detection:** **not described.**
- **Bulk:** not for helpdesk. Bulk approve/reject/forward exists for attendance regularisation, permission and OT since Apr 2026 (mu/april-2026-release-updates). Admin bulk upload exists for salary-revision requests (mu/january-2026-releases-greythr).
- **Approvals:** Request Hub levels with Approve & Forward and Reject; salary revision adds arrears, effective date, payout month and override salary actions (rh/salary-revision-workflow-greythr).
- **Tasks:** Request Hub tasks per initiator and reviewer, with forms and mandatory attachments, "Mark as Completed" (rh/manage-approval-workflows). Task remarks can be reported in Query Builder since Jan 2026 (mu/january-2026-releases-greythr).
- **From another module:** PMS salary recommendations can trigger the Request Hub salary-revision workflow, "skipping the initiator step" (rh/salary-revision-workflow-greythr; mu/january-2026-releases-greythr). No "raise a query from this payslip or leave" link is described.

## 8. Satisfaction
- **Nothing found.** No CSAT rating, survey or report for helpdesk tickets.

## 9. Reports and dashboards
- **Helpdesk reports:** **none described** in the help centre.
- Request Hub claims "Generate live reports for instant insights" and "Real-time monitoring" (rh/manage-approval-workflows), without naming a report.
- **Query Builder** (Reports > Query Builder) builds custom reports with export to Excel (reports/create-custom-reports-query-builder). No helpdesk category is confirmed; release notes add Query Builder categories for confirmation workflow and task remarks (mu/march-2026-release-updates; mu/january-2026-releases-greythr).
- The workflow listing and its Excel export got matching columns in Aug–Sep 2026 (mu/august-september-2026-product-updates-greythr).
- No SLA compliance or agent performance report is described.

## 10. Automation, API, webhooks
- **Time rules:** auto-close, escalation, auto-forward days, auto-approve after days (sections 1 and 3). Mail Event Handlers send mail before, on or after dated events, but list birthdays, confirmation dates and attendance, not tickets (employee-settings/configure-mail-event-handlers).
- **If-then rules** on tickets: **not described.**
- **API:** REST API is an add-on (₹15 PEPM on Essential and Growth; included in Premium) (know-more-greythr/greythr-plan-comparison). API users are set up under Settings > Account Settings > API users (general-settings/create-api-users-guide). **No helpdesk API is documented.**
- **Webhooks:** only for Payroll Process and Payroll Lock (mu/april-2026-release-updates).
- **MCP** (Claude, ChatGPT, Gemini) covers Core HR, Leave, Attendance, Payroll and Exit; **helpdesk and Request Hub are not listed** (new-releases/connect-greythr-to-claude-chatgpt-mcp-connector, Upd Dec 2026).

## 11. AI (NAVOS etc.)
- **NAVOS** = AI-Enriched Search + AI Co-pilot + AI-Enriched Chatbot, "live across all paid plans" ("greytHR NAVOS included" on every plan) [marketing, pricing] (greythr-navos/navos-ai-assistant-greythr, Upd Nov 2026).
  - The chatbot answers "how to" questions from greytHR's **own** knowledge base, with links and Quick Actions. It has feedback, Read Aloud, voice and regional languages.
  - **"Raise a support ticket"** in NAVOS goes to greytHR support: name, email, phone, preferred language, Question, Details, attachments, "affects all / single / multiple employees", Category and Sub-category, "available for a call after 6:30 PM", CC emails.
  - The privacy page says the chatbot "fetches the answer from our secure knowledge base and internal documentation", stores search history in the account, does not train on customer data, and processes in the customer's region (greythr-navos/data-privacy-security-navos, Upd Nov 2026).
  - Oct 2026: "Ask Navos" for hiring data in Recruit reports, following "role-based permissions for Admin and Employee users" (mu/greythr-october-2026-product-updates).
- **AI on HR helpdesk tickets** (suggested replies, summaries, auto-categorise, sentiment): **not described anywhere.**
- Marketing claims NAVOS can "Surface the right workflow the moment you need it without raising a ticket" and the listicle says it "cuts tickets in the first place" [marketing].

## 12. Audit, retention, permissions, multi-entity
- **Audit:** the Application Timeline / Event Timeline on each ticket or request; "audit logging" on admin Close Ticket (mu/june-2025-release-updates).
- **Retention / deletion:** a Request Hub policy cannot be edited after activation but can be deleted, and "The request also gets deleted from the ESS portal" (rh/manage-approval-workflows). No retention period or DPDP erasure rule for tickets is described.
- **Permissions:** reviewer types and named users (section 2); roles assigned under Employee > Setup > Employee Roles (employee-settings/assign-roles-employee); attachments limited to authorised tasks (section 5).
- **Multi-entity:** reviewers can differ by employee category; each Request Hub policy has an employee filter. Multi-Company Support is an add-on (₹15 PEPM on Growth). Since Jun 2026 employee emails show the employee's own company branding (mu/june-2026-release-updates). No separate helpdesk per entity is described.

## 13. Plans and price
- **Helpdesk:** on Essential and up [marketing, pricing]. Not named on the Starter feature list. "No per-agent fee" [marketing, listicle].
- **Request Hub:** not named by plan. Essential workflows are "Limited"; "Advanced Workflows" for "internal requests" are on Growth (know-more-greythr/greythr-plan-comparison).
- **Base prices** (50 employees included): Essential ₹3,495 / month + ₹45 per extra employee; Growth ₹5,495 + ₹85; Premium custom [marketing, pricing, 14 Dec 2026]. The help article (Upd May 2026) still shows ₹2,495 and ₹4,495.
- **Add-ons that touch helpdesk:** REST API ₹15 PEPM, SSO ₹10 PEPM, Multi-Company ₹15 PEPM, greytHR MCP add-on (included in Premium).

## India-law keyword check
Searched over every page read (DPDP, POSH, harass, grievance, whistle, anonym, confidential, retention):
- **DPDP:** 3 pages. Only for NAVOS ("DPDPA (India's Digital Personal Data Protection Act)", greythr-navos/data-privacy-security-navos), the NAVOS product page ("SOC 2 Type II • ISO 27001:2022 • GDPR • DPDPA") and the listicle ("aligned to India's DPDP Act"). None for the helpdesk.
- **POSH:** 0 hits. **harass:** 1 page (rhu/sexual-harassment-reporting-workflow).
- **grievance:** 1 page, marketing only ("Employee HR helpdesk software: For quick handling of employee requests and certain situations, and grievances", hr-software). No grievance committee or grievance officer.
- **whistle:** 0 hits.
- **anonym:** 2 pages, both Engage polls.
- **confidential:** 2 pages (the sexual-harassment and complaint use cases).
- **retention:** 3 hits, all about keeping staff, not data retention.

## 14. Known limits (things the vendor's own pages say cannot be done)
- **Request Hub is not on the mobile app** ("under development", rh/manage-approval-workflows, Dec 2024). No later release note says it shipped.
- **Request Hub policies are locked after activation:** "You cannot edit the policy after activation, but you can delete it", and deleting it removes the requests from ESS (rh/manage-approval-workflows; rh/setup-shift-change-workflow).
- **Auto-close rejects:** Request Hub auto-close "automatically rejects the request", counted from the initiation date (rh/manage-approval-workflows).
- **Escalation is only for the final reviewer** in Request Hub; earlier levels only auto-forward (rh/manage-approval-workflows).
- **Helpdesk timings are in days** (Response Time, Escalation Period, Auto close) (hs/create-help-desk-category; hs/customize-help-desk-options).
- **Settings are risky to change:** all three Help Desk settings pages say to contact greytHR support first.
- **Admin Close Ticket** cannot re-close an already resolved ticket (mu/june-2025-release-updates).
- **Reviewer types** cannot be deleted while linked to a policy, or deactivated while a workflow is active (wf/add-workflow-reviewer-type-greythr).
- **Event notifications:** one template per event and receiver type (general-settings/add-edit-event-notification).
- **Ageing docs:** all Helpdesk articles are dated Sep 2024. The ESS review article still says "restricted holiday requests" in its tab descriptions (ess/reviews/review-helpdesk-requests-ess), a copy error.
- **NAVOS** makes no decisions: "The AI does not make autonomous decisions about employees, payroll, attendance, performance, or any sensitive HR data" (greythr-navos/data-privacy-security-navos).
- **MCP** does not cover helpdesk or Request Hub (section 10).

## 15. Matrix inputs

| # | Feature | greytHR value | Source | Note |
|---|---|---|---|---|
| 1 | Employee raises a ticket on the web (self-service) | Yes | ess/quick-help/create-view-helpdesk-tickets | ESS > Helpdesk > New Request; also Request Hub |
| 2 | Categories and sub-categories | Partial | hs/create-help-desk-category | Categories with enable/disable; no sub-categories for HR helpdesk (only on NAVOS vendor-support form) |
| 3 | Custom form / fields per category | Partial | rh/manage-approval-workflows | Helpdesk form is fixed; Request Hub has drag-and-drop custom forms per task |
| 4 | Priorities (set by employee or agent, or automatic) | Partial | ess/quick-help/create-view-helpdesk-tickets | Employee picks priority; no agent-set or automatic priority described |
| 5 | Attachments on tickets | Yes | ess/quick-help/create-view-helpdesk-tickets, mob/explore-more-mobile-app/helpdesk-support-requests | Attach on raise; comments with attachments on timeline |
| 6 | Raise on behalf of another employee (agent or manager logs it) | Partial | ess/reviews/manage-team-requests-greythr, mu/march-2026-release-updates | Request Hub: manager for team (bulk), admin initiator; not described for Helpdesk |
| 7 | Followers / CC / watchers on a ticket | Yes | ess/quick-help/create-view-helpdesk-tickets | "Add CC" on Helpdesk and Request Hub |
| 8 | Configurable statuses (open, on hold, awaiting employee, resolved, closed) | Partial | ess/quick-help/create-view-helpdesk-tickets, mu/june-2025-release-updates | Fixed Active/Closed with accept/forward/resolve/withdraw/close; no custom statuses |
| 9 | Reopen after resolve/close (with a window) | Partial | rh/manage-approval-workflows | Request Hub "Initiator can reopen"; no window; not described for Helpdesk |
| 10 | Auto-close after resolution when the employee does not reply | Partial | hs/customize-help-desk-options, rh/manage-approval-workflows | "Auto close tickets after N days"; Request Hub auto-close rejects open requests, not resolved-wait |
| 11 | Service catalogue / request templates (pre-filled request types) | Yes | rh/manage-approval-workflows, rhu/* | Editable request types; 16 published use-case set-ups |
| 12 | Agent teams / groups per category | Partial | hs/add-help-desk-reviewer-manager | One reviewer + manager per category/designation; no teams |
| 13 | Assignment rules (by category, location, entity, department) | Yes | hs/add-help-desk-reviewer-manager, hs/customize-help-desk-options, wf/add-workflow-reviewer-type-greythr | By category, designation, employee category; category-based reviewer types |
| 14 | Round-robin or load-balanced auto-assign | ? | - | Not mentioned |
| 15 | Skill-based routing | ? | - | Not mentioned |
| 16 | Route a category to the reporting manager | Yes | hs/add-help-desk-reviewer-manager, ess/reviews/review-helpdesk-requests-ess | "manager" as named-user reviewer; managers review team tickets |
| 17 | Transfer / reassign between agents or teams | Yes | mob/review-requests/review-helpdesk-requests | Forward to another employee with reason |
| 18 | Agent availability / out-of-office handling | Partial | wf/delegate-workflow-employee, mu/april-2026-release-updates | Workflow delegates by date; auto-transfer to skip-level after manager's LWD |
| 19 | Agent queues, views, saved filters | Partial | ess/reviews/review-workflow-requests | Active/Closed tabs, date range, employee search; no saved views |
| 20 | First-response SLA | Partial | hs/create-help-desk-category | "Response Time" in days per category; tracking not described |
| 21 | Resolution SLA | Partial | hs/create-help-desk-category, hs/customize-help-desk-options | Escalation period in days; escalate "if not solved in the defined timelines" |
| 22 | SLA by priority and/or category | Partial | hs/create-help-desk-category | By category only |
| 23 | Business hours and holidays in SLA time | ? | - | Not mentioned |
| 24 | SLA pause (awaiting employee / on hold) | ? | - | Not mentioned |
| 25 | Breach alerts and warnings before breach | ? | - | Only escalation after the period |
| 26 | Multi-level escalation (escalation matrix) | Partial | hs/customize-help-desk-options, rh/manage-approval-workflows | Escalate to next level; Request Hub auto-forward per level + one escalation point |
| 27 | SLA status shown on ticket list | ? | - | Not mentioned |
| 28 | Email-to-ticket (send an email, get a ticket) | ? | - | Not mentioned |
| 29 | Email replies thread back into the ticket | ? | - | Not mentioned |
| 30 | Mobile app: raise and track | Yes | mob/explore-more-mobile-app/helpdesk-support-requests, mob/review-requests/review-helpdesk-requests | Helpdesk only; Request Hub not on mobile |
| 31 | Slack / Microsoft Teams | ? | - | Not mentioned |
| 32 | WhatsApp | ? | - | Not mentioned (WhatsApp only for greytHR sales) |
| 33 | Chatbot / live chat | Partial | greythr-navos/navos-ai-assistant-greythr, [marketing] | NAVOS/Bella chat for greytHR product help and vendor tickets, not employee HR queries |
| 34 | Phone / walk-in logged by agent | ? | - | No helpdesk on-behalf entry described |
| 35 | Confidential / restricted-visibility tickets or categories | Partial | rhu/sexual-harassment-reporting-workflow, mu/march-2026-release-updates | "Routed confidentially" claim; attachments limited to authorised tasks; no restricted category setting |
| 36 | Anonymous reporting | ? | ess/employee-activities/engage-write-posts-polls-kudos | Only anonymous poll voters |
| 37 | POSH complaint workflow (Internal Committee) | Partial | rhu/sexual-harassment-reporting-workflow | Request Hub use case routed to "ICC"; generic workflow |
| 38 | POSH timelines (90-day inquiry etc.) tracked | ? | - | Only generic auto-forward/escalation days |
| 39 | POSH annual report | ? | - | Not mentioned |
| 40 | Grievance Redressal Committee workflow (IR Code s.4, 30 days) | Partial | rhu/employee-complaint-workflow-setup | Generic complaint workflow; no GRC or 30-day rule |
| 41 | Whistleblower / vigil mechanism (audit committee access) | ? | - | Not mentioned |
| 42 | Identity masking / retaliation protection | ? | - | Not mentioned |
| 43 | Knowledge base articles | Partial | know-more-greythr/feature-comparison-starter-essential | Company Policies and Forms (policies, handbook); no helpdesk KB |
| 44 | Article categories and visibility by group (location, entity, role) | Partial | know-more-greythr/feature-comparison-starter-essential | "Group-wise targeting of published documents" (Essential) |
| 45 | Article suggestions while raising (deflection) | ? | [marketing] | Listicle claims FAQ/in-app help deflection; no help article describes it |
| 46 | Article feedback ("was this helpful") | ? | - | Only feedback on NAVOS chat answers |
| 47 | Policy documents with acknowledgement | Yes | know-more-greythr/feature-comparison-starter-essential, mu/december-2025-releases-greythr | "Publishing and acknowledgment of policies"; onboarding acknowledgement pill |
| 48 | Multi-language articles | ? | mob/get-started-ess-mobile-app/greythr-mobile-app-languages | App UI in 12 languages; articles not mentioned |
| 49 | Canned replies / macros | ? | - | Not mentioned |
| 50 | Internal (private) notes | ? | ess/employee-activities/track-workflow-requests-greythr | Timeline comments; private notes not described |
| 51 | Merge tickets | ? | - | Not mentioned |
| 52 | Split a ticket | ? | - | Not mentioned |
| 53 | Link related tickets / parent-child | ? | - | Not mentioned |
| 54 | Bulk actions on tickets | ? | mu/april-2026-release-updates | Bulk review only for attendance/permission/OT requests |
| 55 | Collision detection (two agents on one ticket) | ? | - | Not mentioned |
| 56 | Approvals inside a ticket | Yes | rh/manage-approval-workflows | Request Hub up to 5 levels, approve & forward, reject |
| 57 | Tasks / sub-tasks inside a ticket | Yes | rh/manage-approval-workflows | Request Hub tasks with forms, attachments, mark completed |
| 58 | Ticket raised from another module (e.g. payslip or leave query) | Partial | rh/salary-revision-workflow-greythr | PMS salary recommendation triggers Request Hub; no payslip/leave query link |
| 59 | CSAT rating after close | ? | - | Not mentioned |
| 60 | CSAT report / filter | ? | - | Not mentioned |
| 61 | Helpdesk dashboard (open, overdue, by category) | Partial | rh/manage-approval-workflows, mob/review-requests/review-helpdesk-requests | Request Hub "real-time monitoring" claim; count on review card; no dashboard described |
| 62 | SLA compliance report | ? | - | Not mentioned |
| 63 | Agent / team performance report | ? | - | Not mentioned |
| 64 | Export (CSV / Excel) | Partial | mu/august-september-2026-product-updates-greythr, reports/create-custom-reports-query-builder | Workflow listing Excel export; Query Builder export; helpdesk not named |
| 65 | Custom reports / report builder on tickets | Partial | reports/create-custom-reports-query-builder, mu/january-2026-releases-greythr | Query Builder; task remarks; helpdesk fields not confirmed |
| 66 | Event rules (if X then Y) on tickets | ? | general-settings/add-edit-event-notification | Event notifications exist; helpdesk events not named |
| 67 | Time-based rules (reminders, nudges) | Partial | hs/customize-help-desk-options, rh/manage-approval-workflows | Auto-close, escalation, auto-forward days; "reminders" claimed for Request Hub |
| 68 | Public API / webhooks for tickets | ? | know-more-greythr/greythr-plan-comparison, mu/april-2026-release-updates | REST API add-on; webhooks payroll only; MCP excludes helpdesk |
| 69 | AI answers from the knowledge base (bot / assistant) | Partial | greythr-navos/navos-ai-assistant-greythr | NAVOS answers from greytHR's product KB, not company HR content |
| 70 | AI suggested reply for agents | ? | - | Not mentioned |
| 71 | AI ticket summary | ? | - | Not mentioned |
| 72 | AI auto-categorise / route | ? | - | Not mentioned |
| 73 | AI sentiment / urgency detection | ? | - | Not mentioned |
| 74 | Audit trail / activity log of ticket actions | Yes | ess/employee-activities/track-workflow-requests-greythr, mu/june-2025-release-updates | Application/Event Timeline; audit logging on Close Ticket |
| 75 | Retention / deletion rules for tickets | Partial | rh/manage-approval-workflows | Deleting a policy deletes its requests from ESS; no retention rule |
| 76 | Data-protection requests handled (DPDP / GDPR grievance officer) | ? | greythr-navos/data-privacy-security-navos | DPDP named only for NAVOS |
| 77 | Multi-entity / location-scoped helpdesks | Partial | hs/customize-help-desk-options, rh/manage-approval-workflows | Reviewers by employee category; employee filter per policy; multi-company add-on |
| 78 | Role-based agent permissions | Partial | hs/add-help-desk-reviewer-manager, mu/march-2026-release-updates | Named-user reviewer roles; attachments limited to authorised tasks; no agent permission sets |
