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
