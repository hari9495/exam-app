# Keka: Hiring / Keka Hire (ATS), deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins or forms were used.

## Method and sources
- **Help centre.** The pages at help.keka.com sit behind a Zendesk sign-in or a Cloudflare 403. The public Zendesk Help Center API (`https://help.keka.com/api/v2/help_center/en-us/articles.json`) does work. It returned all 25 pages (about 2,435 articles) on 14 Dec 2026.
  - **285 articles were read**, all of them in full:
    - **274 in scope.** These are every article in the Keka Hire root section and its child sections: Hire FAQs, Interviews & Feedback, Candidates & Applications, AI-HIRE, Integrations, Reports & Analytics, Offers and Documents, Candidate Settings, Requisitions & Workflows, Manager Actions, Dashboard, Manage Hiring Process, Hiring flow setup, Users & Permissions, Integrations & Sync, Job Settings, Offers & Preboarding, Jobs & Postings, Organization Settings, Manager Settings, Notifications and Reports. They also cover the Hire mobile section, the Keka Hire guides, the Preboarding sections and US HIRE (one article). On top of that come title matches for the keyword list, plus the monthly "HIRE:" feature updates from 2025 and 2026.
    - **11 more articles.** A full-text search for candidate, requisition and recruit found these outside the Hire sections: Headcount Planning, Headcount Budgets, Requisition create/status, Checkr, OnGrid, DocuSign, User Roles, Preboarding for CoreHR-only customers, PSA hiring requests, and Preboarding document check.
  - **Some articles have no real content.** About 50 of the 274 are stubs in the "Keka Hire" guide section. They hold only "check out the article here" or an embedded video. Their real content is in the full articles listed under the child sections. Three pairs are exact duplicates.
  - A full-text search of all 2,435 articles for **DPDP, GDPR, consent, WhatsApp, anonymise, data retention, campus and Foundit/Instahyre/Shine/Apna/Hirist** found **no hiring hits** beyond the ones cited below.
- **Citations.** Each bullet group cites its source. A bare number is a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`. "Upd" is the date the article was last updated, not the release date.
- **[marketing]** marks keka.com/hire, fetched 14 Dec 2026. These are vendor claims that I did not verify. keka.com/recruitment-software returned 404.
- **Plans.** Keka Hire is a paid module inside Keka HR. It is billed per paid user (Global Admin, Super Recruiter, Recruiter, External Recruiter). Hiring Managers and Interviewers are free users (39946778102161, Upd 2025-12-18).

## Quick map of Keka Hire (navigation)
- **Hire > Home:** Dashboard (Pending, Accepted and Rejected Offers, New Hires, KPIs), Insights (19 widgets), and Interviews.
- **Hire > Jobs:** Approved Requisitions strip and Active / My Jobs / Archived lists. Each job has Candidates (list, Kanban and stage columns), Job Info > Positions, Hiring Setup (Hiring Flow, Hiring Team, Scorecard), Profile Scores, Publish Options and Workflow Automation.
- **Hire > Candidates:** My Candidates, Talent Pool (Shared with you, My pools, All pools), Archived, and Advanced Search.
- **Hire > Messages:** messages are threaded per job profile.
- **Hire > Career Site:** Site Builder, Published Jobs, Embed Jobs and SEO.
- **Hire > Reports:** Candidate Perspective, Job Perspective, EEO, and Create Custom Report.
- **Hire > Apps:** Org Apps (meeting, mail, calendar, job boards, assessments) and My Apps (personal calendar, mail, meeting and the Chrome extension).
- **Hire > Settings:**
  - Hiring: Hiring Flow, Scorecard (Library, Rating Scales), Job Templates, Candidate Tags, Workflow Automation (Job and Global), Duplication & Reapplication, Archive Reasons, Sources, Interview Availability, Candidate Survey.
  - Organization: Users Management, Candidates & Job Fields, Departments/Locations sync, Internal Jobs & Referrals, Compliance (EEO, T&C, Data Retention & Privacy), Job ID.
  - Notifications: Email Templates.
  - Offers & Documents: Signatures, Documents.
- **Org > Hiring (HR side):** All Requisitions (Pending Approvals), Offers (Employee Offers), and Settings (Requisition Approval, Automated Job Creation).
- **Org > Onboarding:** Preboarding, New Joiners, Past Offers, Background Verification, Task Templates, and Settings (Offer Templates, Candidate Portal).
- **Org > Planning:** Headcount Planning and Budgets.
- **Global Settings > Roles & Permissions:** includes "+Add Hire custom role".
- **Keka Hire used to have its own URL.** It is now a module inside Keka HR with single sign-on (39946791055505, Upd 2025-12-18).

---

## 1. Requisitions and approvals
- **Raising a requisition.** Org > Hiring > All Requisitions > Create New Requisition. The form takes job title, a priority flag, department, experience, salary range, job type, skills, notes, JD (pick from a template or "regenerate using AI") and an optional hiring team. You can also clone an existing requisition (39946764952849, Upd 2025-12-24; 39946571761169).
- **Requisition type.** The type is either **New Hire** or **Backfill**:
  - New Hire takes position rows of location + start hire date + target hire date. Staggered plans work in one requisition, for example 2 in Hyderabad in January and 3 in Pune in February.
  - Backfill takes a chosen employee + backfill reason. Picking "Other" makes a Sub Reason mandatory (39946829708817).
- **Backfill straight from an exit approval.** The approver ticks "raise backfill" while approving the exit. Employee and salary details are pre-filled (salary only if the approver may see salary). The requisition auto-submits if configured and complete. A second backfill for the same employee is blocked (41513491522577, 44229401419537, Upd 2026-02-26).
- **Approval workflow.** Org > Hiring > Settings > Requisition Approval. You can turn approval on or off, use one chain for all requisitions, or use **rule-based** chains. Rule criteria are Department, Job Title, Location, Salary Range and Job Type, with is / is not. Chains can be multi-level, by named person or by role (39946751824145, Upd 2026-05-07; 39946617331217).
- **Approver actions.** Approve (single or bulk), **Send Back** with comments (the creator re-submits with comments), or **approve with comments** for small fixes (39946663486737; 39946785770513; 40983491468561, Upd 2026-11-24). Editing is only allowed while the requisition is pending and only if the workflow enables it (39946522235025).
- **Statuses.** Pending Approval, Approved, In Progress, On Hold, Closed (39946784485393).
- **Approved requisitions** show up in Hire > Jobs. From there you can Start Hiring three ways: create a new job, add to an existing job (positions, target date and location merge in), or re-open an archived job. You can also archive the requisition with a reason (39946741204881, Upd 2026-10-11).
- **Automated Job Creation.** An approved requisition becomes an **Offline** job with a lightning icon. Super Recruiters get an email and the event goes to the audit log (39946614628625; 39946499602321).
- **Headcount plan link.**
  - Org > Planning > Headcount Planning holds planned count per department, location and job title, plus Active, Pre-Joining, Exit and Hiring counts. An **activated** plan affects requisition creation in Keka Hire, preboarding adds and employee adds. The plan keeps a version history (39946779468945).
  - **Headcount Budgets** add a budget per position, a monthly joining plan, and budgeted vs actual cost from payroll. Actual cost uses CTC in INR for India and gross salary for GCC. Pending requisitions count in hiring progress (54048999260689, Upd 2026-12-14).
- **Position tracking.** Each job tracks positions marked Planned vs Unplanned, with location, start and target dates, Open/Closed and **time to close** (system-calculated, not editable). You can change the candidate linked to a closed position (42232396647441; 44232492551441).
- **PSA hiring requests.** Project managers can raise hiring requests from Smart Allocator. These must be tied to a project and cannot be edited after submission (39946796415377).
- **Roles.** A "Requisition Manager" HR role exists (39946742389521). Admins can limit managers to applications on their own requisitions (39946837422097).

## 2. Jobs, job templates, job posts and job boards
- **Creating a job.**
  - Step 1 is title, department, experience and JD (Pick from Template, filtered by department).
  - Then position rows (location, start and target hire date, count) and custom job fields.
  - Then the hiring team: recruiters, hiring managers and panel. Candidate owner assignment is Round robin, a named individual, or none. You also set hiring-team accessibility and feedback visibility.
  - Last come the publish options (39946597542417, Upd 2026-10-11; 39946626190481).
- **Job templates.** Hire > Settings > Job Templates: create from scratch or from an existing job, then edit, duplicate or delete. There is an org-level **minimum JD character limit** (39946620025361; 39946590661777).
- **Job IDs.** Only one Job ID series per portal. It can be edited or disabled but **not deleted** (39946767449489).
- **Required skills.** These are shown on the careers page, and a scorecard is generated from them automatically (41031063491345, Upd 2026-05-07). A Middle East variant ties the same skills into employee evaluation (44230092468497).
- **Job status.** Online (default), Offline, Archived. Offline jobs can be shared by link. The old "Confidential" status was retired and replaced by **confidential jobs** (Beta):
  - They need the Create/View Confidential Jobs privileges and can only be set **at creation**.
  - They **cannot be made non-confidential** and **cannot be created through the requisition flow**.
  - They are hidden from the careers site, IJP, job boards, dashboards, Insights and reports (50498913528721, Upd 2026-11-17; 39946561591057).
- **Other job settings.** Jobs can be marked Priority (39946564226833). A job can auto-archive once all positions are filled (off by default, 40984021060241). Archived jobs **cannot be edited** (39946497386001).
- **Job boards.** These are set up in Hire > Apps > Org Apps > Job Boards:
  - **LinkedIn:** needs the company ID (6-9 digits, taken from the URL after C=). Global Admins and Super Recruiters publish via Publish Options and can delete from LinkedIn. Off by default (39946772037649; 39946497994641).
  - **Naukri:** needs an API key requested from `amplify@zwayam.com`. Jobs publish to Naukri and applications sync back (39946760934417, Upd 2025-12-23). There is a video "Integrating LinkedIn and Naukri" (39946723634833).
  - **Indeed & Glassdoor:**
    - Real-time posting with native **Indeed Apply**. Listings are organic (free); for sponsorship you contact Indeed. Indeed jobs also show on the company's Glassdoor page.
    - New career-portal jobs auto-sync to Indeed, except Offline or Confidential jobs.
    - Source Name and Type **cannot be changed** after setup.
    - Disabling the integration expires all jobs, and they must be re-published by hand (39946792320401; 39946825817617).
  - **CareerBuilder (US):** set up with username and password; applications sync back (39946760952337).
  - **Monster USA:** organic only, US jobs only. Candidates are redirected to the careers portal. **Monster India, SEA and EMEA are not supported** (39946815635857).
  - **Other Indian boards:** Foundit, Shine, Instahyre, Apna and Hirist are not mentioned anywhere. The Custom Report "Publishing Channels" field lists Naukri, LinkedIn, Indeed and Monster (39946862562705).
- **Job preview image** for external sites: 1200x627 px, 2 MB max (39946597542417). The mobile app has a Share Job action (39946834176529).

## 3. Careers page
- **Site Builder.** Hire > Career Site > Site Builder is drag and drop.
  - Styles: site name, favicon (jpg/png up to 10 MB), fonts, brand and text colours.
  - Sections: Nav, Hero, Mission, Video, Benefits, Culture, Analytics, Testimonials, Photos, Social, Job Listings (1 or 2 columns, chosen fields, filters), and a **non-editable footer**.
  - You can Save Draft, Preview or Publish.
  - Published Jobs lets you publish, unpublish or **Publish Later** (scheduled), singly or in bulk (39946611528081, Upd 2026-10-11).
- **SEO tab** is for indexing settings, but its "details [are] not covered". A **custom domain** is not mentioned. The dashboard shows visitors, applications and analytics (39946782104721).
- **Embed jobs** on your own site with a script snippet and a container ID, styled by CSS classes such as `kh-card-body`. The example embed domain is `<tenant>.keka.com/careers/` (39946782104721; 39946668392593; 39946571327505).
- **"Select the site"** when publishing suggests more than one careers site is possible (39946597542417).

## 4. Application forms and screening
- **Candidate & Job Fields.** Hire > Settings. You add a field with name, type, "who can see this", and where it is used: Recruiter Sourcing, Career Site, Internal Job Posting, Referral, Talent Pool. System fields cannot be deleted, only disabled (39946749566737; 39946516666769; 39946784400785).
- **Field order** can be rearranged globally or per job, by Hire Admin or Super Recruiter (39946832742929, Upd 2026-11-24; 44226684028177).
- **Optional fields.** Gender can be included or excluded (39946784948369). A Nationality field is optional (39946800693777).
- **Required fields** when a recruiter adds a candidate: first and last name, email, mobile, source, gender, company (39946531609873).
- **Screening questions** exist on job applications and can be shown to internal applicants. Workflow conditions can use "Screening Questions". Indeed gets its own "screener questions" (39946597542417; 39946619658897; 39946792320401).
- **Knock-out** is done through Workflow Automation. For example, the quick template "Archive candidates based on minimum work experience" archives the candidate and sends a regret email (39946619658897).
- **Compliance tab:**
  - **EEO** form for US, federal vs non-federal, with an EEO email for candidates who did not apply via the careers site, plus two EEO reports.
  - **Terms & Conditions** that candidates must accept before applying (up to 10,000 characters).
  - **Data Retention & Privacy** shows your privacy policy next to Keka's on the careers site, with an activity log. Existing applications are not affected (39946790022033, Upd 2026-12-04).
- **Customisable auto Welcome Email** on apply, through Global Workflows (39946829191313).
- **Candidates cannot withdraw** an application themselves. The recruiter has to update it (39946840054673).

## 5. Candidates: pipeline, stages, resume parsing, duplicates, merge, tags, bulk actions
- **Hiring flows.**
  - Hire > Settings > Hiring Flow holds Screening and Interview stages (add, rename, drag to reorder). **Sourced, Preboarding, Hired and Archived are system stages and cannot be changed.**
  - Editing a flow changes every job linked to it.
  - Each job picks a predefined or custom flow (39946575632017, Upd 2026-07-06; 39946614734353; 39946823249169).
  - The "Hired" stage has since been removed from flows. An accepted offer is treated as Hired in the background (39946753229457).
- **Adding candidates.**
  - Manually with a resume.
  - **Import from Excel.**
  - **Source via Email:** forward resumes to a job address and they are parsed.
  - **Bulk Upload Resumes:** a .zip of resume files, parsed, then validate, edit and add.
  - **Move from Another Job.**
  - Sources: 39946611638801; 39946658294545.
- **Resume parsing** is used in bulk upload, email sourcing and the Chrome extension. The extension takes one PDF at a time, and **scanned or image PDFs may fail** (39946813604881).
- **ID-document parser.** This is a separate OCR add-on for identity documents in preboarding. It supports English, in India, the US and GCC (39946836757905).
- **Pipeline views.** List, **Kanban/Board view**, stage columns with an Interview Feedback average column, and swipe actions on mobile (39946524404753; 39946594910097; 39946834176529).
- **Duplicates.** Hire > Settings > Duplication & Reapplication picks the criteria (email or phone). **It only applies to the same job. There is no restriction on the same person applying for different jobs** (39946569954577). **Merging candidates is not mentioned anywhere.**
- **Tags.**
  - Only admins create or delete tags (Hire > Settings > Candidate Tags). Deleting a tag removes it from every profile.
  - Anyone can add tags by default; this can be restricted by permission.
  - You can filter by tag in Kanban, Talent Pool, Advanced Search, My Candidates and Archived. Tags can be bulk assigned or removed.
  - Tag changes go to the candidate's Activity log (39946524404753; 39946749566737).
- **Notes** can be private or visible to all, carry tags and attachments, and support @mentions (39946810914065; 39946570659089).
- **Bulk actions.** Move Stage, Archive, Tag. Preboarding adds bulk reminders and bulk revoke (39946611947793; 39946664418449; 39946720098705).
- **Archive.**
  - Requires a reason. You choose whether to notify the candidate, and can delay the email: now, +2 h, +8 h, +24 h or +48 h.
  - Unarchive is a "Rollback" that needs a reason. Archive reasons are set per type (Hiring, Pre-boarding, Job, Requisition) (39946630551953; 39946687785745; 39946702098065).
- **Candidate owner.** Round robin gives each new candidate to the recruiter with the fewest active candidates. It needs 2 or more recruiters (39946524349329).
- **Confidential candidates** (Beta, only the Job Creator can set the flag):
  - Visible only to the job creator, Hire Admin, the assigned hiring manager and interviewers, and Super Recruiters with the private privilege.
  - Hidden from reports, search and API for everyone else, and their notifications are suppressed.
  - **Offers, tasks and onboarding automation are blocked in phase 1** (51130534246417, Upd 2026-09-24).

## 6. Sourcing: referrals, agencies/vendors, internal jobs, talent pool, extension
- **Internal Job Postings.**
  - Hire > Settings > Internal Jobs & Referrals > Allow internal applications.
  - Eligibility by minimum tenure in the organisation and in the current role.
  - Optional **prior approval**, multi-level, with auto-approve if the approver is missing.
  - Per job: an employee-criteria filter (department, job type, location, BU, legal entity), an apply-by date, screening questions and a note (39946725299729; 39946597542417; 39946526019473).
- **Referrals.**
  - Enable "Allow Employees to Refer" globally and per job. There is a referral policy text, and an option to "Show rejection reason to referrer".
  - The employee goes to Org > Hiring > Job Openings > Refer a Candidate (resume, strengths, fit) and tracks it in My Referrals.
  - Referral reports show employee name and ID (39946666835857; 39946627479825; 39946800693777).
  - **Bonus tracking or payroll payout is not described.** The policy text "can outline bonus rules".
- **External recruiters (agencies).**
  - **External Recruiter (paid):** cannot see candidates added by others.
  - **External Recruiter (Only Sourcing, "EROS", free):** adds profiles, notes and tags and sees the progress of their own candidates only. They cannot edit, hire or see preboarding, and are excluded from owner assignment. You can convert EROS to internal, but not internal to external.
  - Reports: External Recruiter Candidate Information, and Job Hiring Status (41022106693905, Upd 2026-05-25; 39946658862737; 39946660387601).
  - **Lock-in period:**
    - Default 6 months, set per vendor.
    - The first EROS to add a candidate owns them across **all jobs**.
    - During the lock-in, other recruiters are blocked, and so is the candidate's own direct application.
    - A read-only "Locked to External Recruiter" field shows the owner (40997932426513, Upd 2026-11-17).
- **Talent Pool.** Create and share pools. Add candidates singly, in bulk, from jobs or from Excel. Move them to jobs, email them, add notes and archive them. Two Talent Pool privileges control access (39946619565329; 39946793153041; 39946809391761).
  - "Move to Talent Pool" archives the candidate from the job with a reason and optional notice (39946789616657).
- **Chrome sourcing extension** (works in Chromium browsers). Download a PDF from LinkedIn, Naukri or any site, drag it into the extension, pick the job or pool, and it is parsed (39946792929169; 39946785313169; 39946813604881).
- **Source categories.** Job Boards, Hiring Drives, Reach-out, Organic Social, Advertisements, Resume Database, Referral, Source via Email, and custom categories (39946666849937).
- **[marketing]** "Keka surfaces employees who match open roles" (internal mobility), and "Talent sourcing built into Keka hiring software".

## 7. Interviews: scheduling, calendar, video links, panels, scorecards, feedback visibility, reminders
- **Scheduling.** From the candidate profile or the job stage: Schedule > Online / Face to Face / **Self-Schedule**.
  - Fields: panel, date, time and duration, meeting platform, scorecard, email to candidate (template or agenda), note to panel.
  - The time zone defaults to the scheduler's.
  - **Interviewers cannot be pre-assigned by round; they are chosen at each scheduling** (39946551705105; 52907055218321).
  - Rescheduling lets you pick the email template (39946499977745; 39946837422097).
- **Calendar and video.**
  - Google Calendar or Outlook 365, with Zoom, Teams or Google Meet. Org-level plus per-user (My Apps) connections.
  - Calendar busy slots are taken out of availability. Expired connections show a "Reintegrate" alert (39946781122577; 39946668368145; 39946564415889; 39946571227025).
- **Self-scheduling.**
  - Interviewers set availability: Simplified (same window every weekday) or Advanced (per day, several slots).
  - The recruiter sets the panel, with a round-robin option "if either panel member is available", plus the window (for example 7 days), link expiry and scorecard.
  - The candidate picks a slot and can suggest other times. Warnings appear when there is no common slot or a panelist has no availability, with a "Remind" button (39838128169489; 39946785695377).
- **Panels and hiring team.** Recruiters, Hiring Managers, Interview Panel and Interviewer Coordinator are set per job (39946552350353; 39946586995857; 39946800950033).
- **Scorecards.**
  - A library of categories, each with sections of skills or questions (39946594910097; 39946561176209).
  - Per job and stage: import from the library or create new (39946531183633).
  - Response types: 5-star, 2-option radio, single or multi dropdown (up to 5-6 options), and comment-only. Responses can be made **mandatory** per skill (39946816785425; 39946816858001).
  - Rating scale: 3 or 5 points with labels. The overall decision has 2-5 labels (default Must Hire, Hire, Not Sure, No Hire) and can be switched on or off (39946587885969; 39946572661905).
  - Averages are computed per section, panelist and round, shown in Grid or Detailed view.
  - Changing the scale does not change past evaluations (39946555013777).
- **Feedback visibility** per job:
  - **Open:** see others only after you submit your own (blind).
  - **Restricted:** see current and previous stages only.
  - **Private:** see only your own (39946692510993).
- **Ad-hoc feedback requests.** Ask hiring team members for a Go/No-Go at any time. It creates an inbox task (39946831901969).
- **Feedback** can be edited, which triggers a workflow event. Interviewers can decline with a reason on mobile (39946841869969; 39946800693777).
- **Reminders.**
  - Automatic interview reminders, synced to the calendar.
  - Pending feedback has a manual "send reminder" button.
  - The Panel Member Activity insight shows **Average Feedback Time** and Feedback Given % (39946781122577; 39946819414161; 39946828109585).

## 8. Assessments
- **Integrations only** in the help centre: **HackerEarth** (client ID and secret) and **Mercer | Mettl** (public and private API keys, with **Proctoring Settings** at setup). Both live in Apps > Org Apps > Online Assessment (39946660933905; 39946777806737).
- **Send Assessment** from the candidate menu: platform, test, link expiry window, email template (39946611947793). There is an "Assessment" email template category (39946613923857).
- **No built-in test library** is described. **[marketing]** mentions "role-specific assessments".

## 9. Offers: approval, templates, salary breakup, e-sign, accept/decline, revise, revoke, offer-to-joining, no-shows
- **Where offers live.** Preboarding and offers moved from Hire into Keka HR at Org > Onboarding. Preboarding is now also sold to CoreHR-only customers: included in Growth, an add-on on other plans (39946667555857; 39946846921105).
- **Offer templates.** Org > Onboarding > Settings > Offer Templates.
  - Step 1 Setup, including the **approval workflow** (add steps). Step 2 Compose, in the web editor or an **MS Word upload with placeholders**. Step 3 Finalize. Templates can be cloned or deleted.
  - Changes to the workflow apply to the next offer generated (39946726416529, Upd 2026-03-11; 39946807085969; 39946656379281).
- **Clause Library** (Sept 2026). Reusable clauses (ESOP, bonuses) in a clause block or `{{CLAUSE_SLOT}}` in Word. You pick clauses when you generate the offer, and they carry into the appointment letter.
  - A clause that is in use cannot be deleted.
  - **Automatic appointment letter generation is not included** (50733572328081; 50731399620625).
- **Salary breakup.**
  - The attributes "Full Salary with Bonus & Perks" and "Full Salary Structure with Bonus & Perks" were added because perks did not show in CTC (39946726416529).
  - **Component override** covers regular and **Over & Above** components. Overrides flow into the employee's compensation after joining (44257590136721; 39946807085969).
  - **An offer cannot be generated without compensation** (39946753229457).
- **Offer stages** are fixed: Job Details > Employee Details > Offer Details > Generate/Release. **Custom fields cannot be added** (for example client rate, margin, attachments). They cannot travel through approval or be shown only to approvers. Keka calls this a "product capability gap" with no roadmap (49970904381713, Upd 2026-08-19).
- **E-sign.**
  - The org signatory signature is uploaded or imported from Keka HR (39946663883921; 39946678333841).
  - The candidate draws or adds a signature through a placeholder in the template (39946753229457).
  - **DocuSign** can be added as signature steps in the offer template workflow (39946820072209).
- **Candidate side.** The Candidate Experience Portal (works in a mobile browser) handles view and accept of the offer, tasks and document upload. HR can "Update offer status" on the candidate's behalf. A reach-out contact is set per offer or globally (39946749669777; 39946753229457; 48026608837393).
- **Offer actions.** Revise Offer, Send Reminder, Revoke Offer (single or bulk), Release (after approval delays), Archive, Add as Employee. You can download the offer without emailing it (39946720098705; 48377362266385).
  - Offer statuses: Pending, Accepted, Rejected (declined), Revoked (39946525491345).
  - Offer **expiry** is not mentioned. **Version history of revisions** is not mentioned.
- **Offer email.** The offer-release email **does not support tables**, for example a CTC table (39946753229457).
- **Hand-off to employee.**
  - When the offer is accepted, the candidate moves to New Joiners (Today and Later tabs by date of joining).
  - From there: Add as Employee (pre-filled), **Mark as No Show**, **Map to Existing Employee** (preboarding data is then **not** carried over), and Cancel Candidature (39946709510033; 39946793552913).
  - **Bulk Add Employees** applies to 2 or more candidates and uses pre-filled Excel files for Basic (mandatory), Job and Compensation details. Documents transfer automatically. Keka's own example is a 20-person campus drive (49701893253137, Upd 2026-08-11).
  - Cancelling preboarding **deletes the documents** collected (39946792629777).
- **Preboarding tasks.**
  - Task templates with "Applies to" (department, location, worker type, BU).
  - Triggers: Pre-offer, Offer release, Post-acceptance, Pre-joining, Joining day, Post-joining, with day offsets.
  - Profile Field Tasks, dependent tasks, mandatory attachments, reminders (39946720114449; 39946715858065; 39946745738129).
- **Past Offers** lists joined candidates (53683701884817).

## 10. Background checks
- **Vendors.** **OnGrid** (needs the Keka API add-on), **SpringVerify**, **Checkr** (US; Checkr bills you directly; nodes and packages) and **custom vendors**. With a custom vendor you import the report PDF and mark Pass or Fail (39946751240849; 39946713812881; 39946806527121; 39946693819537).
- **Starting a check.** Org > Onboarding > Background Verification or the Preboarding BGV column. It can be bulk. The steps are candidates > vendor and checks > initiate (39946751240849).
- **BGV API.** Partners can upload **partial reports** several times (39946814066961; 39946809363985).
- **Consent.** Starting a Checkr check asks the admin to "confirm the disclaimer". **Candidate BGV consent capture is not described.**

## 11. Candidate communication (email templates, inbox sync, SMS/WhatsApp, automations)
- **Email templates.**
  - Categories: General, Interview Scheduling, Candidate Rejection, Offer Release, Assessment.
  - Visibility is Everyone or Only Me; admins see all.
  - Subject and body take placeholders. New template variables link to the candidate profile and feedback page (39837956607889; 39946613923857; 39946837422097).
  - Who can send email is controlled by the **"Send Email" privilege** (39946800708369).
- **Messages section.** Messages are threaded per job profile, with templates, JD attachment, CC and BCC (39946724150289; 39946790884881).
- **Mail sync.** Gmail **or** Outlook, one at a time. **"The Keka Inbox displays only outbound emails; candidate replies are not synced or displayed yet"** (39946716214033, Upd 2026-09-09).
- **SMS and WhatsApp** are not mentioned anywhere in the help centre or on [marketing].
- **Workflow Automation.**
  - Job workflows and Global workflows (the old Event Triggers).
  - Events: candidate added, stage updated, archived, and feedback submitted, edited or declined.
  - Conditions: Any/All, with groups.
  - Actions: send email (several allowed), move stage, tag, archive/reject, add to talent pool. Only one of each kind except email.
  - Duplicate workflows are blocked. The candidate owner can be a recipient (39946619658897; 39946800154385; 39946783787025).
- **Candidate reminders.** **No automatic reminders** go to candidates who do not respond to scheduling requests or offers; recruiters follow up by hand (39946840138385). Manual "Remind candidate" exists for pending offers (39946845541521).
- **Candidate feedback survey.** Hire > Settings > Candidate Survey: target hired or archived candidates (by archive reason and stage), template or custom questions, desktop and mobile preview, then publish to auto-send (39946692468113, Upd 2026-08-25).

## 12. Candidate data privacy (consent, GDPR/DPDP, retention, deletion, anonymise)
- **Consent and terms.** The careers site can require acceptance of your T&C and can show your privacy policy next to Keka's. This sits under Compliance > Terms & Conditions and **Data Retention & Privacy**. The tab name suggests retention settings, but **the article describes only the privacy-policy display and an activity log** (39946790022033, Upd 2026-12-04).
- **No mention of DPDP, GDPR, a consent log, retention periods, auto-delete or anonymisation** in any of the 2,435 articles, in a hiring context.
- **Deletion.** **"Deleting candidates is not available. Only archiving is available currently"** (Preboarding FAQ, 39946753229457). Archiving keeps all data (39946664418449; 39946709510033).
- **Access controls.**
  - Confidential jobs and candidates (section 5).
  - Note visibility.
  - Field "who can see this".
  - External recruiters see only their own candidates.
  - The Employee API returns no salary.
  - Custom reports **can include Aadhar number, race, veteran and disability status** (39946862562705).

## 13. Reports and dashboards (time to hire, source, funnel)
- **Dashboard KPIs.** Hiring health (open positions), offer acceptance rate, time to hire, source-to-hire conversion. Offer tabs, recruitment funnel, source effectiveness (39946592363665; 39946785695377).
- **Insights** (19 widgets). Applications from sources, open positions, Time to Hire (active or archived jobs), hired positions, offer acceptance by department, pipeline movement, **time spent on stages**, individual recruiter report, Panel Member Activity (39946592363665; 44257836041489; 39946628226577; 39946828109585).
- **Standard reports.**
  - Candidate perspective: job-wise, recruiter-wise, hired, preboarding, offer-status (with gender and last approver).
  - Job perspective: Job Pipeline, All Jobs Hiring Status, Scorecard & Feedback (includes archived), open positions by recruiter, archived jobs with comments, referral reports, EEO, External Recruiter reports.
  - Positions report with time to close and planned/unplanned (39946531266833; 39946785838865; 39946735917969; 39946808740881; 42232396647441).
- **Custom Report Builder.** Candidate, job, feedback and offer data with filters and grouping. Reports can be saved, downloaded or scheduled. Included in Growth and Strength plans, an add-on on Startup and Foundation (39946862562705, Upd 2026-05-13).
- **Cost per hire** is not mentioned. Headcount budgets give budget vs actual payroll cost, not recruiting cost (54048999260689).
- **[marketing]** "Track offer acceptance rate, 90-day performance, early attrition", plus stage-by-stage conversion.

## 14. AI features
- **AI interview questions.** Candidate > Feedback > Keka AI icon > Generate: skill-based questions for the role. Keka says it "only suggests" (39946815997457, Upd 2026-05-07).
- **AI feedback summary.** Summarize Feedback produces strengths, areas to improve and a neutral recommendation. It filters or rephrases biased wording. You can Rephrase, then Confirm to attach it; the original comments are kept (39946854938257, Upd 2026-12-01).
- **AI JD.** "Pick from the template or regenerate using AI" in the requisition JD (39946764952849).
- **Profile Score.**
  - Weights for job profile, skills, experience, degree and previous organisation, each with a score breakdown. It works off keyword-rich JDs.
  - The JD article calls it an "AI-driven feature" (39837915962897; 39946620025361).
- **[marketing]** "Contextual job descriptions", "Every profile scored before you review a single resume", "structured AI-led screening interview with transcripts and scores", automated scheduling and follow-ups, and pipeline risk analytics. **None of the AI screening interview or transcripts appears in the help centre yet.**

## 15. Mobile
- **Keka Android app, Hire tab** (Me > Hire). Release note: "Manage hiring from the Keka Android app".
  - Jobs you are assigned to.
  - Candidate list with swipe Move Stage and Archive.
  - Profile with resume, LinkedIn and Dribbble links, salary expectation and other jobs applied.
  - Archive with a templated notice, notes, attachments, an activity timeline, Share Job.
  - **Pending Feedbacks** (overdue flag, swipe to decline with a reason).
  - **My/Others' Interviews** with join-online and call buttons (39946777776273; 39946834335505; 39946834176529; 39946819414161; 39946841869969; 39946834262161).
  - Role-based: hiring managers can move stages and give feedback; interviewers see their interviews and give feedback.
  - **iOS is not named** for Hire.
- **Candidates** use the Candidate Portal in a mobile browser (39946753229457).

## 16. Roles, permissions, integrations, API
- **Standard roles.** Global Admin (paid), Hire Admin, Super Recruiter (paid), Recruiter (paid), External Recruiter (paid), External Recruiter Only-Sourcing (free), Hiring Manager (free), Interviewer (free). Custom Hire roles come from Global Settings > Roles & Permissions > +Add Hire custom role, with categories Job, Candidate, Offer Management, Talent Pool, Workflow and Send Email (39946658862737; 39946742389521; 39946737640209).
- **Billing rules.**
  - A paid user is charged for the full month, **even if never invited**, and removing them does not reverse it.
  - A Hire Global Admin is **not** an HRMS Global Admin (39946778102161; 39946753229457).
- **Org sync.** Departments, locations and document types are synced from HRMS **by hand**. New ones do not appear until you re-sync (39946663956625; 39946659885841; 39946499864593).
- **Integrations.** Meetings (Zoom, Teams, Meet), mail (Gmail/Outlook), calendar (Google/O365), job boards, assessments, BGV, DocuSign, Slack via event triggers (39946716214033; 39946745090321).
- **API.**
  - developers.keka.com. "Get all requisition requests" (2025) and a job-applications endpoint (39946815565841; 39946809363985).
  - API keys are generated, rotated and revoked by Global or IT Admin. There are API Logs and rate limits (39946809363985).
  - **Webhooks** exist as Event Trigger actions (HR side: JSON POST, headers). Hire Global Workflow actions list **no webhook** (39946745090321; 39946619658897).
  - Confidential candidates are hidden from API results (51130534246417).

## 17. Known limits (things articles say cannot be done)
- Offer creation **cannot take custom fields**: client rate, margin, attachments, approver-only fields. "Product capability gap", no roadmap (49970904381713).
- **Candidates cannot be deleted**, only archived (39946753229457).
- **Candidate email replies are not synced.** Only outbound mail shows. Only one mail provider at a time (39946716214033).
- **No automatic reminders** to candidates for unanswered scheduling or offers (39946840138385).
- **Duplicate detection works only within the same job.** The same person can apply to other jobs freely (39946569954577). No merge is described.
- **Interviewers cannot be pre-assigned per round** (39946551705105).
- System stages **Sourced, Preboarding, Hired and Archived cannot be edited**. Flow edits hit every linked job (39946575632017).
- **Confidential jobs:**
  - Can only be set at creation and are irreversible.
  - Cannot be created from a requisition and cannot be published anywhere.
  - Confidential candidates get **no offers, tasks or onboarding automation** (50498913528721; 51130534246417).
- Candidates **cannot withdraw** their own application (39946840054673).
- Offer-release email **cannot contain tables** (39946753229457).
- The candidate portal **does not show whether a candidate logged in or opened the link** (39946753229457).
- Pre-joining documents cannot be parsed (FAQ "no option") beyond the OCR ID add-on (39946753229457; 39946836757905).
- **Recruiters cannot assign onboarding tasks** without an HRMS role or the custom-role add-on (39946753229457).
- An offer **cannot be generated without compensation** (39946753229457).
- Cancelling preboarding **deletes the documents** collected (39946792629777).
- Monster: US only, organic only. **Monster India not supported** (39946815635857).
- Indeed: Source Name and Type are fixed after setup. Disabling expires every posted job (39946792320401).
- Chrome extension: one PDF at a time; scanned PDFs may fail (39946813604881).
- Job ID series: one only, cannot be deleted. Archived jobs cannot be edited (39946767449489; 39946497386001).
- A requisition is archived only by re-opening a job. Once in Hire it "can't be deleted" (39946741204881; 39946617331217).
- Org departments and locations do not sync automatically to Hire (39946663956625).
- PSA hiring requests cannot be edited after submission (39946796415377).
- Clause Library: automatic appointment letters are not included, and a clause in use cannot be deleted (50733572328081).

## 18. Matrix inputs

| # | Feature | Keka value | Source | Note |
|---|---|---|---|---|
| 1 | Headcount plan linked to requisitions | Yes | 39946779468945, 54048999260689 | Activated plan affects requisition creation; budgets per position; planned/unplanned positions |
| 2 | Requisition approval workflow (configurable) | Yes | 39946751824145 | On/off, single chain or rules (dept, title, location, salary range, job type); send back; approve with comments |
| 3 | Replacement vs new-hire requisition | Yes | 39946764952849, 41513491522577 | New Hire / Backfill type; backfill auto-raised from exit approval |
| 4 | Job templates / JD library | Yes | 39946620025361 | Per department; minimum JD length setting |
| 5 | AI job description writer | Yes | 39946764952849, [marketing] | "Regenerate using AI" in requisition JD |
| 6 | Salary range shown on job post | ? | 39946764952849 | Salary range is on the requisition; display on the post is not stated |
| 7 | Branded careers page (custom domain) | Partial | 39946611528081 | Drag-drop builder and embed; custom domain not mentioned |
| 8 | Google for Jobs / SEO on careers | Partial | 39946611528081 | SEO tab for indexing exists; details not given |
| 9 | LinkedIn posting | Yes | 39946772037649 | Via company ID; publish and delete |
| 10 | Indeed posting | Yes | 39946792320401 | Organic, native Indeed Apply, auto-sync, Glassdoor |
| 11 | Naukri integration | Yes | 39946760934417 | API key from Naukri (Zwayam amplify); applications sync back |
| 12 | Other Indian boards (Foundit, Shine, Instahyre, Apna, Hirist) | ? | 39946815635857 | None named; Monster India explicitly not supported |
| 13 | One-click multi-board / free boards + social share | Partial | 39946792320401, 39946834176529 | Free Indeed/Monster US organic; job share; per-board toggles |
| 14 | Application form builder with screening/knockout questions | Yes | 39946749566737, 39946619658897 | Custom fields per channel, screening questions, auto-archive workflow |
| 15 | Apply with LinkedIn / easy apply | Partial | 39946825817617 | Indeed Apply only; LinkedIn apply not mentioned |
| 16 | WhatsApp or chatbot apply | ? | - | Not mentioned |
| 17 | Internal job posting for employees | Yes | 39946725299729 | Tenure rules, manager approval chain, criteria filter |
| 18 | Employee referral portal | Yes | 39946666835857, 39946627479825 | Refer a Candidate, My Referrals, policy text |
| 19 | Referral bonus tracked and paid via payroll | ? | 39946666835857 | Only policy text "bonus rules"; no tracking |
| 20 | Agency/vendor portal with login | Yes | 41022106693905 | External Recruiter and Only-Sourcing roles log in |
| 21 | Agency candidate ownership/duplicate protection | Yes | 40997932426513 | Lock-in, default 6 months per vendor, first touch, across all jobs |
| 22 | Sourcing browser extension | Yes | 39946792929169 | Chromium; PDF drag-drop from LinkedIn/Naukri |
| 23 | Talent pool / CRM | Yes | 39946619565329 | Shared pools; email from pool; no CRM pipeline |
| 24 | Nurture email campaigns | ? | 39946619565329 | Ad-hoc email from pool only; no campaigns described |
| 25 | Search / rediscover old candidates | Yes | 39946809391761, 39946524404753 | Advanced Search, tags, move pool to job, unarchive |
| 26 | Resume parsing | Yes | 39946611638801 | Bulk zip, email sourcing, extension |
| 27 | Bulk resume upload | Yes | 39946658294545 | .zip of resumes; validate step |
| 28 | Duplicate candidate detection | Partial | 39946569954577 | Email/phone, same job only |
| 29 | Candidate merge | ? | - | Not mentioned |
| 30 | Custom pipeline stages per job | Yes | 39946575632017, 39946823249169 | Flow per job; 4 system stages fixed |
| 31 | Kanban board | Yes | 39946524404753, 51130534246417 | Kanban / Board view |
| 32 | Stage rules (e.g. feedback required before moving) | ? | 39946816785425 | Only mandatory scorecard answers; no move-gate described |
| 33 | Bulk actions | Yes | 39946611947793 | Move stage, archive, tag, remind, revoke |
| 34 | Candidate tags / custom fields | Yes | 39946524404753, 39946749566737 | Admin-managed tags; field visibility per role |
| 35 | Rejection reasons + regret email | Yes | 39946702098065, 39946630551953 | Archive reasons; delayed email 2-48 h; auto via workflow |
| 36 | AI fit score / matching | Yes | 39837915962897, [marketing] | Weighted profile score; "AI-driven" per 39946620025361 |
| 37 | Candidate portal for status | Partial | 39946749669777, 39946840054673 | Portal is for offer and tasks; no application status or withdraw |
| 38 | Calendar integration (Google/Outlook) | Yes | 39946781122577 | Busy slots excluded |
| 39 | Candidate self-booking slots | Yes | 39838128169489 | Availability, round-robin panel, link expiry |
| 40 | Video links (Zoom/Teams/Meet) | Yes | 39946716214033 | All three |
| 41 | Interview rounds / panels | Yes | 39946552350353, 39946551705105 | Panel per job; no pre-assignment per round |
| 42 | Scorecard templates | Yes | 39946594910097, 39946816785425 | Library, 5 response types, mandatory items |
| 43 | Blind feedback | Yes | 39946692510993 | "Open" mode = see others after own submit; also Restricted/Private |
| 44 | Interview and feedback reminders | Partial | 39946781122577, 39946819414161 | Auto interview reminders; feedback reminders manual |
| 45 | AI / async video interview | Partial | [marketing] | "AI-led screening interview with transcripts and scores"; no help article |
| 46 | AI interview notes/transcript/summary | Yes | 39946854938257 | AI feedback summary; transcripts only in [marketing] |
| 47 | Built-in assessments | ? | [marketing] | Help centre shows integrations only |
| 48 | Proctored assessments | Partial | 39946777806737 | Through Mettl proctoring settings |
| 49 | Third-party assessment integrations | Yes | 39946660933905, 39946777806737 | HackerEarth, Mercer Mettl |
| 50 | Offer approval workflow | Yes | 39946807085969 | Multi-step per offer template |
| 51 | Offer letter templates with CTC breakup | Yes | 39946726416529, 44257590136721 | Word or web editor, salary structure attributes, component override, clauses |
| 52 | Pay-range check on offer | ? | - | Not mentioned |
| 53 | E-sign provider for offers | Yes | 39946820072209, 39946753229457 | DocuSign signature steps; native draw signature |
| 54 | Candidate accepts/declines online | Yes | 39946749669777, 39946525491345 | Candidate portal; statuses Accepted/Rejected |
| 55 | Offer revisions/versions | Partial | 39946720098705 | Revise Offer exists; version history not stated |
| 56 | Offer expiry/revoke/withdraw | Partial | 39946720098705 | Revoke yes (bulk too); expiry not mentioned |
| 57 | Offer to pre-boarding/employee hand-off | Yes | 39946709510033, 49701893253137 | New Joiners, Add as Employee, bulk add, documents carried |
| 58 | Joining no-show/offer dropout tracking | Yes | 39946709510033, 39946688284945 | Mark as No Show; Cancel Candidature with reason; offer-status report |
| 59 | BGV vendor integration | Yes | 39946751240849, 39946806527121 | OnGrid, SpringVerify, Checkr, custom vendor, BGV API |
| 60 | BGV consent | ? | 39946806527121 | Only admin "confirm the disclaimer" |
| 61 | Email templates with placeholders | Yes | 39837956607889 | 5 categories, shared/private |
| 62 | Two-way email sync | No | 39946716214033 | "candidate replies are not synced or displayed yet" |
| 63 | SMS/WhatsApp messages | ? | - | Not mentioned |
| 64 | Automated stage-based emails | Yes | 39946619658897 | Workflow events: added, stage updated, archived, feedback |
| 65 | Candidate experience survey | Yes | 39946692468113 | Hired/archived targeting, auto-send |
| 66 | Candidate consent capture | Partial | 39946790022033 | Mandatory T&C acceptance and privacy policy on careers site |
| 67 | Retention period and auto-delete/anonymise | ? | 39946790022033 | "Data Retention & Privacy" tab only shows privacy policy |
| 68 | Candidate deletion on request | No | 39946753229457 | "Deleting candidates is not available. Only archiving" |
| 69 | Minors handling | ? | - | Not mentioned |
| 70 | Inclusive/bias-free job-ad check | ? | - | Not mentioned (bias filtering only in AI feedback summary) |
| 71 | Audit log of candidate actions | Yes | 39946819414161, 39946524404753 | Candidate Activity timeline with old/new values |
| 72 | Time-to-hire / time-to-fill report | Yes | 39946628226577, 42232396647441 | Time to Hire insight; per-position time to close |
| 73 | Source effectiveness report | Yes | 39946592363665 | Applications from Sources; source-to-hire |
| 74 | Funnel/conversion report | Yes | 39946785838865, 39946592363665 | Job Pipeline report, time spent on stages |
| 75 | Cost per hire | ? | - | Not mentioned |
| 76 | Recruiter/interviewer activity report | Yes | 39946828109585, 39946622325649 | Panel Member Activity (avg feedback time), recruiter report |
| 77 | AI assistant/copilot for recruiters | Partial | 39946815997457, 39946854938257 | AI questions and summaries; no chat assistant for Hire |
| 78 | Mobile app for hiring managers/interviewers | Yes | 39946777776273 | Android Hire tab; iOS not named |
| 79 | Public API/webhooks for hiring | Partial | 39946815565841, 39946745090321 | Requisition and application endpoints; webhooks only via HR event triggers |
| 80 | Campus/bulk hiring drive | Partial | 49701893253137, 39946666849937 | Bulk add joiners ("campus drive" example); "Hiring Drives" source; no drive module |
| 81 | Staffing-agency desk (clients, placements, invoicing) | No | 49970904381713 | A staffing org's client rate/margin needs "cannot be achieved" |
