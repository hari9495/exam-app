# Zoho Recruit hands-on: admin setup pages (14 Dec 2026)

Same Zoho One organisation (empty Recruit, no candidates). Pages only viewed; nothing saved or changed. Skipped: users, company details, audit/activity logs, export, backup, recycle bin, migration, sandbox.

Setup menu has 62 pages in groups: General, Users and Control (users, subscriptions, security profiles, territory management), Customization (modules, templates, hiring pipeline, copy customization, home page, translations), Resume Management (parser mapping, resume inbox), Portals (portal, custom portal, candidate, vendor, employee), Website integration (career site, webforms), Job Boards (source boosters, job boards, quick apply), Automation (workflow rules, actions, blueprint, approval processes, schedules), Marketplace / Zoho / LinkedIn / Google / Microsoft / Zapier, Data Administration, Developer Space (functions, variables, APIs, sandbox), Telephony (instant messaging, mobile apps, SMS gateway, PhoneBridge), Compliance (GDPR, sub-processors, EEO, OFCCP, HIPAA), Zia (chatbot, AI assist, Zia summary, AI interview insights, Zia matches, Zia insights).

## Hiring pipeline
- Pipelines = groups of stages; manage stages and statuses separately; several pipelines, one default ("Standard Pipeline").

## Resume management
- Parser mapping: map each candidate field to a parser output field in 7 sections (basic, identity, address, professional, social links, education, experience); test the parser with a sample resume; **parsing review** to check parsed data before the candidate is added.
- Resume inbox: resumes emailed in become candidates with a set status and tag.

## Job boards
- Free posting boards (Jooble, Jora, Monster organic, PostJobFree, Recruit.net, Talent.com, TipTopJob, Trovit, Twine, WhatJobs, ZipRecruiter organic...), LinkedIn Basic and X; **XML feed for any other board**.
- **Source boosters**: pull candidates from a board's resume database in one click (Monster/Foundit India, Gulf, APAC; CareerBuilder incl. India; Dice; CV-Library...).
- **Quick apply**: Apply with LinkedIn, LinkedIn Apply Connect (apply without leaving LinkedIn), Apply with Indeed, Apply with Seek, Easy Apply.

## Career site
- Several career sites, each with its own URL on the company's own domain (careers.<company>.com) and language.

## Portals
- **Candidate portal** on the careers domain: candidates make a profile, apply, track status; emails for invitation, password reset by OTP, account confirmation.
- Vendor portal (off here): agencies submit candidates and track progress.
- **Employee portal**: employee referral form and internal job application form, branded.

## Compliance
- GDPR switch (off here); also pages for sub-processors, EEO, OFCCP (US), HIPAA.

## Zia (AI)
- AI Assist: Zoho's own hosted model (paid) or OpenAI with the customer's own key; admins enable; used in job, email, SMS templates, assessments, emails and job creation; English only.
- **Zia Matches**: top 20 candidates for a job and jobs for a candidate, skills via LLM, resumes parsed by Daxtra, skillset template library.
- **AI Interview Insights**: interview recordings turned into transcripts and AI summaries (several languages; no Indian languages).
- **Chatbot** on the career site and candidate portal: find matching jobs, register, track applications and saved jobs, take screening tests; a sourcing bot (gathers candidate data, removes junk applications) and a screening bot (screens profiles, stores result on the candidate). English only.
- Also: Zia summary, Zia insights (beta).

## Modules
- Job Openings, Candidates, Applications, Referrals, Interviews, Departments, Analytics, Metrics, Dashboards, Reports, Campaigns, Assessments, To-Dos/Tasks/Events/Calls, Vendors, Recruiter Inbox, My Actions, Documents, Reviews, Submissions (to hiring manager), Offers; custom modules, tab groups, web tabs, attachment categories, note types.

## Templates
- Kinds: email, mail merge, SMS, **job templates**, **offer templates**, approval email templates, organisational email, unsubscribe link.
- Starter emails: application association, archived / hired / rejected application, interview notification and cancellation (candidate and interviewer), **job alert email** (recommended jobs to candidates), job approval rejected / successful, offer of contract, offer of employment, referral notifications (candidate, employee, hiring manager). Open-rate stats per template.

## Notification settings
- Per user, per event, on/off for alert, email and Cliq bot: candidate (status, SMS, converted to employee, merge, submit to hiring manager, rating, assessment submission), job opening (association, apply, status, publish, unpublish), to-dos (task closed, interview, event), general (owner change, notes, create/update, tagged, hiring manager review), application (status, rating). Only to record owners/creators; not for your own actions.

## Job and offer templates
- **Job templates** in folders, with department, industry, required skills, work experience; starter set (Accountant, Registered Nurse, Nanny, Sales Executive, Marketing Executive) plus the company's own generic template.
- **Offer templates** as Word documents (Offer of Employment, Offer of Contract).

## Automation
- Workflow rules per module on create / edit / status change / from website, with actions (email, field update, create record...). Starter rules: job status change, cancel interview, hired / rejected / archived application, application from website, referral notification (3 actions), **screening bot automation** on reviews.
- Approval processes per module (jobs, candidates, departments, tasks, events, calls, offers) on create or edit; starter "Job Requisition Approval".
- Blueprint (multi-stage process), schedules, actions.

## Security
- Profiles: Administrator, Standard, **Hiring Manager** (create jobs, review submitted candidates, notes), **Employee** (create referrals, give interview feedback), plus custom ones; roles; data sharing settings; attachment permissions.

## Webforms
- Candidate Registration Form embeddable on WordPress, Google Sites, Facebook, Joomla; submission limit, expiry date, form rules, validation rules, auto-response rules; Zoho Forms integration.

## Not opened (time)
Calendar/email settings, territory management, translations, copy customization, custom portal, source booster details, LinkedIn/Google/Microsoft/Zapier pages, telephony, sub-processors, EEO/OFCCP/HIPAA details, Zia summary and insights, schedules, blueprint and functions.

## YukthiX code check
Read-only check on branch `test/yukthix-main` at 2ab8b5333 (14 Dec 2026). Nothing was built or run. Paths are short:
- `API` = `apps/api/src`, `SCH` = `apps/api/prisma/schema.prisma`, `REG` = `apps/api/src/org-structure/settings-registry.ts`, `SHARED` = `packages/shared/src`.
- "Decided" names an answer in `compare-summary.md` (3277-3286) or a decision in `functional-review-05-hiring.md` / `hiring-feature-matrix.md` that already covers the gap.

| # | Zoho Recruit feature | YukthiX | Evidence | Decided? |
|---|---|---|---|---|
| 1 | Several pipelines, stages and statuses kept apart, one default | Yes | API/pipeline/pipelines-config.controller.ts:32, 48, 82; default "Standard" API/pipeline/pipelines.service.ts:61 | - |
| 2 | Parser mapping (candidate field to parser field, 7 sections) | No | AI parse fills only title, skills, summary: API/jobs/processors/resume-parse.processor.ts:25-36; no mapping screen | - |
| 3 | Test the parser with a sample résumé | No | Nothing found | - |
| 4 | Parsing review before the candidate is added | Partial | The applicant checks the AI prefill on the apply form: API/public-applications/public-applications.service.ts:190; no recruiter review step | Bulk résumé upload (3286) needs it |
| 5 | Résumé inbox (emailed résumés become candidates) | No | No inbound résumé mailbox; inbound mail exists only for the service desk | Inbound reuse decided for replies (3283) |
| 6 | Free job boards | Partial | Any board can pull our XML feeds: API/public-applications/public-applications.controller.ts:25, 56; no named free-board list | - |
| 7 | LinkedIn Basic and X posting | Partial | API/job-boards/providers/linkedin-provider.ts; no X or social share | Social share is an idea in review 05 §C |
| 8 | XML feed for any other board | Yes | API/public-applications/public-applications.controller.ts:25-26, 56 | - |
| 9 | Source boosters (pull from a board's résumé database) | No | Nothing found | - |
| 10 | Quick apply (LinkedIn, Indeed, Seek, Easy Apply) | Yes | API/easy-apply/providers/linkedin-provider.ts, indeed-provider.ts; no Seek | - |
| 11 | Several career sites, own domain, own language | Partial | One page per legal entity: API/hiring/hiring.controller.ts:133-148, API/hiring/careers-admin.service.ts:10; no own domain; no language field in API/hiring or API/public-applications | Domain: widget now, domain later (3285) |
| 12 | Candidate portal (profile, apply, track) | Yes | Link-based portal: API/public-applications/public-applications.controller.ts:81, 116-158 (résumé, open jobs, apply, status); no password account, by design | - |
| 13 | Vendor (agency) portal | Partial | Private link only: API/agency-portal/agency-portal.controller.ts:14-19 | One-time-code sign-in (D8) |
| 14 | Employee portal: referral form and internal job apply | Yes | API/referrals/referrals.controller.ts:22-46; API/internal-applications/internal-applications.controller.ts:21-38 | - |
| 15 | GDPR switch (privacy controls) | Yes | Always on for DPDP: versioned notices API/hiring/careers-admin.service.ts:7-9; retention REG:349 (12 months); sourced-profile erase REG:369 (30 days) | Staff-added consent (3280), Hindi notices (3281) |
| 16 | Sub-processors page | Yes | API/platform/security-registers.controller.ts:35-50 (public list) | - |
| 17 | EEO, OFCCP, HIPAA pages | No | Nothing found (US law) | - |
| 18 | AI Assist: hosted model or the customer's own key | Yes | Per-company key, Anthropic or OpenAI-compatible: SHARED/crypto/ai-api-key-resolver.service.ts:20-31, API/organizations/organizations.service.ts:668-669; drafts job description, offer letter, outreach email API/ai/ai-drafting.service.ts:21, 30, 41 | - |
| 19 | Zia Matches (top candidates for a job, jobs for a candidate) | Partial | Fit score per job API/candidate-fit/candidate-fit.controller.ts:15, 34 (off by default, D6); similar candidates API/candidate-search/candidate-search.controller.ts:22; no "jobs for a candidate" | - |
| 20 | Skillset template library | No | Nothing found | Job templates with skills (3278) |
| 21 | AI Interview Insights (recording to transcript and summary) | Partial | Consent, transcript upload, AI draft: API/interviewing/interviewing.controller.ts:296-327; off by default REG:361-362; no recording provider | AI video interview order decided (3022) |
| 22 | Chatbot on careers site and portal | Partial | Careers assistant on public jobs only: API/public-applications/public-applications.service.ts:1091-1098; off by default (SCH `careersAssistantEnabled`); cannot register, track or test | WhatsApp apply (T8) |
| 23 | Sourcing bot and screening bot (drops junk, screens profiles) | No | Nothing found | Screening questions, a person reviews (3277) |
| 24 | Zia summary and insights | Partial | AI funnel narrative API/ai/ai-drafting.service.ts:47; résumé summary only from the parse (resume-parse.processor.ts:35) | Ask YukthiX read tools (3284) |
| 25 | Custom modules, tabs | Yes | API/custom-objects/custom-objects.controller.ts:188, 319 | - |
| 26 | Notes with note types, attachment categories | No | No candidate note model (SCH `Candidate` :954 has no notes or tags); only scorecard comments API/interviewing/interviewing.controller.ts:286 | - |
| 27 | Submit candidates to the hiring manager for review | Partial | Hiring manager role sees candidates of own jobs: API/access/role-templates.ts:194-199; no "submit and decide" step | - |
| 28 | To-dos, tasks, events, calls on candidates | No | No hiring task model (task models exist for desk, projects, journeys: SCH :4661, :7121, :8121) | - |
| 29 | Recruiter inbox and My Actions | Partial | Recruiter Home: API/interviewing/hiring-home.service.ts:24-28; no inbox of candidate replies | Replies (3283) |
| 30 | Analytics, dashboards, reports | Yes | API/analytics/pipeline-analytics.ts:10-12; weekly hiring digest API/scheduled-reports/scheduled-reports.service.ts:67 | - |
| 31 | Email and SMS templates | Yes | SCH `CandidateEmailTemplate` :1995, `CandidateSmsTemplate` :2118, `CandidateWhatsappTemplate` :2133; API/candidate-sms/candidate-sms-templates.controller.ts:13 | - |
| 32 | Mail merge (Word) | Yes | Word letter templates: API/documents/letters/docx.ts:2-6 | - |
| 33 | Job alert email (recommended jobs to candidates) | No | Portal lists open jobs (public-applications.controller.ts:153) but sends no alert | - |
| 34 | Unsubscribe link | Yes | API/public-applications/public-applications.controller.ts:100-111 | - |
| 35 | Open-rate stats per template | No | Email status is only sent or failed: SCH :2023 | - |
| 36 | Offer templates as Word | Yes | API/documents/letters/docx.ts:2-6; offers take a template version API/offers/dto/offer-builder.dto.ts:11 | - |
| 37 | Job templates in folders with a starter set | No | Nothing in SCH `Job` or API | Job templates and copy a job (3278) |
| 38 | Notification settings per user and event | Yes | Email and push per type: API/notifications/dto/update-notification-preference.dto.ts:4-7 | - |
| 39 | Workflow rules per module (create, edit, status change) with actions | Partial | The no-code automation engine has only the service desk record type (API/rules-admin/automations-admin.service.ts:13, API/service-desk/desk-automation.ts:367); hiring has fixed stage messages API/interviewing/hiring-board.service.ts:19 | - |
| 40 | Approval processes (jobs, offers ...) | Yes | Requisition and plan API/hiring/requisitions.service.ts:62-63; offer API/offers/offer-builder.service.ts:97; internal release API/internal-applications/internal-applications.service.ts:76 | - |
| 41 | Blueprint (stage rules) | Yes | API/pipeline/blueprint-rules.ts:3-6 (feedback, test passed, checklist) | - |
| 42 | Schedules | Partial | Fixed timed jobs: offer expiry REG:578, scorecard overdue REG:571, weekly digest; HR cannot make own hiring schedules | - |
| 43 | Security profiles (Hiring Manager, Employee, custom) | Yes | API/access/role-templates.ts:194-199; custom profiles in API/permission-profiles | - |
| 44 | Data sharing and attachment permissions | Yes | API/field-access/field-access.controller.ts:55; own-jobs rule API/rbac/results-scope.ts:8 | - |
| 45 | Embeddable candidate registration webform (limits, expiry, auto-reply) | No | No embeddable candidate form found | Careers widget (3285) covers jobs and apply |

**Counts (45 rows):** Yes 19, Partial 13, No 13. Of the 26 Partial or No rows, 13 are already covered in part or full by a decided answer.

### Worth adding (new, not already decided)
1. **Candidate notes and free tags** (row 26; matrix row 33): notes with company note types and free tags on a candidate. On by default, as it changes nothing; notes follow support masking (D14), retention and erasure.
2. **Job alert emails** (row 33): a weekly email of new jobs to people who ticked "send me job alerts" (its own consent purpose). HR setting, off by default; uses the existing send window, daily cap (REG:365-366) and unsubscribe.
3. **Submit to hiring manager** (row 27): the recruiter sends a shortlist; the hiring manager says yes, no or maybe with a reason, and it is logged. HR setting, off by default.
4. **Hiring triggers in the no-code automations** (row 39): add candidate, application and job record types to the existing rules engine (stage change, new application, offer accepted). No rules until HR makes one; no rule may reject a candidate (3277 rule).
5. **Recruiter follow-up tasks** (row 28): "call back on Friday" style to-dos on a candidate with a reminder, shown on Recruiter Home. Plain feature, no setting.
6. **Résumé inbox** (row 5): a per-company address that turns emailed résumés into candidates, reusing the inbound mail of 3283. Treat them as staff-added (3280): notice and consent link first, no AI parsing until they agree. HR setting, off by default.
7. **Parsing review on bulk upload** (rows 2-4): when the bulk résumé upload of 3286 is built, show the parsed fields so the recruiter can fix them before saving. Only for consented candidates (3280).
8. **Jobs for a candidate** (row 19): the reverse of the fit score, suggesting open jobs for a past candidate. Only with AI consent (3280), advisory, off by default like D6, and under the bias-audit rule.
9. **Careers page in Hindi and other languages** (row 11): translate the careers page and job text per entity, English always there. Extends 3281 (notices) to the page itself; off until a translation is added.

### Skip
- **EEO, OFCCP, HIPAA** (row 17): US law only. India has no such reporting for private hiring, and our apply form asks nothing about gender or caste on purpose.
- **GDPR switch** (row 15): DPDP controls are always on; an EU switch only if an EU customer comes.
- **Seek apply and non-Indian free boards** (rows 6, 10: Seek, Jora, Twine, Trovit ...): no Indian buyer value. The XML feed already lets any board pull jobs.
- **Source boosters** (row 9): need paid résumé-database contracts per board, and pulled profiles carry no consent. Revisit only if a customer brings its own Naukri key (3286), through the sourced-profile consent flow.
- **Sourcing and screening bots that drop applications** (row 23): they reject without a person, which breaks the 3277 rule.
- **Open-rate tracking** (row 35): a tracking pixel watches candidates without consent, for little value.
- **Parser field mapping and parser test screen** (rows 2-3): our AI parser has a fixed output; a mapping screen adds setup with no gain.
- **Password candidate accounts** (row 12): the link-based portal does the same job with no passwords to store.
- **Several career sites on own domains** (row 11): own domain is already decided for later (3285).
- **X posting and social share** (row 7): already an idea in review 05 §C, not new.
- **Telephony, PhoneBridge, Cliq bot, marketplace pages**: outside hiring; not opened in the hands-on.

# Second pass: sub-tabs and pages missed in the first pass (14 Dec 2026)

## Hiring pipeline stages (Standard Pipeline)
- Screening: In Review, Qualified, Junk Candidate, Associated, Applied.
- Submissions: Submitted to hiring manager, Approved by hiring manager.
- Interview: To be scheduled, Scheduled, In progress, On hold, Rejected hirable.
- Offered: Offer planned, accepted, made, declined, withdrawn.
- Hired: Hired, Joined, No show, Converted - Employee, Converted - Temp, Hired by hiring manager, Hired-for-Interview, Forward to Onboarding.
- Rejected: Unqualified, Rejected by hiring manager, Rejected for interview, Rejected. Archived.
- Each stage's statuses can be mapped ("Map Status").

## Calendar and email settings
- Calendar sync with Office 365 + Teams or Google Calendar + Meet for interviews and events.
- Email settings sub-tabs: Compose (default font), Configure, BCC Dropbox, Email Insights, Email Authentication, Email Relay.

## Template sub-tabs
- Mail merge templates (Zoho Writer or imported Word) in folders.
- SMS templates: interview notification to candidate, invite candidate to a job.
- Approval email templates: approval requested, completed, rejected, delegated, **SLA reminder before due date and on due date**.
- Organisational email: verified team addresses used as From and Reply-To.
- Unsubscribe link merge field.

## Modules sub-tabs
- Tab groups (up to 10), web tabs (intranet pages or apps inside Recruit, shareable to the candidate portal).
- **Attachment categories per module** (e.g. Resume, Cover Letter; Job Summary) with "publish on career site", "publish on employee portal", "mandatory".
- Note types: Call, Meeting, Notes, Others (editable).

## Security sub-tabs
- Roles hierarchy: Recruiter Admin > Recruiter > Hiring Manager > Employee.
- **Data sharing defaults per module**: candidates, applications, offers, reviews, submissions, vendors, campaigns, to-dos private; departments, job openings, interviews public read-only; assessments public read/write/delete; plus sharing rules per module.
- **Attachment permissions per profile and category**: view, create, edit, delete, download.

## Portals sub-tabs
- Employee referral form and employee internal application form ("team change"), each with form rules and validation rules.
- Portal domain: default zohorecruit domain or the company's own verified subdomain.
- **Cooling-off period**: candidates cannot reapply or be referred for N months after their last application; separately on/off for employee referral, vendor portal and career site, each with its own alert text.
- Custom portal: portals for contacts, departments, vendors, candidates.

## Other pages
- Translations: field names and picklists in 29 languages by export / import of a language file.
- Territory management (not started): share records by geography, assign recruiters by territory, territory reports.

## Automation sub-pages
- Webform auto-response rules: which email template answers a candidate who applied through the website (one active rule).
- Actions: alerts (email when a workflow, blueprint or approval runs), tasks, field updates, **webhooks**, functions. Starter alerts: interview notification to interviewer and candidate, interview cancel and **reschedule** to both, job status change, hired / rejected / archived application.
- Blueprint "Hiring Process" on Applications (application status as the path; recruitment path).
- Schedules: custom functions run on a schedule (integrations).

## LinkedIn
- Job posting Basic (free) and Premium (paid); LinkedIn Apply Connect; Apply with LinkedIn; **LinkedIn Recruiter System Connect** (source from LinkedIn Recruiter inside the ATS) with RSC reports.

## Zia summary and insights
- Summaries: candidate profile, record, email, notes, **assessment summary**.
- Zia insights (beta) on applications: resume, fields, ratings and reviews compared with the job; English only; "review before deciding".

## Instant messaging
- Messaging provider set-up (WhatsApp-style) to keep candidates informed.

## Still not opened (admin plumbing, low value for us)
Subscriptions, copy customization, customize home page, storage, functions, variables, APIs, SMS gateway, PhoneBridge, mobile apps, marketplace, Zoho/Google/Microsoft/Zapier pages, sub-processors, EEO/OFCCP/HIPAA, email settings sub-tabs (BCC dropbox, insights, authentication, relay), action sub-tabs (tasks, field updates, webhooks, functions lists), source booster detail pages.

# Third pass: working screens (15 Dec 2026, founder OK'd create-and-delete)
- **Home dashboard**: hiring pipeline by job (screening, submissions, interview, offered, hired, rejected, archived), time-to-fill, time-to-hire, age of job, offer acceptance rate, unattended calls, upcoming and completed interviews, my actions.
- **New job opening** (test job made, then deleted and removed from the recycle bin): title, recruiters, target date, status (in progress, waiting for approval, on hold, filled, cancelled, declined, inactive), industry, salary band, hiring pipeline, department, hiring manager, positions, job type, skills, experience, currency, address or remote, description / requirements / benefits with an AI "Assist". "Save and publish" goes to job boards, career site, both, or the **employee portal (internal jobs and referrals)**; publishing needs city, province, country, postal code and a 150-character description. Save without publishing is allowed.
- **Job record**: pipeline counts per stage, approvals, business card, related lists (applications, sourcing summary, resume harvester, notes, attachments, interviews, shared vendors, hiring manager submissions, offer letters, to-dos, checklists, pre-screening assessment, ratings and reviews, tags). Menu: schedule interview, calendar bookings, **find matching candidates**, share to vendors, run macro, generate offer letter, mail merge, clone, print, delete (to a 60-day recycle bin).
- **Interview form**: in-person, video (live or recorded) or log a past interview; round name (general, phone, online, level 1–4, internal), interviewers with **show availability**, candidate, job, time, location, assessment, reminder (from at time to 2 days before).
- **Candidate form**: this company made mobile, **PAN and Aadhaar mandatory** for every candidate; not filled (no ID numbers typed), form cancelled. So no candidate, pipeline move or offer was tried.
- **Public career site**: job list with smart filters (type, experience, industry, city, salary), search by what and where, an **AI career assistant** (find matching jobs, register to portal), job page, "I'm interested" opens the application: **resume autofill**, then name, mobile, email, **PAN, Aadhaar and passport all mandatory**, full address, skills, LinkedIn, education and experience rows, photo and resume mandatory, CAPTCHA; then an assessment step.
- **Reports**: not available to this account (permission denied). Publishing the test job was not tried (it would go public).

## Code check (15 Dec 2026)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Hiring dashboard: time-to-fill, time-to-hire, offer acceptance | Yes | hiring reports (earlier pass, answers 3200s) |
| Find matching / past candidates | Yes | hiring/rediscovery.service.ts |
| Internal jobs and referrals | Yes | earlier decided |
| Interviewer availability | Yes | hiring-settings (slot booking) |
| Offer letters | Yes | hiring-dto.ts, hiring-settings.service.ts |
| Agency / vendor sharing | Yes | hiring-dto.ts |
| ID numbers at application | **Ours is better**: no PAN / Aadhaar / passport asked at apply (grep in hiring and candidates finds none). Zoho lets a company make them mandatory; under DPDP this is more than needed to apply. Keep ours. |
| Career site AI assistant | Covered by Ask YukthiX scope; not separately |

Nothing new worth adding from this pass.
