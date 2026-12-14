# Zoho Desk hands-on (15 Dec 2026)

Account: founder's own YukthiX demo Zoho login, Desk portal "yukthix". Read only. Nothing was created or changed, and the one SLA I opened was left unsaved.

## What the current plan allows
- **Open**: the setup menu, **SLA** (one "Priority based SLAs" rule) and **Macros** (empty list).
- **Locked** ("your current edition does not support this feature"): assignment rules (direct and round robin), Blueprint, supervisor rules, schedules, customer happiness. So a hands-on look at Desk's routing, process flows, time-based rules and satisfaction ratings would need a higher plan or a trial of one.
- **Setup menu** (what Desk has):
  - Organisation: business hours, holiday lists, departments, products
  - People: agents, teams, roles, profiles, data sharing
  - Channels: email, phone, chat, help centre, instant messaging, social, web forms, community
  - Self-service: guided conversations, ASAP widget
  - Customising: layouts and fields, skills, email and ticket templates
  - Automation: assignment, workflows, Blueprint, macros, SLA, supervisor rules, support plans, schedules
  - Data: sandbox, import, export, recycle bin
  - Zia: anomaly, field predictions, answer bot, generative AI
  - Privacy: data subject requests, read receipts, audit log, attachment control, **masking and redaction**, **PII anonymisation**, allow and block lists

## SLA (read)
One rule, "When: ticket create". Each target has: **respond within**, **resolve within**, **operational hours** (calendar or business), a **condition** (for example "Priority is High": 6 hours to resolve), **response escalation** and **resolution escalation**.

## Code check (YukthiX service desk, apps/api/src/service-desk)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| First-response and resolution SLA, business hours, holidays, escalation | Yes | sla-engine.ts, sla.service.ts, business-time.ts, desk-automation.ts (escalate) |
| Assignment (round robin / load / skills) | Yes | assignment.ts |
| Canned replies / macros | Yes | service-desk.controller.ts canned replies |
| Merge, reopen, linked work | Yes | work.service.ts, requester.service.ts |
| Satisfaction (CSAT) surveys and reports | Yes | surveys.service.ts, reports.service.ts |
| Help centre, knowledge base search with synonyms | Yes | help-centre.service.ts, kb.service.ts, kb-synonyms |
| Email in / out, chat, messaging, mobile | Yes | mail-in / mail-out, chat.gateway.ts, messaging.service.ts |
| PII masking, privacy requests, recycle bin | Yes | pii.ts, privacy.service.ts, recycle-bin.ts |
| ITSM (problems, changes, assets, facilities) | Yes, beyond Desk | itsm.service.ts, problems / changes / facilities |
| Blueprint-style process flows, supervisor (time-based) rules | Not checked hands-on (locked in this plan) | desk-automation.ts has time-based rules |

Result: on the parts I could see, YukthiX's service desk already matches Desk or goes further. No new gaps found.

## Second look: friend's Zoho One Desk (StromBay), read only
The founder opened the friend's Zoho One account, which has a higher Desk plan. I read settings only. I didn't open the ticket list or any customer data, and saved nothing: the one form I opened was cancelled.
- **Assignment**: direct assignment and round robin are both open there (no rules set up). A round-robin rule runs on ticket create or on update. It never re-assigns a ticket that another automation already assigned, and it stops at a per-agent limit (threshold).
- **Blueprint**: open there, but none set up. It's a process of states and transitions. I didn't press "Access the default Blueprint", because that may create one.
- **Supervisor rules**: open, none set up. They're time-based rules whose actions are alerts, tasks or field updates.
- **Customer happiness**:
  - The question is "How would you rate our customer service?", with Good, Okay and Bad. Okay can be turned off.
  - Each rating has its own thank-you message, both on the rating and on the feedback.
  - Who can open the rating link: anyone, only the requester and cc'd people, or signed-in end users.
  - Optional help-centre widget; shows the agent's photo.
  - **Reopen ticket**: a rating can reopen the ticket ("for all ratings", or by rating).

Code check: YukthiX's time-based (idle) rules are in desk-automation.ts, and a low rating alerts the team lead (surveys.service.ts tellLead). There is no setting to **reopen the ticket on a bad rating**. It's a small optional gap, and the founder decides.

## Test ticket, start to finish (founder's demo Desk, create and delete OK'd)
I used a made-up contact "YX Test Contact" with no email or phone, so nothing was sent to anyone.
- **Raise**: the new-ticket form has contact (typing a new name creates a contact), account, email, phone, subject, description, status, owner, product, due date, language, priority, channel (Phone by default), classification and attachments (20 MB).
- **SLA**: priority High, so the ticket at once showed **"Due today, 05:59 hours left"**. That's the 6-hour High rule. The countdown shows in both the list and the ticket.
- **Work**:
  - Tabs: Conversations, Resolution, Attachment, Approval.
  - Actions: Reply All, a **private comment** (only agents see it), Apply Macro (none set up), Remote Assist, Close Ticket.
  - The ticket history and the contact's history are locked in this plan.
- **Resolution**: a separate resolution text with a **"Notify contact"** tick box, and **"Save and add article"**, which turns the resolution into a knowledge-base article. I saved it without notifying anyone.
- **Close**: status changed to Closed with the closed time, and "Reopen Ticket" appeared. No rating was asked, because ratings are locked in this plan.
- **Delete**: deleting the ticket moves it and its activities to the recycle bin. Deleting a contact also deletes its tickets. The recycle bin keeps items for 60 days. I permanently deleted both test items, and the recycle bin is empty again.

Code check: YukthiX already has private (internal) notes (mail-in, portal and isInternal) and makes an article from a ticket (insights.controller.ts articleFromTicket). Nothing new beyond 3321.
