# Zoho People: HR Help Desk (Cases), deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms, installs or downloads were used.

## Method and sources
- **Scope.** Zoho People 5.0, the **HR Help Desk** service (called "Cases" until Feb 2025, WN). Also the parts around it: reports, Zia (AI), mobile, Cliq, Slack and Teams, the public case API, automation, plans and price. A short Zoho Desk section at the end is a reference only (not HR).
- **Help centre.** The KB pages at `help.zoho.com/portal/en/kb/people` are drawn by script, so a plain page fetch returns an empty shell. What worked:
  - The Zoho Desk portal API, with the portal id found in the page source: `https://help.zoho.com/portal/api/kbArticles/search?portalId=<id>&searchStr=<words>&limit=50` (search), `.../kbArticles?portalId=<id>&categoryId=<id>&limit=50` (list a section) and `.../kbArticles/<articleId>?portalId=<id>` (full article body as HTML). A `locale` or `permalink` parameter is rejected.
  - The Administrator Guide > **HR Help Desk** section (category id 205219019439887964, slug `query-management`) has **14 articles**. All 14 were read in full. The API gives each article's "modified" date, shown as "Upd" in the tag table.
- **Count.**
  - **43 pages read with content:** the 2 index pages (admin guide and HR Help Desk section), the 14 HR Help Desk articles, HR Help Desk Reports, the old 4.0 employee "Cases" page, the HR Help Desk FAQ, the mobile guide, Automation overview, Approvals overview, Slack, Teams, Recycle Bin, GDPR, Activity Log, Zia prompts, Zia overview, Cliq, the API guide, Email Templates, the HR help desk marketing page, What's new, the pricing comparison and its price file, the features page, the API overview, 3 case API pages, a Zoho blog guide and the Zoho Desk features page.
  - 3 web searches.
  - **Could not read:** `zoho.com/people/hr-help-desk.html` and `zoho.com/people/pricing.html` (404). `.../query-management/articles/cases-agents` (a search hit) returns only the empty shell and is **not** in the section list, so it seems retired. 5 guessed API page names (view-case-details, update-case and others) gave 404. The API overview's menu is drawn by script and could not be listed. Screenshots and help videos in the articles could not be read.
- **Tags.** "KB/" stands for `https://help.zoho.com/portal/en/kb/people/administrator-guide/`. "HD/" stands for `KB/query-management/articles/`.
  - **[marketing]** marks a zoho.com product page or blog: vendor claims I did not verify.
  - **[api]** marks a zoho.com/people/api page.
  - **[old]** marks a Zoho People 4.0 page.

### Source tags used in this file and in the Matrix
| Tag | URL | Upd |
|---|---|---|
| HDO | HD/cases-service-overview | 2025-07-25 |
| GLO | HD/cases-glossary | 2025-02-17 |
| HDS | HD/cases-settings | 2025-10-10 |
| CAT | HD/case-categories | 2026-09-16 |
| CUS | HD/cases-customization | 2026-04-13 |
| FB | HD/cases-feedback-settings | 2025-10-10 |
| AUT | HD/enable-or-disable-notifications (HR Help Desk - Automation) | 2025-10-10 |
| ADM | HD/set-up-permission (Add HR Help Desk Service Administrator) | 2025-02-17 |
| OPS | HD/hr-help-desk-operations | 2025-07-25 |
| US | HD/cases-user-service | 2025-02-17 |
| CRE | HD/case-request-employee | 2025-10-10 |
| CRA | HD/case-request-administrators | 2025-02-17 |
| WL | HD/watchlist | 2025-10-10 |
| FAQ | HD/faq-cases | 2025-10-10 |
| RPT | KB/reports/articles/cases-reports-zoho-people | 2025-07-25 |
| FAQX | https://help.zoho.com/portal/en/kb/people/faq/hr-help-desk-cases-faq/articles/faq-hr-help-desk-cases | 2026-09-07 |
| EH4 | https://help.zoho.com/portal/en/kb/people/zoho-people-4-0/employee-handbook-zoho-people-4-0/employee-cases/articles/zoho-people-employee-cases [old] | 2020-02-12 |
| MOB | https://help.zoho.com/portal/en/kb/people/mobile/mobile-app-guide/articles/zoho-people-mobile-application-help-guide | - |
| AUTO | KB/common-settings/articles/automation-overview-usecases | 2026-09-28 |
| APPR | KB/common-settings/articles/approvals-overview-use-cases | 2026-03-24 |
| SLK | KB/marketplace/third-party-integrations/articles/slack-integration-zoho-people | 2026-07-10 |
| TMS | KB/marketplace/third-party-integrations/articles/zoho-people-for-microsoft-teams | 2026-10-12 |
| CLIQ | KB/marketplace/zoho-integrations/articles/zoho-cliq-integration-with-zoho-people | 2026-08-18 |
| RB | KB/operations/data-administration/articles/recycle-bin-zoho-people | 2026-07-07 |
| ALOG | KB/operations/data-administration/articles/activity-log-zoho-people | 2026-05-29 |
| GDPR | KB/compliance/articles/gdpr-compliance-2025 | 2026-03-24 |
| ZIA | KB/zia-zoho-people/articles/zia-prompts (section 7, HR Help Desk) | 2026-11-09 |
| ZIAC | KB/zia-zoho-people/articles/zia-chat-bot-zoho-people | 2026-07-09 |
| APIG | https://help.zoho.com/portal/en/kb/people/api-guide/articles/zoho-people-api-guides | 2026-03-03 |
| EMT | KB/common-settings/articles/email-template-zoho-people | 2026-02-04 |
| API-ADD | https://www.zoho.com/people/api/add-case.html [api] | - |
| API-LIST | https://www.zoho.com/people/api/view-case-list.html [api] | - |
| API-VIEW | https://www.zoho.com/people/api/view-case.html [api] | - |
| WN | https://www.zoho.com/people/whats-new.html | - |
| PRC | https://www.zoho.com/people/pricing-comparison.html [marketing] | - |
| PJ | https://www.zoho.com/sites/zweb/json/pricing/people-pricing-val.json (the price file the comparison page loads) | - |
| MKT | https://www.zoho.com/people/hr-helpdesk-software.html [marketing] (`hr-case-management.html` redirects here) | - |
| FEAT | https://www.zoho.com/people/features.html [marketing] | - |
| KH | https://www.zoho.com/people/hrknowledgehive/a-guide-to-using-cases-in-zoho-people.html [marketing], blog, updated 17 Sep 2026 | - |
| DESK | https://www.zoho.com/desk/features.html [marketing] (Zoho Desk, not HR) | - |
| PG | zoho-pages.md in this folder (earlier screen notes: Ask Us, My Requests, Help Desk settings, case form) | - |

## Quick map (navigation)
- **Employee side: Left bar > HR Help Desk** (CRE, US, WL, FAQ, PG):
  - **Categories:** a big FAQ search ("Search FAQ" / "Find help") on top, then category cards, each with an **Ask Us** button.
  - **My Requests:** the employee's own cases by status. Open a case to reply, cancel or give feedback.
  - **Watchlist:** cases where the user was @mentioned.
  - **FAQ:** search all FAQs.
- **Agent and admin side: Operations > HR Help Desk** (OPS; the Agents tab moved here from the user service in Jul 2025, WN):
  - Tabs: **My Cases**, **Open Cases**, **Escalated Cases**, **Unpicked** (also called Unmanaged or Unassigned), **All Cases**, plus **Categories** ("Ask Case for User", to raise a case for someone else).
  - Status filters inside: Open, In Progress, Pending, On Hold.
- **Settings > HR Help Desk** (HDS, CAT, CUS, FB, AUT, ADM):
  - **Preferences:** Categories, Customization (Case status, Source of request, Restrictions), Feedback.
  - **Automation:** notifications, workflows, email alerts, custom functions, email and letter templates, workflow logs.
  - **Permissions:** Cases Administrators.
- **Reports > Organization Reports > HR Help Desk** (RPT): Requested vs Closed, Overall status, Requested vs Escalated, Feedback, SLA report.
- **Mobile:** Home > More > HR Help Desk, and Operations > HR Help Desk for agents (MOB).
- **Zia** (web, mobile, Cliq; text only in Slack and Teams) can search FAQs, raise, read, update and report on cases (ZIA, CLIQ).

---

## 1. Tickets/cases: raise, categories, forms and fields, priorities, statuses, followers, reopen, auto-close
- **Who can raise** (HDO): all employees can raise a case, cancel it, comment on their cases and on cases in their watchlist, and search FAQs.
- **Raise a case, employee** (CRE):
  - HR Help Desk > Categories > **Ask Us** on a category.
  - Form fields: **Subcategory** (dropdown), **Priority**, **Subject**, **Description** (rich text, PG), **Attachments**.
  - The right side shows the category's **agent details**, **References** and **FAQs** (CRE, PG).
  - Then track it in My Requests, reply to the agent in a thread, and get a feedback email when it closes.
- **Raise a case, admin or agent** (CRA): same form plus **Employee** (raise for yourself or anyone), **Source of request** (the channel the employee used) and **Case status** (set at creation).
- **Raise for another user from Operations** (OPS): Operations > HR Help Desk > Categories > "Ask Case for User".
- **Cancel:** My Requests > case > ... > Cancel Request (CRE). A cancelled case "can no longer be worked on by the agents or admins" (GLO).
- **Categories** (CAT):
  - Two defaults: **General Queries**, and **Ask Your Manager** (off by default; sends the query to the reporting manager).
  - Add a category: icon, name, short description, **locations** it applies to (all by default) and the agent.
  - A new category is saved as a **draft**, then set up and enabled.
  - Setup tab: **Prefix** for case numbers (prefix TR gives TR00001), display and detailed description, category administrator, and "Mandate category administrators to manage case assignments".
  - **Subcategories** with their own agents, and an option to make the subcategory **mandatory** (CAT). Example: Travel > Domestic, International (GLO).
  - Categories can be enabled, disabled and reordered by drag (CAT, PG).
- **Custom fields:** no help article describes adding custom fields to the case form. The fields are the fixed ones above. Customization covers only status labels, source labels and restrictions (CUS).
- **Priority** (CRE, OPS, CUS; WN Mar 2026):
  - The employee sets it when raising (the default shown is Medium, PG). The agent can change it.
  - It can be an SLA criterion (CAT).
  - **"Restrict Case Priority Access"** hides the priority field everywhere. First you must remove any SLA that uses priority.
- **Statuses** (GLO): six fixed statuses: **Open, In Progress, Pending** (input needed from the requester), **On Hold, Closed, Canceled**.
  - The labels can be renamed and reordered, but no status can be added (CUS).
  - The API calls Pending "Awaiting action from Requestor" (API-LIST).
  - The mobile guide lists Open, In Progress, **Resolved** and Closed (MOB). "Resolved" is in no other source.
- **Followers / watchers:** @mention someone in a case and it shows in their **Watchlist**. They can comment, add an FAQ or attach an FAQ (WL, KH). The API shows a "followerMode", the reason a case is in the user's watchlist (API-LIST).
- **Reopen** (CUS, FB):
  - Requesters can reopen closed cases unless **"Restrict Reopening Cases"** is on. Admins and agents can always reopen.
  - **"Restrict Comments on Closed Cases"** blocks all comments after close.
  - Feedback can **reopen a case automatically** after a bad or poor rating (FB).
  - No reopen time window is described.
- **Auto-close** when the employee does not reply: not described.
- **Mandatory description:** a restriction toggle (CUS).
- **Delete own comment** in a case (Aug 2020, WN).
- **Request templates / service catalogue:** none. Categories and subcategories are the only structure. HR letters (address proof and others) are a separate HR Letters service (PG).

## 2. Routing: agents, teams, assignment rules, round-robin, transfer, manager routing
- **Roles** (HDO, GLO):
  - **Requester:** any employee.
  - **Case agent:** handles cases in their assigned categories.
  - **Category Admin:** edits the category and assigns or unassigns agents on its cases.
  - **Cases (service) Administrator:** all settings and data.
- **An agent can be an individual, a user group or a department** (GLO, CAT, KH).
  - If a case goes to a group or department, **the group or department head assigns it to a member, or a member picks it up** (OPS).
- **Location-based routing** (CAT, KH):
  - Agents are added per location. Cases from employees in that location go to those agents.
  - "Agents assigned to a specific location can only handle cases raised by employees from that location."
- **Subcategory routing:** subcategory agents get the cases raised in that subcategory (CAT).
- **Manual triage:** with "Mandate category administrators to manage case assignments" on, every new case lands in **Unmanaged / Unpicked Cases** for the category admin to assign (CAT, OPS).
- **Transfer / reassign** (OPS, ZIA):
  - Change the agent from the case's right panel.
  - Unassign yourself (... > Unassign).
  - Change the category or subcategory (Zia "Reclassify a case"; the API flag "needCategoryChange" shows who may do it, API-VIEW).
- **Manager routing:** the **Ask Your Manager** category sends the query to the reporting manager (CAT; Feb 2025, WN).
- **Round-robin, load balancing, skill-based routing, agent availability or out-of-office:** none described. Zoho Desk has workload, availability and skill-based assignment (DESK), but People does not mention any.
- **Views** (OPS): My Cases, Open, Escalated, Unpicked, All, and status filters. The API filters by status, category, requester, text query and time period (today, yesterday, 7 days, 30 days) (API-LIST). Saved custom views are not described.

## 3. SLA and escalation
- **Where:** each category has an **SLA** tab (CAT). Help desk SLA Tracking is a plan feature (PRC).
- **Several SLAs per category.** "The right SLA will be triggered automatically based on criteria and priority" (CAT).
- **SLA fields** (CAT):
  - Name and description.
  - **Criteria** on system fields or case details, joined with AND/OR.
  - **First escalation level** conditions.
  - **Closure time** in days, hours or minutes.
  - **Operational days:** **Calendar days** or **Business days**. Business days follow "the requestor's official working hours". Holidays are not mentioned.
  - **Reminder email** at a time you set.
  - **More escalation levels** can be added.
  - Enable or disable, clone and delete an SLA.
- **SLA type:** only a closure (resolution) time is described. No **first-response** SLA is mentioned.
- **Escalation result:** a case that misses its SLA becomes **escalated** and shows in the Escalated Cases tab (OPS, RPT). The API has "isEscalatedUser" (the case was escalated to this user) (API-VIEW).
- **SLA timer** (API-LIST, API-VIEW): each case carries "nextViolation" (a countdown to the next breach), "currentStatus" (1 start, **2 paused**, 3 stop) and "isViolated". So the timer can pause, but no help article says what pauses it.
- **SLA report** (Jul 2025, WN; RPT): met vs missed, filtered by hours, days or weeks, with average residual time, average violation time and escalation counts. It is only under Reports > HR Help Desk > Organization Reports.
- **Marketing:** "providing actions for escalations when timelines are not met" (MKT) [marketing].

## 4. Channels: web, email-to-case, mobile, Cliq/Slack/Teams, WhatsApp, chat
- **Web:** yes (CRE).
- **Email:** email is used only for **notifications** and the **feedback link** (AUT, FB). No email-to-case address and no reply-by-email are described.
  - "Source of request" is a list an admin picks from when logging a case for someone (CRA). The default values are not listed. They can be renamed (CUS).
  - The marketing page sells the help desk as a way to avoid "back-and-forth emails, phone calls" (MKT) [marketing].
- **Mobile app** (MOB):
  - Employees: Home > More > HR Help Desk. Pick a category, add subject, description and attachments, then submit. My Requests shows status, and you can reply. Watchlist works too.
  - Agents: Operations > HR Help Desk shows My Cases, and cases by status (Open, Escalated, Unpicked).
  - Marketing: "agents can address them, update case progress, and resolve issues on the go" (MKT) [marketing].
- **Zoho Cliq** (CLIQ): through Zia in the Zoho People bot, users can "Search FAQs, raise HR cases, view cases, update case status or priority, reply to cases, and access case/SLA reports". File upload is not available through Zia in Cliq.
- **Slack and Microsoft Teams** (SLK, TMS, ZIAC):
  - The native slash commands and keywords cover leave, attendance, approvals and similar. **No case commands are listed.**
  - Zia can be reached from Slack and Teams with "all text-based interactions". So the Zia help desk prompts (ZIA) should work there, but no page says so for cases.
  - Teams works in 1:1 chat only.
- **Feeds and notification centre:** reply to comments or change status from within Feeds or the notification centre (KH) [marketing].
- **WhatsApp:** not found.
- **Chatbot:** Zia (web, mobile, Cliq) can search FAQs and raise and track cases (ZIA). **Live chat** with an agent: not found.
- **Phone or walk-in:** an admin or agent logs the case for the employee and picks the source of request (CRA).

## 5. Confidential/sensitive cases: anonymous, POSH, grievance, whistleblower, restricted visibility
- **Visibility:**
  - "The interaction in every ticket stays only between the employee and the agent", unless the employee @mentions someone (KH) [marketing].
  - Admins see All Cases. Category admins see their category (HDO, OPS).
  - Location-scoped agents see only their location's cases (CAT).
- **No restricted or confidential category option**, no case-level privacy flag and no hiding of the requester's name are described.
- **Anonymous cases:** not found. "Anonymous" appears only for surveys and performance feedback (ZIA, MOB).
- **POSH, Internal Committee, grievance committee, whistleblower or vigil mechanism:** not found in any help desk page.
  - The marketing page and FAQ mention "grievances" only in general words (MKT, FEAT) [marketing].
  - The only harassment mention is the 5.0 launch note: Files "Policy documents" can share an anti-sexual harassment policy (May 2024, WN).
- **India-law keyword check** over all 43 pages read (DPDP, POSH, harass, grievance, whistle, anonym, confidential, retention):
  - **DPDP 0, POSH 0, whistle 0.**
  - **harass 1:** WN, the 5.0 launch note about Files policy documents.
  - **grievance 4:** marketing only (MKT twice via the redirect, FEAT "queries and grievances", KH quoting a study).
  - **anonym 2:** survey and anonymous-survey lines (MOB, ZIA). None about cases.
  - **confidential 2:** a WN line on performance-data permissions, and MOB's multi-rater "confidentiality settings". None about cases.
  - **retention 1:** the Recycle Bin data-retention setting (RB).
  - **privacy:** GDPR page and KH. KH's hits are page chrome; its only content hit is the "between the employee and the agent" line above.

## 6. Knowledge base / FAQ and deflection
- **FAQs per category** (CAT, FAQ): question, answer, **tags** and **attachments**.
- **Agents create FAQs from a case** (OPS, WL):
  - **Save:** adds the FAQ to the category.
  - **Save and Attach:** adds it to the category and attaches it to the reply.
  - **Attach FAQ:** puts an existing FAQ into a reply. The requester clicks it to read it.
- **References** per category (CAT): documents from desktop, Zoho WorkDrive, Google Drive, Dropbox, OneDrive, Box or Evernote, plus URLs. **References can be limited to chosen locations.**
- **Deflection** (CRE, CRA, EH4, PG):
  - Search FAQs before raising (Categories > Search FAQ, and the FAQ tab).
  - The raise form shows the category's FAQs and References on the right.
  - The 4.0 page said: type your question into the search bar to see whether any FAQs match, then raise if none do.
  - No automatic article suggestions from the typed subject are described.
- **Goal:** "decrease the number of repetitive case requests" (FAQ).
- **Article feedback ("was this helpful"), multi-language FAQs, article approval or versioning:** not found.
- **Policy documents with acknowledgement** live in the **Files** service, not the help desk. Zia can produce "Consent and Acknowledgement reports" per file (ZIA). Policy documents shipped with 5.0 (May 2024, WN).
- **Zia** can "Summarize policy documents" (ZIA).

## 7. Agent tools: canned replies, notes, merge/split/link, bulk, approvals, tasks
- **Reply editor** (OPS): formatted comment, link, file attachments, Add FAQ and Attach FAQ. Submit with a status change from the dropdown.
- **Right panel** (OPS): change status, priority and agent.
- **Tasks** (GLO, OPS, KH):
  - Add tasks to a case and assign them to yourself or your reportees. An admin can assign to anyone.
  - Example from KH: ask finance to fix a benefits statement.
- **Internal notes:** the help articles describe only comments. Zia's prompt list says "Post a reply or internal comment" (ZIA), but no help page says how a private note works.
- **Canned replies / macros:** not found. Attaching FAQs is the nearest thing.
- **Merge, split, link, parent-child, clone, bulk actions, collision detection:** not found in People. Zoho Desk has merge, clone, split and parent-child (DESK).
- **Approvals inside a case:** not found. The Approvals engine runs on forms such as leave (APPR). It is not tied to cases.
- **Case raised from another module** (a payslip or leave screen): not found.

## 8. Satisfaction
- **Agent feedback** (FB): Settings > HR Help Desk > Preferences > Feedback.
  - A custom feedback message.
  - **3- or 5-point scale.** This is a one-time choice at first setup.
  - Custom follow-up and thank-you messages.
  - **Reopen cases automatically on bad or poor ratings**, and notify the agents.
  - Pick the **categories where feedback is mandatory** at closure.
- **How employees rate:** a link in the closure email, or HR Help Desk > My Requests > the case (FB).
- **Feedback report** (RPT).

## 9. Reports and dashboards
- **Five reports** under Reports > Organization Reports > HR Help Desk (RPT):
  1. **Requested vs Closed** (by hours, weeks or months).
  2. **Overall status** per category, with a drill-down list.
  3. **Requested vs Escalated.**
  4. **Feedback.**
  5. **SLA report** (met or missed; average residual time, average violation time, escalation count; Jul 2025, WN).
- **Filters:** time, category "and more" (RPT).
- **Zia:** case-status and SLA reports by prompt (ZIA). Zia can also draw charts for report-type questions (ZIA overview text).
- **Marketing:** "analyzing the total number of escalations, quality of resolutions, and commonly asked questions" (MKT). KH also mentions peak times and average resolution time [marketing]. No help article describes such reports.
- **Agent workload or productivity report:** not described. Feedback is per agent (FB).
- **Export:** not described for these reports.
- **Custom reports** are a Premium/Enterprise feature (PRC). No page says they cover cases.

## 10. Automation, API, webhooks
- **Help desk automation** (AUT):
  - Turn agent and requester notifications on or off, per status. Recipient: the **current agent** or **all agents involved**.
  - **Workflows** for **email alerts** and **custom functions**.
  - **Email and letter templates.** The email templates article names "cases" among the services that have templates (EMT).
  - Workflow logs.
- **What the platform has** (AUTO): workflows, blueprints, email alerts, field updates, webhooks, custom functions and schedulers. "Not all services support every automation feature." For the help desk, only notifications, workflows (email alerts, custom functions) and templates are listed (AUT). Webhooks and field updates are not named for cases.
- **Time-based rules:** only the SLA reminder email and escalation levels (CAT). Time-based workflows for cases: not described.
- **Public API** [api] (API-ADD, API-LIST, API-VIEW; plans: Essential HR and up, APIG):
  - `api/hrcases/addcase`: needs categoryId and subject; description is optional. Returns the record id and case id.
  - **Listing:** `getRequestedCases`, `getMyCases`, `getUnassignedCases`, `getOpenCases` and `getAllCases`, with filters for status ids, category ids, text query, requester and time period. Returns 25 cases per call.
  - `viewcase`: details, files (with download URLs), permitted status changes, SLA timer and escalation flag.
  - **Limit:** 30 requests a minute, then a 5-minute lock.
  - **No API page was found for** updating a case, adding comments or listing categories (5 guessed names gave 404).

## 11. AI (Zia)
- **Zia's HR Help Desk functions** (ZIA, Upd 9 Nov 2026), each with a sample prompt and an access level:
  - **FAQ search:** "Search the HR knowledge base for instant answers before raising a case". User, admin, agent.
  - **Browse case categories; assigned categories; category and subcategory details.**
  - **Raise HR case** under a category and subcategory.
  - **Look up a case by ID; list my cases** with agent details.
  - **Reclassify a case** to another category or subcategory. User, admin, agent.
  - **Update case status.** Admin, agent.
  - **Change priority.**
  - **Reply and comment**, "a reply or internal comment".
  - **Case and SLA reporting.**
- **Where Zia runs** (ZIAC, CLIQ, SLK, TMS): web (Home > Zia, typing or voice), mobile, the Cliq bot, and Slack and Teams (text only).
- **Zia rules** (ZIAC):
  - Admin roles only by default. Other roles must be granted.
  - Answers follow the user's permissions.
  - Admins can add **custom instructions**. Example: refuse salary questions.
  - Data goes to a "Zoho-hosted LLM". "Sensitive, protected, and ePHI data will not be shared."
  - Not available in some regions.
- **Zia is on every plan, including Free** (PRC).
- **Not found:** AI-suggested replies, AI case summaries, automatic categorising or routing, and sentiment or urgency detection. Zoho Desk advertises "Predictive" Zia and "Zia Agents" (DESK), but none of this is described for People's help desk.

## 12. Audit, retention, permissions, multi-entity
- **Permissions** (HDO, ADM, FAQX):
  - Four layers: requester, agent, category admin, Cases Administrator.
  - A Cases Administrator must be an admin-role user and can add other admins. Added at Settings > HR Help Desk > Permissions.
  - If nobody can open HR Help Desk, the **Super Admin** must add a Cases Administrator (FAQX).
  - "Admin for Cases", with exclusive access to Cases settings and data, shipped Apr 2020 (WN).
- **Audit trail** (ALOG):
  - The org Activity Log keeps changes for **6 months**, with who made them, and exports as CSV.
  - Cases are **not named** among the tracked areas, which are customization, permissions, records, backups, files, blueprints and others.
  - A comment deletion "remove[s] its trace" (Aug 2020, WN).
- **Retention** (RB):
  - The org Recycle Bin keeps deleted records for 30 days. The retention period can be set in months under Organization Policy (in years for the Japan data centre).
  - "Records deleted in other core system forms, such as leave, attendance, performance forms cannot be restored." **Cases are not named.**
  - No case-specific retention rule.
- **Data protection** (GDPR): access, rectify, erase chosen fields, restrict processing, export with a password, field audit history, IP and geo limits, personal and encrypted fields. **No DPDP page and no grievance-officer flow** were found.
- **Multi-entity:** categories, agents and references are **location-scoped** (CAT). Multi-entity management is on every plan (PRC), but no help desk page talks about entities or legal entities.

## 13. Plans and price
- **Plan grid 1** (Free / Essential HR / Professional / Premium / Enterprise; PRC):
  - The HR Help Desk rows (Case Categories, Case Agents, SLA Tracking) are **Enterprise only**.
  - Essential HR, Professional and Premium can buy an **HR Help Desk add-on**, priced per user, monthly or yearly.
  - **Free: no help desk.**
- **Plan grid 2** (Free / Essential HR / Workforce / Talent / Enterprise; PRC): help desk Categories, Agents and SLA Tracking show **Yes for every paid plan**. The INR price file has no values for these plan names (PJ), so this grid is probably for another region (my inference).
- **INR prices from the page's price file** (PJ), per user per month:

| Plan | Billed monthly | Billed yearly (per month) |
|---|---|---|
| Essential HR | ₹60 | ₹48 |
| Professional | ₹120 | ₹96 |
| Premium | ₹180 | ₹144 |
| Enterprise (help desk included) | ₹240 | ₹192 |
| **HR Help Desk add-on** ("z-cases") | **₹29** | ₹288 per user per year |

  - The add-on in USD is $0.58 per user per month, or $5.80 per user per year (PJ).
  - Linking the "z-cases" entry to the add-on row is my reading of the file, because the page itself shows blanks without its script.
- **Related limits:** API calls per day are 5,000 / 10,000 / 15,000 / 25,000 by plan (PRC). Custom Reports are Premium/Enterprise (PRC).

## 14. Zoho Desk (reference, not HR)
Zoho's customer-service product. Listed only to show what the HR help desk leaves out (DESK) [marketing]:
- Channels: 10+ (email, phone, IM, social, live chat, web forms).
- Ticket tools: merge, clone, split, parent-child tickets.
- Assignment by **workload, availability and skill**. SLAs, Blueprint, workflows and a no-code Automation Studio.
- Help centre: knowledge base in 50+ languages, guided conversations, community, and the ASAP widget.
- 30+ reports and 10+ dashboards (first response time, resolution time, SLA, happiness ratings).
- Zia: conversational and predictive, plus "Zia Agents".
- Multi-department setup, custom modules and multiple sandboxes.
- None of these Desk-only features are said to be in People's HR Help Desk.

## Known limits (what Zoho's own pages say cannot be done)
- **Statuses:** six fixed statuses. Only the labels can be renamed (CUS, GLO).
- **Cancelled cases** "can no longer be worked on by the agents or admins" (GLO).
- **Location agents** "can only handle cases raised by employees from that location" (CAT).
- **Restrictions** (CUS):
  - With Restrict Reopening on, requesters "cannot reopen closed cases". Agents and admins still can.
  - With Restrict Comments on, "all users are restricted from adding comments once a case is closed".
  - Turning on the priority restriction means first removing priority from SLA criteria.
- **Disabled category:** employees cannot submit cases in it (CAT).
- **Feedback scale** (3 or 5 points) is "a one time setting" (FB).
- **The SLA report** "can be viewed only under Reports > HR Help Desk > Organization Reports" (RPT).
- **Cases Administrators** must already have an admin role (ADM). If nobody can open the service, only the Super Admin can fix it (FAQX).
- **Zia** (ZIAC, CLIQ, SLK, TMS):
  - Admin-only by default.
  - Not available in some regions.
  - In Cliq, file upload and retrieval through Zia are not available.
  - Slack and Teams are text only. Teams works in individual chat only.
- **API:** 30 requests a minute, then a 5-minute lock. 25 cases per list call (API-LIST, API-ADD).
- **Plans:** the help desk is Enterprise-only in grid 1, or a paid add-on. Not on Free (PRC).
- **Not found anywhere** (shown as "?" in the matrix, not "No"):
  - Email-to-case and reply-by-email.
  - Auto-close, first-response SLA, holiday calendars in SLA.
  - Round-robin, skill routing, agent availability.
  - Canned replies, merge, split, link, bulk, collision detection.
  - Anonymous cases, POSH, grievance committee, whistleblower, confidential categories.
  - Article feedback, multi-language FAQs.
  - AI reply suggestions, summaries, auto-categorising, sentiment.
  - Case audit log, case retention, DPDP.
  - WhatsApp and live chat.

## Matrix inputs

| # | Feature | Zoho value | Source | Note |
|---|---|---|---|---|
| 1 | Employee raises a ticket on the web (self-service) | Yes | CRE | Categories > Ask Us; track in My Requests; cancel own case |
| 2 | Categories and sub-categories | Yes | CAT, GLO | Defaults General Queries and Ask Your Manager; subcategories with own agents; optional mandatory subcategory; drafts; enable/disable |
| 3 | Custom form / fields per category | ? | CRE, CUS | Fixed fields only (subcategory, priority, subject, description, attachments); no custom fields described |
| 4 | Priorities (set by employee or agent, or automatic) | Yes | CRE, OPS, CUS | Employee sets, agent changes; used in SLA criteria; can be hidden (Mar 2026); no automatic priority |
| 5 | Attachments on tickets | Yes | CRE, API-VIEW | On raise and in replies; API returns file list |
| 6 | Raise on behalf of another employee (agent or manager logs it) | Yes | CRA, OPS | Admins and agents pick the employee, source and status |
| 7 | Followers / CC / watchers on a ticket | Yes | WL, KH | @mention adds the person to their Watchlist |
| 8 | Configurable statuses (open, on hold, awaiting employee, resolved, closed) | Partial | GLO, CUS | Six fixed statuses incl. Pending and On Hold; labels renamable and reorderable; none can be added |
| 9 | Reopen after resolve/close (with a window) | Partial | CUS, FB | Reopen allowed unless restricted; auto-reopen on bad rating; no time window |
| 10 | Auto-close after resolution when the employee does not reply | ? | - | Not found |
| 11 | Service catalogue / request templates (pre-filled request types) | ? | CAT | Only categories and subcategories; HR letters are a separate service |
| 12 | Agent teams / groups per category | Yes | CAT, GLO, OPS | Agent = person, user group or department; head assigns or a member picks up |
| 13 | Assignment rules (by category, location, entity, department) | Partial | CAT | By category, subcategory and location; no entity or department rules |
| 14 | Round-robin or load-balanced auto-assign | ? | - | Not found (Zoho Desk has it, not People) |
| 15 | Skill-based routing | ? | - | Not found |
| 16 | Route a category to the reporting manager | Yes | CAT, WN | "Ask Your Manager" category (Feb 2025) |
| 17 | Transfer / reassign between agents or teams | Yes | OPS, ZIA | Change agent, unassign, change category or subcategory |
| 18 | Agent availability / out-of-office handling | ? | - | Not found |
| 19 | Agent queues, views, saved filters | Partial | OPS, API-LIST | My, Open, Escalated, Unpicked, All tabs and status filters; no saved custom views described |
| 20 | First-response SLA | ? | CAT | Only closure time described |
| 21 | Resolution SLA | Yes | CAT | Closure time in days, hours or minutes |
| 22 | SLA by priority and/or category | Yes | CAT | Several SLAs per category; criteria incl. priority, AND/OR |
| 23 | Business hours and holidays in SLA time | Partial | CAT | Calendar or Business days (requester's working hours); holidays not mentioned |
| 24 | SLA pause (awaiting employee / on hold) | Partial | API-LIST, API-VIEW | API shows timer status "paused"; no help page says what pauses it |
| 25 | Breach alerts and warnings before breach | Yes | CAT, OPS | Reminder email at a set time; Escalated tab and escalation alerts |
| 26 | Multi-level escalation (escalation matrix) | Yes | CAT | First level plus "additional escalation level" |
| 27 | SLA status shown on ticket list | Partial | API-LIST, OPS | API returns countdown and violated flag per case; Escalated tab; list UI not described |
| 28 | Email-to-ticket (send an email, get a ticket) | ? | - | Not found; email used for notifications only |
| 29 | Email replies thread back into the ticket | ? | - | Not found |
| 30 | Mobile app: raise and track | Yes | MOB | Employee raise and track; agent My Cases, Open, Escalated, Unpicked |
| 31 | Slack / Microsoft Teams | Partial | SLK, TMS, ZIAC | No case commands listed; Zia text chat works there; full case actions via Zia in Zoho Cliq (CLIQ) |
| 32 | WhatsApp | ? | - | Not found |
| 33 | Chatbot / live chat | Partial | ZIA | Zia bot searches FAQs, raises and tracks cases; no live chat to an agent |
| 34 | Phone / walk-in logged by agent | Yes | CRA, CUS | Agent logs the case with a "Source of request" (renamable list) |
| 35 | Confidential / restricted-visibility tickets or categories | Partial | KH, CAT | Thread only between requester and agent [marketing]; location-scoped agents; no confidential category |
| 36 | Anonymous reporting | ? | - | Not found (anonymous only for surveys and feedback) |
| 37 | POSH complaint workflow (Internal Committee) | ? | - | Not found |
| 38 | POSH timelines (90-day inquiry etc.) tracked | ? | - | Not found |
| 39 | POSH annual report | ? | - | Not found |
| 40 | Grievance Redressal Committee workflow (IR Code s.4, 30 days) | ? | MKT | Only marketing word "grievances"; no workflow |
| 41 | Whistleblower / vigil mechanism (audit committee access) | ? | - | Not found |
| 42 | Identity masking / retaliation protection | ? | - | Not found |
| 43 | Knowledge base articles | Yes | CAT, FAQ | FAQs (with tags and attachments) and References (files from 7 sources, URLs) per category |
| 44 | Article categories and visibility by group (location, entity, role) | Partial | CAT | Grouped by case category; References and categories by location; no role or entity rules |
| 45 | Article suggestions while raising (deflection) | Partial | CRE, EH4 | FAQ search before raising; category FAQs on the form's side panel; no auto-suggest from typed text |
| 46 | Article feedback ("was this helpful") | ? | - | Not found |
| 47 | Policy documents with acknowledgement | Partial | ZIA, WN | In the Files service (consent and acknowledgement reports), not in the help desk |
| 48 | Multi-language articles | ? | - | Not found |
| 49 | Canned replies / macros | Partial | OPS | Attach an existing FAQ to a reply; no canned replies |
| 50 | Internal (private) notes | ? | ZIA | Help pages show comments only; Zia list mentions an "internal comment" without detail |
| 51 | Merge tickets | ? | - | Not found (Zoho Desk only) |
| 52 | Split a ticket | ? | - | Not found (Zoho Desk only) |
| 53 | Link related tickets / parent-child | ? | - | Not found (Zoho Desk only) |
| 54 | Bulk actions on tickets | ? | - | Not found |
| 55 | Collision detection (two agents on one ticket) | ? | - | Not found |
| 56 | Approvals inside a ticket | ? | APPR | Approvals engine exists for forms; not tied to cases |
| 57 | Tasks / sub-tasks inside a ticket | Yes | GLO, OPS, KH | Tasks to self or reportees; admins to anyone |
| 58 | Ticket raised from another module (e.g. payslip or leave query) | ? | - | Not found |
| 59 | CSAT rating after close | Yes | FB | 3- or 5-point; mandatory per category; auto-reopen on poor rating |
| 60 | CSAT report / filter | Yes | RPT | Feedback report; filters by time and category |
| 61 | Helpdesk dashboard (open, overdue, by category) | Yes | RPT | Requested vs Closed, Overall status by category, Requested vs Escalated |
| 62 | SLA compliance report | Yes | RPT, WN | SLA report (Jul 2025): met/missed, average residual and violation time, escalations |
| 63 | Agent / team performance report | Partial | FB, RPT | Feedback is per agent; no workload or productivity report |
| 64 | Export (CSV / Excel) | ? | - | Not described for help desk reports |
| 65 | Custom reports / report builder on tickets | ? | PRC | Custom Reports on Premium/Enterprise; not said to cover cases |
| 66 | Event rules (if X then Y) on tickets | Yes | AUT | Workflows with email alerts and custom functions |
| 67 | Time-based rules (reminders, nudges) | Partial | CAT | SLA reminder email and escalation levels only |
| 68 | Public API / webhooks for tickets | Yes | API-ADD, API-LIST, API-VIEW | Add, list and view case APIs; no update or comment API found; webhooks not named for cases |
| 69 | AI answers from the knowledge base (bot / assistant) | Yes | ZIA | Zia FAQ search "for instant answers before raising a case"; summarises policy docs |
| 70 | AI suggested reply for agents | ? | - | Not found |
| 71 | AI ticket summary | ? | - | Not found |
| 72 | AI auto-categorise / route | ? | ZIA | Zia reclassifies only on request; no automatic categorising |
| 73 | AI sentiment / urgency detection | ? | - | Not found |
| 74 | Audit trail / activity log of ticket actions | ? | ALOG | Org Activity Log (6 months) does not name cases |
| 75 | Retention / deletion rules for tickets | Partial | RB | Org-wide Recycle Bin retention (months); nothing case-specific |
| 76 | Data-protection requests handled (DPDP / GDPR grievance officer) | Partial | GDPR | GDPR rights (erase, export, restrict) at org level; no DPDP and no grievance-officer flow |
| 77 | Multi-entity / location-scoped helpdesks | Partial | CAT | Location-scoped categories, agents and references; entities not mentioned |
| 78 | Role-based agent permissions | Yes | HDO, ADM | Requester, agent, category admin, Cases Administrator; Zia follows permissions |
