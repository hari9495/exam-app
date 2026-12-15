# Zoho People: core HR deep dive (14 Dec 2026)

Scope: core HR in Zoho People 5.0. Covers employee records, forms, org structure, onboarding, documents, e-sign, letters, HR process (transfers and promotions), workflows, approvals, help desk, offboarding, reports, mobile, integrations, Zia and admin.
Sources: Zoho's public help centre (help.zoho.com/portal/en/kb/people, Administrator Guide 5.0), zoho.com/people/whats-new.html, the Zoho People 2025 year-in-review blog, community threads, and third-party review roundups. zoho.com/people/help, G2, Capterra, Software Advice and TrustRadius all returned 403 to the fetcher, so complaints come from search snippets and secondary roundups. No sign-ups, logins or forms were used.
Key: "KB/..." stands for `https://help.zoho.com/portal/en/kb/people/administrator-guide/...`. Click paths use Zoho's own menu names: Settings (gear) / Operations / Home / Reports.

---

## 1. Employee records and the Employee form

- **Employee record sections:** basic, work, hierarchy, personal, identity, contact, separation, system, work experience, education and dependents. Work experience, education and dependents are tabular sections.
- **Adding employees:** Operations > Employee Information > Employees > Add Employees. Several ways in:
  - Invitation: Employee ID, first name, last name and email. Used when the domain is not verified.
  - Domain email: same fields plus a username and password.
  - Zoho Mail sync.
  - Google Workspace or Microsoft 365 import.
  - Zoho One admin options.
  - After saving, a prompt asks "trigger onboarding?".
- **Employee profile vs Employee:** a person can be a record without a login ("Employee Profile") or a licensed user. Active-type statuses and invited users use a licence.
- **List operations:**
  - Public views: Employee View, Inactive Employee View, Master Employee Data.
  - Custom "My views" with fields, criteria and access permissions.
  - Filters: reportees, direct reportees.
  - Ellipsis menu: Import, Export, History Export, Bulk File Upload, E-Sign Documents, Show masked data.
  - Bulk actions: Mass Update, Mail Merge, Trigger Onboarding, Send for Signature, Initiate HR Process, Delete.
  - Source: KB/operations/employee-information/articles/employee-information-operations
- **Userwise Operations:** one employee's data plus career history, HR process and audit history.
- **Editing locked by HR process:** after a user is added, direct edits are allowed only once. After that, changes to department, designation, location, employment type, reporting manager, entity, BU, division and HR-process custom fields must go through an HR Process. The UI shows "Field cannot be edited due to HR Process association". Source: KB/settings/employee-information/articles/employee-hr-process
- **Employee Status:** system field with defaults Active and Inactive (rename and reorder allowed, no delete). Custom statuses are allowed, for example "Long Absence" or "Notice Period", each with a status type. To edit or delete a status, first move its employees elsewhere. Path: Settings > Employee Information > Policy > Employee Status. Source: KB/settings/employee-information/articles/employee-status
- **Employee ID generation (2025):** Settings > Employee Information > Policy > Employee ID > "Generate ID based on configured rules".
  - Prefix and suffix can use DOJ, designation, location, entity, unit, division or department code, current year, or a custom literal.
  - Settings: starting number and zero-pad digits.
  - Toggles: "reuse starting number per prefix/suffix combo" and "reset yearly" (only when the year is in the ID).
  - Multiple rules can exist; the admin picks one when adding a user.
  - Regenerate action: ellipsis > Regenerate.
  - Also runs on import (rule code in the file, Mar 2025) and on candidate conversion (Oct 2025).
  - Source: KB/settings/employee-information/articles/employee-id-generation
- **Dual reporting:** org toggle (Settings > Employee Information > Policy > Basic Details).
  - Primary and secondary manager. Either can approve and both see the reportee's data.
  - A "Reporting To" approver goes to both. No numeric limits.
  - Source: KB/settings/employee-information/articles/dual-reporting
- **Streams:** groups of related designations (a job family).
  - Option "Associate streams with designations" (on by default) restricts the designations allowed per stream.
  - Path: Settings > Manage Accounts > Organization Setup > Streams.
  - Source: KB/settings/employee-information/articles/streams-zoho-people
- **Work Profile (Japan only):** a time-boxed bundle of employment type, location, weekly hours, leave and attendance policy, late-night hours, overtime, shift, break, and IP/geo rules, with from/to dates.
  - When it expires, the employee's login is disabled.
  - Source: KB/settings/employee-information/articles/work-profile
- **Delegations:** temporary (date range) or permanent hand-over of approvals.
  - Notification choice: both people or the delegatee only.
  - Paths: Home > My Space > Delegation, or Operations > Employee Information > Delegations.
  - Source: KB/operations/employee-information/articles/delegations-management-zoho-people
- **Restore deleted employees (Jun 2026):** through the Recycle Bin (see section 16).
- **Profile photo:** approval workflow and bulk photo upload (Mar 2025). Source: zoho.com/people/whats-new.html

## 2. Custom fields and the forms builder ("Extend Service")

- **Path:** Settings > [Service] > Extend Service > Forms > Add Form, or edit an existing form. Each service has its own forms. Employee, Department and Designation are system forms and can be extended.
- **Field types:**
  - Basic: Single Line, Multi-Line, Email, URL, Number, Decimal, Currency, Drop-down, Radio, Date, Date-Time, Image, File Upload (up to 5 MB), Gender, Blood Group, Country, Decision Box.
  - Advanced: Lookup (drop-down, radio, check boxes or multi-select list; auto-fills related fields; filters), Multi-select, Formula, Phone, Address, Add Notes.
- **Layout and forms:** linear and tabular sections, single-page or multi-page layout, auto-number (header, prefix, start), rename buttons, hide "Submit & New", and clone an existing form.
- **Rules:** show, hide or make mandatory based on conditions. Mandatory is set through rules, not a field property.
- **Field properties:**
  - Encryption (custom Single Line, Multi-Line, Date and Number only).
  - Personal Data or ePHI. Either one switches on encryption and audit. A field can be one or the other, not both.
  - Audit history. Accounts created on or after 23 Feb 2026 have audit on for every field, and it cannot be turned off.
  - Masking.
  - Password-protected export (the password is emailed).
- **Limits:**
  - Linear sections: 200 fields per form.
  - Tabular sections: 5 per form, 25 fields each, up to 5 encrypted fields each.
  - Category caps: 70 (single line, email, image, phone, file and similar), 50 (number, lookup, picklist, datetime), 25 currency/decimal, 25 multi-line/URL, 20 date, 15 decision box.
  - Encrypted fields: 5 per section, 10 on the Employee form.
  - Raising a limit needs a request to support.
  - Source: KB/common-settings/articles/creating-and-editing-forms-zoho-people
- **Data masking:**
  - Always masked, cannot be turned off: UAN, PAN, Aadhaar, SSN.
  - Can be masked on custom fields: Phone, Single Line, Blood Group, Picklist, Address, Currency (Employee, Department and Designation forms).
  - Partial masking keeps up to 8 characters visible (on request, Sep 2026).
  - Users reveal a value with an eye icon. Exports are not masked.
  - Source: KB/common-settings/articles/data-masking-in-form-fields
- **Summary fields** and **Global Variables:** reusable values such as company details, for templates, functions and integrations (Sep 2025). Source: KB/common-settings
- **Custom field repository for HR processes (Jul 2026):** reusable Single Line, Multi Line, Dropdown and File Upload fields for HR-process templates.
- **Localization (2025):** admins translate system terms (form and service names). Source: KB/operations/data-administration/articles/localization
- **Copy customization** between organizations, and **Sandbox** (see section 16).

## 3. Org structure and org chart

- **Organization Structure:** Legal Entity > Business Unit > Division. Toggle and rename at Settings > Manage Accounts > Organization Setup > Organization Structure.
  - **Departments are separate from the structure** and cannot be tagged to entities.
  - Reporting managers and approvers can cross entities.
  - The structure drives role tagging, sharing of org files, policies per BU or entity, report filters and exit-flow applicability.
  - Compared with Multi-Organization: one account, one URL and one bill, against separate databases with no reporting across them.
  - Source: KB/settings/manage-accounts/articles/organization-structure-zoho-people
- **Org setup masters:** departments (with codes), designations, locations (drive holidays), streams, From addresses.
- **Organization Tree:** Organization > Organization Tree, with an employee tree and a department tree. It can be filtered by entity.
  - Mobile path: Organization Space > Employee Tree.
  - Community complaints: little employee detail on cards; a tree showing only two people.
  - Source: help.zoho.com/portal/en/community/topic/organization-tree-enhanced
- **Directory:** employee search icon. Admins can hide it per role (Function Based Permissions > "Search Employee").

## 4. Onboarding (candidate portal, pre-boarding, employee onboarding)

Source index: KB/onboarding-service

- **Two flow types** (Settings > Onboarding > Configuration > Preferences). At least one must stay enabled, and a flow with records in progress cannot be disabled.
  - **Candidate onboarding (pre-joining):** runs through a portal at `people.zoho.com/<portal>/cp/preonboarding`. The candidate has no Zoho People login.
  - **Employee onboarding (post-joining):** starts on the date of joining, inside Zoho People.
- **Candidate flow sections:**
  - Welcome aboard: intro video URL and HR partner.
  - Profile form: candidate, address, professional, education and experience.
  - Custom Forms: ordered and mandatory flag.
  - Documents and Policies:
    - Mail-merge docs with sign type Accept/Decline, Zoho Sign, or Physical Signature (download, sign by hand, upload; Sep 2026).
    - Read-only Organizational Files (applicability must be "all").
  - Checklist: admin-only, not visible to the candidate.
  - Source: KB/onboarding-service/articles/candidate-onboarding-flow
- **Candidate flow settings:**
  - Portal name: alphanumeric only. Renaming it breaks links already sent.
  - Portal expiry: up to **120 days**.
  - Flow applicability: designation, entity, BU, division.
  - Multiple flows run in listed order, with "All" last.
  - Preferences: admin can mark complete, field-wise review, tentative DOJ, and **mapping candidate fields to employee fields**. For accounts from Oct 2026, system fields map automatically and cannot be changed.
- **Employee flow sections:**
  - Welcome aboard: video, Welcome Feed post to the new joinee or department, HR partner.
  - Profile and other forms.
  - Documents and Policies: US I-9 and W-4 system templates (Sep 2026).
  - Team: "Say Hi!" to colleagues.
  - Company Information: embedded website.
  - Objectives: KRAs by designation, department or location with weightage. Needs a KRA-based performance method.
  - Training: self-paced LMS courses, can be mandatory.
  - Checklist.
  - Preferences:
    - "Automatically initiate on tentative joining date".
    - "Restrict access to services until onboarding complete": the employee is sent to the flow at every login.
  - Expiry: up to 120 days. After that the employee must ask the HR partner to reactivate.
  - Source: KB/onboarding-service/articles/employee-onboarding-flow
- **Operations:** Operations > Onboarding > Track Onboarding / Candidate Onboarding Reports.
  - Candidate actions: Invite, Resend, View status, Mark complete, **Convert to Employee** (to an Employee with login or an Employee Profile without).
  - Bulk actions: Mass Update, Send Mail Merge, Trigger Onboarding, Convert, Send for Signature, Delete.
  - Import and export candidates.
  - Employee onboarding is triggered from the employee record and needs a DOJ.
  - Source: KB/onboarding-service/articles/onboarding-operations
- **Additions in 2025-2026:**
  - Retrigger onboarding with the latest flow (Oct and Dec 2025).
  - Manage portal access beyond expiry, with individual expiry dates (Sep 2026).
  - **Candidate field review:** HR flags fields, the candidate fixes them, and an audit trail is kept. Plus a **candidate onboarding timeline** (Oct 2026).
  - Reassign onboarding duties of an exiting HR partner (Oct 2026).
- **New portal UI (5.0):** one redesigned, mobile-friendly portal for candidates and employees. Opt-in at Operations > Onboarding > Track Onboarding banner. Source: KB/onboarding-service/articles/new-onboarding-portal-for-candidate-and-employee-onboarding
- **Offer and appointment letters (Apr 2026 onward):**
  - Enable at Preferences.
  - Templates: Settings > Onboarding > Configuration > Offer/Appointment Letter Templates (mail merge).
  - Salary packages are required: Settings > Onboarding > Compensation > Salary Packages.
  - Generate: Operations > Onboarding > Offer Letter > Generate. Inputs are package, offered salary, designation, expiry and DOJ.
  - The candidate accepts or rejects through an emailed link.
  - Statuses: Pending / Sent / Accepted / Declined / Expired. Regenerate to resend with a new expiry.
  - When both letters are on, the appointment letter needs an accepted offer, and the salary is then locked.
  - Each letter uses **mail merge credits**.
  - Later additions:
    - May 2026: e-signature with multiple recipients, deadlines and reminders.
    - Aug 2026: notifications.
    - Oct 2026: approvals; withdraw and reissue at any stage; pay schedule (annual, monthly, daily or hourly).
  - Source: KB/onboarding-service/articles/offer-and-appointment-management
- **Notifications:** 10 templates (welcome candidate and employee, reinitiated, completion, reopened, reminder, offer, appointment). Path: Settings > Onboarding > Automation > Notifications.
- **Employee onboarding without the flow:** users can be added directly (Settings > Manage Accounts > Users).
- **Integration:** Zoho Recruit pushes hired candidates into onboarding.
- **Not found in docs:** buddy assignment, IT or account provisioning, background verification (the mobile app mentions BGV forms as custom forms).

## 5. Document management (Files)

Source index: KB/files-document-management

- **Three stores:**
  - Organization Files: handbooks and policies, applicable by role, department, location or org structure.
  - Employee Files: sensitive, shared with specific employees or roles. Files of inactive employees are visible to admins only.
  - Personal Uploads: employee-only. Admins cannot see them. **1 GB shared across the whole organization.**
- **Employee Files details:** folders required; view and download permission per file; file size 5 MB max. Cloud sources: WorkDrive, Google Drive, Dropbox, OneDrive, Box, Evernote. Path: Operations > Files > Employee Files > Add.
- **Bulk File Upload:** from the employee list ellipsis.
- **Acknowledgement:**
  - Per file, with "No deadline" or "Enforce mandatory deadline". The employee sees a login pop-up and **loses access to Zoho People after the due date** until they acknowledge.
  - Report: View Acknowledgment, filter Acknowledged or Pending, export.
  - Source: KB/files-document-management/articles/document-acknowledgement
- **Consent (opt-in/opt-out, Dec 2025):**
  - Either Consent or Acknowledgement per file, not both. Not available for WorkDrive files.
  - Settings: mandatory deadline (access restricted after it), "mark as policy document" (shows on the Policies page), download allowed or blocked.
  - Admin is emailed on opt-out. Roles can be exempted.
  - Reports > Organization Reports > Consent Receipts.
  - Source: KB/files-document-management/articles/file-consent-opt-in-opt-out
- **Expiry reminders for org files (Feb 2026):** Settings > Files > Automation. Admins only. Daily, weekly or fortnightly digest of files expiring within 30 days, or one email per file (customisable).
- **Identity Document** support, **HR Forms and Templates** (statutory forms by region; handbook template), and **US forms** (I-9, W-4, W-9 e-sign templates).
- **Restrictions:** IP and Geo restrictions apply to Files, Attendance and Timesheet.
- **Zia on files:** policy summaries, OCR auto-fill from uploaded IDs, consent and acknowledgement reports.

## 6. E-signature (Zoho Sign, DocuSign, Adobe Sign)

- **One provider at a time:** revoke the current one to switch.
- **Zoho Sign setup:** Settings > Marketplace > Zoho > Zoho Sign > Configure. Gives a 14-day Enterprise trial, then the free edition. Users are added through "Add User Account". The Onboarding Zoho Sign option needs the **Zoho Sign Enterprise** plan. Source: KB/files-document-management/articles/e-signature-zoho-sign
- **Sending:** Operations > Files > E-Sign Documents > Send for signature, or from a saved template.
  - Steps: choose the folder for the signed copy, add recipients (direct reporting manager or a named user), choose an action (Sign, View or Approve), optionally "Send in order", set deadlines, reminders and a redirect URL, then place fields in the provider's panel.
  - Zoho Sign only: recipient language, private message, email OTP.
  - Formats: pdf, doc/docx, jpg/png, rtf, txt and others.
  - Source: KB/files-document-management/articles/sending-a-document-for-e-signing
- **Other routes:** e-sign templates from org files or Zoho Sign templates; send from a form record; e-sign flow as a workflow or custom-button action; sign from email.
- **Status actions:** recall (unsigned or expired documents become Recalled), modify deadline, send reminder, download signed copy. Path: Operations > Files > E-Sign Documents.
- **Use cases Zoho names:** offer, NDA, confirmation after probation, promotion, transfer, certificates, exit letters.

## 7. HR letters (letter templates and mail merge)

- **Letter Templates:** Settings > [Service] > Automation > Templates > Letter Templates.
  - Built on one form's fields (placeholders). The form cannot be changed later. Clone only within the same form.
  - Used in workflow email alerts, record download, and custom buttons.
  - Download from Operations > record > ellipsis > Download Letter Templates, in portrait or landscape.
  - Source: KB/common-settings/articles/letter-template
- **Mail Merge Templates:** Zoho Writer editor; uses mail merge credits.
  - Used for offer and appointment letters, onboarding docs, offboarding docs (experience letter, relieving letter, no-dues), salary revision letters (2025), and appraisal letters with e-sign (Apr 2025).
  - Clone within or across forms (Jun 2026). Source: KB/common-settings/articles/mail-merge-template-zoho-people
- **Example in docs:** "Send Probation Letter" custom button on the employee record.
- **Not found:** an employee self-request letter flow (for example a bonafide letter on demand with approval). The older 4.0 system forms Bonafide Letter and Experience Letter still exist (they appear in the Recycle Bin list), so this was done through custom forms plus approval.

## 8. Probation and confirmation

- **There is no native probation module.** "Date of Confirmation" is a date field that can drive date-based workflows. Zia can answer questions on "probation or contract status".
- Customers build probation with custom fields, date-based workflows, approvals and letter templates. A community thread lists "probation tracking and confirmation workflows" and "temp to permanent conversion" as gaps that needed custom development. Source: help.zoho.com/portal/en/community/topic/why-custom-fields-modules-for-standard-hr-processes
- Workflow example from the docs: date-based triggers on DOJ, DOB, Date of Confirmation and Date of Relieving. Yearly recurrences can skip or shift off non-working days (Jan 2026).

## 9. Transfers and promotions (HR Process)

- **Enable and create:** Settings > Employee Information > HR Process > Processes > Add Process.
  - Key transition field: department, designation, location, employment type, reporting manager, business, entity, BU, division or a custom field.
  - Secondary fields and custom transition fields (from the repository).
  - Optional process document.
- **Permissions:** who can raise the process, by role, employee or **Tag Groups** (department, location, role or person).
- **Approvers:** multiple.
- **Follow-ups:**
  - Email alerts on the "change applied date" or on record creation.
  - Checklists (Sep 2026).
  - Custom actions when initiated (Oct 2026).
- **Raising and approving:**
  - Raise: Home > Team > HR Process > Initiate. Pick one or more employees, new values, effective date and reason. Also from the employee-list bulk action.
  - Approve: from the bell, or Operations > Employee Information > HR Process (Approve, **Approve All Levels**, Reject, Forward).
  - The change applies on the effective date and is written to **career history**.
- **Rules:**
  - One request per employee per day for the same process or fields.
  - A completed request can be cancelled; attendance stays unchanged.
  - Location change switches the **holiday calendar from the effective date**. Past holidays that were working days at the old location show as Absent.
  - Import and export of HR process records are supported.
  - Source: KB/settings/employee-information/articles/employee-hr-process
- **Promotion:** handled as a designation-change process. Promotion and salary hike are linked separately in Performance and Compensation (salary hike form and approvals).

## 10. Workflows and automation

- **Workflow:** Settings > [Service] > Automation > Workflows > Add.
  - Trigger: action-based (create, edit, delete, approve, reject) or date-based (with yearly skip or shift).
  - Optional criteria.
  - Actions: Email Alert, Field Update, Checklist, Webhook (up to 5 custom headers, Jul 2025), Custom Function (Deluge), E-Sign Flow.
  - Time-based actions are supported.
  - Source: KB/common-settings/articles/workflow-zoho-people
- **Checklists and tasks:** owner, due date, priority, display name with merge fields. Completion can trigger an email, field update or function. Triggered by a workflow or custom button.
- **Custom buttons:** Custom Action (email, field update, function, checklist, e-sign flow) or Document Download (letter or mail-merge template). Criteria-based or default. Placed on the record view (one record) or the listing (bulk). Applicable to roles, departments, groups or users. Source: KB/common-settings/articles/custom-buttons-in-zoho-people
- **Schedulers:** custom, email and service-specific schedulers.
- **Logs:**
  - Automation logs for workflows, custom buttons and schedulers.
  - Retry a failed custom function and edit the record or form ID (Oct-Nov 2025).
  - Run a custom function through the API (May 2025).
- **Not found:** a visual blueprint or state-machine designer for core HR. The activity log mentions "Blueprints", but no Zoho People article was found.
- **Not found:** published limits on workflows per form.

## 11. Approvals

- **Path:** Settings > [Service] > Approvals > Add Approval (per form). Criteria use system, cumulative, form or employee fields.
- **Levels:** up to **10 approval levels**.
- **Approver types:** Reporting To, Department Lead, Department Head, Department Members, Role, Employee, Project Manager, Form-field (lookup), or "let employee choose".
- **Auto-approve and auto-reject**, plus one-time or repeat follow-up reminders.
- **Notification recipients:** current, previous or acted approvers; team email; users, roles or departments; CC/BCC; template.
- **Approval settings:**
  - Mandatory comments.
  - TAT preferences (auto-approve, auto-reject or reassign on breach; reminders).
  - Cancellation approval with a time window and route to the previous approver.
  - Behaviour when criteria do not match or there is no approver: skips to the next level.
- **Admin actions:** Approve All Levels. **Forward** once per request, not for group approvals. Forwarding is off by default for the Employee, Department and Designation forms.
- **When a pending approver exits:** a pop-up asks who takes over.
- Source: KB/common-settings/articles/approvals-overview-use-cases
- **Channels:** email link, bell, Home > My Space > Approvals, mobile, Slack (Oct 2025), Teams, Cliq, WhatsApp (Jun 2025).

## 12. Case management (HR Help Desk)

- **Roles:** Employee, Agent, Category Admin, Administrator.
- **Categories:** defaults are General Queries and "Ask Your Manager" (routes to the reporting manager).
  - Each category has: request-number prefix, location applicability, location-based agents, category admin, "mandate category admins to assign" (Unmanaged Cases tab), subcategories with their own agents, references (knowledge base files and links per location) and FAQs.
  - Source: KB/query-management/articles/case-categories
- **SLA:** per category, with criteria and AND/OR conditions. Closure time in days, hours or minutes, counted in calendar or business days. Reminder emails and **multiple escalation levels**. Several SLAs per category are allowed.
- **Other settings:** rename statuses and sources, restrictions, feedback, templates, notifications and workflows. Watchlist. Case priority can be hidden (Mar 2026). Operations tab (Jul 2025).
- **Reports:** Requested vs Closed, Overall status, Requested vs Escalated, Feedback, SLA.
- **Plan:** Enterprise only outside the US; Essential HR in the US.
- **Not found:** anonymous or confidential cases (for grievances, POSH).

## 13. Exit / offboarding, clearance, exit interview, F&F, rehire

Separate module since 2025. Source: KB/offboarding/articles/offboarding-in-zoho-people

- **Request types:** Resignation (employee or manager raises it), Termination and Deceased (Operations > Offboarding > Add Request).
  - Past-dated records are auto-approved and completed, and the login is disabled.
  - Import and export include History Export (audit) in XLS/XLSX/CSV/TSV.
- **Exit flows:** Settings > Offboarding > Preferences > Exit Flows, with separate tabs for Resignation, Termination and Deceased.
  - Limits: **max 25 flows**, **max 15 clearance forms**.
  - Applicability: location, department, designation, status, employment type, stream, org structure, or exit-form fields.
  - Each flow has HR Partners and 5 tabs: Preferences, Clearances, Exit Interview, Documents, Workflows.
- **Notice period:** fixed days or months, or taken from an employee-form number field.
  - Status can update automatically on approval, for example to "Notice Period" (Oct 2026).
  - Preferred last working day is an employee choice or system-calculated, optionally snapped to a working day.
  - LWD visibility is configurable (Sep 2026).
- **Approvals:** 1 or 2 levels (manager, then manager's manager). With no manager, the HR Partner approves.
  - TAT rules, up to 5 final reminders, revoke and cancel rules (Aug 2026).
  - The HR Partner sets the final LWD, "replacement required" (Yes/No/Decide later) and a private note.
- **Clearances (no-dues):** default IT, HR and Admin.
  - Owners can be any employee.
  - The window is relative to the relieving date, in calendar days.
  - Custom forms per clearance. Trigger or complete manually.
  - **Reopen** with a reason (Oct 2026).
  - Asset return is handled only as clearance form content; there is no asset module link.
- **Exit interview:** template or question pool. Timing and attendees (employee, manager, HR Partner) are configurable. Answers can be seen by the HR Partner, manager and admin.
- **Documents:** Experience and Relieving letters by default, plus No Dues. Writer mail-merge templates. Generate, regenerate, email and download; the employee downloads from the Documents tab (Jul 2026). The documents must be regenerated if the LWD changes.
- **Completion:**
  - Login is disabled at **08:30 the day after LWD** (default).
  - Pending approvals must be forwarded and reportees reassigned (Associations tab) before Complete Offboarding.
  - Change Employee Status after LWD.
  - "Date of exit" is set on approval or on LWD for resignations, on submission or LWD for terminations, and immediately for deceased records.
- **F&F hand-off:** nothing native is documented in Offboarding. Payroll integrations (Zoho Payroll, greytHR, Paybooks, Xero) handle LOP pushes. F&F lives in the payroll product.
- **Rehire:** no feature, only "Notes on Employee" (for example rehire eligibility). A community complaint says rehiring with the same email was not possible.
- **Alumni:** the admin guide has an "Alumni" section, but its page was empty when fetched. Inactive employees' files stay visible to admins.

## 14. Bulk import and export

- **Import:** per form, from the ellipsis menu. XLS, XLSX or CSV with a sample template.
  - Employee import with ID-rule code; candidate import; HR-process and resignation import (no update or overwrite of existing records).
  - Bulk photo and file upload.
  - Not found: a published row limit. Other Zoho apps use 5,000 rows for XLS.
  - Source: zoho.com/people/help/adminguide/form-import-export.html
- **Export:** password-protected option, "include files and images" and "include approval data". Exports are **not masked**.

## 15. ESS, directory, mobile

- **Web ESS:** My Space (profile, career history, approvals, HR process tab, delegation, files Shared with me/role, personal uploads), Team space (reportees, approvals), Organization space (tree, announcements, policies), Activities tab (pending acknowledgements).
- **Mobile app (iOS and Android):**
  - Profile, payslips (via Zoho Payroll), compensation (always behind biometrics).
  - Employee search and Employee Tree.
  - Approvals (leave, regularisation, permission, on-duty, comp-off, timesheets, shift change).
  - Files with acknowledgement and consent pop-ups.
  - Attendance with GPS and selfie; work-location tracking (Mar 2026).
  - Resignation request; HR Help Desk cases and watchlist; Zia; eNPS; OKRs.
  - Admin "Operations" for onboarding records (BGV forms), offboarding and cases.
  - App Lock (PIN or biometrics); screenshot blocking (Sep 2026).
  - Profile editing is mostly done on the web.
  - Source: help.zoho.com/portal/en/kb/people/mobile/mobile-app-guide/articles/zoho-people-mobile-application-help-guide
- **Not documented:** offline mode.

## 16. Admin, audit and security

- **Roles:**
  - General roles: Admin (cannot be restricted), Director, Team Incharge, Manager, Team Member, and custom roles.
  - Super Administrator: transferable with password re-authentication.
  - **Specific roles (Enterprise only):** a layer added per location or department, including the built-in Data Admin.
  - Source: KB/settings/manage-accounts/articles/user-access-control-zoho-people
- **Permissions:**
  - Per form: records (My, Reportee, All × View, Edit, Add, Delete), fields, import and export, tabular sections.
  - Function-based permissions per role (employee tree, delegations, search, API and others).
  - Scoped service Administrators by module, settings, data, form and location.
  - Applicability groups: dynamic criteria, but currently usable only in HR-process permissions.
  - Consolidated admin-permissions view (Mar 2026).
- **Activity Log:** Operations > Data Administration > Activity Log.
  - Covers customisation, permissions (with view history, May 2026), record add, edit, bulk, import and export, backups, templates, files, blueprints, e-sign config, onboarding and payroll-integration config.
  - **Retained 6 months.** CSV export.
  - Per-record Audit History is available from the record ellipsis.
  - Source: KB/operations/data-administration/articles/activity-log-zoho-people
- **Recycle Bin:**
  - Custom-form records and employee records can be restored. Leave, attendance and performance records cannot.
  - Default retention 30 days, configurable in months (years in the Japan data centre).
  - Japan only: automatic deletion of employee records.
  - Source: KB/operations/data-administration/articles/recycle-bin-zoho-people
- **Data Backup (Enterprise):** run now, weekly, fortnightly or monthly. Password-protected email link. Max 5 per month; the last 7 can be downloaded. Excludes attendance and timesheets. SharePoint backup target on request (Feb 2026).
- **Sandbox (Enterprise):** "Configuration" or "Configuration + Data" (first 30 records per form). Change Tracker lets admins select which changes to deploy. Org-structure actions are blocked inside the sandbox. Source: KB/operations/data-administration/articles/sandbox
- **Other security and branding:**
  - IP and Geo restrictions; encryption; HIPAA (ePHI fields).
  - Email authentication (DKIM/DMARC, Jun 2025).
  - Domains and rebranding; login page branding (2025).
  - Accessibility controls (Feb 2026).

## 17. Reports and analytics

- **Built-in report scopes:** My, Team and Organization. Access is set per section, service or report, and per role. Favourites. Report Scheduler emails reports to users, roles, departments or groups.
- **Employee Information reports:**
  - Dashboard: headcount, additions and attrition with year-on-year change; widgets show the top 30 only.
  - Headcount, Addition trend, Attrition trend, Diversity (experience, age, gender), Distribution (department, designation, stream, location), Experience-wise exit, Career History (group-based view permission), EEO-1 (US only).
  - Source: KB/reports/articles/employee-information-reports
- **Other reports:** Files reports (personal uploads, acknowledgement, consent receipts), HR Help Desk (5), onboarding reports.
- **Analytics (built on Zoho Analytics):** chart and summary reports from a source form, user filters, sharing to users, departments, roles or locations, export.
  - **Single "Analytics owner"**: reports break if that person leaves without handing over.
  - No daily sync for attendance. Not available for the Performance service.
  - Source: KB/reports/articles/analytics-in-zohopeople
- **Advanced People Analytics** (Zoho Analytics add-on) includes "Ask Zia" for natural-language reports (May 2025).
- **Not found:** a native pivot or tabular custom report builder inside People. Reviewers say custom reports need Zoho Analytics.

## 18. Integrations

- **Zoho:** Recruit, Mail, Vault, Sign, Invoice, Books, Projects (sync and error summary), CRM, Directory (IAM), Cliq, Advanced People Analytics, Payroll.
- **Third party:**
  - Google Workspace: users, Drive, holidays to Calendar.
  - Microsoft 365: users, leave calendar, approvals; Outlook calendar for LMS; SharePoint backup; Teams bot.
  - Slack, WhatsApp, Zapier, QuickBooks, Xero Payroll (UK and AU), Xoxoday.
  - Indian payroll: greytHR, Paybooks. Multiple payroll integrations by location or employee type (Aug 2025, on request).
  - SFTP with SSH keys.
  - REST API.
- Source: KB/marketplace/zoho-integrations and KB/marketplace/third-party-integrations

## 19. Zia AI (May 2026 relaunch)

- **Enable:** Settings > Zia, plus terms. On for Admin only by default; other roles are granted access per role. Answers follow the user's permissions.
- **Channels:** web (Home > Zia, voice input), mobile, Teams, Slack, Cliq. Multilingual, follow-up questions, charts.
- **Configuration:** custom instructions. **BYOK** with gpt-4.1, gpt-5.4 (and mini versions), claude-haiku-4-5 and claude-sonnet-4-6.
- **Data:** sent to a Zoho-hosted LLM. Zoho says sensitive, protected and ePHI data is not shared.
- **Pricing:** metered by tokens; paid plans include free credits. Not available in every region.
- **Core HR functions:**
  - Profile lookup; reporting lines; headcount and new joiners; tenure, probation and contract status.
  - Expiring PAN or passport; missing visas and contracts.
  - Recent manager changes; exits and notice periods.
  - **Data quality:** missing fields, wrong manager mapping, duplicates, profiles not updated for 6 months.
  - Attrition risk, anomaly detection, successor suggestions.
  - Admin requests to change manager, dependents or location; bulk deactivation of exited employees.
  - Onboarding: add or trigger a candidate, resend the invite, mark complete, reopen.
  - Files: policy summary, OCR auto-fill, mail-merge generation.
  - Help desk: raise, reclassify, reply, SLA reports.
  - Source: KB/zia-zoho-people/articles/zia-prompts and KB/zia-zoho-people/articles/zia-chat-bot-zoho-people

## 20. Plans and pricing (roundup, mid-2026)

- **Outside the US (per user per month, annual):**
  - Essential HR $1.25: onboarding, offboarding, leave, reports, Zia.
  - Professional $2: attendance, timesheets, shifts.
  - Premium $3: performance, compensation, engagement, advanced analytics.
  - Enterprise $4.50: help desk, LMS, sandbox, specific roles, backups.
- **US:** Essential HR $3, Workforce, Talent, Enterprise $8.
- Minimum 5 users; free tier up to 5 users.
- Source: thrivea.com/blog/zoho-people-review-2026. Zoho's pricing page returned 404 to the fetcher.

## 21. 2025-2026 additions (core HR only)

- **2025:**
  - Offboarding module; localization; Employee ID rules.
  - Salary revision letters (Writer); workflow logs with retry.
  - Global variables; login branding; WhatsApp and Slack integrations.
  - Help Desk operations tab and SLA report.
  - Retrigger onboarding; org-file consent.
- **2026:**
  - Feb: org-file expiry reminders; SharePoint backup; accessibility controls.
  - Mar: consolidated admin-permissions view.
  - Apr: offer and appointment letters.
  - May: Zia AI; permission change log.
  - Jun: Recycle Bin restore for employees; HR-process follow-ups; transfer of exiting employees' approvals.
  - Jul: HR-process field repository; exit Documents tab.
  - Aug: resignation approval and TAT settings.
  - Sep: physical signature; I-9 and W-4; exit flows for termination and deceased; partial masking; HR-process checklists; mobile screenshot block.
  - Oct: candidate field review and timeline; withdraw and approve letters; auto status on resignation; reopen clearances; HR-process custom actions; fixed system field mapping.
- Source: zoho.com/people/whats-new.html. The page was truncated before early 2025.

---

## Strengths

- Very broad configurability without code: forms builder, rules, lookups, formula fields, custom buttons, checklists, Deluge functions, webhooks, schedulers, and a sandbox with selective deploy.
- Strong governance on field data:
  - Per-field encryption, Personal Data and ePHI flags, masking (partial too), password-protected exports.
  - Audit always on for new accounts.
  - Activity log with permission history.
- HR Process is a solid generic transition engine:
  - Covers any key or secondary field with approvals, effective dating and career history.
  - Effective-dated holiday switching on location change.
  - It locks direct edits so every change is audited.
- Offboarding is now mature:
  - Exit flows by criteria, clearance owners with time windows, reopen.
  - Exit interview pools, Writer letters.
  - TAT and auto-approve rules, auto status change, approval hand-over, login auto-disable.
- Candidate portal pre-boarding with field-level review, a timeline, physical or e-sign, offer and appointment letters with approvals and withdraw.
- Compliance nudges: mandatory acknowledgement and consent that blocks access after the deadline; file expiry reminders.
- Approvals engine: 10 levels, many approver types, TAT, cancellation flow, forward, approve all levels, delegation.
- Wide channel reach (Slack, Teams, WhatsApp, Cliq, mobile) and Zia with BYOK. Very low price.

## Weaknesses and complaints

From the docs (gaps we checked):
- **No native probation or confirmation**, no temp-to-permanent conversion, **no rehire flow** (same-email rehire was blocked per the community), no asset module linked to clearance, no native F&F (left to payroll). Source: community thread "Gaps in Core HR Functionalities".
- Departments sit outside the entity/BU/division structure. Applicability groups work only for HR-process permissions.
- Help desk has no anonymous or confidential case type.
- Letter templates are locked to one form, cannot be cloned across forms, and use mail merge credits. There is no employee self-request letter flow.
- Hard limits:
  - 5 MB file uploads; 1 GB personal storage per organisation.
  - 120-day portal expiry; 25 exit flows; 15 clearance forms.
  - 10 encrypted fields on the Employee form.
  - 6-month activity log; backups only on Enterprise and capped at 5 a month.
- Exports are unmasked.
- Analytics depends on a single owner and breaks when that owner leaves. Custom reporting needs Zoho Analytics.
- Only one e-sign provider at a time. Zoho Sign Enterprise is needed for onboarding e-sign.
- Many features are "on request" through support: offer letters, partial masking, SharePoint, multiple payroll, EEO-1 outside the US.

From reviews (G2 about 4.4/5, ~425 reviews; Capterra about 4.4/5; Software Advice 4.4/5, 389 reviews; read through search snippets and roundups):
- Steep learning curve, many settings, cluttered or dated navigation. TrustRadius called the UX confusing and harder than other Zoho apps.
- "Limited customization" is the top G2 complaint (performance and leave).
- Custom reports take effort or need Zoho Analytics. Reporting is basic.
- Mobile app is slow, lacks web features, has no offline capture, and biometric login fails.
- Support speed varies. Premium support and phone cost extra below Enterprise. No weekend support.
- Notifications and email triggers are sometimes inconsistent. Bugs disrupt use. Lag at scale (month-end).
- Payroll is a separate subscription. US tiers split features, which pushes customers to Enterprise.
- Org tree shows little detail and has display bugs (community).

## Ideas for YukthiX

1. **Native probation and confirmation module:**
   - Probation end date from a policy (by designation, grade or entity), reminders to the manager.
   - Confirm, extend or terminate with approval.
   - Auto confirmation letter with e-sign, status change and leave-policy switch.
   - This is a clear Zoho gap.
2. **Native rehire:**
   - Detect a returning person by PAN, Aadhaar or email.
   - Reopen the old record with prior service history, an eligibility flag from the exit, and a choice to continue or reset tenure.
3. **Clearance tied to assets:** clearance items generated from assets assigned to the employee, with live status. Offboarding hands an F&F packet to payroll (LWD, leave encashment, recoveries) in the same product.
4. **HR Process / transfers:**
   - Match Zoho: effective dating, career history, holiday calendar switch, lock on direct edits.
   - Go further:
     - Applicability groups usable everywhere.
     - Bulk transfer preview.
     - Promotions tied to compensation revisions in one transaction.
5. **Letters:**
   - One letter engine across all forms, with a company letterhead.
   - **Employee self-request letters** (bonafide, address proof, experience) with approval and an instant PDF.
   - No per-letter credits.
6. **Acknowledgement and consent with access gating:** copy Zoho's mandatory-by-date pattern. Add email and WhatsApp reminders and an escalation to the manager. Zoho only uses a login pop-up.
7. **Confidential help desk cases** (POSH and grievance categories) with restricted agent visibility and an anonymous option. Keep per-category SLA with business-day calendars and multi-level escalation.
8. **Masking:**
   - Mask in exports too, with a reason-for-reveal log.
   - Encryption and masking limits set as company policy, not hard caps. This fits our "policy is configurable" rule.
9. **Audit:** keep the activity log longer than 6 months (configurable per company, for statutory needs). Allow restore for every record type, not only custom forms.
10. **Analytics without a single owner:**
    - Built-in report builder (we already have report-builder-design.md).
    - No dependence on one owner.
    - Headcount, attrition and diversity included out of the box.
11. **Ask YukthiX parity with Zia:**
    - Data-quality checks (missing fields, wrong manager, duplicates, stale profiles).
    - Expiring ID and visa alerts.
    - Candidate onboarding actions.
    - Policy summaries and OCR auto-fill from ID documents.
    - Answers always scoped by RLS and permissions.
    - Sensitive and ePHI fields never sent to the model.
12. **Onboarding:**
    - Candidate portal with field-level send-back for correction and a timeline. Zoho only added this in Oct 2026; ship it on day one.
    - Add buddy assignment and IT provisioning tasks, which Zoho lacks.
    - Make the portal expiry a company setting (Zoho caps it at 120 days).
13. **Structure:** let departments live under entity, BU or division optionally. Zoho users find detached departments limiting for multi-entity Indian groups.
14. **Org chart:** richer cards (photo, role, location, contact, open roles), configurable fields, export.
15. **Avoid "on request" features:** expose every toggle in Settings with a sensible default.
16. **Clarity of UI:** Zoho's biggest review complaint is clutter and a learning curve. Use a guided setup checklist and fit each page to the screen. This matches our no-page-scroll and build-from-kit rules.

Not checked: Zoho's official YouTube channel; the full text of G2, Capterra and Reddit reviews (403 errors, and no Reddit threads were found); the Alumni and Employee pages, which rendered empty; the import row limit; and Zoho's pricing page (404), so pricing comes from a third-party roundup.
