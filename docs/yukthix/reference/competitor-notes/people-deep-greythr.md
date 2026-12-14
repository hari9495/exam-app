# greytHR: Core HR / employee management, a deep dive

Researched 14 Dec 2026 from public sources only: greytHR admin help (www.greythr.com/help-admin, which admin-help.greythr.com now redirects to), ESS web and mobile help, the monthly release digests (Jun 2025 to Oct 2026; no Nov or Dec 2026 digest was published yet), the greytHR Freshdesk KB, the blog, the pricing page, and G2/Capterra/Trustpilot/Techjockey review snippets. I made no sign-ups or logins and filled in no forms. G2, Capterra and Software Advice blocked fetching (HTTP 403), so their review points come from search snippets.

Base URL for help-admin paths: `https://www.greythr.com/help-admin/`. Almost every settings article carries the warning "contact greytHR support before changing settings". That warning is a theme in its own right (see Weaknesses).

Navigation model: the Admin portal uses a **9-dots app launcher**, then Module > Main/Information/Admin/Setup > page. Settings live under **Settings icon > System Settings / User Administration / Account Settings > New Features**. Many pages can now also be reached through **NAVOS search**, which has a natural-language box.

---

## 1. Employee records (Employee Profile)

- **Path:** 9 dots > Employee > Information > Employee Profile. Pick an Employee Type (Current/Resigned/All), then use Search Employee. (Updated Oct 2026)
- **Redesigned profile (EIM v1.0, Dec 2025, rolled out per account in May 2026).** Card layout, inline edit per card, tab segmentation. Tabs:
  - **Personal:** Basic Info, Personal Info, Biometric Details, Marital Info, Address (Present/Permanent/Contact), Education, Course Details, Emergency Contact, Family Details
  - **Job:** Employment Details, Contract Details, Previous Employment, Background Check (Verification Status, Completed on, Agency Name), Access Card Details
  - **Pay and Benefits:** Bank Details, Insurance, Nomination, Bonus Register, Employee Benefits
  - **Statutory:** ESI Account, PF Account, LWF, Bank Details, Visa Details
  - **Identities:** Passport, Employee Identity (Aadhaar, PAN, PRAN, bank account, election card; add/edit/delete per document type)
  - The old separate pages (Bank/PF/ESI, Family, Passport & Visa, Previous Employment, Nomination, Registration, Insurance, Benefits) were folded into the profile.
- **Older card set:** Employee Information (name, gender, mobile, email), Personal (DOB, blood group, father's name, marital status, nationality), Joining Details (First Hired Date, Joined on, Confirmation Date, Status, Probation Period, Referred by, Notice Period), Current Position (read-only, fed from Position History), Remarks (free text).
- **DPDP masking (default on):** Government IDs, bank account/IFSC, personal email/phone/address, DOB, blood group, height, weight, marital status and emergency contact are masked. The eye icon reveals a field, and it **auto re-masks after 15 s**. The directory also masks contact numbers.
- **Hide Current Position from ESS by role (Aug 2025):** Settings > User Administration > User > User Roles > Employee card > Edit > Category "EmpInfo Items" > clear Read/Write. The data stays in audit logs and reports.
- **Validations added in 2025-26:**
  - Duplicate email/mobile **warning** in Add Employee, Profile and Importer. The admin can still save. (Aug 2025)
  - Marriage date must be after DOB, and To Date must be on or after From Date for education/course/employment. These apply in onboarding, admin, ESS and bulk upload. (Jun-Jul 2026)
  - Bank account numbers up to 34 alphanumeric characters (Mar-Sep 2026). Insurance policy numbers up to 50 characters (Jan 2026).
  - Previous employment and family entries capped at **20 each**, up from 5. (Feb 2026)
  - "Highest Qualification" flag: exactly one per employee. (Jul 2026)
- **Multi-language and RTL profile (Jul 2026):** Arabic RTL profile, multi-language field editing with transliteration and virtual keyboards, translated system labels and LOVs that fall back to English.
- **Family details page:** Name, Relation, DOB, Age, Blood Group, Gender, Nationality, Profession, Remarks, "Copy address from" (Present/Permanent/Contact) and an "Address same as employee" checkbox.
- **Passport & Visa:** Full passport fields (type, issue place and city, issue date, valid till, currently with) and visa fields (type, no., country, dates). These are also tracked for family members. The article describes **no expiry alerts**; expiry is handled through event workflows instead (see section 13). Since Feb 2026 an API supports create, update and delete of immigration records.
- **Asset Tracker:** Asset Type (editable LOV), Details, ID, Value, Status, Issued/Valid/Returned dates. Asset deletion was added in Oct 2026, and allocated assets are blocked from deletion. ESS shows assets read-only.
- Other per-employee pages: Access Cards, Fines & Damages, Insurance, Nominations (bulk EPF/EPS/Gratuity/ESI nomination import since May 2026), and Bank/PF/ESI. **Penny-drop bank verification** arrived in Aug-Sep 2026 (Payroll > Admin > Bank Verification Status).
- URLs: core-hr/manage-employee-profiles-greythr/, new-releases/manage-employee-info-greythr/, core-hr/manage-employee-family-details/, core-hr/passport-visa-details-management, core-hr/manage-employee-assets

## 2. Custom fields

- **No documented custom fields on the employee profile.** The "Field Library" (Settings > System Settings > Miscellaneous > Field Library) is called a "platform-level feature … across modules", but it is documented only for Expense. Recruit has its own custom fields (Candidate/Application/Job).
- What admins can configure:
  - **Mandatory fields for Add Employee:** a dual-list picker under Settings > System Settings > Employee > Employee Options. Since Feb 2026 PF/ESI/LWF can be made mandatory.
  - **Onboarding form fields:** each field set to Display or Mandatory.
  - **Employee categories:** unlimited custom category dimensions (next section).
  - **Letter templates:** template-level custom fields with Required and Allow Employee Edit flags.
  - **Workflow task forms:** a Form Builder that is drag-and-drop from a field list.
- URLs: employee-settings/employee-info-setup-guide/, new-expense-management/create-custom-fields/, recruit/recruit-custom-fields/

## 3. Org structure (categories, positions, segments, filters)

- **Employee categories = org dimensions.** Settings > System Settings > Employee > Employee Position > +Add New Category. Each category has Name, Sort Order, Enabled, and Mandatory (required on Add Employee). Each value has Name, Code and Active. Export to Excel is available. Typical categories are Department, Designation, Grade, Location, Attendance Scheme, Business Unit and Company. There is no tree or parent hierarchy: each category is a flat list.
- **Category Group (Screen):** chooses which categories appear on which screen. For example, "ESS Filter Category" adds a manager filter on Leave Calendar, Who Is In, Swipes, Muster, Shift Roster and People. Each category has a per-screen cap on options (number not stated).
- **Position History** (9 dots > Employee > Information > Position History) is the effective-dated record of transfers and promotions. See section 10.
- **Employee Filters** (Employee > Setup > Employee Filter):
  - Quick tab: category type, Employee Type (All/Current/Resigned), Status.
  - Custom tab: criteria and groups with AND/OR logic.
  - "Shared Filter" makes the filter visible to other admins.
  - **Relative dates (Aug 2026):** Payroll Month, FY, Calendar, presets (New Joiners This Month, Birthdays This Month, Last/Next N days) and **offset of ±99 days**. Saved filters resolve at runtime.
  - Filters drive workflows, policies, letters, mail events, manpower plans and reports.
  - The Employee Filters MIS export arrived in Oct 2026.
- **Employee Segments** (Employee > Setup > Employee Segments) are a global "Select" dropdown at the top right of every page. A segment is built from a filter or from a manual list of employees.
- **Lookup Tables** (Settings > System Settings > Payroll > Lookup Tables, "Employee Category Lookup" with row/column/page categories) drive the **probation and notice period defaults by category**.
- **Multi-company:** employee emails carry the assigned company's branding (Jun 2026).
- URLs: employee-settings/add-edit-employee-categories/, setup-employee-categories-guide/, create-employee-filter-guide/, create-employee-segments-guide/

## 4. Org chart

- **Admin:** 9 dots > Employee > Main > Organization Chart (updated Apr 2026).
  - Search shows the employee's card. Clicking a card opens a pop-up with details and a **Changelog** tab (reporting-line history).
  - Kebab menu > Add Reportee(s).
  - **Assign Manager** opens a dialog, or you can **drag a card under another card**.
  - **Assign Top Level Manager:** more than one is allowed.
  - **Mass Transfer:** from manager A, tick reportees, to manager B.
  - **Export as PDF/PNG.**
  - Resigned employees show only if they still have reportees.
- **ESS org chart** must be enabled (Settings > Account Settings > New Features > "Org Chart ESS").
  - ESS > People > Org Chart has an Everyone tab (expand a manager by clicking the reportee count) and a My Team tab. Cards show name, emp no and designation.
- Only one line manager per employee. No dotted lines, matrix or position-based chart is documented. The chart is reporting-line only, not department or position.
- **Since Apr 2026, pending approvals auto-transfer** to the skip-level or an alternate approver once a manager's LWD is completed.
- URLs: core-hr/organization-chart-manager-assignment/, help-ess-web/employee-activities/view-employee-details-structure

## 5. Employee directory

- **Admin (new page, May 2026, per-account rollout):** 9 dots > Employee > Main > Employee Directory.
  - Total count, Add Employee, and a card side-panel (quick view). View Details opens the profile.
  - Search by name, emp no or email; pasting a phone number or email also works.
  - Filters with an active-count badge.
  - Columns from a predefined list, drag to reorder, resize, sort.
  - **Export .xlsx.**
- **ESS directory config:** Settings > System Settings > Employee > Employee Directory Config, with **two tabs: Employee Directory (everyone) and Team Directory (managers only)**.
  - Selectable fields: Extension, Mobile, Emergency Contact, Email, Designation, Department, Grade, Location, Multimedia, Joining Date, DOB, Status, Reporting To, Blood Group, Nationality, Marital Status, **Annual CTC**.
  - Sections can be reordered by drag-drop, with a sample preview.
- ESS: People > Directory has Starred (favourites), Everyone and My Team tabs, plus search by name or ID.
- URLs: new-releases/manage-employee-directory-info/, employee-settings/configure-employee-details-directory/

## 6. Adding employees, number series, rehire

- **Add Employee wizard** (NAVOS search "Add Employee" or the Analytics Hub button) has 4 steps:
  1. Basic Information, with "Allow the employee to fill in their information", which turns on self-onboarding and picks an Onboarding Policy.
  2. Position: designation, department, grade, location, attendance scheme.
  3. Statutory: PAN, PF/UAN, PF excess contribution.
  4. Payment Mode.
  - Then Finish, or "Add another".
- **Quick add** from the Overview card "New Joiners last 1 month": name, emp no, DOJ, location, email. This sends a welcome email with a set-password link.
- **Setting:** "Cannot add employees joining in future dates" checkbox. Probation days, confirmed status value and retirement age also sit on Employee Options.
- **Employee number series** (Settings > System Settings > Employee > Employee No Series):
  - Description, Serial No, Active, Linked Employee (category), and a Prefix/Format/Suffix pattern with a live preview.
  - Several series are allowed (permanent, trainee, contract).
  - A Manual Entry option exists, and since Oct 2025 manual IDs can be disabled.
  - The API picks a series automatically (Apr 2026).
  - Needs the "Employee Number Series" role permission.
- **Employee Creation approval workflow (Aug 2025):**
  - Workflow type "Employee Creation", with an employee filter.
  - **Up to 3 levels; reviewers must be admin personas (by job role).**
  - Actions: Approve, Approve & Forward, Reject. Optional "Allow initiator to withdraw".
  - Reviewers see the record read-only.
  - Paths: Workflow > Review / Track / Monitor > Employee Creation.
  - With no active policy, the employee is created directly.
- **Rehire Check** (on by default; Employee Options):
  - Criteria fields (Aadhaar is mandatory by default; name, DOB and PAN are optional).
  - "Fields to copy" into Basic Info.
  - Step 1 of Add Employee runs the check and shows **matching exited AND active records**. Clicking a card shows joining and exit details. You pick the exited card to continue.
  - Alternative flow: clear the separation details on the Separation page to reactivate the old profile.
- **"Fit to be rehired"** on exit details can be made mandatory as a Yes/No (Aug-Sep 2026).
- URLs: core-hr/onboarding-new-employees-guide/, workflows/employee-creation-workflow-guide/, employee-settings/employee-number-series-setup/

## 7. Onboarding (self-onboarding, pre-boarding, documents)

- **Onboarding form config:** Settings > System Settings > Employee > Employee onboarding. Three tabs:
  - **Employee Information Settings:** sections Personal, Previous Employment, Accounts & Statutory, Family, Nomination. Each field is Display or Mandatory.
  - **Employee Document Settings:** Create Document Type with Title, Category (LOV "Emp Doc Category"), Instructions and Mandatory. Edit or delete via the kebab menu.
  - **Company Policies & Forms:** forms and policies to release with onboarding, each with an employee filter and instructions.
- **Onboarding Policy:** several configurations, picked per employee at Add Employee.
- **Initiate:** NAVOS "Employee Onboarding" > status Not Initiated > tick employees > Initiate Onboarding.
  - Re-initiate from Closed.
  - Statuses: **Not Initiated / Active / Closed**.
  - **A red row means the email is missing**, so the employee cannot be invited.
- **Review:** 9 dots > Workflow > Modules > Employee Onboarding. Active and Closed tabs.
  - Verify opens a view where you **Accept/Reject each section** with remarks. The Company Policies & Forms tab shows acknowledgements.
  - Resend re-opens only the rejected sections, with an optional "Notify employee". Every section must be decided before submitting.
  - Approved data writes to Employee Information. Verified documents go to Employee Documents and ESS Documents. The employee gets an email listing rejected items and remarks.
  - Remind and Withdraw (optional notify) are available.
  - Since Dec 2025 a status pill shows whether policy acknowledgement is done. Since Oct 2026 a Submitted/Pending/All filter persists across pages.
- **Pre-boarding:** the employee must already exist (be created) before onboarding. There is no candidate-portal stage before the employee record. A Recruit offer-letter salary syncs into payroll setup on joining (Jul 2026).
- **Onboarding checklist (Tasks & Checklists):**
  - Settings > System Settings > Checklist > Checklist Dashboard, plus a Template Gallery.
  - A checklist is mapped to an **event**. Core HR events: add employee, joining anniversary, birthday, last working day. Payroll events also exist.
  - Each task template has name, priority, description, "Complete by" N days, a mandatory owner and an optional Form Builder form.
  - **Checklist owner must be a "Named User".**
  - Manual tasks have assignees and followers.
- **Event workflow "Employee Joined":** 1-5 reviewer levels with tasks, up to 5 attachments per task and forms. Triggered on the event date.
- **Report:** an Employee Onboarding report is available in Query Builder.
- Reviewer complaint: new hires cannot easily go back and fix entries after uploading.
- URLs: core-hr/onboarding-new-employees-guide/, workflows/employee-onboarding-workflow/, core-hr/create-tasks-checklists-guide/, workflows-use-cases/employee-onboarding-workflow-setup/

## 8. Documents and policies

- **Employee Documents** (9 dots > Employee > Information > Employee Documents):
  - Tabs: Letters, Payslip, Form 16, Company Policies, Forms. Add Documents (name, category, description, file).
  - **Formats:** PDF, XLS(X), DOC(X), TXT, PPT(X), GIF, JPG, PNG, and JPEG since 2026. **No size limit is stated.**
  - The **"Publish to Employee Portal"** checkbox controls visibility; unpublished documents stay confidential.
  - Submit & Add Another. Publish/unpublish by editing the document.
- **Bulk document upload** is a separate importer. JPEG support arrived in May 2026.
- **Bulk download (Mar 2026):**
  - Single employee, or multiple (filter Current/Resigned/All, at least 2 employees).
  - Types: Documents, Letters, Payslips, Form 16, Policies, Forms, **Profile Photos** (Aug-Sep 2026).
  - Runs as a background job in the **Download Center** (progress, size, ETA, failures). The ZIP is kept for **24 h**.
  - Needs the role permission Document Center > "Bulk Document Download".
- **Company Policies & Forms** (Employee > Setup):
  - Policies are PDF only, with name, description, serial no and category, released to an employee filter.
  - **Enforce this policy:** the employee must acknowledge before they can use ESS. Cancel Policy Enforcement removes it.
  - Forms can be non-prefilled (docx/odt/pdf/xls/xlsx/doc/txt/ppt/pptx) or **prefilled**: a PDF template with drag-dropped data fields, resizable, with several categories per field (for example bank name plus IFSC).
  - Acknowledgements are visible under Employee Documents > Company Policy tab.
- **ESS Document Center:** Payslips, OT payslips, Form 16, Policies, Forms and Letters, with a "Jump To" list. There is an in-app PDF/image viewer on mobile (Sep 2025).
- URLs: core-hr/manage-employee-documents/, core-hr/create-release-company-policies/, help-ess-web/employee-activities/download-documents-letter-requests

## 9. BGV and e-sign

- **BGV:** no native module, only the **Unite Marketplace** apps **SpringVerify** and **InstaVeritas**.
  - Path: 9 dots > Unite Marketplace > All Apps > Background Verification.
  - Setup: company details (contact and GSTIN), accept the vendor's terms, then **24-48 h account approval**.
  - The integration covers employee data sync, SSO, automated BGV trigger for new hires, and "consolidated billing" (upcoming). Pricing is set by the vendor, as prepaid balance.
  - SpringVerify statuses: Awaiting Input > Processing > Completed / Completed with Exception / In Progress.
  - Consent letter or a manual consent upload is required.
  - The profile only stores a manual "Background Check" card (status, date, agency).
- **E-sign:**
  - **Letters:** an image signature, or **PFX digital signature certificate** that the customer procures, with a password-protected approver step. As of Oct 2026 the PFX path is **demo accounts only**.
  - **Recruit offer letters:** **Zoho Sign is the only vendor** (Aug-Oct 2026). Enabled by an Admin/Majordomo user at System Settings > Integrations > Connectors > E-signature.
  - Signing order: up to 3 internal signatories sign in parallel, then the candidate. Signing counts as acceptance.
  - Status refreshes only when the tab is opened.
  - There is no e-sign for onboarding forms or policies; policy acknowledgement is a click-through.
- URLs: greythr-integrations/background-verification-unite-apps/, recruit/send-offer-letters-digital-signature/

## 10. Letters and templates

- **Setup:**
  - Settings > System Settings > Letter > Letter Options (date formats, header, footer, placeholders).
  - Letter Authorized Signatory: linked to an active employee, with an email, Active flag, image signature and .pfx file.
- **Templates:** 9 dots > Employee > Setup > Letter Template. A **Template Gallery** (preview, add to my templates) sits next to My Templates.
  - New template wizard:
    1. General: title, **Owners** (only these admins can edit, generate or manage), Enforce Letter to Employee, Letter Number Series, Mail Template, attachment password, enable PFX signature, and **Custom Fields** (Required, Allow Employee Edit).
    2. Upload: an **.odt file** (gallery templates ship with an .odt; download, edit, re-upload). Errors are listed in a Download Report.
    3. Workflow: can employees request this letter? **Up to 3 reviewer levels**, auto-forward.
  - Deleting a template keeps the letters already issued.
  - Placeholders added in 2025-26: global IDs (NIK, IQAMA, VISA), nominee, payroll, contract and company fields, and `${signatorySign}` (renders only after approval).
- **Generate:** Employee > Admin > Generate Letter > Prepare Letter.
  - Approval Type: PFX / Approval Required / No Approval Required (the skip option arrived in Jan 2026).
  - **Up to 2 signatories, applied in order**, and they must be different people.
  - Purpose; single employee or bulk via an employee filter.
  - Preview with a per-employee "Text" column, then Send for Approval.
  - Tracking: In Progress tab, batch ID expand, a bell to remind.
- **Signatory approval in ESS:** To Do > Review > Letter Signature Approval. Accept, or reject with remarks; a rejection cannot be undone. The admin has seen the rejection reason since Feb 2026.
- **Release:** Actions > Release Letter > Publish. Options: **Require Employee Acceptance**, send as email attachment, and recipients Employee/Manager/Others. The Completed tab allows unpublish, delete, download and export.
- **ESS letter requests:** Document Center > Request > Letter Type, Priority, Reason. Managers can request letters for team members. The sample preview is hidden by default ("Restrict Sample Letter Preview" setting).
- Use-case guides: confirmation, address proof, experience, promotion, joining and increment letters. **There is no relieving-letter guide** and no auto-trigger at exit.
- **Analytics (Oct 2026):** the "Letters Generated" category tracks a letter through preparation, approval, release and accept/reject.
- URLs: core-hr/generate-employee-letters/, letter-use-cases/*

## 11. Probation and confirmation

- **Defaults:** Employee Options probation (days), or Advanced Options "Probation Period" (days or months). A per-employee override sits on Joining Details. **By category** through a lookup table plus "Calculate The Probation Period According To The Lookup Table".
- **Confirmation workflow module:** 1-5 levels, plus an employee can be added as a remarks-only reviewer.
  - Actions: Forward, Accept, Reject, Auto-Forward Due Days.
  - **Recommendation options: Confirm / Extend Probation.**
  - **Starts N days before the confirmation date.** Extensions are capped by a count.
  - Tasks can carry forms and up to 5 attachments.
  - The Growth plan lists "confirmation workflow".
- Alternatively an "Employee Confirmed" **event** workflow, 1-5 levels with tasks.
- **Query Builder "Confirmation Workflow" category** (Mar 2026): status, dates, extensions, approvals.
- **Mail event handler** on the confirmation date, plus an Overview card for confirmation status.
- URLs: employee-settings/configure-employee-probation-period/, workflows/setup-workflow-levels-modules/, workflows-use-cases/employee-confirmation-process-guide/

## 12. Transfers and promotions

- **Position History:** pick a category (designation, department, grade, location and so on), click Add on its card, set **Effective From / Effective To**, Save. Edit and delete are allowed.
  - Changes reach payslips and reports **only after payroll is processed**.
  - Current Position on the profile is read-only and comes from here.
  - LOV description changes are audited (Jun 2026).
  - The **Employee Position Monthly Change Tracking Report** (Jul 2026) shows old/new values, date and user.
- There is **no transfer/promotion request workflow** in Core HR. Salary revision has its own Request Hub workflow (single or bulk, custom levels, flows to payroll; Oct 2025 onward). The promotion letter is a letter use case.
- **Notice period auto-updates when attributes change**, using configured rules (Mar 2026).
- Mass manager transfer is done in the org chart.
- URLs: core-hr/position-history-details, help-admin/payroll/plan-employee-salary-revision/

## 13. Lifecycle workflows (engine)

- **Workflow > Setup > Workflow Levels > Add Workflow Levels.** Types: Leave, Overtime, Resignation, Confirmation, Loan, Regularization/Permission, **Events**, Employee Creation, Request Hub, Salary Revision, Shift Change.
- **Event workflows:**
  - Event Types include Employee Joined, Employee Confirmed, Employee Resignation Acceptance Date, Employee Contract Expiry, Last Working Day, **Employee Self-Card Expiry and Employee Family Card Expiry** (these two need a card type).
  - Trigger **on, before or after** the event date, by N days.
  - Levels are documented inconsistently: **1-5 in most guides, 1-7 in the LWD guide.**
  - Each reviewer level has a task list: name, description, **up to 5 attachments**, a Form Builder form, and "make attachments mandatory".
  - Reviewer 1 can forward only after finishing their tasks.
  - Activate with an effective date. Reports are available in Query Builder.
- **Reviewer types:** Workflow > Setup Workflow Review Types (manager, manager's manager, job roles).
- **Delegation:** Workflow > Setup > Workflow Delegates > +Add New. Fields: user, workflow, from and to dates, delegatee. **Only an admin can set it up; there is no self-service out-of-office delegation documented.**
- **Request Hub:** custom requests such as bank detail change, ID card, family addition, cab, training, POSH complaint, referral.
  - Initiator is an employee, manager or (since Mar 2026) admin. 1-5 levels with tasks and forms.
  - Auto-forward due days, **escalation duration and escalation point**, optional "initiator can reopen", and **auto-close (rejects) after N days**.
  - **A policy cannot be edited after activation.**
  - **Not available in the mobile app.**
- **Bulk admin approvals** (Apr-May 2026): attendance and leave requests approve, reject or forward in bulk, with partial success handled.
- Workflow listing has org filters (Jun 2026), and its Excel export matches the UI (Aug-Sep 2026).
- URLs: workflows/setup-workflow-levels-modules/, workflows/delegate-workflow-employee/, request-hub/manage-approval-workflows/, workflows-use-cases/*

## 14. Separation, exit and clearance

- **ESS resignation:** View My Info > Employment & Job > Current Position > Resign. Also in the mobile app.
  - Fields: Submission Date, **Required LWD**, auto **Tentative LWD** and **Shortfall Days** from the notice policy, Reason, Applying to (defaults to the manager, can be changed), alternate email and mobile, remarks, **up to 10 attachments**.
  - Withdraw while Pending, with a reason. The History tab shows approved and withdrawn applications.
  - **Resignation warning message (Aug-Sep 2026):** a mandatory acknowledgement tick (non-compete, notice terms); the text is echoed in the confirmation email.
  - **"Allow only Current and Future LWD"** setting (Oct 2026, off by default).
  - Restricted Holiday as LWD is allowed if enabled (Jan 2026).
- **Resignation workflow module:** 1-3 levels.
  - Actions: Accept & Forward, Accept (confirms LWD), Revoke, Auto-forward due days (on timeout the request is accepted and forwarded).
  - **Shortfall recalculates whenever any approver changes the LWD**, and the change is audited (Oct 2026).
- **Off-boarding hub:** 9 dots > Employee > Admin > Off-boarding.
  - **Monitor tab columns:** **Pre Clearance** (pending approval) > **Clearance** (approved; checklist tasks) > **Post Clearance** (final checklist; F&F pending). There is also an **Exited Employee** tab.
  - **Admin-initiated exit (+):** Voluntary (option "exit without resignation workflow") or **Involuntary** (absconding, death, termination). Fields: submission date, Required LWD, reason, applying to, alternate contacts, attachments.
  - Initiate Clearance (involuntary). **Revoke** with remarks; since Mar 2026 attachments are allowed on revoke.
  - **Open/Closed Tasks, Remind All**, mark tasks complete, then **Initiate Post Clearance**, then **Mark Employee As Exit**.
  - The exited view shows employee info, workflow, clearance, exit interview, post-clearance and **Settlement Details**.
  - Typical clearance tasks (from the blog): replacement requisition, KT, asset and access-card recovery, uniform, exit interview and feedback form, relieving letter on LWD. Post-clearance: notify payroll, disable access, redirect email and calls, share relieving letter, Form 16 and F&F.
- **Permissions:** User Roles > Admin > category "Employee Exit". Features: Edit Approved LWD, Exit Clearance Dashboard, Initiate Exit Action, Revoke Exit Application, Employee Exit Reason.
- **Separation page** (Employee > Information > Separation), sections:
  - Resignation Status: Separation Mode.
  - Resignation Details: submitted on, reason, Notice Required, notice period, **Short Fall In Notice Period**, tentative leaving date, **Exclude from final settlement**, remarks.
  - **Exit Interview:** only a date and notes. It is **mandatory before F&F** but is not a questionnaire.
  - **Exit Details:** leaving date, Settled On, left-org flag, Notice Served, **Fit to be rehired**, alumni access and duration, alternate contacts.
- **Leaving reasons:** Settings > System Settings > Employee > Leaving Reason. Each reason has a description, code and **PF exit code** mapping.
- **Notice period:** a global value in days or months (Advanced Options), per employee (0 means exempt, "-" means use the default), or a lookup by category, position, grade or department. LWD is auto-calculated.
- **Disable portal access:** NAVOS "Disable Portal Access" blocks login while keeping the data.
  - Future-LWD employees keep mobile access until their LWD (Oct 2025).
  - A Trustpilot reviewer (Oct-Nov 2026) said access stayed active more than a month after termination.
- **Payroll Overview "Update"** (Jul 2026) pushes LEFT ORG and the leaving date to payslips and ESS for a month without recalculating.
- **Bulk resignation upload**, with a "Send Email" column for alumni access (Aug-Sep 2026).
- Resignation Report shows the involuntary-exit reason (Oct 2026).
- URLs: core-hr/manage-employee-offboarding-process/, core-hr/employee-separation-details/, help-ess-web/employee-activities/apply-view-withdraw-resignation, employee-settings/customize-leaving-reasons/, employee-settings/configure-notice-period-employees/, freshdesk 1060000073803

## 15. Exit interviews

- **Only a date and free-text notes on the Separation page**, plus whatever form an admin attaches to a clearance task through the Form Builder. There are no exit-survey templates, analytics or anonymity options. greytHR offers a downloadable "exit interview policy" template (a document, not a feature).

## 16. F&F hand-off

- The Post Clearance column means "F&F pending", and Exited means "F&F complete". "Settled On" is recorded in Exit Details. The "Exclude from final settlement" flag sits on Resignation Details.
- F&F is processed in Payroll (separate articles: process F&F, resettlement). A bulk importer exists for final settlement details. The MCP connector exposes F&F and leave encashment.

## 17. Rehire and alumni

- Rehire Check is covered in section 6.
- **Alumni Portal** (an add-on that may change billing; enable at Settings > Account Settings > New Features):
  - **Default access 18 months** (Employee Options), overridable per employee on Separation or Off-boarding, with alternate email and mobile.
  - Alumni can download payslips, Form 16, and service, experience and relieving letters.
  - The "Alumni" user role can extend ESS features to alumni.
  - The email goes to the alternate address when the employee is marked exiting.
- URLs: core-hr/enable-alumni-portal-access/

## 18. Bulk import

- **Excel Import** (9 dots > Employee > Admin > Excel Import):
  1. Importer type (add employee, basic info, categories, reporting manager, PF/ESI, bank, nominations, assets, access cards, IT declaration, salary components, arrears, holiday list, final settlement, resignation, muster and others).
  2. Download a sample file.
  3. Upload.
  4. **Map columns** (needed only if the format changed).
  5. Validate.
  6. Import.
  - The list shows Type, Status and **Import Log**. You can delete an upload.
  - Tips: no formulas, the employee number column must be text, remove blank columns.
  - **No row or size limits are published.**
  - The Basic Info importer gained emergency contact columns (Aug 2025). A bulk photo upload exists.
- **APIs:** create employee (with number series), PF details, bank branch, immigration, LOP.
- URLs: core-hr/excel-import-bulk-data/

## 19. ESS (employee and manager)

- **View My Info** tabs: Personal, Assets, Accounts & Statutory, Family, Employment & Job. "View Timeline" is available.
  - **Editability "depends on admin configuration"**, meaning per-item read/write by role ("EmpInfo Items").
  - No documented field-change approval queue. Changes go through Request Hub (for example a bank change request) or onboarding re-initiation.
- **ESS invites:** NAVOS "Invite Employee". Email Password / Email to All / SMS Password / SMS to All.
- **Enable Portal Access** works for one or All employees.
- If a password is forgotten, the admin regenerates it (as documented).
- Other ESS pieces: Request Hub, workflow tracking, event task lists (complete my tasks), team letter requests, People (directory, org chart, sign-in status), Engage (posts, polls, kudos), Helpdesk.
- URLs: help-ess-web/employee-activities/*, core-hr/send-ess-invites-employees/, core-hr/enable-employee-self-service/

## 20. Mobile app

- Android and iOS, built on React Native (upgraded May 2026).
- **PIN and biometric lock**, Google phone-number hint at login, **TalkBack** accessibility.
- **Languages:** Bahasa, Arabic, Hindi, Tamil, Telugu, Kannada, Marathi, Bengali, Malayalam, Oriya, Gujarati.
- Features: resignation apply, withdraw and track; document viewer; attendance; GPS live tracking; timesheets; expenses (with OCR); approvals; Out of Office list.
- **Gaps:** Request Hub is not on mobile. The mobile help has no profile, directory or documents articles. Reviewers report no offline view and slow or buggy Android.
- **Admin can disable mobile access company-wide** (General Options).
- URLs: help-ess-mobile/explore-more-mobile-app

## 21. Approvals UX

- Reviewer inbox: Home > My Tasks > Review, or Workflow > Review > module. Track (mine) and Monitor (admin) views.
- ESS To Do > Review covers letters, onboarding and requests.
- Bulk approve exists for attendance and leave only (2026).

## 22. Roles and permissions

- **User Roles:** Settings > User Administration > User > User Roles. Each role card is edited by **Category > feature > Read/Write checkboxes** (for example EmpInfo Items, Employee Exit, Document Center).
- **Employee Roles** (Employee > Setup > Employee Roles): assign extra roles to an employee (workflow reviewer, onboarding reviewer, enforced policy).
- **Named users vs employees:** only named users can own checklists.
- Users can't be deleted (because of audit), only disabled.
- **Category-based data restriction needs a support ticket** (community note on Recruit).
- Special roles: Majordomo (super admin) and MCP API role.
- Admin MFA is available.

## 23. Audit

- **Audit Log Report** plus a **User Activity Log Report** (Sep 2025; Reports Gallery > MIS):
  - Filters: categories, employees, users. Internal GHR accounts are excluded.
  - Output: PDF, Excel or HTML.
  - Captures logins, employee record changes and payroll actions.
- Since 2026 audit coverage includes LOV edits, LWD/shortfall changes, asset deletes, bulk approvals and revoke attachments.
- The Position change tracking report is in section 12.
- Old/new value granularity in the main audit log is not documented.

## 24. Reports and analytics

- **Overview dashboard** (9 dots > Employee). Cards: monthly headcount, helpdesk 3-month status, login status, letters generated, birthdays next week, confirmation status, work anniversaries, mobile app users (Invite More), new joiners and resigned (last month, with Add buttons).
- **Query Builder:** custom reports from categories with quick and custom filters, field order, "Accessible for all users", editors list, Excel export.
- **Advanced Analytics Hub** (Mar 2026): table, **pivot** and **charts**, AND/OR grouped filters, folders, clone, standard templates.
  - **Limits: 20,000 records per query and 50 fields per report.**
  - Module permissions apply.
- MIS: Employee Filters report, Payroll Anomalies (missing PAN/Aadhaar/UAN/bank), Employee Position Monthly Change, Resignation, Onboarding, Confirmation Workflow.
- Reviewer complaint: no report scheduling.

## 25. Manpower planning (2026)

- **Manpower Planning & Budgeting** (Jul 2026; Growth and Premium, enabled through support):
  - Cycle: name, prep window, FY, guidelines, clone.
  - Submitters come from an employee filter (auto-updating).
  - Assessor levels (manager or skip-level, then more levels, then a final assessor) with per-role permissions (create, view, update, delete, approve, comments).
  - Rows: department, designation, planned headcount, hiring quarter, per-head cost, notes.
  - Final assessor can **Approve All** per department. Excel export.
  - A missed deadline escalates to the next assessor (Oct 2026).
  - It is not tied to positions or the org chart.

## 26. Integrations

- **Unite Marketplace:** BGV, hiring, gifting, ClearTax, Tally (API and JV over SFTP).
- Zoho Sign (offer letters). Biometric devices. SSO/OpenID (can be disabled).
- **Public API** is an add-on (included in Premium).

## 27. AI

- **NAVOS** (all plans; enable at Account Settings > New Features):
  - AI search across modules, directory, reports, settings and KB.
  - **Co-pilot** that opens the right page from a sentence (for example "Add LOP for X on date"), with confirmation before critical actions.
  - Chatbot with voice input, read-aloud and regional languages.
  - Works within role permissions. Can raise support tickets.
- **MCP connector** (Dec 2026; Premium or API add-on):
  - Connects Claude, ChatGPT and Gemini.
  - Core HR scope: employee records, directory, departments, locations, documents, family, passport, visa, photos. Also leave, attendance, payroll and F&F.
  - Each user signs in with their own credentials under an **MCP API role**. Every request is logged. Sessions expire after about 60 min idle.
  - Setup: API user under Settings > Account Settings > API users; OAuth client `mcp-api-oauth`.
- **Recruit AI:** candidate match score 0-100, Top 20 AI matches, NAVOS JD and question generation.
- **No AI found in Core HR** for profile anomaly checks, document OCR (OCR exists for expenses only), exit-risk or attrition prediction.
- URLs: greythr-navos/navos-ai-assistant-greythr/, new-releases/connect-greythr-to-claude-chatgpt-mcp-connector/

## 28. Notifications

- **Mail Event Handlers** (Settings > System Settings > Miscellaneous):
  - Event type, Received By (or a specific Employee User), mail template.
  - Send **before, on or after** the event, with policy days and repeat days. Several timings are allowed.
  - Employee filter. Pause and resume per handler.
  - Events include birthday, confirmation, absence and anniversary.

## 29. Plans and pricing (Dec 2026)

- **Essential:** ₹3,495/month for 50 employees, then ₹45 per extra employee. Includes self-onboarding and exit.
- **Growth:** ₹5,495/month for 50, then ₹85 per extra. Adds attendance, shifts, OT and the **confirmation workflow**.
- **Premium:** custom pricing. Includes API and MCP.
- Alumni Portal, API and MCP are **add-ons** on Essential and Growth. NAVOS is on all plans. 7-day trial.
- New pages (Directory, Profile) roll out per account ("not yet available to all users").
- URL: https://www.greythr.com/pricing/

---

## Strengths

- **India statutory depth inside Core HR:** PF exit codes on leaving reasons, PRAN, UAN, ESI, LWF, nominations (EPF/EPS/Gratuity/ESI bulk import), penny-drop bank verification, the Payroll Anomalies report, DPDP masking with 15 s auto re-mask.
- **End-to-end exit pipeline:** a Kanban-like Pre Clearance > Clearance > Post Clearance > Exited board. It covers involuntary exits, revoke with attachment, shortfall auto-recalculated on every LWD change, a resignation warning acknowledgement, mandatory "fit to rehire", and the alumni portal for document access after exit.
- **Section-level onboarding verification:** accept or reject each section, resend only the rejected parts, approved data writes straight to the master record.
- **One generic event workflow engine:** joined, confirmed, LWD, contract or card expiry, with tasks, forms, attachments and before/on/after triggers. It is reused for Request Hub custom requests (with escalation and auto-close).
- **Employee filters are a first-class building block:** relative dates, shared, runtime resolution, MIS export. Segments sit on top as a global page filter.
- **Letters:** template gallery, owners, dual sequential signatories, ESS signatory approval, employee acceptance, an analytics trail, and an employee or manager request workflow.
- **Rehire check** across active and exited records at creation time. The duplicate email/mobile warning is another check at creation.
- **Mature bulk tools:** many importers with mapping and logs, background bulk ZIP download with a Download Center, bulk approvals.
- **Modern AI surface for SMB:** NAVOS natural-language navigation and co-pilot, plus an official MCP connector with per-user permissions and audit.
- **Broad mobile language coverage** (11 Indian and regional languages) and Arabic RTL profile.

## Weaknesses and complaints

From the product docs (my reading):
- **No custom fields on the employee profile.** The Field Library is documented only for Expense, and customisation means categories, mandatory toggles or Request Hub forms.
- **"Contact support before changing settings"** appears on almost every settings page. Reviewers confirm that even simple customisations need a ticket: "for simpler customizations also, we need to raise the ticket" (Software Advice reviewer).
- **The org structure is flat:** categories with no hierarchy, a single line manager, no positions, no dotted lines, and no seat or vacancy link between manpower plans and the org chart.
- **No transfer or promotion workflow.** Position History is direct admin edits that reach payroll only after processing.
- **The exit interview is just a date and notes.** There is no relieving letter auto-trigger at LWD and no exit analytics.
- **E-sign is thin:** PFX is demo-only, and Zoho Sign covers Recruit offers only. Policy acknowledgement is a click, not a signature.
- **BGV is outsourced** to marketplace apps with separate billing and 24-48 h approval.
- **No pre-boarding stage** before the employee record exists. Onboarding needs an email (red rows).
- **Delegation is admin-only,** with no self-service out-of-office.
- **Request Hub has no mobile support,** and a policy can't be edited once active.
- **Documentation is inconsistent:** workflow level limits of 1-3, 1-5 or 1-7 depending on the article, copy errors in steps, and new pages rolled out per account.
- **Many features are add-ons** (alumni, API, MCP) or tied to plans (confirmation workflow on Growth).

From user reviews (G2 about 1,280 reviews, 4.4/5; Capterra about 297, 4.3/5; Trustpilot 27, 2.9; Techjockey 25, 4.3):
- **Slow pages and performance** (G2 tag: 87 mentions); **weak or slow support** (83); missing features, especially on the **Android app**, and clunky reports (44); **limited customisation** (61 on the G2 BambooHR comparison).
- Onboarding and exit modules described as "not customisable" and poorly built (Capterra reviewer). New hires can't go back and fix uploaded details (Techjockey).
- Bulk letter upload errors and failures (review snippet).
- Support tickets open for months, and requested changes declined (Trustpilot). An access/termination issue lingered more than a month (Trustpilot, late 2026).
- Steep learning curve, and help articles don't cover common queries (Capterra).
- No offline mode on mobile, no report scheduling, no scheduled email notifications (Techjockey).
- Attendance and biometric sync glitches. This is outside Core HR but colours trust in the whole product.
- I found no Reddit threads in search. A competitor blog (HROne, "switching from greytHR") echoes the customisation complaints, but it is biased.

## Ideas for YukthiX

1. **Exit board done better:** copy the 4-column Pre Clearance > Clearance > Post Clearance > Exited board, then add:
   - auto relieving and experience letters at LWD;
   - a real exit-interview questionnaire (configurable per company, optional anonymity) with reason analytics;
   - access revocation on the LWD as an automatic step, with audit (greytHR users report access lingering).
2. **Shortfall and LWD engine:** recalculate shortfall on every approver change, a "no past LWD" toggle, and an RH-as-working-day setting. All of it as company settings with defaults (matches our policy-configurable rule).
3. **Section-level onboarding verification** with resend-only-rejected sections. Let the joiner edit and fix before final submit (a greytHR complaint). Add a **pre-boarding stage** before the employee record exists (offer accepted > candidate portal > convert to employee).
4. **Custom fields on the employee profile** through our custom-objects design: typed fields, per-section placement, role read/write, included in import, filters and reports. This is greytHR's biggest gap and the top review complaint.
5. **Self-serve settings:** never "call support to change this". Every setting comes with a preview of impact and an audit entry.
6. **Rehire check plus duplicate guard** at Add Employee: match on PAN/Aadhaar/email/mobile across active and exited records, show the exit record and "fit to rehire", and copy chosen fields. Make duplicates a configurable block or warning.
7. **Hierarchical org units and positions:** a parent/child department tree, positions with vacancies, dotted-line managers, and a link from manpower plans to positions. Keep greytHR's drag-to-reassign, mass transfer, changelog and PDF/PNG export.
8. **Transfer/promotion request workflow** with an effective date, approval, auto letter, position history write and payroll impact preview. greytHR only has direct edits.
9. **Employee filters as the shared building block:** relative dates, ±N offsets, shared filters, runtime resolution. Reuse them for workflows, letters, policies, notifications and reports (one engine).
10. **Letters:** template owners, dual sequential signatories, employee acceptance, and an issued-letter trail report. Use .docx/HTML instead of .odt upload. Native **Aadhaar eSign or DSC through a proven provider** (not demo-only), plus e-sign for policies and onboarding forms.
11. **DPDP masking** with timed re-mask (greytHR uses 15 s), reveal logged in audit, and per-role reveal permission. Ours should log every reveal (greytHR doesn't say it does).
12. **Self-service delegation** (out-of-office), plus auto-reassign pending approvals when a manager exits (greytHR added this in Apr 2026).
13. **Bulk download centre:** background ZIP jobs with progress and 24 h expiry. Good pattern for documents, letters and photos.
14. **Mobile parity:** requests, profile, directory and documents on mobile from day one (greytHR's Request Hub is web-only). Offline read of documents.
15. **AI:** an Ask YukthiX co-pilot that opens pages from a sentence and confirms critical actions, like NAVOS. Consider our own MCP connector with per-user permissions and audit (greytHR shipped one in Dec 2026). Go beyond greytHR with document OCR in onboarding (ID auto-fill and checks) and anomaly checks on employee data (missing statutory IDs, like their Payroll Anomalies report but in real time).
16. **Report limits:** state ours up front (greytHR states 20k rows and 50 fields). Add report scheduling, which greytHR reviewers say is missing.
