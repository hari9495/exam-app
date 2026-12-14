# greytHR Recruit: hiring / ATS, deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins or forms were used.

## Method and sources
- **Help centre.** The greytHR admin help centre (`https://www.greythr.com/help-admin/`) is public and server-rendered, so each article was fetched and read in full.
  - `www.greythr.com/sitemap.xml` returns an HTML page, and `help-admin/sitemap.xml` and `help-admin/sitemap_index.xml` return 404. So the list of Recruit articles came from the left-nav links on the Recruit index page (`help-admin/recruit/`) and on the article pages.
  - **All 35 Recruit articles in the nav were read:** add-candidates-to-job, add-external-interviewers, add-job-greythr-recruit, add-manage-agency-greythr, ai-candidate-scoring, automate-job-approvals-greythr, automate-salary-structure-offer-letters, cooling-off-period-candidates, customize-email-templates-greythr-recruit, customize-job-ids-greythr, customize-rejection-reasons-greythr, email-sender-domain-spf, employee-access-control-recruit, employee-categories-job-fields, get-started-greythr-recruit, greythr-recruit-overview-guide, hackerrank-assessment-integration-greythr, integrate-video-conferencing-greythr, linkedin-job-posting-greythr, manage-documents-forms-greythr, manage-hired-employees-recruit, manage-ijp-referrals, manage-user-roles-permissions, managers-raise-job-requests, navos-ai-recruitment, post-jobs-naukri-gulf, post-jobs-naukri-hirist-iim, recruit-custom-fields, recruitment-software-greythr, schedule-interview-google-meet, schedule-interview-microsoft-teams, schedule-interview-zoom-greythr, schedule-manage-interviews, send-offer-letters-digital-signature, setup-auto-reminders-recruit.
  - `email-spoofing-risks-solutions` is in the nav but was **not** read.
  - **Related articles read:** new-releases/manpower-planning, new-releases/connect-greythr-to-claude-chatgpt-mcp-connector (greytHR MCP), greythr-integrations/background-verification-unite-apps, greythr-integrations/streamline-hiring-recruitment-apps, and request-hub-use-cases/employee-referral-workflow-setup.
  - **Not read:** the monthly release digests (`greythr-monthly-update/...`) and the greythr.com Recruit product page. The fetch budget ran out before them. In total there were 44 fetches, 4 over the 40 cap, and 3 of those were failed sitemap probes. So this file has **no [marketing] points**; every point comes from the help centre.
- **Citations.** `Src: <slug>` means `https://www.greythr.com/help-admin/recruit/<slug>/`. Other paths are given in full.
- **Navigation.**
  - Recruit is opened from the Admin portal: **9 dots > Recruitment > Jobs / Candidates / Joining List / Reports / Settings**.
  - Recruit Settings has three groups: **COMPANY** (Custom Fields, Email Templates, Email Notifications, Integrations, Auto Reminders, Currencies, Team Members), **JOB SETUP** (Job Approval, Job ID, Employee Categories, Preferences, Scorecard, External Partners) and **System Values** (Reject Reasons).
  - Roles and permissions live in the main Admin portal under Settings > User Administration.
- "Article date" is the "Updated in" month shown on the article.

## Quick map of greytHR Recruit
- **Overview page:** Approval Requests, Interviewer Availability, Attending This Interview, Submit Interview Scorecard, Recent Feedback, Candidates (In Pipeline / Offers / Hired), Jobs by status, Calendar, Career Page share/view, Recently Viewed Jobs.
- **Jobs:** a 6-step job wizard (Job Info, Approval, Hiring Team, Hiring Stages, Application Form, Sourcing). Jobs can be published to the Career page and to LinkedIn (free Limited Listings), Naukri, Hirist and IIM Jobs (paid Zwayam Amplify), and Naukri Gulf. Sourcing also covers agencies, hiring events, IJP and referrals.
- **Candidates:** the Candidate Pool, with a profile showing Profile Mapping, Prescreening (Lisa AI bot), Interviews, Offer, Forms, Messages, Status, Duplicates, Tags, Comments and Custom Fields. Also bulk actions, AI profile score, cooling-off period, blacklist and delete.
- **Interviews:** Google Meet, Teams or Zoom, with calendar sync and an availability view. Interview stages carry scorecard competencies, and external interviewers get a magic link.
- **Offers:** templates with a `{{salary.table}}` placeholder that pulls the salary structure from greytHR Payroll, an approval chain, expiry, Zoho Sign e-sign, and bulk offer.
- **After the offer:** BGV through Unite apps (SpringVerify, InstaVeritas) > Hired > Joining List > Add Employee > push documents and sync salary to Payroll.
- **Outside Recruit:** Manpower Planning (headcount cycles, Growth and Premium plans), the Request Hub referral workflow, and the ESS "Request New Job" option for managers.

---

## 1. Requisitions and approvals

### Manager raises a job request (from ESS)
- **Who can raise:** the Manager role can by default. The admin can give the right to any role. Path: Settings > User Administration > User > User Roles > Manager card > Edit > Category "Recruitment" > read/write on "Request a new job position" > Save. This adds a "Request New Job" option in that role's ESS.
- **Flow:** ESS > Hiring widget > Request New Job opens Add Job in Recruit. The manager fills in the details, reviews the approval chain and clicks Send for Approval. Once approved, **the manager becomes the Hiring Manager** on the job.
- Src: managers-raise-job-requests (article date Dec 2024)

### Job approval (per job, and automatic by condition)
- **Per job (step 2 of the wizard):** set Request for Approval to Yes, then add one or more Reviewers, Notes and Attachments. The setting Settings > Preferences > "Allow reviewers to see previous reviewer comments" lets later reviewers see earlier comments.
- **Rule-based approval:** Recruit > Settings > JOB SETUP > Job Approval > Add job approval condition. The condition is an Employee Category plus a value (for example a Department), and it maps to reviewers. Only categories enabled on the Employee Categories page can be used. All reviewers and the hiring team are notified by default.
- **Jobs filter:** shows Unapproved and Rejected jobs. The Overview page has an "Approval Requests" card. Auto Reminders has a "Job approval" reminder (see section 11).
- Src: add-job-greythr-recruit (Nov 2025); automate-job-approvals-greythr (May 2026); greythr-recruit-overview-guide (May 2026)

### Job fields linked to the org structure
- **Employee categories:** Recruitment > Settings > JOB SETUP > Employee Categories. Each category can be enabled and marked MANDATORY, PRIVATE or MULTI-SELECT. Department and Location are on by default. Values come from greytHR Employee Categories, so the new hire maps cleanly into HRMS.
- A category that is linked to an active job (for example Job Category, Designation, Job Type) cannot be changed or deleted.
- **Custom Job ID:** Settings > Job Setup > Job ID, with a toggle and Prefix + Starting Number + Suffix (for example FIN-2025-001). The format applies only to new jobs. The starting number must be higher than the last ID used.
- Src: employee-categories-job-fields (May 2026); customize-job-ids-greythr (May 2026)

### Headcount planning (separate module)
- **Manpower Planning** is a separate module on the Growth and Premium plans at no extra cost, enabled through support. The flow:
  1. A planning cycle is set up with a name, preparation window, fiscal year (linked to Payroll) and documents.
  2. Submitters are chosen by Employee Filter, so the list updates itself when people join or leave.
  3. Assessor levels follow the employee master (Manager, then Manager's Manager, then more levels), with a Final Assessor.
  4. Permissions are set per role.
- **Submitters (ESS > Manpower > Plans):** add rows of Department + Designation + Planned Headcount + Hiring Quarter + Per Head Cost + Notes.
- **Assessors:** can edit headcount, add rows, comment and approve. The final assessor has "Approve All". Approved plans export to Excel.
- **No documented link** from an approved plan row to a Recruit job or requisition.
- Src: https://www.greythr.com/help-admin/new-releases/manpower-planning/

### Replacement vs new hire
- The job's "Hiring Type" field has examples Lateral and Campus. **No replacement-hire requisition is documented**, i.e. nothing tied to an exit.
- Src: add-job-greythr-recruit

## 2. Jobs and job boards

### Add a job
- **Path:** 9 dots > Recruitment > Jobs > + Add Job, either manually or "Using a Template". "Copy details from an existing job" fills the Job Info step.
- **Job fields:**
  - Job Title, Category/Function, Job Type (Full-time, Internship), Job Level, Hiring Type (Lateral, Campus), Location(s), Number of Openings (optional), and Mark as Confidential.
  - A rich-text JD.
  - **CTC Details:** currency, a min to max CTC range, and Monthly or Yearly. Currencies are enabled per job location under Settings > COMPANY > Currencies.
  - Experience min/max, Important Skills, and Custom Job Fields.
- **Hiring team:** Recruiter, Hiring Manager, Interviewer, Sourcer, Coordinator and Profile Reviewer. "Multiple roles cannot be assigned to one user."
- **Hiring stages:** the default stages (Application Review, Offer) are fixed. Screening has an Automated Prescreening toggle. Custom stages can be added for tests and interviews.
- **Job actions:**
  - Due date ("Due on"). A warning icon shows 3 days before the due date. Auto-close at the due date is set in Settings > Preferences. A "Job due date reminder" email is set in Settings > COMPANY > Email Notifications.
  - Download JD, Export to CSV, preview, archive, delete (single or bulk). Deleting a job untags its candidates, who stay in the pool.
  - Activity tab (job timeline).
  - Publish Now or Schedule for Later.
- **Job filters:** Active, On Hold, Closed, Unapproved, Rejected, Archived. Also Assigned To, Agencies, Hiring Events, Confidential, Internal, Referral, Job Level, Category, Location, Hiring Type, Recruiter and Hiring Manager.
- Src: add-job-greythr-recruit (Nov 2025)

### LinkedIn (free Limited Listings, not paid slots)
- **Setup:** Recruitment > Settings > Integrations > JOB BOARD > toggle "LinkedIn Limited Listing" > enter the LinkedIn Company ID. An invalid ID means the job is not posted.
- **Per job:** Edit > Sourcing > Job Boards > toggle > Country/State/City > Publish. The job can take **up to 24 h** to appear.
- **Required fields and checks:** Job ID (40 characters max), Company Name, Job Title, JD (**at least 100 characters**) and Company ID.
- **No guarantee of listing:** LinkedIn may de-duplicate, the employer may have opted out, fields may be invalid, the job may be reviewed as spam, or LinkedIn may insist on promotion (for example for "Confidential Company" or staffing firms).
- **Opt-in:** customers may need a LinkedIn ticket using greytHR's XML feed name `greythr`.
- **Applying:** candidates are redirected to the greytHR-hosted Career Portal to apply. There is no in-LinkedIn apply. Filters: Jobs > Job Board = LinkedIn, and Candidates > Sub source = LinkedIn.
- Src: linkedin-job-posting-greythr

### Naukri, Hirist, IIM Jobs (via paid Zwayam Amplify)
- **Requirement:** the customer must buy **Zwayam Amplify** from Naukri and get the key from their Naukri account manager.
- **Setup:** Settings > Company > Integrations > JOB BOARDS > Zwayam Amplify > API key > then enable Naukri, Hirist.com and IIM Jobs.
- **Per job:** Sourcing > Job Boards > Location, Industry, Salary > Publish. It also supports Update and Unpublish. Applications flow back into Recruit.
- **FAQ:** there is **no direct posting to Instagram, Facebook or Google Ads**.
- Src: post-jobs-naukri-hirist-iim

### Naukri Gulf
- Uses a direct API: Integrations > JOB BOARD > Naukri Gulf > Company ID.
- Supports create, update and unpublish, with Gulf location IDs and regional currency.
- A job must be **published on the Career Page first**. Publishing can take up to 1 day.
- Src: post-jobs-naukri-gulf

### Boards not covered
- Indeed, Foundit (Monster), Shine, Instahyre, Apna and Google for Jobs feeds: **not mentioned** anywhere in the help centre.
- Unite Marketplace lists third-party recruitment apps (LueinHire, OfferRight). LueinHire claims multi-platform posting, but it is a separate product.
- Src: https://www.greythr.com/help-admin/greythr-integrations/streamline-hiring-recruitment-apps/

## 3. Careers page
- Publishing a job puts it on the **Career page**, and "the jobs listed on the Career page also appear in Google searches". How this works (Google for Jobs schema or plain indexing) is not stated.
- Each published job gets a **unique URL** to share on Facebook, Twitter, LinkedIn and email. Applicants use Apply Now, which opens the job's application form. An application is complete once the mandatory fields are filled, and it is tagged to the job.
- The Overview page has a Career Page panel with Share and View.
- **Not documented:** a custom domain, branding or theme editor, or careers-page SEO settings. The only branding control documented is the email **sender domain** (section 11).
- Src: add-job-greythr-recruit; greythr-recruit-overview-guide

## 4. Application forms and screening

### Application form
- Wizard step 5. A default form is set at company level, and extra questions can be added per job ("Use another template / View on Career Page").
- **Custom fields:** Settings > Company > Custom Fields, with three tabs (Candidate Fields, Application Fields, Job Fields). Each field has a title, an answer type (text, dropdown, date, number, multi-select, file upload, image upload, paragraph) and "required".
  - **The field type cannot be changed after save.**
  - Application Fields are stored per candidate-job pair.
  - Candidate Fields work as Candidate Pool filters, except file, image and paragraph fields.
- Src: add-job-greythr-recruit; recruit-custom-fields

### Prescreening (Lisa AI bot)
- Jobs > job > **Prescreening tab** holds the questions (answer type and question type). NAVOS AI can draft them (see section 14).
- **Bulk "Initiate prescreening"** sends automated prescreening by **email or SMS**. The candidate's Prescreening tab then shows "Candidate has been notified" and how long ago it was sent. Recruiters can also chat with candidates there.
- Feature list: "Lisa pre-screening AI bot".
- **Not documented:** knockout or auto-reject rules on answers.
- Src: add-candidates-to-job; navos-ai-recruitment; recruitment-software-greythr

### Cooling-off period
- Settings > JOB SETUP > Preferences > Enable Cooling-off Period (number of days). It is **company-wide, not per job**, and is applied automatically on rejection.
- It blocks reapplying through the **Career Page, the Agency/Vendor Portal and Employee Referrals**. Employees see a message, and agencies cannot submit the candidate.
- The candidate shows a "Cooling-off active" tag, and "Remove Cool-Off" overrides it.
- Src: cooling-off-period-candidates

## 5. Candidates (pipeline, stages, resume parsing, duplicates, merge, bulk)

### How candidates enter the system
- Direct application, an agency submission, manual add by the hiring team, the Career page, staffing agencies, and resumes sent to published jobs.
- **Manual add:** Jobs > job card > + Add Candidates > select a resume from your computer > Upload. The article describes one resume at a time. **Bulk resume upload is not documented.**
- Src: add-candidates-to-job

### Duplicates
- Uploading the same **email or phone number** again **updates the existing profile with the latest resume** instead of creating a new record. Adding an existing candidate to another job links them to that job.
- The candidate profile has a **Duplicates** section listing duplicate applications with source, job title and submission time.
- **Not documented:** a manual merge of two different records.
- Src: add-candidates-to-job

### Candidate profile
- Path: Recruitment > Candidates > candidate > Jobs tab > →.
- **Sections:**
  - Profile Mapping (matching skills from the resume vs the JD), Prescreening, Interviews, Offer, Forms, Messages (private), CANDIDATE STATUS dropdown, Duplicates.
  - Profile Details: Application ID, Experience, Profile last updated, Sourced from, Added, Attachments.
  - Tags (private), Comments (public or private, editable), Custom Fields (visible to the hiring team only, or to everyone).
- **Pool search:** by name or email. Filters: Location, Experience, Skills, Tags, Source, Added By, plus CUSTOM FILTERS.
- Src: add-candidates-to-job; recruit-custom-fields

### Pipeline and views
- Stages are set per job (section 2). Example statuses: Prescreened, Interview Scheduled, Telephonic Interview, Face to Face Interview, Offered, Offer Accepted, Hired, Rejected, On Hold.
- The job candidate list has **Card View, Grid View and a Pipeline filter**. A true drag-and-drop kanban is not described.
- **Rules:**
  - A scorecard must be set up before an interview can be scheduled.
  - An interview cannot be cancelled after feedback is submitted.
  - An offer document can only be created after the status is Offered.
  - **No "feedback required before moving stage" rule** is documented.
- Src: schedule-manage-interviews; manage-documents-forms-greythr

### Bulk actions
- **Within a job:** Send Message (template or draft), Initiate prescreening, Offer (Create Offer Document or Send Latest Offer Document), Change Status, Reject (with reason and notify). "More" covers share with external stakeholders, bookmark, blacklist, request feedback and send forms.
- **Candidate Pool:** Add to Job, Message, Delete, Download Resume.
- **Download Center:** prepares resume ZIPs in the background. Files stay in "New" for 24 h, then sit in "Downloaded" for 30 days and are then auto-deleted.
- Src: add-candidates-to-job

### Rejection reasons
- Settings > System Values > Reject Reasons: add, edit, delete. Each reason must be unique.
- On Rejected, the recruiter picks a reason and then chooses **Notify the candidate or reject without notifying**.
- Src: customize-rejection-reasons-greythr

## 6. Sourcing (referrals, agencies/vendors, internal jobs, talent pool)

### Internal job posting (IJP) and referrals
- **Recruiter side:** job card > Edit > Sourcing > enable **Internal Job** and/or **Open for referral**, add a note, and publish now or schedule a date range. Employees get emails if their notifications are on.
- **Employee side:** ESS > Hiring > **IJP & Referral**. Employees browse jobs, apply, refer, and **track the status** of their applications and referrals. The Employee role has IJP & Referral access by default.
- **In Recruit:** tags "Internal" (with employee number verification) and "Referral", plus a Source tab.
- **Reports:** Recruitment Summary (top 5 candidate sources and sources of hire), Job Summary, Pipeline, Candidate, Source and Origin, and **Referrals with Current Pipeline** (hiring team only).
- Src: manage-ijp-referrals; manage-user-roles-permissions

### Referral bonus
- **No referral bonus field, rule or payroll link is documented** in Recruit.
- The separate **Request Hub** "Employee Referral Request" workflow template has a reviewer task called "Verifying Employee Referral Bonus Eligibility". This is a manual checklist task with up to 5 levels, auto-forward and escalation.
- Src: https://www.greythr.com/help-admin/request-hub-use-cases/employee-referral-workflow-setup/

### Agencies (vendor portal)
- **Path:** Settings > JOB SETUP > External Partners > Agencies > Add Agency (Name, SPOC email). Multiple SPOCs can be added.
- **Per job:** when Agency Sourcing is enabled, agencies are assigned with an optional expiry date. The SPOC gets an email link to the **vendor portal**.
- **On the portal:** agencies see their Active jobs, add candidates (full name, email, resume, comments) and track status in real time.
- **Ownership:** "The first vendor to submit a resume receives source credit, with automatic duplication checks."
- **Comments:** vendors cannot see recruiter comments; recruiters see vendor comments.
- Cooling-off candidates are blocked.
- Src: add-manage-agency-greythr; add-job-greythr-recruit; cooling-off-period-candidates

### Hiring events, talent pool, rediscovery
- **Hiring Events:** a toggle at publish time, plus a jobs filter. No further detail. Hiring Type has a "Campus" value.
- **Candidate Pool:** keeps all candidates across jobs, with search, filters, bookmark and blacklist.
- **Rediscovery:** AI "Find Top AI Matches" re-scores the whole pool against a job and shows the top 10 (section 14).
- **No nurture campaigns** are documented. There are "Cold Email templates" under Communications (section 11).
- **No sourcing browser extension** is documented.
- Src: add-job-greythr-recruit; add-candidates-to-job; ai-candidate-scoring; customize-email-templates-greythr-recruit

## 7. Interviews (scheduling, calendar, video, panels, scorecards, feedback)

### Video and calendar integration
- **Admin setup:** Recruitment > Settings > Company > Integrations > VIDEO CONFERENCE > toggle Google Meet, Microsoft Teams or Zoom.
  - Meet turns on Google Calendar. Teams turns on Outlook Calendar. Zoom lets you pick Google or Outlook.
  - **Only one calendar integration at a time.** If several are on, the most recently enabled one wins.
- **Recruiter setup:** Settings > User > My Profile > Connect to Google / Microsoft / Zoom. If the calendar is not synced, the recruiter cannot schedule and sees an on-screen prompt.
- **Microsoft tenants** may need Entra admin consent. The delegated permissions are OnlineMeetings.ReadWrite, Calendars.ReadWrite, offline_access, User.Read, email, profile and openid.
- Src: integrate-video-conferencing-greythr; schedule-interview-microsoft-teams

### Schedule an interview
- **Steps:**
  1. Set the candidate status to an Interview value. The Schedule Interview button appears.
  2. Pick the platform: Meet, Teams, Zoom, "No Video Interview" (still blocks the interviewers' calendars) or "Other" (a manual link).
  3. Set the duration and add interviewer(s).
  4. **Select interview slot** opens the calendar with the interviewers' availability.
  5. Set date, timezone, Location, Notes for interviewers and attachments. The Competencies list comes from the scorecard.
  6. Click Schedule now, or Save and schedule later, then optionally send the candidate an invite.
- **Changes:** reschedule with Edit; cancel with ... > Cancel Interview. **Cannot cancel once feedback is in.**
- **Bulk scheduling:** Jobs > job (Card View + Pipeline) > select candidates > Schedule Interview.
- Interview details export as PDF.
- **Emails:** the candidate and interviewers get the calendar event plus a greytHR email from a template. Send Notification / Send Reminder is available from the Interviews tab.
- **Candidate self-booking is not documented.** The Overview page says interviewees and interviewers "receive notifications to confirm availability or suggest alternative times".
- Src: schedule-manage-interviews; schedule-interview-google-meet; greythr-recruit-overview-guide

### Panels, external interviewers, scorecards
- **Panels:** several interviewers per interview, and interview stages per job.
- **External interviewers:** Settings > JOB SETUP > External Partners > EXTERNAL INTERVIEWERS > Add Interviewer (name, email; bulk with + Add New). Access can be revoked.
  - They are added to the job's hiring team with an "External" tag.
  - They get a **magic link valid for 7 days** to a limited portal: scheduled interviews, job details and resume. They can fill in the scorecard **only after the interview start time**.
- **Scorecard:** competencies are set per job. Global categories are set under Settings > JOB SETUP > Scorecard, and NAVOS AI can generate categories and competencies.
  - Overview cards: "Submit Interview Scorecard" and "Recently Collected Interview Feedback".
  - Interviewers can see the candidate list and submit scorecards but **cannot see compensation, offer letters or onboarding documents**.
- **Blind feedback** (hiding others' feedback until your own is in) is **not documented**.
- Src: add-external-interviewers; add-job-greythr-recruit; get-started-greythr-recruit; navos-ai-recruitment

### Candidate interview feedback
- After an interview, the recruiter can ask the candidate for feedback on their interview experience. "The candidate feedback form is not configurable."
- Src: schedule-manage-interviews

## 8. Assessments
- **HackerRank only**, via Recruitment > Settings > COMPANY > Integrations > ASSESSMENT > HackerRank.
  - Setup: toggle on, accept the terms, Install, Connect, then enter a Connection Name and HackerRank API Token. Several connections are allowed. Invalid credentials block enabling.
  - Enabling adds an **Assessment stage under Screening** by default. Per job: Screening > Assessment > gear > Assessment Vendor = HackerRank. Only one vendor per job.
- **Using it:**
  - Candidate > Prescreening tab > Assessment > Assign Test (name, type, duration) > Due Date > Send Assessment. The candidate gets a unique link, the status becomes Assessment, and the action is logged in the activity log.
  - View Result shows the score, a summary, section data and a report link.
  - **The status does not move on automatically after completion.**
- **Not documented:** built-in tests or proctoring by greytHR itself.
- Src: hackerrank-assessment-integration-greythr

## 9. Offers (approval, letters, salary breakup, e-sign, accept, revoke, hand-off to onboarding)

### Offer document flow
- **Trigger:** status = Offered, then **Create an Offer Document**.
- **Steps:** Choose Template > Fill Details (name, title, joining date) > Preview > Generate > Request for Approval (I need Approval / Skip). Reviewers are added with a priority, plus extra files and recruiter notes.
- **Expiry:** Set Expiry (date) > optional Upload Signed Document.
- **Approval outcome:** approved turns "Send to Candidate" on. Rejected shows the reviewer and their comments. Send Reminder is available.
- **Revisions:** "Change Signed Document" replaces the document, "useful … during compensation negotiations". A candidate can have several offer letters, and payroll sync picks the latest **accepted** one.
- **Bulk:** Create Offer Document or Send Latest Offer Document. Nothing is sent where approval is pending or rejected.
- **Reference numbers:** custom per template (prefix, start, suffix, via `{{offer.ref_id}}`). Duplicate IDs are blocked.
- **Not documented:** revoke or withdraw of a sent offer.
- Src: manage-documents-forms-greythr; add-candidates-to-job; manage-hired-employees-recruit

### Salary breakup from Payroll
- **Template:** Settings > Offer Template > Create a Template, and upload a file that contains **`{{salary.table}}`**. Then Configure:
  - display names per component (payroll names stay unchanged);
  - Monthly or Annual per component;
  - Salary Input Fields (PF eligibility, ESI status);
  - groups (Fixed / Variable);
  - hide components and pick the Total component.
  - Zero-value components are left out.
- **In the offer:** Compensation Details > enter Monthly or Annual CTC > **Calculate** fills the breakup from the payroll salary structure. Without the placeholder, the recruiter types the breakup by hand.
- **Not documented:** a check of the offer against the job's CTC range or a pay band.
- Src: automate-salary-structure-offer-letters

### E-sign and accept
- **Default flow:** the candidate gets a greytHR link to **accept or reject**. Auto Reminders has an "Offer response pending" reminder.
- **Zoho Sign (the only e-sign vendor):**
  - Enabled at Settings > System Settings > Integrations > Connectors > E-signature by a Majordomo or Admin user only.
  - In the offer's "Approvals & Signatories" step: up to **3 internal signatories** (they sign in parallel, and the template needs `{{signature.internal1..3}}`), then the candidate signs last, automatically.
  - After Send Offer only the **expiry date** can be edited.
  - Signing counts as acceptance and **replaces the accept/reject flow**.
  - Status shows per reviewer, signatory and candidate. It refreshes when the Offer tab is opened, not live.
- Src: send-offer-letters-digital-signature; setup-auto-reminders-recruit

### Hand-off to employee
- **Flow:** Offer Accepted > (optional) BGV > status **Hired**. A pop-up offers "keep this job open" or "Close the job" (with a reason), then the **Joining Date** is entered.
- **Joining List** (Recruitment > Joining List, by date range): **Add Employee** form. The extra fields come from active Employee Categories.
  - **Complete Setup** has two independent checklist items:
    1. **Push documents to Employee Documents**: tick documents, map each to a category (mandatory), preview.
    2. **Sync salary details to Payroll**: from the accepted offer, with effective date and payout date (both default to the add date). Mapping uses payroll component IDs.
  - Sync status shows "Added - Setup Pending" or "Setup Done".
- Neither BGV nor payroll sync is required before Hired.
- **Not documented:** joining no-show or offer dropout tracking.
- Src: manage-hired-employees-recruit

### Candidate forms (pre-joining documents)
- **Create:** Settings > Forms > General > +New Form. Approval Actions (Approve/Reject), then sections and questions (for example a File Upload for an experience certificate).
- **Send:** from the candidate's job card > Forms > Share Forms, with a Valid Till date and reviewers. The candidate gets an email link to upload.
- View answers supports HTML, DOC, DOCX, PDF and TXT. Auto Reminder: "Form submission".
- Src: manage-documents-forms-greythr

## 10. Background checks
- **Trigger:** a **Background Verification** button appears once the status is Offer Accepted.
- **Vendors (Unite Marketplace):** SpringVerify and InstaVeritas.
  - If one is enabled: a pre-filled form opens (name, email, phone, package). "Send candidate documents to vendor" passes the Recruit documents across.
  - If several are enabled: a vendor picker appears.
  - If none: the user is sent to the Unite BGV category. First-time Unite users verify by email OTP.
- **Status:** BGV Success / Failed / In Progress / Paused, updated in real time from the vendor through the Unite API.
- **Consent** sits in the vendor tool, not in Recruit. In SpringVerify: "Consent Undertaking Letter", or "Ignore" plus a mandatory manual consent upload. Also "Ask Candidate" or "I'll fill it".
- Vendor accounts take 24–48 h for approval, and packages need a prepaid balance.
- Src: manage-hired-employees-recruit; https://www.greythr.com/help-admin/greythr-integrations/background-verification-unite-apps/

## 11. Candidate communication (email, SMS, WhatsApp, automation)

### Email templates
- **Path:** Recruitment > Settings > COMPANY > Email Templates.
  - **RECRUIT TEMPLATES** are system emails: Communications (Cold Email, Interviews Phone/Inhouse), SCHEDULING (Interview Invitation to Candidate), Status Changes (Hired), OFFER, OTHERS. Only the subject and body can be edited, not the name, and they cannot be deleted.
  - **MY TEMPLATES** are user-made.
- **Placeholders:** `{{candidate.name}}`, `{{company.name}}`, `{{job.title}}`, `{{interview.date}}`, `{{interview.start_time}}`, `{{interview.end_time}}`, `{{interview.timezone}}`, `{{interview.location}}`, `{{interview.video_link}}`, `{{job.description_link}}`.
- **Edit before sending:** the interview invite and the Hired email can be edited for one send without changing the template. The interviewer email cannot be edited.
- The candidate Messages tab holds all messages. Messages can carry attachments or forms.
- **Inbox:** the features list includes a "Centralized inbox". **Two-way sync** with Gmail or Outlook mailboxes is not described.
- Src: customize-email-templates-greythr-recruit; add-candidates-to-job; recruitment-software-greythr

### Sender domain
- Settings > Company > Email Notifications > Sender Domain:
  - greytHR domain, e.g. `recruit@notification.greythrmail.com`; or
  - **custom domain**: add the SPF record `v=spf1 include:notifications.greythrmail.com ~all`, then Verify SPF. Until it is verified, mail goes out from the greytHR domain.
- DKIM and DMARC are not mentioned.
- Src: email-sender-domain-spf

### SMS, WhatsApp, automation
- **SMS:** used only for "automated prescreening through email/SMS". **WhatsApp is not mentioned** anywhere in Recruit.
- **Auto Reminders** (Settings > COMPANY > Auto Reminders), each with frequency, recipients and an automatic stop:
  - Jobs: Job approval, Job due date approaching.
  - Forms: Form submission.
  - Interviews: Upcoming interview, Scorecard submission, Interviewer availability check.
  - Offers: Offer approval review, Offer response pending.
- **Status emails:** system emails fire on interview scheduling and Hired. Rejection notification is optional. **Configurable emails per stage** (beyond these) are not documented.
- Src: add-candidates-to-job; setup-auto-reminders-recruit; customize-rejection-reasons-greythr

## 12. Candidate data privacy (consent, DPDP, retention, deletion)
- **Delete:**
  - Candidate Pool > select > Delete, or kebab > Delete Candidate.
  - "Deleting a candidate will **permanently remove** all associated information, including profile details, resume, interview records, and offer details."
  - This is a manual recruiter action. **No candidate request flow** is described.
- **Blacklist:** a bulk or profile action.
- **Access control:**
  - Employee filters per Recruit user limit which **employees** they can see.
  - Hiring managers can be restricted to their own company ("Restrict Employee Visibility").
  - Job visibility can be limited by employee category through Team Members > Manage Access.
  - **The Candidate Pool is not restricted by entity.** "Candidates exist as a master record across the system." A recruiter sees only the job-specific details for their own entity's jobs.
  - Several of these settings need a greytHR support ticket to change.
- **Role limits:** Interviewers cannot see compensation, offers or onboarding documents (see the permission matrix in section 16).
- **Zoom disconnect:** OAuth tokens are revoked. The article text says data is "Deleted within [X days]". The **placeholder was left in the published article**.
- **Not documented in Recruit:** candidate consent capture, a DPDP notice, retention periods, auto-delete or anonymisation of old candidates, or handling of minors.
- The DPDP masking described in the Core HR notes applies to **employee** profiles. No Recruit equivalent is documented.
- Src: add-candidates-to-job; employee-access-control-recruit; schedule-interview-zoom-greythr; get-started-greythr-recruit

## 13. Reports
- **Path:** Recruitment > Reports. Named reports:
  - **Recruitment Summary** (top 5 Candidate Sources and Sources of Hire)
  - **Job Summary** (has a filter by job board)
  - **Pipeline**
  - **Candidate**
  - **Source and Origin**
  - **Referrals with Current Pipeline** (hiring team only)
- **Custom fields** can be added as columns and filters in the Jobs, Pipeline and Candidates reports. CSV export includes all visible columns.
- **Access:** only Recruit-Admin and Recruit-Recruiter can view and download reports by default. The Hiring Manager role description mentions "reports related to their hiring team".
- The Overview page shows candidate counts (In Pipeline / Offers / Hired) and job counts by status.
- **Not documented:** time-to-hire, time-to-fill, cost-per-hire and interviewer-activity reports. The feature list says "Use analytics and reporting" without detail.
- Src: manage-ijp-referrals; linkedin-job-posting-greythr; recruit-custom-fields; manage-user-roles-permissions; greythr-recruit-overview-guide

## 14. AI

### AI candidate scoring
- **Enable:** Settings > JOB SETUP > Preferences > **AI Candidate Scoring**. Weights for Skills, Experience, Qualifications and Location must add up to exactly 100%. Weights can be overridden per job in the "AI scoring card" on Add Job.
- **Output:** a percentage score replaces the old High/Medium/Low labels, with a transparent breakdown on hover and an AI summary. It is designed to score fairly even when resume data is incomplete.
- **Profile Score column:** filter by <35, 35–70 or >70, and sort.
- **Find Top AI Matches:** the top 10 from the whole pool, with Refresh to re-score and Add to job.
- Src: ai-candidate-scoring

### greytHR NAVOS content generation
- The ✨ icon can:
  - fill job details from a short prompt (title, department, location, CTC);
  - **write and regenerate the JD**;
  - create scorecard categories and competencies;
  - draft prescreening questions;
  - write candidate emails and new email templates.
- For several of these the user **copies and pastes** the output from the chat panel into the field.
- The article says this keeps Recruit "on par with other leading ATS platforms".
- **No bias-free or inclusive-language check** is mentioned.
- Src: navos-ai-recruitment

### Other AI
- The "Lisa pre-screening AI bot" chats with candidates (section 4).
- **Not documented:** AI video interviews, AI interview notes, transcripts or summaries.
- **greytHR MCP** (connects Claude, ChatGPT or Gemini to greytHR) lists Core HR, Leave, Attendance, Payroll and Exit. **Recruit is not listed.**
- Src: recruitment-software-greythr; https://www.greythr.com/help-admin/new-releases/connect-greythr-to-claude-chatgpt-mcp-connector/

## 15. Mobile
- No Recruit mobile app or mobile hiring-manager flow is described in the articles read.
- Managers raise job requests from the ESS portal (web ESS described).
- Src: managers-raise-job-requests

## 16. Roles / integrations / API

### Roles
- **Admin-portal roles** (Settings > User Administration > User > Users > tick): **Recruit-Admin** and **Recruit-Recruiter**.
- **Per-job hiring team roles:** Hiring Manager, Interviewer, Sourcer, Coordinator, Profile Reviewer, and Job/Form/Offer Letter Approver.
- **Permission categories** (User Roles > Category): Recruit - General / Job / Candidate / Onboarding / Reports / Settings, each with read and write ticks.
- **Matrix highlights:**
  - Only Admin and Recruiter can see **offers**, **prescreening** and **job activity logs**, and use the download centre.
  - Hiring Manager can add notes, bookmark, export candidate data and download resumes, but cannot see offers.
  - Interviewer can see resumes and submit feedback.
  - Coordinator can email candidates.
  - Only Admin and Recruiter can **blacklist** or **share candidate info**.
- Permissions must be set before users are mapped to a hiring team. Only users with the main Admin role can edit Recruit permissions.
- Src: manage-user-roles-permissions; get-started-greythr-recruit

### Integrations
- **Job boards:** LinkedIn Limited Listings, Zwayam Amplify (Naukri, Hirist, IIM Jobs), Naukri Gulf.
- **Video and calendar:** Google Meet, MS Teams, Zoom; Google or Outlook calendars.
- **Assessment:** HackerRank. **E-sign:** Zoho Sign. **BGV:** SpringVerify, InstaVeritas.
- **Payroll:** native salary structure and sync.
- **Marketplace:** Unite recruitment apps (LueinHire, OfferRight).
- **API:** no public Recruit API or webhook is documented. The greytHR API users and MCP article does not list Recruit data.
- Src: articles above; https://www.greythr.com/help-admin/new-releases/connect-greythr-to-claude-chatgpt-mcp-connector/

## 17. Known limits
- **Naukri needs a separate paid Zwayam Amplify contract.** Indeed, Foundit, Shine, Apna and Instahyre are not covered. LinkedIn means free Limited Listings only: no guarantee, up to 24 h delay, and apply happens on the greytHR career page.
- **No posting to social ads** (Instagram, Facebook, Google Ads), as the FAQ says.
- **Only one calendar** integration at a time. Recruiters must connect their own calendar or they cannot schedule.
- **Only one e-sign vendor** (Zoho Sign), and only one assessment vendor (HackerRank), with one vendor per job.
- **The candidate feedback form is not configurable.**
- **A custom field's type cannot be changed** after it is saved.
- **Cooling-off is company-wide only**, not per job.
- **The Candidate Pool cannot be restricted by entity** in multi-company setups. Several access settings need a support ticket.
- **Signing status is not pushed live.** It refreshes when the Offer tab is opened.
- **"Multiple roles cannot be assigned to one user"** in a hiring team.
- **The assessment result does not move the candidate on.** A recruiter moves them by hand.
- **Not documented:** bulk resume import, manual merge, a candidate self-service portal, offer revoke, no-show tracking, or time-to-hire and cost reports.
- **Not documented on privacy:** candidate consent, retention or auto-delete. Deletion is manual and permanent.
- **Doc quality:** some articles have rough edges, for example "[X days]" in the Zoom article, "[VERIFY]" in the HackerRank article, and the Google Meet article telling users to sign in with "Microsoft credentials".
- Src: as cited in each section

## 18. Matrix inputs

| # | Feature | value | source tag/URL | one-line note |
|---|---|---|---|---|
| 1 | headcount plan linked to requisitions | Partial | new-releases/manpower-planning | Manpower Planning approves headcount by dept/designation/quarter; no link to Recruit jobs documented |
| 2 | requisition approval workflow (configurable) | Yes | automate-job-approvals-greythr | per-job reviewer chain + rule-based approvers by employee category |
| 3 | replacement vs new-hire requisition | ? | add-job-greythr-recruit | only Hiring Type (Lateral/Campus); no replacement flag |
| 4 | job templates/JD library | Yes | add-job-greythr-recruit | add job "Using a Template" or copy from an existing job |
| 5 | AI job description writer | Yes | navos-ai-recruitment | NAVOS writes/regenerates the JD and fills job details |
| 6 | salary range shown on job post | Partial | add-job-greythr-recruit | CTC min–max kept on the job and sent to Naukri; display on the career page not stated |
| 7 | branded careers page (custom domain) | Partial | add-job-greythr-recruit | hosted Career page exists; custom domain/branding not documented |
| 8 | Google for Jobs / SEO on careers | Partial | add-job-greythr-recruit | "jobs on the Career page also appear in Google searches"; schema not stated |
| 9 | LinkedIn posting | Yes | linkedin-job-posting-greythr | free Limited Listings only; no guarantee; up to 24 h |
| 10 | Indeed posting | ? | — | not mentioned |
| 11 | Naukri integration | Yes | post-jobs-naukri-hirist-iim | needs the paid Zwayam Amplify key from Naukri |
| 12 | other Indian boards | Partial | post-jobs-naukri-hirist-iim; post-jobs-naukri-gulf | Hirist, IIM Jobs, Naukri Gulf; Foundit/Shine/Instahyre/Apna not mentioned |
| 13 | one-click multi-board / free boards + social share | Partial | add-job-greythr-recruit | unique job URL to share on FB/Twitter/LinkedIn/email; Naukri+Hirist+IIM in one Publish; no social ads |
| 14 | application form builder with screening/knockout | Partial | add-job-greythr-recruit; recruit-custom-fields | form + custom fields + prescreening questions; knockout rules not documented |
| 15 | apply with LinkedIn / easy apply | ? | linkedin-job-posting-greythr | LinkedIn sends candidates to the greytHR career page form |
| 16 | WhatsApp or chatbot apply | Partial | add-candidates-to-job | Lisa AI prescreening chat by email/SMS after applying; no WhatsApp |
| 17 | internal job posting for employees | Yes | manage-ijp-referrals | ESS > Hiring > IJP & Referral |
| 18 | employee referral portal | Yes | manage-ijp-referrals | refer + track status in ESS; Referral tag and report |
| 19 | referral bonus tracked and paid via payroll | ? | request-hub-use-cases/employee-referral-workflow-setup | only a manual "verify bonus eligibility" task in Request Hub |
| 20 | agency/vendor portal with login | Yes | add-manage-agency-greythr | SPOC email link to the vendor portal; submit and track |
| 21 | agency candidate ownership/duplicate protection | Yes | add-manage-agency-greythr | first submitter gets source credit; automatic duplicate check |
| 22 | sourcing browser extension | ? | — | not mentioned |
| 23 | talent pool/CRM | Partial | add-candidates-to-job | Candidate Pool with tags/bookmarks/filters; no CRM features |
| 24 | nurture email campaigns | ? | customize-email-templates-greythr-recruit | only a "Cold Email" template and bulk message |
| 25 | search/rediscover old candidates | Yes | ai-candidate-scoring; add-candidates-to-job | pool filters + "Find Top AI Matches" across the pool |
| 26 | resume parsing | Partial | add-candidates-to-job | profile is built from the uploaded resume, Profile Mapping of skills; parser not named |
| 27 | bulk resume upload | ? | add-candidates-to-job | only a single upload is described |
| 28 | duplicate candidate detection | Yes | add-candidates-to-job | same email/phone updates the existing profile; Duplicates section |
| 29 | candidate merge | Partial | add-candidates-to-job | auto-merge by email/phone only; no manual merge |
| 30 | custom pipeline stages per job | Yes | add-job-greythr-recruit | custom stages; Application Review and Offer fixed |
| 31 | kanban board | Partial | schedule-manage-interviews | Card/Grid view with a Pipeline filter; drag-drop not described |
| 32 | stage rules (e.g. feedback before moving) | ? | schedule-manage-interviews | only "scorecard before scheduling", "no cancel after feedback" |
| 33 | bulk actions | Yes | add-candidates-to-job | message, prescreen, offer, status, reject, forms, delete, resume ZIP |
| 34 | candidate tags/custom fields | Yes | recruit-custom-fields | private tags; Candidate/Application/Job custom fields |
| 35 | rejection reasons + regret email | Yes | customize-rejection-reasons-greythr | custom reasons; notify or reject silently |
| 36 | AI fit score/matching | Yes | ai-candidate-scoring | % score with configurable weights and breakdown |
| 37 | candidate portal for status | ? | — | candidate gets email links only (forms, offer); no portal documented |
| 38 | calendar integration (Google/Outlook) | Yes | integrate-video-conferencing-greythr | one calendar at a time; availability view |
| 39 | candidate self-booking slots | ? | greythr-recruit-overview-guide | recruiter picks the slot; invitees can "suggest alternative times" |
| 40 | video links (Zoom/Teams/Meet) | Yes | integrate-video-conferencing-greythr | all three, auto links |
| 41 | interview rounds/panels | Yes | schedule-manage-interviews | several interviewers; interview stages; external interviewers |
| 42 | scorecard templates | Yes | add-job-greythr-recruit; navos-ai-recruitment | global scorecard categories/competencies, set per job |
| 43 | blind feedback | ? | — | not documented |
| 44 | interview and feedback reminders | Yes | setup-auto-reminders-recruit | upcoming-interview and scorecard-submission auto reminders |
| 45 | AI/async video interview | ? | — | not documented |
| 46 | AI interview notes/transcript/summary | ? | — | not documented |
| 47 | built-in assessments | ? | hackerrank-assessment-integration-greythr | only the HackerRank integration is documented |
| 48 | proctored assessments | ? | — | not documented |
| 49 | third-party assessment integrations | Yes | hackerrank-assessment-integration-greythr | HackerRank only; one vendor per job |
| 50 | offer approval workflow | Yes | manage-documents-forms-greythr | reviewers with priority; approve/reject with comments |
| 51 | offer letter templates with CTC breakup | Yes | automate-salary-structure-offer-letters | `{{salary.table}}` calculated from the Payroll salary structure |
| 52 | pay-range check on offer | ? | — | not documented |
| 53 | e-sign provider for offers | Yes | send-offer-letters-digital-signature | Zoho Sign only; up to 3 internal signers |
| 54 | candidate accepts/declines online | Yes | send-offer-letters-digital-signature | greytHR accept/reject link, or Zoho signing = accept |
| 55 | offer revisions/versions | Partial | manage-documents-forms-greythr | replace the signed document; several offers, latest accepted used |
| 56 | offer expiry/revoke/withdraw | Partial | manage-documents-forms-greythr | expiry date yes; revoke/withdraw not documented |
| 57 | offer to pre-boarding/employee hand-off | Yes | manage-hired-employees-recruit | Joining List > Add Employee > push docs + sync salary to Payroll |
| 58 | joining no-show/offer dropout tracking | ? | manage-hired-employees-recruit | Joining List by date; no dropout status |
| 59 | BGV vendor integration | Yes | manage-hired-employees-recruit | SpringVerify, InstaVeritas via Unite; live status |
| 60 | BGV consent | Partial | greythr-integrations/background-verification-unite-apps | consent handled inside the SpringVerify flow, not Recruit |
| 61 | email templates with placeholders | Yes | customize-email-templates-greythr-recruit | system + own templates; placeholder list |
| 62 | two-way email sync | ? | recruitment-software-greythr | "Centralized inbox" listed; mailbox sync not described |
| 63 | SMS/WhatsApp messages | Partial | add-candidates-to-job | SMS for prescreening only; no WhatsApp |
| 64 | automated stage-based emails | Partial | customize-email-templates-greythr-recruit; setup-auto-reminders-recruit | interview/Hired emails + auto reminders; no per-stage rules |
| 65 | candidate experience survey | Partial | schedule-manage-interviews | interview-experience feedback form, not configurable |
| 66 | candidate consent capture | ? | — | not documented |
| 67 | retention period and auto-delete/anonymise | ? | — | not documented (only Download Center files auto-delete after 30 days) |
| 68 | candidate deletion on request | Partial | add-candidates-to-job | manual permanent delete; no request flow |
| 69 | minors handling | ? | — | not documented |
| 70 | inclusive/bias-free job-ad check | ? | — | not documented |
| 71 | audit log of candidate actions | Partial | manage-user-roles-permissions; hackerrank-assessment-integration-greythr | job activity logs; assessment assignment logged |
| 72 | time-to-hire/time-to-fill report | ? | — | not named among reports |
| 73 | source effectiveness report | Yes | manage-ijp-referrals | Recruitment Summary (top sources of hire), Source and Origin |
| 74 | funnel/conversion report | Partial | recruit-custom-fields | Pipeline report; conversion metrics not described |
| 75 | cost per hire | ? | — | not documented |
| 76 | recruiter/interviewer activity report | ? | — | not documented |
| 77 | AI assistant/copilot for recruiters | Partial | navos-ai-recruitment | NAVOS generates content; no agent; MCP excludes Recruit |
| 78 | mobile app for hiring managers/interviewers | ? | — | not documented in Recruit articles |
| 79 | public API/webhooks for hiring | ? | new-releases/connect-greythr-to-claude-chatgpt-mcp-connector | API/MCP scope lists no Recruit data |
| 80 | campus/bulk hiring drive | Partial | add-job-greythr-recruit | Hiring Type "Campus", Hiring Events toggle, bulk schedule/offer |
| 81 | staffing-agency desk (clients, placements, invoicing) | ? | — | not documented |
