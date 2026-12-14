# Keka: Core HR / People, deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins or forms were used.

## Method and sources
- **Help centre.** The pages at help.keka.com (`/admin/...` and `/hc/en-us/articles/...`) sit behind a Zendesk sign-in or a Cloudflare 403. The public Zendesk Help Center API (`https://help.keka.com/api/v2/help_center/en-us/articles.json`) does work. It returned all **2,435 articles in 278 sections** as of 14 Dec 2026.
  - **628 articles were in scope** and all of them were read. They cover:
    - every Core HR section and the Core HRMS FAQs;
    - People-related feature updates from 2025 and 2026;
    - the employee guide for Core HR;
    - the Mobile app sections Overview, Profile, My Team and Inbox;
    - the Manager Inbox;
    - the Keka AI section;
    - Payroll's Full and Final FAQs;
    - Hire's Offers & Preboarding;
    - Job Architecture;
    - the Video Academy Core HR pages (many of these are stubs that only embed a video).
  - Each bullet group cites its source. A bare number such as `39946630255761` is a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`.
  - "Upd" is the date the article was last updated, not the release date.
- **[marketing]** marks a keka.com product page. These are vendor claims that I did not verify.
- **[review]** marks review-site material. G2, Capterra, GetApp, Software Advice and Gartner all returned HTTP 403, so these points come from search snippets and the SoftwareSuggest review page. No Reddit threads turned up in search.
- Navigation paths are written as the help centre gives them (Org > Employees > ...). The left nav is: Home, Me, Inbox, My Team, Org (Employees, Org Structure, Documents, Onboarding, Exits, Assets, Dashboard, Planning, Job Architecture), Global Settings.

## Quick map of the People module
- **Org > Employees:** directory, organisation tree, Logins, Probation, Contingent staff and contract workers, Private Profiles, Profile Changes (an approval queue), and Settings. Settings covers profile layout, field permissions, ID card, employee number series, job titles, timeline and dotted-line manager.
- **Org > Org Structure:** legal entities (with authorised signatories and bank details), business units, locations, departments with sub-departments, cost centres, pay grades and bands.
- **Org > Documents:** Organisation Documents, Employee Documents, Document/Letter Templates and the Clause library.
- **Org > Onboarding:** Preboarding, New Joiners, Onboarding Tasks, Task Templates, Background Verification, Form I-9 (US), Past Offers, and Settings (offer templates, candidate portal).
- **Org > Exits:** Exit Process (Under Review, Exits in Progress, Exited Employees), Exit Settings, Task Tracking and Templates, Exit Survey, and Bulk Actions.
- **Org > Assets**, **Org > Dashboard** (Summary, Analytics, Employee Reports, Audit Logs), **Org > Planning** (headcount), and **Org > Job Architecture**.
- **Global Settings:** Roles & Permissions (User Roles, Implicit Roles, Visibility, Business Partners, Users), Communications (Event Triggers, Email Digest, Email Settings), Data Imports, Integrations & Automation (Authentication, API Access, Data Automation/SFTP), Kiosk Management, and Keka Account & Billing.

---

## 1. Employee records and profile

### Updating employee details
- Two categories: Personal Details (DOB, mobile, father's name, Aadhar, PAN...) and Job Details (employee ID, department, reporting manager, location).
- Individual: search bar/employee directory > profile > relevant tab (About, Job Details, Profile) > for contact: Profile tab > Contact Details card > Edit > Save. Most profile updates need approval before showing. Bulk update option exists (see bulk job details).
- Rule: mobile number stays tied to an employee even after exit; cannot be reused for another employee (check this when add/update errors).
- Src: https://help.keka.com/hc/en-us/articles/39946629892881-Updating-employee-details-in-Keka (2026-12-03)

### Employee profile (management, tabs, job title change)
- Open: top search bar > employee name. Tabs: About, Profile, Job, Time, Documents, Assets, Finances, Expenses, Performance.
- Profile tab shows profile completion % and highlights mandatory fields (red: First Name, Last Name, Gender, DOB, Nationality). Cards: Primary Details, Contact Details, Addresses, Experience, Education, Identity Information; Edit per card then Update.
- Identity Information card > Add Details > Document Type (PAN, Aadhar, Voter ID, Driving License, Passport) > details + upload file > Save.
- Change job title with effective date: Job tab > Edit icon next to job title > Change Job Title > pick new title + effective date > Update; banner shows in Job Details.
- Field permissions: Org > Employees > Settings > Employee Profile Layout > three dots > Manage Field Permissions > confirm work location > Continue > per field: mandatory, visibility/edit permissions, approval required > Save. Profile cards customise: Employee Profile Structure > Customize > Edit icon, drag cards > Publish changes.
- Tip: keep profile completion above 90%. Limit: cannot bulk update employee profile details.
- Src: https://help.keka.com/hc/en-us/articles/39946786383889-Managing-Employee-Profiles-on-Keka-HR (2026-10-28)

### Digital ID card settings
- Path: Org > Employees > Settings > ID Card. Edit Settings > toggle enable/disable Digital ID Cards (disabling hides for all) > Save.
- Fields on front/back: tick/untick (Employee Number, Department, Email...), drag handle reorder; up to 2 custom fields (+ Add Custom Field, from predefined options; for internal codes/project tags); Upload Company Logo (max 150x50 px); Custom Text on back toggle (default "Glad to have you with us! Time to achieve great things together."; pencil to edit). Save; takes effect immediately.
- Src: https://help.keka.com/hc/en-us/articles/39946699709329-Managing-ID-Card-Settings-in-Keka (2025-12-18)

### Organization & employee records
- **Invite employees**: add employee Step 1 Basic Details with work email > "Invite employee to login"; later Invite / Resend Invite from profile (**work email required; personal email not enough**); bulk: Org → Dashboard → Summary → Quicklinks → Bulk Operations → Bulk Invite Employees (filters Department, Location, name/job title; only employees with work email). Employees without work email: profile > **Generate Password** (auto or manual; shows username/password for admin to share); later Reset Password (39946778598161).
- **Employee timeline**: cannot be disabled or hidden entirely; control visibility: Org > Employees > Settings > Timeline > Change Visibility > choose users/roles per event > Save Visibility Settings (52225106357265, Upd 2026-10-23).
- **Digital ID card**: Org > Employees > Settings > ID Card tab > Edit Settings > enable/disable toggle, edit ID card fields, Save (39946707855249). Organization address on ID card comes from employee's **Location** (Org → Org Structure → Location edit; auto-updates all cards) (39946839562129).
- **Employee custom fields mandatory**: Org > Summary > Quicklinks > Employee Custom Fields > Profile page, choose location > Customize > confirm work location > edit icon on section > tick Required Field > Done > Publish changes (per work location) (39946691316881).
- **Org info**: Global Settings > General > Org Info: Company Logo (max 100x60 px, PNG/JPG/JPEG/BMP, 20 MB) and Background Image (same formats, 20 MB) (52872235262353, Upd 2026-11-11); Short Name on General Info page shown next to settings icon on top bar for all employees (39946664334353).
- **Org structure**: Org > Org Structure > Pay Grades / Bands — Pay Grade = compensation level, Band = job/career level (53676562509713, Upd 2026-12-03). Multiple pay groups per legal entity allowed (differ by pay cycle dates, frequency, employee type); legal entity selected at pay-group creation and **cannot be changed afterwards**; employee pay-group assignment under Payroll > Payroll Admin > Operations > Employee Pay Group Details; moving an employee affects future salary revisions and PT/ESI/TDS overrides (52908191531665, Upd 2026-11-17).
- **My Team > Summary** tab shows only activity-based data: members who submitted Leave, WFH or On Duty in current month; others won't appear (39946839640209).
- **Bulk import addresses**: Global Settings > Data Imports > Employees category > Employee Address > "Click here to Import New Data" > select work location > Excel template > Upload Excel File; auto-reflects in profiles (39946663361425).

## 2. Custom fields and profile layout

### Customising employee profile layout/cards
- Path: Org > Employees > Settings > Employee Profile Layout > Customise (confirm work location > Continue). Drag icon rearranges header key fields; Remove icon; +Add field; per-card edit icon to edit/add fields; drag cards to reorder; +Add New Card; Publish Changes to save.
- Src: https://help.keka.com/hc/en-us/articles/39946782805777-Customizing-Employee-s-Profile-Cards (2025-12-17)

### Profile photo field permissions
- Intended for e.g. blue-collar workforce; assignable to employees and managers. Options: Can View; Can Update; Approval Not Needed (auto-approved); Need Approval from Manager or HR Admin; Need Approval from HR Admin.
- Set: Org > Employees > Settings (Employee Profile Layout) > three dots > Manage Field Permissions > Continue (work location) > under employee profile header find Profile Image > pencil > adjust > Save.
- Review: Org > Employees > Profile Changes > list awaiting approval > Actions > Verify > Approve or Reject (reason required on reject).
- Src: https://help.keka.com/hc/en-us/articles/39946717777425-Updating-Profile-field-permissions (2025-12-17)

### Employee profile fields, privacy, custom fields
- **Hide profile field from other users**: Org > Dashboard > Summary tab > Quick Links > Employee Custom Fields > demo employee profile opens > on any card click Customize > Continue > in Customize Card window find field > Edit > set visibility "Hidden for Everyone" > Save > confirm "These changes will apply to everyone in the organization" Save > Publish changes. Fields with a star are system fields, cannot be modified. (visibility is org-wide per field, not per viewer) [39946688026385, upd 2026-05-14]
- **Edit/delete custom field**: Org > Dashboard > Summary > Quicklinks > Employee Custom Fields > pick Country for viewing > Customize > Continue. Minus icon removes field; Edit changes field name, type, permissions; +Add Field adds; bin icon deletes custom field; Done; Publish Changes > "Yes, proceed". Custom fields can be on profile OR job details and have per-field permissions. Country-specific profile views. [39946618229777, upd 2026-05-08] (also stub 39946899952145)
- **Bulk upload/update custom fields**: Org > Dashboard > Summary > Quicklinks > Bulk Operations > Import Employee Custom Fields. 3 steps: download Excel Template (placeholders for custom fields), fill, Upload Excel File. [39946622521873]
- **Private profiles**: Org > Employees > Private Profiles section. Add via "Add employee to hide" search; remove via search + Delete icon, or select several > "Remove from Private list" > Confirm. Private profile details are not shown on the ORG wall on birthday/anniversary. [39946617176977, upd 2026-12-03]
- **Edit primary details**: global search > profile > Edit in Primary Details: Name, Gender, Date of Birth, Marital Status, Blood Group, Physical Handicap status > Update. [39946574436369]
- **Change employee name + payslip**: Edit Primary Details > Name > Update. Payslip does NOT change automatically; must process payroll for upcoming month (Payroll > Run Payroll > scroll > Process Payroll). Already-finalized payroll months are not changed; name appears only in future cycles. [39946498519697]
- **Change work email**: profile > Contact Details > Edit > edit icon above work email > Change Email window (enter + confirm new) > Update > Update again. [39946558358289]
- **Edit employee number**: profile > Job > hover Employee Number > pencil > choose "Correction of Data" or "Employee Number Change" > New Employee Number + comment > Update. [39946559886737]
- **Employee number series**: Org > Employees > Settings > Employee Number. Default series exists; Edit icon (Actions) lets you change Name, Description, Prefix, Digits in Number, Suffix, Next Number, preview, Status Active > Update. +Add New Series for more series. Numbers auto-generated; can still be added manually. [39946565641745]
- **Edit date of joining**: profile > Job > edit icon beside Date of Joining (Job Details) > choose "Correction of Date" (does NOT appear on timeline) or "Date of Joining Change" (appears on timeline as historical change) > new date + mandatory note > Update. Used for rejoin, inter-company transfer, error fix. [39946554102673]
- **Change worker type**: profile > Job > edit icon by Worker Type > "Correction of Data" or "Worker Type Change" (timeline) > pick new worker type + Time Type (Full-time/Part-time) > Update. Examples intern>permanent, part>full time. Worker types configured separately. [39946559687185]
- **Edit job details generally**: search > Job tab > hover field > pencil > Update (e.g. Time Type under Job Details). [39946829958161]
- **Job title change with effective date**: profile > Job > edit icon next to job title (Job Title - Primary) > "Change Job Title"/"Job Title Change" > new title + Effective From date (+ Note) > Update. Banner in Job Details shows new title and activation date. Use to align with promotion letters/transfers. [39946584888721; 39946780804241; 39946523126545]
- **Bulk update job titles**: Org > Dashboard > Summary > Import Employee Job Details > Download Excel Template > choose All Employees or Only Group of Employees (filters) > update Job Title column via dropdown > upload > review Column Mapping > Continue > Complete. [39946523126545]
- **Job details change history**: profile > Job > History icon beside Job Details heading > Change History window (searchable). Job details (Employee Number, DOJ, Job Title) affect salary structure, leave balances, payroll. [39946666491921]
- **Add job title master**: Org > Employees > Settings > Job Titles > +Add Job Title: name (required), description (optional), Experience Required in years (optional) > Save; available for assignment immediately. [39946691940497]
- **Employee timeline**: global search > employee > About tab > Timeline: date-wise log of DOJ, probation status changes, project assignments etc. [39946569433233]
- **Bulk import previous work experience**: Global Settings > Data Imports > Employees > Employee Previous Experience > "Click here to import New data" template > fill > Upload Excel File (Upload Instructions given); shows in profile Summary. [39946572377745]
- **Employee signature**: profile > Documents > Signatures folder > + Add Signature > attach file > add. [39837698946449]
- **Give personal feedback**: profile top icon "Give Personal Feedback" > Feedback text, optional Add Attachment, optional Project and Core Value > Submit. Alternative: profile > Performance > Continuous Feedback > Feedback > Give Feedback. [39946565038737]
- **Digital ID Card fields**: Org > Employees > Settings > ID Card tab: tick/untick fields (Employee Number, Department, Email...), drag reorder (six-dot handle), +Add Custom Field from predefined list - max 2 custom fields > Save. [39946642768017]
- Stub articles (no content in this chunk, titles only): Customizing Employee's Profile Cards (39946885065873), Managing Employee Profiles video (39946875855633), Profile Field Task Templates (39946891829009, upd 2026-10-13), Importing financial information in bulk (39946878332689).

## 3. Org structure (entities, locations, departments, BUs, grades, worker types)

### Worker type & employment period validations (Upd 2026-04-08)
- Worker type change blocked if payroll already processed; new effective dates can't overlap existing employment periods; corrections only when payroll not run. Contingent->Contingent or Contractor->Permanent auto-creates new employment period. Last 2 years of employee history migrated to employment-periods framework. Rejoining validated against previous exit dates; rejoin wizard renamed "Rejoin exited employee - <Employee Name>". Legal entity changes restricted after payroll (rollbacks separate); multiple pre-payroll updates tracked. Imports/bulk updates now validate effective dates (overlaps, backdated, payroll-processed periods flagged/blocked). UI call-outs warn when history may be overridden.
- Src: 43778050649745

### Org structure setup (overview)
- Org structure = Legal Entity > Business Units > Locations > Departments (typical). Setup path: Keka Setup > Core HR Setup > Organisation Setup > Add Legal Entity (Establishment ID + key info) > after save "Add Organization's Structure" > Setup Organization Structure page: choose single or multiple business units, enter BU Name, pick associated Legal Entity, Save. Locations: Setup > + Add Location > fill details > Add.
- View/manage later: left nav Org > Org Structure tab (departments, locations, etc.).
- Src: https://help.keka.com/hc/en-us/articles/39946699284625-Setting-up-the-organizational-structure (updated 2025-12-21)

### Legal entities
- Path: Org > Org Structure tab > Legal Entities > Add Legal Entity. Fields: Country (dropdown; sets currency), Logo (max 600 KB, 100x60 px), Entity Name (internal), Legal Name (per incorporation docs), Company Identification Number, Date of Incorporation, Type of Business, Sector, Nature of Business, Complete Address. Click Add.
- Unlimited entities; one subscription can hold multiple; each entity can use a different currency (from country); all financial transactions use the entity's currency; logo branding is per entity and shows on employee docs (payslips, offer letters, forms).
- Authorized Signatories tab (select entity > Authorized Signatories > Add Authorized Signatory): Signatory Name, Designation, Email, Father's Name, Address > Add Signatory. Multiple per entity.
- Bank Details tab (entity > Bank Details > Add Bank Detail > fill > Save): needed to enable payroll and expense processing for that entity's employees.
- Edit: Legal Entities page > select entity in left pane > three dots > Edit > Update Legal Entity window > Update. Delete: three dots > Delete > Confirm; only allowed when no employees assigned (reassign first).
- Troubleshooting: Add button disabled = mandatory fields missing; logo upload fails = size >600 KB or not 100x60.
- Src: https://help.keka.com/hc/en-us/articles/39946713769617-Adding-and-modifying-legal-entities (2025-12-21)

### Locations
- Path: Org > Org Structure > Locations tab. Lists all locations; can assign a Location Head (search employee).
- Add individually (Add Location): Name, Group Email (reach everyone at the location), Timezone, Full address (Country, State, Address, City, Zip Code), Description (optional). Click Add.
- Bulk import: Locations screen > Import Location > choose country > Download the Excel Template > fill > Upload Excel File > Match Columns screen (verify mapping, esp. if not using template) > Continue > Preview Data (errors shown; fix and re-upload) > Complete > Confirm. Mandatory columns: Location Name, Timezone, Country, State, Address Line 1, City, Zip Code. Import can only ADD new locations, cannot update existing ones.
- Limits: an employee cannot have multiple locations; no sub-locations supported.
- Src: https://help.keka.com/hc/en-us/articles/39946667398929-Adding-and-modifying-locations (updated 2026-09-10)

### Cost centres
- Purpose: track/allocate costs of units that incur costs. Path: Org > Org Structure > Cost Centre tab > +Add Cost Centre > name + description > Add.
- Assign a head (called "Business Unit Head" in the article) from Cost Centre screen by searching an employee (after employees exist).
- Edit: three-dot icon in Actions column > Edit (name, description etc.) > Update. Archive: three dots > Archive; archived centres inactive for operations but data kept and viewable.
- Src: https://help.keka.com/hc/en-us/articles/39946692843665-Adding-and-modifying-cost-centres (2025-12-18)

### Business units
- Path: Org > Org Structure > Business Unit tab > +Add Business Unit > name + description > Add.
- Assign BU Head: Business Unit screen > find BU > search employee > Assign.
- Add employees to a BU: (a) bulk: Business Unit section > Bulk Assign Employees > follow upload instructions; (b) individual: employee profile > Job tab > Organization section > pencil icon > choose BU.
- Edit: select BU in left pane > three dots in Actions > Edit (name, description, group email) > Update. Archive: three dots > Archive > confirm. Cannot archive/delete a BU with employees assigned (reassign first).
- Src: https://help.keka.com/hc/en-us/articles/39946741874961-Adding-and-modifying-Business-Units (2025-12-17)

### Departments and sub-departments
- Path: Org > Org Structure > Department tab > +Add Department > Name + Description > Add.
- Assign Department Head: Departments screen > select dept > search/assign employee; optional group email for the whole department.
- Sub-departments: open a department > Add button (e.g. Channel Sales/Inside Sales under Sales); used for reporting/performance management.
- Edit/Archive: select dept in left pane > three-dot icon > Edit (name/description) or Archive. Cannot archive a department that still has employees.
- Src: https://help.keka.com/hc/en-us/articles/39946718212881-Adding-and-modifying-departments (2025-12-17)

### Pay grades
- Path: Org > Org Structure > Pay Grades tab > Add Pay Grade > name + short description > Add. Edit via Edit icon, delete via Delete icon (permanent). 
- Limit: Pay Grades and Pay Bands cannot be bulk-assigned to employees.
- Src: https://help.keka.com/hc/en-us/articles/39946770299537-Adding-and-editing-Pay-Grades (updated 2026-11-27)

### Pay bands
- Path: Org > Org Structure > Bands tab > Add Band > name, salary range, description > Add. Edit/Delete icons in Actions column. Cannot delete while active employees assigned (reassign first).
- Src: https://help.keka.com/hc/en-us/articles/39946613103633-Adding-and-modifying-Bands (2025-12-18)

### Worker types (contingent staff)
- Create: Org > Employees > Contingent Staff (under Employees tab) > Worker Type > Add Worker Type. Fields: name, short description, optional checkbox "Set a minimum and maximum contract duration" (units: days, weeks, months, years). Add.
- List shows headcount per type and min/max duration. Edit via three-dot > Edit > Update; Delete via three-dot > Delete; cannot delete while employees assigned (move them first).
- Src: https://help.keka.com/hc/en-us/articles/39946693118353-Creating-Managing-Worker-Types (2025-12-17)

### Contract workers
- Mark as contract employee by choosing Worker Type when adding an employee. View: Org > Employees > Contract Employees tab (dashboard). Search bar; three dots near search > Show Column Filters; Download icon exports data.
- Columns/details: contract type, department, location, start/end dates, extension history, current contract status.
- Row Actions (three dots): View Details; Change Contractor Type (update/correct type); Extend Contract (only when status = Completed); Convert to Permanent Employee; End Contract and Initiate Exit (Exit Reason dropdown, Termination Reason, Effective Date, Last Working Day, Initiate Exit).
- Src: https://help.keka.com/hc/en-us/articles/39946752841361-Managing-Contract-Workers (2025-12-17)

### Worker type and employment period validations (new, 2026-04-08)
- Worker type changes blocked if payroll already processed; new worker-type effective dates cannot overlap existing employment periods; corrections only when payroll has not run. Contingent->Contingent or Contractor->Permanent auto-creates a new employment period.
- Employment periods: last 2 years of employee history migrated to the employment-periods framework; rejoin validated against previous exit date (no overlap); rejoin wizard renamed "Rejoin exited employee - <Employee Name>".
- Legal entity changes restricted after payroll (rollbacks handled separately); multiple pre-payroll updates tracked for history.
- Imports/bulk updates now validate effective dates: overlaps, backdated changes and payroll-processed periods flagged or blocked; worker type corrections blocked if payroll processed. UI call-outs warn when changes may override history.
- Src: https://help.keka.com/hc/en-us/articles/43778056810641-Worker-Type-Employment-Period-Validations (2026-04-08)

### Org structure / Org dashboard
- **Business unit vs department** (definition only): BU = distinct segment by location/vertical/operation/product line; larger, own leadership/budget/resources, strategic. Department = functional unit (Finance, Sales, HR...) inside a BU or org, smaller, own manager/head. [39946687861393]
- **Archive department**: Org > Org Structure > Departments > Active Departments > three dots > Archive > Confirm. Limit: all employees must be removed from department first. [39946591467665]
- **Department head**: Org > Org Structure > Department tab > choose department > Summary > Department Head field: type employee; Remove icon + Confirm to remove. [39946585579409]
- **Cost center**: Org > Org Structure > Cost Center > Add Cost Center: Name, Code, Group Email ID (optional), Description > Add. Assign in bulk: select cost center > Employees tab > Bulk Assign Employees > Excel template > Upload Excel File > match columns (ignore unwanted) > preview > Complete (also via Dashboard Quicklinks import). Assign individually: profile > Job > Organization section pen by Cost Center > select > mandatory note > Update. [39946522033041]
- **Legal entity**: Org > Org Structure > Legal Entities > + Add Legal Entity: Country, name, address, registration details > Add. Edit via three dots > Edit > Update. "Registration information" edit: logo + registration particulars; legal entity name, address, CIN, type of business needed for statutory forms. **Bank details** (under Legal Entities > Bank Details > Add Bank Details): Bank Name dropdown, Account Number, IFSC, Branch; optional Corporate ID, User ID, Alias ID; Save; pencil to edit. **CIN**: Org > Org Structure > Legal Entities > select entity > Options > Edit > Update. [39946521356049; 39946625506833]
- **Department-wise headcount**: Org > Dashboard > Analytics tab > "Headcount by Employment Type Across Department" (Full-time vs Part-time breakdown). [39946572196113]
- **Org tree download**: Org > Employees > Organization Tree > Download > PDF/PNG or CSV (FAQ); employee guide says PDF, image or CSV and "Expanded Tree" option captures expanded multi-level view. [39946562767121; 39946766647313]
- **My Team** (manager view): left nav My Team > Summary tab > list of department employees, toggle Direct Reports / Indirect Reports / Peers. [39946563189265]
- Stubs only: Org Dashboard Overview video (39946869929233), Business Units/Locations/Legal entities/Departments/Cost centres videos (39946882081937, 39946899266065, 39946882072465, 39946920682513, 39946907123857), Pay Grades video (39946905977617), Notice Period Settings video (39946882247057), Contract Workers video (39946880414225).

## 4. Org chart, reporting hierarchy, directory, visibility

### Org chart
- Download in expanded view (Upd 2026-08-24): ORG > Employees > Employee Directory > expand (+) icon on cards to chosen levels > Download on org chart page > "Expanded Tree". Download matches visible hierarchy; larger orgs = larger file; visibility depends on role-based access. Previously downloads showed collapsed/default view only. Src: 50141183686929, 50141213972369, 50141197218321

### Employee visibility settings
- Restrict who sees whom by Legal Entity or Business Unit. Path: Global Settings > Roles & Permissions > Visibility tab > Edit > Save Configuration > Confirm; effective immediately.
- Effect: employees only see/search/view activities of/download info for their own LE/BU. Privileged users exempt: access = scope of privilege union scope of visibility setting (privileged users defined in User Roles tab). Reporting managers and their reportees always mutually visible.
- Src: https://help.keka.com/hc/en-us/articles/39946693071249-Managing-Employee-Visibility-Settings (2025-12-18)

### Reporting hierarchy, managers
- **Reporting manager (individual)**: profile > Job > Organization card > Reports To edit icon > choose "correction of data" or "reporting manager change" > New Reporting Manager + optional note > Update. Reporting Manager is MANDATORY, cannot be blank; if none, set employee to report to themselves. Bulk change via Employee Job Details import. L2 manager is not assigned separately; auto = reporting manager of the reporting manager. [39946661531921, upd 2026-11-02]
- **Dotted line manager**: enable at Org > Employees > Settings > edit icon beside "Enable Dotted Line Manager" > tick > Update (applies to all employees). Assign: profile > Job > Organization panel > edit icon beside Dotted Line Manager > Correction of Data or Dotted Line Manager Change > New DLM, Effective From, Note > Update. Bulk via Import Employee Job Details. By default DLMs get same permissions as reporting managers; changeable at Global Settings > Roles & Permissions > Implicit Roles. [39946687688209, upd 2026-05-14]
- **Reassign team of exiting manager/admin**: Org > Exits tab > Exit Process > Exits in Progress > employee > Manage (Actions) > Team section > Edit > New Reporting Manager per member > Save. Team section appears when a Manager/Admin resigns; exit request must be accepted first; done by HR or Global Admins. [39946836583313]

## 5. Positions, job architecture, headcount planning

### Headcount planning
- Path: Org > Planning > Headcount Planning tab > +New Plan > "Create New Plan": business unit (if multiple), Plan Name, Plan Start Date, Plan End Date > Create Plan. Auto-loads departments, locations, job titles. Columns: Planned Count (you enter), Active Count, Pre-Joining (offer accepted not joined), Exit (in exit process), Hiring (open positions).
- Save (kept in Saved section) vs Activate (affects adding candidates to preboarding, adding employees, bulk employee import, job requisitions in Keka Hire).
- Notes: disabled job title excluded from Add New Row; Version History (three dots top right) with who/what and downloadable previous versions; Hiring count hidden if Keka Hire unavailable, Preboarding count hidden if Preboarding inaccessible.
- Manage: delete row = set planned value to 0, three dots > Delete Row; +Add New Row only in Unlocked/Saved state (duplicate combo message "Combination already exists"); modify active plan by unlocking (unactivated changes lost); Settings icon: changes only apply to new plans; Department always selected, Sub Department and Job Title toggleable.
- Permissions: View Workforce Plan, Manage Workforce Plan; both on by default for Global Admin and HR Manager; global only, cannot be scoped.
- Src: https://help.keka.com/hc/en-us/articles/39946779468945-Introducing-Headcount-Planning (2025-12-18)

### Job Architecture (Performance; Oct 2026)
- **Job titles/levels/tracks** (upd 2026-10-16; .../51982100608785-Managing-Job-Titles-Levels-and-Tracks-in-Job-Architecture): Org > Job Architecture > Job titles: Add job title (title, optional "Add business title", experience range, description + attachments, Skills required -> Add Skill) -> Save job title; edit/delete via icons (search bar + Department filter); delete confirm "Remove job title" - check employee/config mapping first. Page shows employee count (or "No Employees mapped"; view icon), departments of mapped employees.
  - Org > Job Architecture > Levels and Tracks -> "Setup levels & tracks": Levels: "Level starts from", Number of levels, Level prefix, "Set level names" toggle; preview; Next; Save as draft. Levels are NOT pay bands (bands configured separately by department/geography). Tracks: Name, Prefix, Start/End level, optional description, Add track, preview, Finish / Previous / Save as draft. MAX 4 tracks. Track examples: Individual Contributor, Management, Executive.
- **Job families** (upd 2026-10-16; .../51867011152529-Job-Architecture-Tagging-Job-Titles-to-Job-Families-Levels-and-Tracks): prerequisites: Job Architecture enabled for org (vendor says "share your details and our team will get in touch"), permissions, levels/tracks configured. Org -> Job Architecture -> Setup tab -> Job Families -> "Set up job families"; warning for unassigned titles with "Review & Assign" -> "Finish Mapping". Create: Manage job families -> Name, description, add titles (+Add or checkboxes -> Add job titles; Department filter/search) -> Save family. Each job title in ONE family only. Family tabs: Streams, Job titles, Activity; "Edit family details" -> Save Family.
  - Streams grid: levels across top, tracks below; slots like IC1, M1, E1; assign title via dropdown / "+ Add another job title"; card shows mapping code + employee count. MAX 3 job titles per track. Card menu: Change job title, Remove from stream, Add another job title.
  - Custom stream: "+ Add custom stream" -> name, pick global track, shows inherited level range -> Save; e.g. QA-Individual Contributor. Cannot delete a stream containing job titles (remove first, then Delete stream). Doesn't create a new global track.
  - Job titles tab columns: Job title, Employee count, Level, Track (dash if unmapped), Actions (Remove from family); filters Level and Stream + search.
  - Activity tab: timeline with timestamps, user, description; filters Today / Last 7 Days / Last 30 Days; search.
  - Delete family: remove all titles from tracks and family (Manage job families -> Save family), then Delete icon -> "Delete family" (permanently deletes family and its custom streams). Job Architecture adds structure without changing employees' existing titles.
- Oct 2026 release summary (.../52365294417553): same capabilities; each job title in one family; custom streams inherit track level range.

## 6. Adding employees and bulk import

### Adding employees (individual and bulk)
- Who: Global Admins and users with HRIS permission by default. Grant: Global Settings icon > Roles & Permissions tab > find role > Edit icon > Features > HRIS > enable "Add Employee" and "Bulk Add Employee".
- Entry: Org > Dashboard > Summary > Quick Links: "+New Employee" or "Add Employees in Bulk".
- Individual wizard (4 steps): 1 Basic Details (First/Last Name, Phone, Email) > Continue; 2 Job Details (Job Title, Joining Date, Reporting Manager, Legal Entity, Business Unit) > Continue; 3 Work Details (invite employee to log in, assign Onboarding Flow, Time & Attendance: Shift, Leave Plan, Weekly Off; Expense Policies, Overtime Policies, Attendance Number) > Save & Continue; 4 Compensation optional (Pay Group, Annual Salary, Salary Structure, Statutory Settings) > Finish or "Skip this Step". Skipped compensation later via Employee Profile > Finances. If Payroll not subscribed only Annual Salary captured.
- Bulk ("Import Employee Personal Details Wizard", 3 steps): Upload Template (download Excel, fill required fields highlighted red, Upload Excel File) > Match Columns (map via dropdowns; non-mandatory can be ignored; required must be mapped) > Preview Data (errors grouped by type; fix and re-upload) > Complete.
- Prerequisites that must exist: Legal Entities, Locations, Job Titles, Departments/Business Units (required fields). A candidate added as employee by mistake cannot be reverted/removed.
- Src: https://help.keka.com/hc/en-us/articles/39946620557969-Adding-a-new-employee (updated 2026-11-26)

### Bulk import / update employee job details
- Only Global Administrators can do it. Fields: legal entity, business unit, job title, department, location, reporting manager, dotted-line manager, policies, shift timings.
- Entry A: Global Settings > Data Import > Employee category > Employee Job Details > Import New Data. Entry B: Org > Dashboard tab > Bulk Operations > Import Employee Job Details.
- Steps: select country > Download Excel Template > choose All Employees or Only group of employees (filter by Date of Joining, Business Unit, Department, Location, Cost Center, Job Title) > fill (red columns mandatory; existing data updated, new added) > Upload Excel File > Match Columns > Continue > Preview Data (fix errors/re-upload) > Complete > Confirm. Only adds/updates, never deletes.
- Src: https://help.keka.com/hc/en-us/articles/39946598629009-Bulk-importing-updating-Employee-job-details (2025-12-18)

### Adding/removing employees & platform support
- **Remove employee / Initiate Exit** (upd 2026-11-27; .../39946780038289): initiated by employee, reporting manager, L2 manager, HR admins, or roles with permission; employee immediately enters notice period per assigned policy unless authorised user sets specific LWD. Individual or bulk (bulk covered elsewhere). Path: employee Profile -> three dots (top right) -> "Initiate Exit" -> reason for exit, whether discussion held (Yes -> summary required), resignation/termination reason, notice date, last working day (default per notice period or custom), rehire eligibility, comment, optional attachments -> Initiate Exit. Then approval (if needed) -> admin accepts resignation or retains employee -> exit process starts. Profile is retained for records, cannot be permanently deleted.
- **Disable login** (upd 2025-11-15; .../39946788850577): Global Search -> employee profile -> three dots -> Disable Login -> Confirm; access revoked immediately (for resignation, long absence, security).
- **Duplicate profiles** (upd 2025-10-22; .../39946862257937): merge NOT supported; duplicates are separate records; exit/disable duplicate, keep valid one, copy data manually; tip: strict checks on employee ID, email, PAN/Aadhaar; centralise profile creation.
- **Future-dated job changes** (upd 2025-10-22; .../39946832460049): at that date, job title/band/grade/reporting manager changes applied immediately on save, no scheduling (superseded in May 2026 by Lifecycle Automation / Future Effective Dates).
- **Temporary deactivation** (upd 2025-10-22; .../39946817315345): NOT supported (sabbatical, long unpaid/medical leave); account stays active unless exited; alternatives: restrict access/roles manually, use leave policies or LOP tracking.
- **Salary not received after payroll** (.../39946817440657): check HR/payroll that bank file was uploaded and transaction completed; allow bank cut-offs/holidays; raise support ticket with employee name, pay period, transaction reference, date processed.
- **Bank integration** (.../39946832526993): Keka does not transfer salaries; generates NEFT, RTGS, bank-specific CSV files (e.g. ICICI, HDFC, Axis formats); admin downloads, uploads to bank portal, authorises (token/OTP). No native API integration (ICICI Connected Banking, HDFC APIs) - use bank/middleware outside Keka; nothing auto-triggered.
- **Service status** (.../39946856178193): no public status page; planned maintenance emailed to registered admins; raise ticket to confirm outage.
- **Missing invoice/payment** (.../39946832375953): raise support ticket with transaction date, reference/UTR, amount, invoice number.
- **Feature requests** (.../39946847761809): via Support Portal or CSM; Product Team prioritises on customer impact, strategic alignment, technical feasibility; no public roadmap; updates via release notes, webinars, customer emails, Help Center.
- **Third-party integration failures** (.../39946832358801): Keka fixes its own side (wrong API call format, Keka server timeouts); vendor side (expired token/credentials, vendor endpoint timeout) = contact vendor; support helps locate fault.
- **Rocketlane portal** (.../39946773830801): customer implementation portal; magic link email -> "Get Started"; add name + profile icon on first login; sections: Home (tasks/approvals), Notifications, Project (Overview, Project Plan, Project Update, Form Responses, All Files, Shared Spaces), Project Settings.
- **Webinars** (upd 2026-12-02; .../45190670151185-Webinars): weekly Newbie series: Mon 11:00 Core HR weekly; Mon 15:00 PMS bi-weekly; Tue 11:00 Leave & Attendance weekly; Tue 15:00 Keka Hire bi-weekly; Wed 11:00 Payroll weekly. Themed Dec-2026 sessions 15:00: Exit Management (9, 18 Dec), Year-end Processing (15, 17, 23, 29 Dec), Run Payroll (24, 28 Dec).

## 7. Preboarding and onboarding (tasks, new joiners, offers)

### Preboarding & onboarding
- Preboarding phases: Before Offer Release, After Offer Release, After Offer Acceptance, Before Joining. Accepting offer marks Hired -> New Joiners -> Onboarding. Steps: Org > Onboarding > Preboarding (release offer) ; Org > Onboarding > New Joiners > select candidate > Initiate Onboarding > assign onboarding template/group by role/department/location. Typical tasks: document submission (PAN, Aadhaar, certificates, ID), BGV, policy acknowledgment, IT setup/asset allocation, handbook, manager intro, training scheduling. After tasks done and HR verifies, record added to Employee Database, status Active Employee. Src: 39946797210769
- Preboarding for Core HR-only customers (no Hire module): candidate portal, offer rollout workflows, pre-joining document collection, task/formalities tracking. Included in Growth plan; add-on for other plans. Src: 39946846921105 (Upd 2025-12-18)
- Initiate onboarding: Org > Onboarding tasks tab lists employees not yet onboarded; select via checkboxes (bulk; tip: same onboarding group) > Initiate Onboarding. "Skip Onboarding" marks "Onboarding Skipped" (for existing employees). Src: 39946653303441 (Upd 2026-05-07)
- Recruiter/candidate contact (Upd 2026-06-23): Org > Onboarding > Settings > Candidate Portal > Edit Portal > Reachout Configuration, "Who should candidates reach out to after accepting the offer?": (a) Let recruiters define contact per offer - offer-letter contact field visible+mandatory, portal Reachout hidden, contact job title not shown; (b) Use a common contact - portal Reachout mandatory (Name, Mobile, Email), offer-letter field disabled with helper text. New tenants default per-offer; existing accounts migrated to common contact (data preserved). Switching to common requires global contact; switching back keeps global stored hidden. Old offers keep contact from config at creation. Src: 48026608837393, 48026633880721
- Offer letter simplification phase 1 (Upd 2026-07-06): article body empty. Src: 48464281057425
- Confidential candidates in hiring (Beta, Upd 2026-09-24): only Job Creator can mark/unmark Confidential. Access: Job Creator, Hire Admin, assigned Hiring Manager and Interviewers, Super Recruiters with Private Candidate Permission. No access: HR Ops, Finance, IT, buddy assignees, default task assignees, reporting consumers. Allowed: source, screen, move stages, schedule/conduct interviews, view profile, archive. Blocked (Phase 1): create/release offers (API rejected too), tasks (create/assign/notify), onboarding/preboarding workflows, information collection; can move to Preboarding with warning; can add as employee but Initiate Onboarding disabled; emails suppressed; hidden from reports, analytics, search, API for unauthorized (authorized see Confidential indicator; Board View icon; bulk-action restrictions). Src: 51130534246417

### Offer creation workflow limitation (Preboarding, 2026-08-19)
- Stages fixed: Job Details > Employee Details > Offer Details > Generate/Release Offer. Available to users with Recruitment module access and offer permissions.
- NOT supported: custom offer fields (Client Rate, Margin, Margin %, Client Rate Email, attachment fields), extending approval workflow with extra fields, role-based visibility of fields (e.g. approvers/reporting managers only, hidden from candidates). Product gap, needs a feature request.
- Src: https://help.keka.com/hc/en-us/articles/49970904381713-Offer-Creation-Workflow-Support-for-Additional-Internal-Commercial-and-Approval-Fields (duplicate: .../49970790644113-...)

### Bulk add employees from preboarding (new, 2026-08-11)
- HR Admins and Recruiters with access to Preboarding, Offers or New Joiners. Available in Preboarding (/onboarding/offers), New Joiners (/onboarding/new-joiners), Employee Offers (/hiring/offers/employeeoffers).
- Steps: select multiple candidates (checkboxes) > "Add as employees" in bulk action bar (only eligible included; summary of added/excluded counts) > Step 2 mandatory Basic Details: download pre-filled Excel, fill missing, Upload > Map columns > Review & Import (creates employees, Hired -> Joined, transfers preboarding docs, maps candidate to employee) > Step 3 optional Job Details Excel (Reporting Manager, Shift, Policies) > Step 4 optional Compensation template via Employee Compensation import.
- Rules: triggered only for 2+ candidates (single opens normal add flow); templates pre-filled, country-specific; do not alter hidden system columns (candidate identifiers); fix validation errors and re-upload; job/comp can be done later.
- Src: https://help.keka.com/hc/en-us/articles/49701893253137-Help-article-Bulk-Add-Employees-from-Preboarding ; release note https://help.keka.com/hc/en-us/articles/49702035325841-Release-note-Bulk-Add-Employees-from-Preboarding

### Preboarding overview
- Preboarding module moved from Keka Hire into Keka HR portal; non-linear flow (issue offer letters, collect documents, add as employee in any order). Page: pending tasks for candidates and internal stakeholders, three-bar progress icon, centralised action menu. Tasks now available in Preboarding (not only Onboarding). Task Lists and Onboarding Groups replaced by "Applies To" criteria (department, location, worker type). New dashboards: New Joiners, Onboarding Tasks (candidate-centric); revamped Candidate Experience Portal (view/accept offers, complete tasks, welcome messages). Background verification covered in separate article.
- Src: https://help.keka.com/hc/en-us/articles/39946667555857-Preboarding-Overview (2025-12-18)

### Managing the Preboarding page
- Path: Org > Onboarding > Preboarding tab. Filters: Job Title, Department, Location, Stage, Offer Type. Columns: candidate, offer stage (Offer Released, In Progress), department, location, joining date, pending tasks. Quick actions: Remind Candidate, Create Offer; archive inactive offers.
- Per-candidate Actions: Revise Offer, Send Reminder, Change Tasks, Revoke Offer, Add as Employee, Release Offer (send for approval / release after approval), Archive Candidate. "Add a Candidate" creates new offer (personal info, job title, compensation) > Preview Offer > Send Offer (email) > tracked on dashboard. Bulk actions: send reminders, revoke offers.
- Src: https://help.keka.com/hc/en-us/articles/39946720098705-Managing-Preboarding-Page (2025-12-18)

### New Joiners section
- Path: Org > Onboarding > New Joiners tab; filters Department, Location, Job Title. Actions: Add as Employee (prefilled form), Mark as No Show (tracks drop-offs/metrics), Map to Existing Employee (link to prior record for returning employees), Cancel Candidature (option to archive). No Show/cancel do not delete data.
- Src: https://help.keka.com/hc/en-us/articles/39946709510033-New-Joiners-Section (2025-12-18)

### Task templates (Preboarding/Onboarding)
- Tasks usable in Preboarding since April 2024. Path: Org > Onboarding > Task templates.
- Components: Name, Description, Attachments, Task type (General; Identity Documents Collection; Academics/Experience), Task trigger, trigger day offset, Due date (days relative to trigger), Assignee/Task Owner (user or role), Approvers (optional), Applies To (department, location, worker type, business unit; Applies To decides who gets the task, Owner decides who does it).
- Trigger stages: Pre-offer, Offer release, Post offer acceptance, Pre-joining, On joining day, Post joining day; custom offset (e.g. 5 days after offer release).
- Extras: checklist (not mandatory for completion); "Task Requires Mandatory Attachment Upload" toggle; reminder emails (days before due date plus optional follow-ups). Active Tasks dashboard: completion rate by Not Started/In Progress/Overdue/Completed/Skipped, task name/assignee/due/status.
- Src: https://help.keka.com/hc/en-us/articles/39946720114449-Setting-up-Task-Templates-on-Keka

### Profile Field task templates (updated 2026-10-13)
- Collect profile data pre-joining (personal, emergency contact, address, background-check, bank, role-specific). Create: Org > Onboarding > Task Templates > dropdown next to Add Task Template > Create from Scratch > Profile Field Task > name/description/attachments, due date, owner, approvers > Add Profile Fields (choose country if multi-country; categories Primary details, Contact details, Addresses, Relations; + on card for all fields or per field) > Continue > confirm. Selected fields are editable/viewable by owners and approvers regardless of field permissions. Applies-to by department/location/role; optional checklist; email reminders before/after due; Create Task.
- Employee gets Keka inbox notification with "Add Profile Details" button (save progress or Add Profile Fields to complete); candidates do it in Candidate Portal.
- Src: https://help.keka.com/hc/en-us/articles/39946715858065-Create-and-manage-Profile-Field-Task-Templates

### Task template migration
- Task Lists/Onboarding Groups replaced by per-task 'Applies to' (Department, Location, Worker Type, Business Unit). Triggered When + Due Date relative to trigger (not joining date). Existing customers auto-migrated: no data lost, in-progress/scheduled preserved, owners and due dates retained; each task inherits the group's criteria.
- Src: https://help.keka.com/hc/en-us/articles/39946760131985-Task-Template-Migration (2025-12-18)

### Dependent tasks
- Org > Onboarding > Task Templates > + Add Task Template/Edit > in Triggered select "Dependent on Another Task" > search preceding task; due date relative to its completion; owners/approvers; applicability filters inherited from preceding task (can only narrow, not add). Dependent icon in list. Employee flow: both tasks in Keka inbox; dependent activates after preceding marked complete; upload task fields (Degree, Branch, Year of Joining/Completion, CGPA/Percentage), Add New, Save Document / Upload and Mark as Complete.
- Src: https://help.keka.com/hc/en-us/articles/39946745738129-Dependent-Tasks-in-Keka-Task-Templates (2025-12-18)

### Onboarding, hiring offers & probation
- **Past Offers tab** (Upd 2026-12-03, recent): Org > Onboarding > Past Offers; columns Candidate Name, Mobile, Email, Job Role, Joined On, Recruiter, Actions; filters Joined On, Job Role, Recruiter, Search (53683701884817).
- **Cancel candidature** (hired candidate not joining): Org > Hiring > Offers > Employee Offers (preboarding completed) > Actions > Options > Cancel Candidature + reason (39946688284945).
- New-joiner can't upload docs during onboarding task: incomplete preboarding tasks, task not configured with document upload enabled, unsupported file type (.exe, .zip), file size over limit (39946780298385).
- **Probation policy**: Org > Employees > Probation > Probation Policy > Actions three dots > Edit: evaluation required after probation?, who gives feedback, auto-trigger evaluation N days before probation end date, completion time window, optional employee feedback form. Changes apply to future evaluations, not ongoing (39946680316817 Upd 2026-05-14; 39946625178129 feedback trigger days via pencil icon). **Auto-confirmation of probation**: Probation tab > Probation Policy/Settings > end-probation date, notice period policy dropdown, Submit (41812983921425). Auto-generate and issue probation letter: Probation Evaluation Settings > Auto-generate and issue letter; **only templates without custom attributes appear** in dropdown (52476965849745, Upd 2026-10-30).
- **Who approved probation**: Org → Employees → Probation → **Completed Probations** > View > Manage evaluation tab; if confirmed via Auto Confirmation, it is system-driven not manual approval (53455940186897, Upd 2026-11-27).
- **Change probation status** (probation typically 1–6 months): profile > Job > In Probation? edit > End Probation + date + note; or Org > Employees > Probation > In Probation > Options > Change Probation Status > End Probation and Confirm as Full-time Employee (end date, feedback); or bulk Excel import (Org > Dashboard > Summary > Import Employee Job Details; update Probation End Date and In Probation; All Employees or Only Group) (39946665419025, 39946564895249). **Extend probation**: profile > Job > Job Details > pen icon beside In Probation > Updated Probation End Date > Update (39946571162001).
- **Probation feedback form**: Org > Employees > Probation > Probation Feedback Form > create form; two sections **For Evaluators** and **For Employees**; +Add Question (statement, description, response type e.g. Likert scale); edit/delete via Show More (39946560385169).

### Preboarding / New joiners (Pre Boarding FAQ, 46 Q&As) [39946753229457]
- Availability: Preboarding currently for Keka Hire customers only (planned to extend to all); available to Hire advanced plan users; Hire Global Admin does NOT get HRMS Global Admin rights (add separately). Setup in HRMS for Hire users via support@keka.com. Preboarding available to Recruiters and Super-recruiters; Onboarding not for recruiters. Recruiters handle preboarding, hand off to Onboarding Specialists/HR Executives a few days before joining.
- "Hired" stage removed; accepted offer auto-treated as Hired (analytics unaffected). Candidate moves to New Joiners page after offer acceptance; New Joiners tabs by DOJ (Today, Later...). Candidates moved to preboarding in Hire appear directly; candidates without hiring process can be added from preboarding stage.
- Document collection via Task templates. Task approval: Keka Hire > Users & Permissions role "Verify Candidate Documents" under "Employee Keka Preboarding Implicit Privileges"; approver must be added on task; Recruiter as approver not yet. Rejected uploads -> email to candidate to re-upload. Once candidate marks task complete, cannot edit that task. Approvers get inbox item on candidate task completion; recruiters/Hire Global Admins can verify but get no email; email confirmations can be enabled in Hire settings > Event triggers.
- Task creation only by Admin (others via User roles & Permissions; HRMS roles e.g. HR Executive have task permission; recruiters don't; workaround custom role with "Manage onboarding tasks"). Task "Applies to": Candidates if stage Preboarding, Employees post-joining. Tasks can be "x days after offer acceptance" and notify candidate by email. Skip tasks: candidate profile > Tasks tab (select > skip); employees: Org > Onboarding > Onboarding tasks > view tasks of employee > select > Skip. Delete task: Org > Onboarding > Task Templates > 3-dot > Delete; cannot delete if assigned to candidate/employee (unassign first). Reminder: 3-dot option on assigned task / "remind tasks" option.
- Candidate Experience Portal: limited-access portal for tasks and offer letter, emailed link; works on mobile browser incl. document upload. E-signature: include e-signature in offer template; candidate draws/adds signature in popup. Can "Update offer status" on behalf of candidate (accept offer on behalf).
- NOT possible: delete candidate (only archive); see whether candidate logged in/opened link (only status after task submit via Candidate profile > Tasks); upload recorded video sessions (only link in task description); tables in offer-release email template (email templates in Hire > Settings > Email templates > Offer release category); parse details from uploaded docs (feedback noted); offer generation without compensation details; BGV pre-joining ("coming soon"; post-join BGV available); download offer letter on Preboarding page (from candidate profile instead).

### Hiring/requisitions
- **Requisition**: Org > Hiring > All Requisitions > Create New Requisition: requisition details + optional Hiring team > Create; after approval chain approves, auto-appears in Hiro ATS. Contains job title, description, salary range, qualifications. [39946571761169]
- **Employee referral**: Org > Hiring > Job Openings > Refer a Candidate: pick position, enter experience, resume, strengths, fit > Refer; track under My Referrals. [39946627479825]

### Offers & preboarding (Keka Hire)
- **Move to Preboarding** (upd 2026-09-23; .../39946829793169-How-to-Move-a-Candidate-to-Preboarding-in-Keka): do only after all interview rounds cleared. Path: Hire (left menu) -> Jobs -> job -> Candidates tab -> open profile -> "Hiring Stage" dropdown = Preboarding; or list Actions three-dot -> Move to > Preboarding. Pop-up: Location, Department (both required), optional Internal Note; Confirm. Missing resume does not block (collect docs in preboarding). Confidential candidates: no offer workflows or information collection; Create/Release Offer unavailable; task creation/assignment/onboarding automation disabled; onboarding/task notifications suppressed; can still Cancel Preboarding, Add Employee, Archive; use offline process for offers.
- **Internal notes in preboarding** (upd 2025-12-23; .../39946823776657): internal notes entered in the Move to > Preboarding pop-up now visible to onboarding teams after offer accepted; not visible to candidate, only users with permission.
- **Preboarding FAQs** (upd 2025-12-23; .../39946793552913): Hire -> Reports -> Candidate Perspective -> "Preboarding - Candidate Information" report (completed / in progress / pending). Preboarding data auto-carries to onboarding when candidate added as NEW employee (only full name and email listed); NOT carried if mapped to an existing employee profile. Preboarding starts on moving to Preboarding stage; candidate then gets assigned tasks, required forms, document uploads.
- **Send email in preboarding** (upd 2025-12-23; .../39946793141777): Hire -> Jobs -> Candidates tab -> Actions three-dot -> Send Email; subject, body, "Attach Job Description", "Add Attachment", Send. Mentions predefined template or custom message.
- **Cancel preboarding** (upd 2025-12-23; .../39946792629777): Jobs -> job -> Candidates -> Preboarding column -> Actions three-dot -> Cancel Preboarding -> enter reason -> Confirm. Deletes documents shared in that stage and resets candidate process; afterwards can restart workflow, move stage, or archive.
- **Welcome email customise** (upd 2025-12-23; .../39946829191313): Hire -> Settings -> Workflow Automation -> Global workflows tab -> select welcome-email event -> pencil icon on email template -> edit subject/body -> Update.
- **Signatures** (upd 2025-12-22; .../39946663883921 and 2025-12-23 .../39946678333841): Hire -> Settings -> Offers & Documents -> Signatures. Option 1: +Add New Signature -> select employee -> Attach Signature (file/image) -> Add. Option 2: "Add from Keka portal" -> select signatures to import -> Add. Reused across all offer letters/official docs.
- **Offer letter approval** (upd 2026-02-19; .../39946807085969): Org -> Onboarding -> Settings -> "+ Create Offer Template" -> toggle "Workflow Approval" On -> "Select an Action" = Approval -> "+ Add Step" / Delete icon -> Continue. Single approver up to multi-level chain. Edit/delete/clone template via three dots (Org > Onboarding > Settings). Changes apply next time an offer letter is generated.
  - Salary component override in Offer Letter Generation -> Component Override now covers regular components AND "Over & Above Annual Salary" components; overridden values shown in Offer Summary and Offer Letter; for over-and-above components values map automatically to employee comp setup after joining (no re-entry).
- **Move to Hired** (upd 2026-12-04; .../39946585137169): candidate journey stages: Awareness, Consideration, Interest, Application, Selection, Hire. After candidate accepts offer released via Keka Hire, recruiter must manually move to Hired: Org (left nav) -> Onboarding -> Preboarding section -> row with Offer Accepted -> Actions three-dot -> "Mark as hired"; then can add as new employee.
- Candidate Portal recruiter contact (May 2026) and Confidential candidates (Sept 2026) - see A.

## 8. Document collection, employee and org documents, OCR

### Organisation documents (Org > Documents > Organization Documents)
- Folder: "+ Add Document Folder": Folder Name, Short Description, Folder Access (legal entities, business units, locations, departments, worker types) > Add.
- Document: "+ Add Document": Name, Short Description, "Allow Employees to Download", "Acknowledgement Required from Employees" (+ "Block Portal Access to Collect Acknowledgements" = mandatory), Add Attachment. Edit/Delete icons; Track Acknowledgements (who viewed/acknowledged). Updated 2026-10-08. Src: 39946773202705-Managing-Organization-Documents
- Mandatory acknowledgement: for new or existing (Edit icon in Actions > Update). With block-portal-access, employee on login sees prompt, must "View to Acknowledge" and confirm before regaining portal access. Src: 39946667147025-Enforcing-acknowledgement-for-org-documents
- Expiry settings: checkbox "Set expiration date" on upload/edit (optional, calendar picker, editable later; editing resets reminders). Yellow dot/triangle with "Expiring Soon"/"Expired" tags within 30 days; "Expiration Date" column. Event triggers: renamed "Employee Document Expiry Reminder" (15 days before expiry); new "Organization Document Expiry Reminder" (7 days before; public docs -> HR Managers and Global Admins, private docs -> Global Admins only). Email subject "Action Required: Expiring Organization Document" with link. Roles: Global Admins and HR Managers. Nav: Core HR > Org > Documents > Organization Documents. Src: 39946816337553-Expiry-settings-for-Org-documents (updated 2025-12-22)
- Gender-based access & acknowledgement (new, 2026-08-20; feature-flagged per customer/country): Gender added as folder-level applicability filter alongside Department, Business Unit, Location (all genders selected by default; existing folders default All). Documents inherit folder rules; acknowledgement sent only to eligible employees. Nav: Org > Documents > Organisation Documents > Add Folder/edit > Access Settings. Needs permissions: create/edit folders, configure applicability, manage acknowledgements. Use case: night-shift consent for women employees. Limitations: shift assignment enforcement (TnA) not included; some laws may require written consent beyond acknowledgement. HR can track acknowledgements and export reports. Src: 50024406453777-Gender-Based-Access-Acknowledgement-Workflows-in-Organisation-Documents

### Employee documents (Org > Documents > Employee Documents; updated 2026-10-16)
- Tabs: Pending Verification (employee uploads; admins verify/reject; sort by employee or doc type; admin-uploaded docs auto-verified), Pending on Employee (mandatory docs not yet submitted; "Nudge All" reminder; sort), Verified Documents (View, Delete via three dots, Download), Expiring Documents (expired/soon; request new docs), Bulk Upload (also delete uploaded batch), Settings (folder settings, edit document type).
- Add folder: "+Add Document Folder": Folder Name, Description, "Mark folder as confidential"; per-role permissions (e.g. Employee-Self, Reporting Manager, Department Head): View Documents, Add/Update Documents.
- Add document type (+Add Document Type in folder): Name (required), Description (opt), Upload Frequency (one document only vs multiple), options: document is mandatory; employee can mark as not applicable; file upload optional (form fields only); document verification required (only these appear in Verified); ask for document expiry date.
- Src: 39946717792145-Managing-Employee-Documents

**Expired/expiring documents** (updated 2026-12-03)
- Employee submits: Profile > Documents > Identity > +Add Details > upload, fill Expiry Date > Save.
- Admin: Org > Documents > Employee Documents > Expiring Docs; filters Employee, Document Type, Department, Location, Expiration Status; select > "Request to Renew" > confirm (email to employee).
- Automated: Global Settings > Communications > Event Triggers > Documents category > "Document Expiry Reminder" toggle ON > configure intervals (e.g. 30, 7 days before, day of expiry).
- Article has unresolved draft notes (open questions on editing expiry date; not documented).
- Src: 39946780445457-Managing-Expired-and-Expiring-Employee-Documents

**Bulk import of employee documents**: Org > Quicklinks (Dashboard tab) "Bulk Import Employee Documents" -> Employee Documents > Bulk Uploads tab. Two structures: List of Files (single folder, all docs) or List of Folders containing files (organised by type). "Select Zip Folder" > Upload. Src: 39946796020241-Bulk-importing-Employee-Documents

**Document Parser (OCR add-on) for identity docs**
- OCR-based add-on extracting data from identity docs; English only (Arabic coming); available India, US, UAE, Saudi Arabia, Qatar, Oman, Kuwait, Bahrain.
- Individual upload flows: Employee Profile > Documents > Identity Docs; Preboarding: HR via Org > Onboarding > Preboarding > All Candidates > candidate with Verify status > three dots > Upload on Behalf, candidate via Candidate Experience Portal Inbox; Onboarding: HR via Org > Onboarding > Onboarding Tasks > employee name, employee via Inbox; Candidate Profile: Org > Preboarding > Candidate Profile > Tasks > three dots > Update on Behalf. (Updated 2025-12-22.) Src: 39946836757905
- Bulk (Org > Documents > Employee Documents > Bulk Upload): List of Files (same document type, many employees; name files with identifiers e.g. LMUPM8923D_Leon.pdf; add numbers for multi-page; zip; choose identifiers; separators _, -, / or none; file names must include all selected attributes; Aadhar and PAN excluded as identifiers for first-time employee uploads; doc type Identity Document triggers OCR, Non-Identity skips OCR and maps by filename) and List of Folders (one folder per employee named with identifiers e.g. 12345_John_Doe, all doc types inside, parent folder zipped). Src: 39946791994257-Document-Parser-for-Identity-Docs-Bulk-Uploads
- Error handling: tabs All / Clean / Error; error rows red "Fix Error"; "Move to" field reassigns folder; edit employee mapping in Identifiers field inline; discard rows (bottom left); "+ Add new row". Identifiers: PAN, Aadhar, Employee Number, Email, Phone Number, First/Last Name, Display Name; custom separator option (_, -, /, any char, or No Separator) to handle identifiers containing special chars (e.g. Keka_001/CLPPG8219M.pdf). Src: 39946801817489

### Confidential documents & roles
- Mark letter template or employee document folder confidential. Access: HR Managers by default; others need "Manage confidential folders, letter templates & letters" permission (folders also need "Manage document definitions"). Applies only if user already has basic access.
- Grant privilege: Global Settings (gear) > Roles & Permissions > User Roles tab (predefined and custom roles, scope, permission level, users) > Actions three-dot > Manage Permissions or Manage Users; search roles; Documents side tab > enable the privilege > Update.
- Template: Org > Documents > Document templates > open/create > Manage permissions > "Contains confidential information" (+ view/download perms) > Save. Cloned confidential templates stay confidential.
- Folder: Org > Documents > Employee documents > Settings > folder three-dot > Manage folder settings > "Mark folder as confidential" (default unchecked) > Save/Update.
- Restrictions: hidden in Employee Profile > Documents > Verified Folders, templates grid, reports filters, Pending Verification/Expiring tabs; bulk uploads into confidential folders auto-restricted. Employees always see own documents; Reporting Managers see if folder permissions allow (overrides). Applies to web and mobile.
- Src: 39946816875537-Access-control-of-confidential-documents

### Employee documents
- Self-service document generation (Upd 2026-02-09): employees generate Salary Certificates, NOCs, Experience Letters from My Profile > Documents > Generate Documents. Admin enables "Allow employees to generate this document" per document template (opt-in, off by default); optional approval and document workflows; employee tracks status Pending/Verified/Rejected. Existing templates unchanged. Src: 43667823822993
- Country-based document type access (Upd 2026-02-12): Org > Documents > Employee Documents > Settings > Document Type > Edit Document Type > "Allow access to employees based on country (work location)". Needs "Manage document definitions". Only shown if org has 2+ countries in Work Locations; dropdown lists all mapped countries. Default (all existing/new types): "Give access to employees of all countries" ON (future countries auto-included; dropdown disabled). Uncheck -> multi-select, at least one required ("Please select at least one country."); manually selecting all countries does not auto-include future ones. Employees see only allowed types; folders with zero relevant types hidden; pending docs/counts filtered. Existing uploads remain viewable, no new uploads, deletion per permission. Admin views (Pending on employee, Pending verification, Verified, Expiring) hide restricted types; no expiry reminders for inaccessible types. Task Templates using restricted doc type: location criteria becomes mandatory and limited to allowed countries ("Location is required in criteria as the document type selected has country-based restrictions."); saving blocked with "Cannot save country-based access settings" pop-up listing impacted task templates (scrollable when >5). Bulk upload ignores restriction (docs visible to employees); in Imported Documents moving to folder shows only allowed types. Src: 42741304891025
- Education details extraction (Upd 2026-09-02): Org > Dashboard > Employee Reports > Employee Demography > Education Details > filters (department, location, business unit) > Run > Download icon (Excel or PDF). Src: 50450675233553

### Documents
- **Letter/document templates**: Org > Documents > Document Templates. + Create Template (also "+Add Template" in one article); edit via three-dot > Edit Template; wizard Setup (name, description) > Compose (choose **country**; write letter in **MS Word** with Keka placeholders — hover to copy; upload Word; Keka auto-validates e.g. invalid placeholders; fix and **Upload Revised Version**) > Finalize (preview; set viewing and download permissions; choose save folder) > Finish/Update. Used for appointment, increment, promotion letters. **Gotcha: Performance Rating labels are not available as placeholders.** (39946702377233 Upd 2026-10-14; 39946567895953)
- **Clone template**: Document Templates > Actions three-dot > Clone Template (clone & edit option; new name/description) (39946632502289).
- **Document workflow** (Enable Workflow toggle in Setup, for "Document Generation Template"): multiple steps, each Acknowledge / Approval / Signature. Assignees: Employee, Reporting Manager, Dotted Line Manager, L2 Manager, or any named employee; Approval can require all or any assignee; Signature step picks digital signature provider; optional instructions per step; Add Step (41086740238353).
- **DocuSign**: choose Signature action with DocuSign provider; signer gets DocuSign email > Review Document > signs in DocuSign portal; signed document auto-saved back to Keka. Needs separate "Integrating DocuSign in Keka" setup (39946796352017, Upd 2025-12-17).
- **Bulk download generated letters**: Org > Documents > Document Templates > template > **Generated Letters** tab > tick > **Download Completed Documents** (42149886066065, 39946771442321).
- **Document history/stats**: Org > Documents > Organization Documents > letter template > three dots > **View Stats**; View Details lists employees letter was generated for in timeframe (39979630736273).
- **Offer letters**: download without emailing candidate (Upd 2026-07-06): Org > Onboarding tab > Preboarding > candidate/offer > Offer Letter > View Offer Letter > Download; for HR Admins / users with preboarding, onboarding workflow and document-generation permissions (48377362266385). Edit offer template: Org > Onboarding > Settings tab > Offer Templates > Actions > Edit Template; sections Set Up and Finalize; Update (39946656379281, Upd 2026-04-23). Templates use placeholders for candidate/job data; recruiters send after approval.
- **Employee document types/folders** (Org > Documents > Employee Documents > Settings): select folder > **+Add Document Type** (Upd 2026-11-18): name (required), description, upload frequency (single vs multiple allowed). Rules: mandatory; employee can mark not applicable; file upload optional (form fields only); verification required (admin review); ask for expiry date (auto-adds date field "Expires On", can be mandatory). Custom fields via +Add Field with types: TextBox, Textarea, Date, Number, Single Select, Multi Select, Time, Table, Date Time; each mandatory-or-not with default values. Examples: Identity/PAN single mandatory; Degrees multiple; Employee Letters admin-uploaded; Exiting Documents resignation letter; Form I-9 with expiry (40992183728017).
- Edit doc type fields (three dots > Edit Document Type > Manage Document Type) and folder permissions (three dots > **Manage Folder Settings**: who can view / add / update documents) (39946750153745, Upd 2025-12-17).
- **PAN Not Applicable** (Upd 2026-11-05): profile > Documents > Identity > PAN Card > Edit > Not Applicable checkbox; also doable via Imports. If PAN missing, TDS may be deducted at higher rate (52694661259409).
- **Download employee documents**: global search > profile > Documents > folder > three dots > View/Update Document > Download icon; or Org > Documents > Employee Documents > **Verified Documents** tab > Download icon (39946702931345).
- **Organization Documents** (policies for all/groups): Org > Documents > Organization Documents > **+Add Document Folder** (name, description, access by Departments and Locations) > open folder > Add them here: name, description, allow download?, acknowledgement required?, attachment (39946526038673). Employee view: same path, view online or download (39946557653265). **Policy acknowledgement** (Upd 2026-12-03, recent): edit icon on policy > "Acknowledgement required from employees"; optional **Block portal access to collect acknowledgement** (employees blocked until acknowledged); track via Views / Acknowledgements column, click count for details (53683491542929).
- **Preboarding documents**: Keka Hire Org > Onboarding > Preboarding > candidate > **Start Preboarding** > select documents > **Invite to Portal** (candidate moves to Create Offer stage; hiring manager initiates offer after docs submitted) (39946627677585). Check status: Actions > **Upload on Behalf** shows Uploaded vs Pending lists; Actions three dots > **Remind Tasks** nudges candidate (39946613481233).

### Documents and letters
- **Org policy documents**: Org > Documents > Organization Documents tab > folder > document name > opens PDF in new window > download icon. Employee view: Org > Documents > Organization Documents; sections on left; documents scoped to role/department/org. [39946687212305; 39946712746257]
- **Generate letters (Appointment, Promotion, Increment...)**: Org > Documents > Letter Templates > select template > Generate > Select step (Select Employees, or Use Excel template upload) > Continue > Prepare (fill placeholders per employee; "Same value for all in this column") > Continue > Finalize/preview > Generate in .pdf or .docx > optional Save to Employee Documents and/or Email to Employee > Generate. Saved to Documents > Letters. [39946560646545, upd 2026-05-14]
- **Offer letters in profile**: profile > Documents tab > Offer Letters folder (or Letters, per config); view/download. [39946498484881]
- **Employee profile documents (employee guide)**: Documents tab categories: identity (PAN, passport), degrees/certs, previous experience; upload: folder > +Add details > info > attach > Save. [39946863086993]
- Confidential docs/letter templates: see Part B Sept 2025.
- Stubs: edit/customise document templates (41059994466449), expired/expiring documents video (39946902799249), manage employee documents video (39946869895953), offer templates (39946921872401).

## 9. Letters, templates and e-sign

### Document templates / letters (Org > Documents > Document Templates)
**Creating & managing templates**
- Create Template offers: Document Generation Template (offer, confirmation, relieving letters etc.) and Upload Request Template (request ID proofs, driver's license, compliance docs).
- Generation template flow: Setup tab (Name, Description; toggle "Require document workflow" = acknowledge/approval/signature) > Compose tab (choose placeholder list: specific country, common list, or default list; upload MS Word template or build in Web Editor; placeholders for names, dates, designations, signatures) > Finalize tab (preview, choose folder; edit to set view and download permissions per role; give access to all legal entities or selected ones; Update).
- Upload Request Template: Name, Description, folder to save; Continue; Finalize: View/Edit permissions by designation, optional custom fields; Finish. Employees see these in profile Documents tab, "Add Details".
- Archive: three-dot menu > Archive > "Yes, Archive" (no new letters; generated letters unaffected); filter by Archived, three-dot > Unarchive.
- Src: 39946772476817-Creating-and-Managing-Document-Templates

**Document custom fields** (Compose tab "+add custom field" > +Add Field): name + type: TextBox, Dropdown, Date, MultiDropdown; options defined for dropdowns. At generation, "Prepare" section prompts for each field value; then Finalise. Use cases listed (certifications, degree, experience, work location, stock options, joining bonus, contract duration, project name, leadership rating, compliance training, award title, event role). Src: 40983040377617-Understanding-Document-Custom-Fields

**Country-specific placeholders**: lists = US List, Common List (works for all countries/mixed teams), Default List (legacy; auto-applied to old templates). Single-country accounts auto-apply. Mismatch warning fixes: select employees from same legal entity, create new template with Common list, or clone and switch country/replace placeholders. Src: 39946780647825-Country-specific-placeholders-for-documents

**Legal entity scoping of templates** (Org > Documents > Document Templates > create/edit > final step "Legal Entities" dropdown; all selected by default; at least one required; "Grant access to all legal entities"; Save Template/Update)
- Privileged users with access across all employees: view/create/edit/change LE access for any.
- Privileged users scoped to specific LEs: view only if template has >=1 matching LE; create only for own LEs; edit only if accessible; change LE access only if all template LEs within their scope.
- Privileged users scoped to other attributes (location, department): view only templates set to All LEs; can create but LE defaults to All and cannot change (tooltip explains); edit if accessible.
- "Manage Letter Templates" privilege no longer entirely global (scoped by LE) — previously restricted users may now create/edit templates if role has privilege and scope matches. Updated 2025-12-18.
- Src: 39946774407313-Scope-document-templates-to-specific-legal-entities ; 39946861929745-Manage-Letter-Templates-Privilege

**Clause Library / Offer letter simplification (new, updated 2026-09-10)**
- Reusable clauses (ESOPs, joining/retention bonus, special terms) reduce template count; also usable in appointment letter templates and document templates.
- Create: ORG > Documents > Clause > + New Clause: Name, Description, Clause Content, placeholders; save. Add to template via Template Editor "Clause Block" or MS Word tag {{CLAUSE_SLOT}}.
- Generate offer letter: select template, in Clauses section select/deselect clauses, fill custom placeholders, generate. Appointment letter: previously selected clauses and values carried forward, editable (add/remove/update).
- Rules: reusable across templates; clause can't be deleted if used in a template; deleting doesn't affect generated letters; all required placeholder values must be completed; automatic appointment-letter generation NOT included in this release.
- Src: 50733572328081-Offer-Letter-Template-Simplification-Clause-Library ; 50731399620625-Release-Note-Offer-Letter-Simplification-Clause-Library-Appointment-Letter-Linking

**Employee self-service document generation (release note 2026-02-09)**: employees generate Salary Certificates, NOCs, Experience Letters from My Profile > Documents > Generate Documents; admin enables "Allow employees to generate this document" per template (opt-in); optional approval/document workflows; status tracking Pending/Verified/Rejected. Src: 43667872415249-Release-Note-Employee-Self-Service-Document-Generation

**Automatic probation outcome letters (updated 2026-10-30)**
- Who: users with permissions to Manage Probation Policies and Manage Letter Templates. Prereqs: probation policy exists; templates under Document Generation Templates.
- Enable: Org > Employees > Probation > Probation Policies > +Create Probation Policy (or select policy) > Probation Evaluation Settings > enable "Auto-generate and issue letter to the employee" > select template > Preview > Save.
- Create/edit template: Settings > Documents > Document Templates > Create Template > Generate Document Template (or select to edit) > content/placeholders > Save. Wording such as "Termination" changed by editing template.
- Override: employee's Probation Details > Change Probation Status > choose outcome (e.g. Confirm Employee) > pick different template > issue.
- Track: Settings > Documents > Document Templates > select template > Generated Documents / Generation History.
- Src: 44618297640081-Enabling-Automatic-Generation-of-Probation-Outcome-Letter

### Offer templates
- Path: Onboarding > Offer Templates > + Create Offer Template; 3-step wizard: Setup (Template Name, Description, +Add step, offer letter approval workflow) > Compose (Web Editor or upload Word doc using Keka field names/placeholders) > Finalize (review, Save). Edit via three dots > Edit; Clone; Delete (hides). New (2026-03-11) attributes "Full Salary with Bonus & Perks" and "Full Salary Structure with Bonus & Perks" so perks show in CTC.
- Src: https://help.keka.com/hc/en-us/articles/39946726416529-Creating-Offer-Templates

## 10. Background verification (BGV) and US I-9

### Background verification (BGV)
- Vendor integrations: OnGrid, SpringVerify, InstaVeritas, Checkr (+ Custom vendors).
- **InstaVeritas**: Apps > search > Install; then API key (above) with BGVRequest Read + BGVReport Write; paste key in InstaVeritas portal. Src: 39946751400465-InstaVeritas-Integration-with-Keka
- **OnGrid**: only for users with Keka API add-on. Apps > OnGrid > Configure; options "Contact" (not yet a customer) or "Connect" (existing): enter Client ID, Client Secret, Community ID (supplied by OnGrid after pre-go-live checklist). Src: 39946713812881-Ongrid-Integration-with-Keka
- **SpringVerify**: Apps > search "SpringVerify BGV" > Install > Allow permissions; log in to SpringVerify; create API key (BGVRequest Read, BGVReport Write); in SpringVerify click Connect on Keka card, enter Keka subdomain + API key; choose packages; "Package Mapping Successful" message. Src: 39946781447313-SpringVerify-Integration-with-Keka
- **Checkr**: needs admin access to both Checkr and Keka. Apps > Background verification section > Checkr tile > Connect > sign in/up (new account shows "Connecting, pending authorization"; existing shows "Connected"). New customers give company info and payment (credit card or bank); Checkr invoices directly, not Keka; "Finish Sign Up" submits for credentialing. Account hierarchy: "nodes" configured in Checkr (locations/teams/groups) with assigned packages; Keka shows nodes and linked packages when initiating BGV; invoices reflect node usage within two billing cycles; if no packages visible, assign them to node in Checkr dashboard. Keka supports 30 Checkr BGV statuses. 
  - Order: Option 1 Org > Onboarding > Preboarding > BGV stage column "Not Started" (bulk: select candidates > BGV Actions > Start BGV; or three-dot > Start New BGV). Option 2 one-off: Org > Onboarding > Background Verification > Start New Verification > confirm disclaimer > "Select Pre-Onboarding Candidates" or "Select Employees" > Save > Next > choose Checkr + package > Next > review > Initiate BG Check.
  - Track: Org > Onboarding > Background Verification; row Status + Actions; View Activity; View Report (opens Checkr; take adverse action there). Resubmit on failure by re-ordering; "Resend Invitation" if candidate invitation expires; extra checks via three dots > Start new BGV.
  - Only in Checkr dashboard: ordering/adjudicating reports, adverse action, candidate stories, Checkr settings, account users, payment info.
  - Src: 39946806527121-Checkr-integration-on-Keka
- **BGV for preboarding candidates**: Org > Onboarding > Background Verification > Start New Verification > select preboarding candidates; or Org > Onboarding > Preboarding > BGV Stage "Not Started" > select > Start New BGV (Actions menu). Bulk: tick candidates > BGV Actions > Start BGV; 3-step window: Candidate Details, Select Checks (choose vendor e.g. Ongrid/SpringVerify; specify documents/checks), Finalize > Initiate BG Check. Src: 39946751240849-Background-verification-for-Preboarding-Candidates
- **Custom BGV vendors**: Org > Onboarding > Background Verification > Settings > + Add a Custom BGV Vendor: Vendor Name, Vendor Logo, review list of checks (add missing), Save. Start BGV choosing custom vendor -> status "Custom BGV initiated". When vendor report arrives: Import Report, upload PDFs/scans; review; select outcome Pass or Fail (stored in candidate record). Src: 39946693819537-Adding-and-Managing-Custom-BGV-Vendors-in-Keka

### US onboarding: Form I-9 (new rollout for US orgs)
- Employee Section 1 (identity, work-authorisation status) due on/before first day; employer Section 2 (verify documents) within **3 business days** of start. Penalty cited $200–$2,000 per violation.
- Admin features: dashboard of pending I-9s and verifiers; **enable/disable I-9 per org** (if disabled, not triggered for new hires); **multiple verifiers** assignable for Section 2 (tracks who verified); I-9 starts as soon as candidate **accepts offer**; candidate sees it on Welcome page on joining day; preparer/translator option (multiple allowed, "Add Another Preparer or Translator"; name, address, contacts, signature); **Re-initiate Section 1** if Section 2 verification fails (reason + comment; employee notified to redo).
- Employee flow: Welcome tab > Fill Form I-9, or Inbox > Pending Tasks > Work Authorisation > Complete Section 1. Enters address, SSN, contacts; citizenship choices: US citizen, non-citizen national, Lawful Permanent Resident (USCIS A number), other non-citizen (A number, I-94 or foreign passport + country). Signs (Add Signature Here > Attach Signature), reviews, Download PDF, ack checkbox, uploads ID/work-auth docs (US passport alone covers both; other docs may need an additional document; drag-drop or Browse).
- Admin Section 2: Onboarding module > Form I-9 section, Status/"Waiting On" column (checkmark = Section 1 done) > Actions column **Complete Section 2** > View Employee Form I-9 > view documents, enter issuing authority + document number, optional DHS-approved alternative-procedure checkbox + info, Re-initiate Section 1 option, employer details, attest checkbox, signature (saved or uploaded), Save and Proceed, Submit. Physical or video-call verification of documents.
- Src: 39946870335377, 39946804038801 (both Upd 2025-12-18)

### Background verification: ClearChecks (US only)
- Install: Apps menu > ClearChecks > Install > Allow permission prompt; appears under My Apps. Generate token in ClearChecks portal: Integrations > API > Create Token; **share token with Keka support** to enable integration (not self-service).
- Use: Org > Onboarding > Background verification > initiate for new employees.
- Src: 39946815531665 (Upd 2025-12-18)

## 11. Probation and confirmation

### Probation
- Multiple probation feedback forms (Upd 2026-04-08; Global Admins/HR Managers): separate forms for evaluators and employees; question types Text Area, Text Field, Single Select, Multi-Select, Likert Scale; edit (title/description/questions; "Who the form is for" non-editable); clone; set one default per type (evaluator/employee, preselected in new policies); delete only if not default and not in active policies; assign per probation policy with preview; view number of policies using a form; download feedback responses XLSX (sheets: Probation Status, Evaluator Feedback Form, Employee Feedback Form). Migration: Reviewer Form -> "Default Evaluator Form", Employee Form -> "Default Employee Form". Paths: Core HR > Employees > Probation > Probation Feedback Form > Create Form; assignment at Core HR > Employees > Probation > Probation Policy. Src: 39946831306385
- Milestone-based evaluation (Upd 2026-07-29; needs "Manage Probation Policies"): Org > Employees > Probation > Probation Policies > select/"+Create probation policy" > enable Milestone-based Evaluation. Evaluation required Yes/No (No skips). One milestone by default; "Add New Milestone" - default for Growth plan, paid add-on for other plans. Each milestone: name, timeline/trigger, evaluators, multiple levels (reporting manager, skip-level, HR), requirement All reviewers vs Any reviewer, feedback forms (evaluators and optionally employees; toggles Share with employee / Share with next reviewer), automatic reminders. Evaluations trigger automatically. Interim milestones = feedback; final milestone = decision (Confirmation / Extension / Termination). Status buckets: In Probation (none triggered), Evaluation in Progress, Completed Actions. Evaluation timeline view; evaluators get notifications + Inbox tasks; feedback viewable by managers (team member records > performance reviews), HR (employee profile > performance reviews), employees per visibility; export report (employee, policy, milestones, reviewer feedback, outcome). Prereq: policy exists and employees assigned. Src: 47019738572049
- Auto confirmation letters (Upd 2026-05-25; HR Managers/Global Admins): Core HR > Employee > Probation > Probation Policy > enable "Auto-generate and issue confirmation letter to the employee" (on by default at policy level) + choose/preview template (create/edit via Template Selection dropdown; needs "Manage Letter Template"). Letter issued automatically when probation evaluation marked complete; manual override (edit or pick another template) before issue; tracked at Core HR > Documents > Document Templates with status. Src: 39946838868113

### US optional probation/notice policies (Upd 2026-01-12)
- Add employee wizard (step 2) with Work country=USA: Probation policy and Notice period optional; new options "--- No probation policy ---" / "--- No notice period policy ---" (same as none); Duration sub-text shows 0 days; defaults still prefilled via auto-assigner/default. Same in Preboarding add. US Import employee job details: Probation policy, Probation end date, In probation, Notice period optional; if any of the first three given, all three required (error "If one of the fields among 'Probation policy', 'Probation end date' & 'In probation' is added, it is required to add other two fields as well"). Blank = not set for US; India/others get defaults.
- Profile (Job): "In probation?" and Notice Period show "-Not set-". Adding a probation policy later: start = joining date, end calculated, In probation Yes/No by end date. Removal for US employees allowed only if probation evaluation not started -> policy Not set, status No, dates NA. Past evaluations are hidden (reappear if policy mapped again; same via imports). My profile same, view-only. Placeholders when unset: original/current probation period 0 days, probation end date NA, notice period (policy) NA, notice duration 0 days. Reports show blank. Auto-assigner treats as not in probation. Existing employees unchanged. Src: 42741331862801

### Probation
- **Create probation policy**: Org > Employees > Probation tab > Probation Policy > + Create Probation Policy: Name, Description, Probation Period Duration (Days/Weeks/Months), Maximum Extension (optional; number of times probation can be extended; 0 = no extension) > Save. [39946685688337]
- **Assign**: individually - profile > Job > Job Details pen next to Date or Default Probation Policy; update probation end date + status dropdown > Update; or choose Default Probation Policy + comments > Update. Bulk - Org > Dashboard > Summary > Quicklinks > Import Employee Job Details (Excel with probation details; only employees in sheet with details are changed). [39946685688337]
- **2026 Enterprise Probation - auto confirmation letters** (see Part B Feb 2026).
- Stubs: Milestone-Based Probation Evaluation video (49261498341265, upd 2026-07-29), change probation status (39946882909073), extend probation end date (39946882403089), update probation policy settings (39946921720977), probation feedback form (39946880345489).

## 12. Transfers, promotions and effective-dated job changes

### Future-dated employee job changes (effective dates)
- Admins schedule job-detail changes via Employee Job Details Import; system applies on effective date; current value unchanged until then. (Release notes Upd 2026-06-23 / 2026-08-24.)
- Who: HR/Global admins with Employee Job Details Import + edit job details permission and access to the employees/fields. Scoped users CANNOT bulk import. Employees cannot view scheduled changes (V0).
- Fields: Business Unit, Department, Location, Cost Center, Reporting Manager, Dotted-Line Manager, Worker Type (only Contract->Permanent per Aug article; "only when changing to Permanent" per Jun), Job Title (primary, via effective-dated framework), Secondary Job Title, Pay Band, Pay Grade, Time Type, Employee Number, Notice Period Policy. Some fields phased in by milestone.
- Steps: ORG > Dashboard > Summary > Job Details Import > download Excel; template has "<Field> Effective From" columns (e.g. Department Effective From); fill values + dates (past/today/future; not before Date of Joining; no max future limit); upload; validation (employee data, existing schedules, manager validation, duplicates); review warnings; import. Future date = scheduled; past/current = applied immediately.
- Viewing: banner on Employee Profile "This profile has upcoming changes scheduled. [View Details]" (field, current value, scheduled value, effective date, reason). Scheduled Changes Dashboard (later milestone): statuses Scheduled/Completed/Failed; filter by field/date/status; edit/cancel; bulk retry failed; activity logs. Import history shows scheduled-change indicators.
- Rules: one pending schedule per field per employee (new import replaces/overrides, admins warned); same employee+field+date duplicate in import rejects entire file; current/past-dated updates do not cancel future schedule; concurrent edit error "Other admins were trying to update this field at the same time. Please try again."; applies even on weekends/holidays/employee on leave; based on work-location timezone.
- Manager validation (RM/dotted): warning if manager on notice with LWD after effective date; blocked if manager LWD on/before effective date.
- Daily background job applies due changes, logs audit, marks Completed, triggers notifications; failure -> automatic retry, then Failed + admins notified, manual retry from dashboard; duplicate-execution protection. Edit/delete scheduled changes allowed (deleting is permanent; all audited).
- Auto-Assigner: if enabled, change of Department/Location/Job Title/Business Unit/Worker Type reassigns policies on effective date; otherwise manual.
- Audit: created/edited/deleted/applied/failed with values, dates, admin, timestamps; at Employee Profile > Job > Audit History.
- Src: 48025101711761, 50139612579089, 50139600428817

### Future-dated (effective-dated) job detail changes via bulk import (new, 2026-06-23)
- HR/admin with edit-job-details permission and access to Employee Job Details Import; permissions must cover the employees/fields. Scoped users cannot do bulk imports.
- Supported fields: Business Unit, Department, Location, Cost Center, Reporting Manager, Dotted-Line Manager, Worker Type (only when changing to Permanent), Job Title (Primary), Secondary Job Title, Pay Band, Pay Grade, Time Type, Employee Number, Notice Period Policy (some fields enabled gradually).
- Flow: Employee Job Details Import > download latest template > update data > add "<Field> effective from" columns (e.g. "Department effective from", only for fields being updated; past or future dates) > upload. Future date = scheduled; past/current = applied immediately; validation results shown. Current value stays until effective date.
- Viewing: employee profile banner "This profile has upcoming changes scheduled. [View Details]" -> panel with Field, Current value, Scheduled value, Effective date, Reason. Scheduled Changes Dashboard (later milestone): statuses Scheduled/Completed/Failed; filter by field/date/status; edit or cancel; bulk retry failed; activity logs.
- Execution: daily background job, uses employee's work-location timezone, runs on weekends/holidays and when employee on leave; audit-logged; on failure auto-retry then status Failed + admins notified + manual retry.
- Rules: one scheduled change per field per employee; duplicate (same employee+field+date) rejects the whole import; effective date cannot precede Date of Joining; no max future date; employees cannot see scheduled changes (V0); edit (value/date) or delete allowed (delete is permanent, edit creates new audit entry); existing schedule + new update -> schedule continues with warning; concurrent update error "Other admins were trying to update this field at the same time. Please try again."
- Auto-Assigner: if enabled, changes to Department, Location, Job Title, Business Unit, Worker Type reassign policies automatically on effective date; otherwise manual.
- Audit trail logs created/edited/deleted/applied/failed with values, dates, admin, timestamps.
- Src: https://help.keka.com/hc/en-us/articles/48025071269905-Lifecycle-Schedule-Future-Dated-Changes-to-Employee-Job-Details-Effective-Dates-via-Bulk-Import

## 13. Exit, offboarding and clearance

### Exit management - overview & tabs
- Exit config covers: notice period policies, resignation/termination settings + reasons, exit task lists per employee group, exit survey, tracking, F&F settlement automation (statutory deductions/taxes). Archiving exited employees NOT supported; all completed exits stay in "Exited Employees" tab.
- Exit Process (Org > Exits > Exit Process) has 3 tabs: Under Review, Exits in Progress, Exited Employees. Resignation visible to Managers, HR, Global Admins in Inbox or Exit Process tab.
- Under Review: Actions column = Review button (only for your direct reports) + three-dot menu (view details/resignation, send reminder to approver, update exit details). Review window: Edit exit details; options Accept / Reject / Retain (or set LWD and mark eligible for rehire); comment is MANDATORY. View Details shows approval history; "Review on Behalf" for pending actions by someone else; "Complete Review" moves to Exits in Progress.
- Exits in Progress: exit-action icons coloured Grey=not started, Yellow=in progress, Green=completed. Manage button opens panel with sections: Summary (pencil icon edits last working day), Assets, Finances, Survey, Team (Tasks/Teams), Tasks, Leave Settings. Filters via three dots; reports downloadable.
  - Assets: list of assets to return; "Mark as Recovered" moves Not Started -> In Progress; then "Ready for Finalization"; asset-damage charges shown and processable in Finances.
  - Survey: pre-configured Exit Survey must be enabled by manager/admin; preview available.
  - Tasks: "+ Add new task" or import from existing task list.
  - Leave Settings: control leave balance handling in notice period; choose whether notice period extends when employee applies leave.
  - Teams: when manager/admin leaves, reassign their team members to other managers (Edit, save).
- Exited Employees: employees whose LWD has passed (even if F&F pending). Pencil icon = edit exit date/status (new date + reason, save). Three-dot > Cancel Exit / Rejoin candidate. Filters + report download.
- Src: 39946725816209, 39946701666449, 39946791454865 (Upd 2025-12-18 / 2026-10-23)

### Notice period policies
- Create: Org (left nav) > Exits > Exit Settings > Notice Periods tab > "+ Create Notice Period". Fields: Name, Description, Notice Period (duration), Duration to be considered (when notice starts). Save.
- Assign individually: global search > Employee Profile > Job tab > Notice Period Policy > pencil > "Update Notice Period" window > choose new policy > Update.
- Assign in bulk: Org > Bulk Operations > Bulk Import Job Details > Download Excel Template (All Employees or only a filtered group) > edit Notice Period column > Upload Excel File > match columns > Complete.
- Three-dot per policy: Set as Default (for new employees), Edit (name/description/duration, Update), Delete (blocked if employees assigned).
- Src: 39946768364305 (Upd 2025-12-18)
- Tenure-based rule (new, Upd 2026-04-08): rule-based notice period assignment can use Tenure as criterion (GCC: notice changes after 1 yr). When tenure crosses threshold, banner on employee profile nudges HR admin to update; update is still manual (banner is prompt only). Src: 43776649001617
- Auto-Assigner (Upd 2026-08-24): assigns policies automatically by rules on attributes: probation status, department, location, business unit, tenure/work experience, other attributes; no manual approval needed any more (removes manual policy approval on employee profile). Supports multiple tenure ranges/experience bands (example 0-6 mo Probation Notice Period; 6-24 mo Standard; 24+ Senior). On opening Employee Profile > Job, Keka validates policy assignments and flags incorrect/missing/rule-needs-review. Who: HR Admins / admins with Policy Configuration + Auto-Assigner access; rules must already be configured. Changes should show in audit/tracking. Src: 50141340407825

### Resignation / termination settings & reasons
- Path: Org > Exits tab > Exit Settings > "Resignation & Termination" section > Edit Settings.
- Resignation options (HR admin): Allow employees to resign (from dashboard); Allow withdrawal of resignation (before approval); Allow preference on early last working day; Show approval status to employees (status + reviewer names in profile).
- Resignation reasons: "+ Add Reason", pencil edit, bin delete.
- Resignation Review Required: Acknowledgement (proceeds without approval) vs Approval (manager approval needed before exit starts).
- Termination: initiated by reporting manager or any admin with permission; edit under same section (Edit button).
- Common to resignation+termination: "Consider resignation date as start of notice period"; "Ensure last working day doesn't land on holiday/weekly off" with two options: set LWD before the holiday, or next working day after.
- Src: 39946721627281 (Upd 2025-12-18)
- Employee-side status tracking (Upd 2026-10-13): employee sees real-time status, approver names/pending, confirmed LWD. ON by default for all tenants. Disable: Org > Exits > Settings > Resignation Settings > uncheck "Show resignation approval/acknowledgement status to the employee in their profile". Banners: approval chain ("awaiting approval from [Name] + 2 more reviewers", click for list, then shows LWD; employee can withdraw before final acceptance); acknowledgement chain ("awaiting acknowledgement... LWD will be [date]"); no chain = accepted immediately ("exit process has started... LWD [date]"). Rejection/admin cancellation shows banner with reason. Src: 39946792956689
- No-notice-period employees (US optional policies, see section 22): resignation form shows required "Preference on last working day" date picker (current/future dates only; Yes/No removed; note "subject to mutual agreement with the employer"); LWD defaults to resignation date (or next day per exit settings) with text "No notice period policy assigned to this employee". Src: 42741331862801

### Initiate exit (individual)
- Who: employee, reporting manager, L2 manager, HR admins, authorized roles. Employee enters notice period per policy unless LWD manually set.
- Path: Employee profile > top-right three dots > Initiate Exit. Fields: Reason for exit (resignation vs termination; whether discussion held with employee - if yes summary required); specific resignation/termination reason; Notice Date; Last Working Day (default per policy or manual); Rehire eligibility + comments; optional file attachments (exit interviews etc.). Click Initiate Exit -> goes to approval stage if needed; admin accepts/rejects.
- Src: 39946630255761 (Upd 2026-10-09)
- Retain/cancel exit: from profile Actions dropdown > Cancel Exit Process (enter summary of discussions/decisions; Yes, Proceed); or Org > Exits > Exit in Process > three dots > Cancel Exit Process; if exit already approved/exited: Exited Employees tab > search > Actions three dots > Cancel & Rejoin > fill details > Save & Rejoin. Exit must be approved & in Exit in Process tab for first method. Src: 39946747431441 (Upd 2026-09-18)

### Bulk exits & settlements
- Org > Exits > Bulk Action > "Initiate Employee Exits in Bulk" or "Initiate Employee Exit Settlement in Bulk". Flow: Download Excel Template > fill names, employee IDs, LWD etc > Upload Excel File > Match Column tab (ignore mismatched columns) > Preview Data tab > Complete.
- Bulk settlement CANNOT: add gratuity/settlement amount/ad hoc payments or deductions; process expense claims & advance requests; act on unpaid bonuses and outstanding loans; process salary revisions/arrears; buy out notice period or process pending OT/shift allowances; add/update tax exemption on leave encashment; override LOP days, TDS, PT, ESI, LWF. Import also DISABLES payroll profile of all settled employees.
- Src: 39946765523473 (Upd 2026-11-27)

### Exit tasks (task templates & tracking)
- Tasks tab under Exits split into Task Tracking and Task Templates (Upd 2026-07-07). Mirrors Preboarding Task Templates.
- Create: "+ Create new task template". Options: Task Trigger (before/on/after last working day, or after completing another task); Task Owner (renamed from "Assigned To"); Approvers; Task Applies To (include/exclude); Checklist; Mandatory Attachment. Task template library of predefined templates. "Automate Tasks" banner opens two-step guide (what's new; then update old templates, set triggers and include/exclude teams or members).
- Task Tracking: pending tasks; actions View / Remind / Skip; view by Employee or by Task; Assigned To section shows counts (total, overdue, completed, pending, skipped), task owner, exiting employee, LWD, due date, status. Managers can update exit tasks on behalf of others.
- Src: 39946822053265

### Delegation of pending items on exit (Beta, Upd 2026-11-26)
- Reassigns departing employee's pending inbox items (leave, loan, probation evaluations, role-based expense approvals etc.) to new owners using updated team/role mappings. Available to all Core HR customers; HR admins with manage-exit permission.
- Path: Org > Exit > Exit Process > Exit in Progress > Actions > Manage > Exit Actions > Team & Role Dependencies > update Direct reportees, Dotted-line reportees, Keka roles (assign new owner each) > Save. Applied per confirmed exit and its effective date.
- After reassignment: item archived in previous owner's inbox; new item in new owner's; status, original due date and SLA preserved; activity log records previous owner, new owner, initiator, timestamp.
- Limits: exit only (transfers, RM changes outside exit, role/project/client manager changes, long leave don't trigger); only pending items; items created after exit use normal routing; previously orphaned items not migrated (not retroactive); self-owned, peer-based (e.g. peer feedback), manual assignments (e.g. manual offer approvals) need HR manual selection. Item types depend on enabled modules (leave, attendance, onboarding, probation, loans, expenses, assets, documents, performance, hiring, travel...).
- Src: 53420567541649, 53420594310289

### Portal access on LWD by timezone (Upd 2026-08-20)
- Portal access disabled at end of employee's LWD in their work-location timezone (earlier fixed IST). No timezone -> UTC. Admin manual disable before LWD overrides and is immediate; manual actions logged/audited. Who: HR/admins managing exits + system lifecycle processes.
- Src: 50024292297105

### Backfill requisition from exit approval (Keka Hire customers)
- Exit approvers can raise backfill requisition while approving resignation/termination (checkbox in approval task). Pre-fills employee details and salary (needs permission to view salary). Auto-submits if auto-submission configured and all required data present; otherwise approver completes/submits. Prevents duplicates. Admins can also raise from employee profile of an exiting employee or exit process screen. Release: GA (Q4 October Release), Upd 2025-12-18.
- Src: 41513631754001, 41513491522577

### Exits
- **Initiate exit**: employee profile > Actions > Initiate Exit: reason, whether discussion held (+summary), resignation/termination reason, Notice Given Date, Last Working Day (system-calculated or manual), eligible for rehire, comment, attachments. Employee enters notice period immediately unless custom LWD; goes to approval if configured (39946570289425).
- **Approval chain**: Org > Exits > Exit Settings > Resignation & Termination > Edit > **Resignation Review Required**, add approval levels; same for Termination (39946523604753). Exit reasons: same area > Resignation or Termination > Edit > Add Reason (reasons then selectable individually or in bulk) (39946721271185, Upd 2025-12-18). **Exit status visible to employee**: Exit Settings > Resignation and Termination > checkbox "Show resignation approval/acknowledgement status to the employee in their profile" (39946822965521).
- **Notice period policies**: Org > Exits > Exit Settings > Notice Period > + Create Notice Period Policy (name, description, duration in days/weeks/months). Assign: profile > Job tab > Job Details > Notice Period edit; or bulk via Org > Dashboard > Summary > Quicklinks > Import Employee Job Details (notice period must be in the Excel). Editing policy (Org > Exits > Settings > Notice Period > Edit) applies only to **future exits**; ongoing exits unaffected (39946691419793, 39946705526673).
- **Auto-extension of LWD**: leave policy setting "Extend exit date if leave is taken during notice period" (Time & Attendance > Leave Policies) extends exit date by approved leave days; to remove for one employee: Exits in Progress > Manage > Leave Settings > Edit > Notice Period Action = None for that leave type (39946816949265 Upd 2026-10-09; 39946569640593). Change exit date manually: Under Review > Review/Complete Review, or Exits in Progress > Manage > three-dot > Edit Details > exit date calendar > Save Changes (39946777251601).
- **Cancel/retain**: Org > Exits > Exit Process > Exits in Progress > three dots > **Cancel Exit Process** (reason/summary > Yes, Proceed) — works even after approval, while in Exit-in-Process stage; also from employee profile Actions > Cancel Exit Process; employee stays active (39946660086929, 39946631324049).
- **Rehire**: Reviewer must first tick "Mark as eligible for rehire"/"Ok to Rehire" (otherwise cannot rehire). Then Org > Exits > Exit Process > Exited Employees > three dots > **Cancel & Rejoin** > reason, details > Save & Rejoin > Yes, Confirm (39946795388945, Upd 2026-11-09). Ok to Rehire set at Initiate Exit checkbox or in Under Review > Complete Review; only users with exit-management permissions can change after approval (39946652736657).
- **Exit tasks**: Org > Exits > Exits in Process > Manage > Tasks > + New Task or Import from Task List; tasks land in assignee's inbox (39946560009105). Bulk (Upd 2026-10-23, recent): Org > Exits > **Bulk Actions**: Initiate Employee Exit in Bulk, Initiate Exit Settlement in Bulk, Initiate Exit and Settlement in Bulk. Gotcha: asset recovery, task addition, report reassignment and some settlement activities still need individual processing; tasks can go to multiple stakeholders via task templates (52225065163409). Location-specific clearance workflow: Org → Exits → **Task Templates** > new template > Include/exclude → Location > save and assign (46155903850257, Upd 2026-04-28).
- **Full & Final settlement**: leave encashment tax exemption editable: Exits in Progress > Manage > Finances > Review & Finalize > Step 1 Payables Components > Leave > Tax on Leave Encashment > Save & Next (39946630468497). LOP in F&F: Finances > Options > Review & Finalize > Dues & Overrides > LOP Overrides > LOP Adjustment manual amount + comment (39946571528209). FNF processed separately from regular payroll.
- **Exit survey**: edit form: Org > Exits > Exit Survey > Exit Survey Form Settings > Manage Exit Survey Form > three dots Edit question > Update (39946500929297). Enable per employee: Exits in Progress > Manage > Survey > toggle on (shows trigger date; Preview Survey) (39946556388241). Survey triggers a configured number of days before LWD; **if LWD falls inside that window the survey is NOT sent** (e.g. 10 days setting, resign Apr 5, LWD Apr 8) (39946631395601). Responses: Exit Survey > View Responses/View All Responses > filters > Excel download (39946724891281, 39946498426769).

### Exit / resignation (employee-side)
- **Resign from job**: Profile > Actions > Resign From Job (only if "Show Resignation Form for employees" setting enabled under Exit/Resignation settings); form: last working day, reason, comments, discussed with manager; status (Pending/Processed) shown on profile. Otherwise manager/admin/HR initiates. [39946818455057; 39946863086993]
- Stubs: initiate exit (39946869546257), rejoin exited employee (39946893791377), cancel approved resignation (39946882838289), remove extension of Last Working Day (39946882764945), exit process video (39946864766609), exit survey video (39946861481233), F&F video (39946684533649), asset damage recovery (39946900658577).

## 14. Exit surveys / interviews

### Exit survey
- Org > Exits > Exit Survey > "Manage Exit Survey Form" link > Add Question (under category); three dots > Edit > Update.
- Responses: Org > Exits > Exit Survey > scroll to View Responses > filters (department, location etc.) > download icon -> Excel. Can set date to send survey; sent automatically.
- Src: 39946757419665 (Upd 2026-09-18)

### Surveys (Engage)
- Engage > Surveys (Get Started on first use; Upd 2026-08-12). Build from scratch/template/New Survey; welcome and thank-you messages; question types: Short Text, Long Text, Dropdown, Single Choice, Multi-Select, Yes/No, NPS, Opinion Scale, Rating, Date; required/limits rules; Preview; Configure and Publish. Types: **One-Time** (Publish On, End Response dates) or **Automated** (trigger e.g. days after joining + response window). Audience: employees, departments, BUs, custom groups. **Make Anonymous** toggle. Dashboard: active/past surveys, filters, engagement charts; View Report with summaries/question-wise data, exportable. **Managers with permission can create surveys for their teams.** Clone: three dots > Duplicate > name/description > edit > Configure > Publish (39946587206673, 39946571386129).

## 15. Full & Final hand-off

### Full & Final (F&F) settlement
- Path: Org > Exits > Exit Process > Exits in Progress > Actions > Manage > Finances > "Review & Finalise". Prereqs: all other exit sections complete, no pending tasks, payroll processed AND locked.
- "Review & Finalise Payables" categories: Asset (damage charges/status); Leave (LOP reversals, overrides, arrear LOP, leave encashment - pick Encashment Policy or override; Pay Action dropdown Pay/Void); Attendance (overtime, shift allowances); Salary (arrears, revisions, bonuses); Reimbursements & Expenses (component claims, expense claims, advance requests, pending receipts, advance settlements); Others (notice period buyouts, gratuity, loans, one-time payments, tax/contribution overrides). Save & Next.
- Finalise: Change Settlement Mode -> One-Time Complete Settlement (confirm "Yes, Continue"; review summary; Download F&F Statement; Settlement Status: Pay it / Void it / Already Paid; if Pay it choose Settlement Month; Finalise > Confirm) or Periodic Partial Settlement (Manage per section; status per section; settlement month; Save; Finalise > Confirm).
- Can revisit Finances later to edit/reprocess or change settlement month after finalisation. Changes only saved on Save.
- Src: 39946770277009 (Upd 2026-10-09)

### Full & Final (F&F / FnF)
- **Release F&F statements by email** (May 2026, upd 2026-06-23; .../47864887480337): HR/Payroll admins send F&F statements to exited employees' personal/registered email. Bulk: existing Manage Payslips has new "FNF Statements" tab - view finalised settlements awaiting release, select one/many, send in one action, filter by Department, Business Unit, Location, Status. Individual: new "Release FNF Statement" action wherever FnF settlement viewed in Exit module. Templates: tenant-specific subject + body with placeholders Employee Name, Employee Code, Last Working Day, Settlement Amount, Company Name, Settlement Month; default template + preview. Audit: who released, when, delivery status per employee; released ones show release date and can be re-sent.
- **View/edit payables** (upd 2025-12-23; .../39946616766993): Org -> Exits -> Exit Process tab -> Exits in Progress -> employee -> Manage (Actions) -> Finances tab -> Review & Finalise -> "Review and finalise payables" page: Leave (left menu) sets leave encashment; Others tab: enable Gratuity, One-time payments, any other settlement amounts; Save & Continue.
- **Ad-hoc deduction** (upd 2025-12-23; .../39946626357521): same path to Review & Finalise -> "One-time Deductions" under Others -> "+Add One-time Deductions" -> Deduction Type, Amount, Comment -> Save -> Save & Next. (For e.g. outstanding loans, unpaid expenses.)
- **Notice period buyout** (upd 2025-12-23; .../39946625068945): Payroll (left menu) -> Settings tab -> Notice Period Buyout tab -> Add Buyout Policy -> Name + Calculation Expression (per-day value; type components or "+Existing Salary Component") -> Save. Buyout = amount equal to unserved notice days (e.g. 60 required, 30 served -> 30 days' salary).
- **Download F&F statement** (upd 2025-12-23; .../39946614969873): Org -> Exits -> Exit Process -> Exits in Progress -> Manage -> Finances -> Review & Finalise -> Page 2 "Finalise" -> bottom -> "Download F&F Statement".
- **Change settlement month** (upd 2025-12-23; .../39946498257809): clearance typically 30-45 days after LWD. Path to Review & Finalize -> Finalize step -> "Payable Summary" -> Manage -> adjust Settlement Date -> Save.
- **Leave encashment beyond available balance** (upd 2026-09-16; .../50940596467473): F&F encashment days are driven by leave balance; extra days CANNOT be added as ad-hoc payment (ad-hoc would not count as encashment nor for tax exemption). Workaround only if truly eligible: (1) extend/update LWD to today/future so employee is active again (balance not editable once exit marked); (2) Employee Profile -> Leave -> select plan/type -> manually set balance (e.g. 10) and save; (3) verify; (4) set LWD back and proceed with F&F -> Leave Encashment section -> process days; (5) amount computed from configured encashment formula, treated as leave encashment.
- Related release items: Exit Settlement v2 US, US Payroll Exit Settlement, PT during exit (India), TDS during resettlement (A).

## 16. Assets

### Assets
Roles: admins manage (Org > Assets); employees see assigned assets on own profile Assets tab. Prerequisites to add assets: asset category & types, Asset ID series, asset conditions.

**Asset categories & types** (Org > Assets > Asset Categories & Asset Types)
- Category = group; type = item (e.g. Computer Peripherals > Mouse, External Hard Disk, External Keyboard). "+ Add Asset Category" (name, description), then "Add them here" to create asset types: name, icon, description (optional), custom attributes (optional).
- Standard attributes (all types): Asset ID, Asset Name, Description, Location, Purchased on, State of the asset, Condition.
- Custom attributes (+ Add Attribute): 6 field types: Text box, Text area, Single select, Date, Number, Multi-select; can mark Mandatory; remove with cross icon; select options added in Value column (Enter per option). Save with "Add Asset Type".
- Bulk import: Org > Assets > Asset Categories & Asset Types > dropdown next to + Add Asset Category > Use Bulk Import; or Settings > Data Imports > Bulk Add Asset Categories and Asset Types. Download Excel template > fill > Upload Excel File > verify auto-mapped fields > Continue (preview) > fix errors > Continue. Can upload categories only or categories+types; Asset Category Name mandatory; custom attributes cannot be bulk uploaded (add later via Actions > pencil > Edit Asset Type > + Add Attribute).
- Src: 39946629752465-Asset-categories-Asset-types

**Adding assets** (Org > Assets > Asset List; updated 2026-10-09)
- Single: choose Category + Asset Type > "+ Add asset type"(button; prefilled) > Asset ID series dropdown (auto-generated) or Manual > Asset Name, optional Description > Location, Date of Purchase, Warranty Expiry Date, Asset Custom Fields, Asset Condition, Asset Status, Asset Image > Add.
- Bulk: Asset List > pick category/type > "Bulk add/update asset inventory" > Excel template > Upload Excel File > auto-map columns (editable) > Continue (error check) > Continue; or Settings > Data Imports > Assets Import. Limits: no bulk asset images; Asset IDs must be entered manually (series not auto-sequenced in bulk).
- Src: 39946711397649-Adding-An-Asset

**Asset ID series** (Org > Assets > Settings > Asset ID Series > + Add Asset ID Series)
- Fields: Series Title, Description (opt), Prefix, Number of Digits (e.g. 4 -> 0001), Suffix (opt), Next Number (start e.g. 1001 -> LAP-1001), Enable Series toggle (inactive = hidden from dropdown). Editable after save. Example LV-01-TP.
- Src: 39946667173265-Managing-Asset-ID-Series

**Asset conditions** (Org > Assets > Settings > Asset Conditions > + Add Condition: name, description)
- Defaults (editable/deletable): Good, Fair, Poor. Actions: Edit (Update) / Delete (confirm). Assign condition when adding asset in Asset List.
- Src: 39946765997201-Managing-Asset-Conditions

**Managing assets overview** (updated 2026-11-05): tracks assignments, conditions, damage-charge recovery, accountability. Admin: Org > Assets. Employee: Employee Profile (search) > Assets tab. Admins can update recovery details (recovery date, person who recovered) until payroll/F&F settlement finalized, then not editable. Src: 39946708828305-Managing-Assets-in-Keka

**Asset requests** (Org > Assets > Settings > Asset Request Settings)
- Enable "Asset Request Feature"; Configure (first time) / Edit Settings. Step 1 select requestable asset types (checkboxes) > Continue. Step 2 approval workflow: approvers by employee name or role; + Add New Level; optional Auto-Approval (if no action in X days); Notify All Previous Approvers (on by default); Finish Setup.
- Employee: Profile > Assets > Asset Requests > "+ Asset Request" > New Request (pick from predefined list, justification comment, Submit) or Replacement Request (choose assigned asset, issue description, optional image, Submit; shows Asset Name, ID, Assigned On, Category & Type). Tracking columns: asset name, category & type, status, waiting on, actions (View, Edit, Withdraw); statuses pending/approved/rejected/assigned.
- Admin: Org > Assets > Asset Requests, Pending/Closed (approved/rejected/fulfilled). Pending columns: Asset, Category, Requested by, Request type, Department, Employee location, Status, Waiting on, Actions (Approve/Reject, View Request). Can comment, give reject reason, "Assign Asset" after approval. Approvers also get requests in Inbox > Asset Requests (employee name, date/time, asset, reason, activity history; approve/reject; resolved go to Archived).
- Src: 39946692902417-Requesting-Assets (updated 2025-12-18)

**Assigning assets** (updated 2026-10-14)
- From Asset List: Org > Assets > Asset List > category/type in left panel; table columns: Asset Name, ID, Location, Condition, Status, Acknowledgement Status, Assigned To, Warranty Expiry Status, Warranty Expiry Date; Actions (...) > Assign Asset > Assign Asset To, Assignment Date, update Asset Condition, Request Acknowledgement checkbox > Assign.
- From Employee Profile: Assets tab > Assigned Assets > Assign Assets > category/type > pick asset (Name, ID, Category, Type, Location, Condition) > Assignment Date, condition, optional acknowledgement > Assign (Assign Asset To prefilled).
- "Assigned assets" tab actions: View audit history, recover asset, Mark as not available, Update asset condition, Edit asset details.
- Src: 39946725842705-Assigning-Assets

**Asset acknowledgement** (updated 2026-10-09)
- Request Acknowledgement is checked by default at assignment. Employee gets Inbox task (Take Action tab) with asset name, ID, location, category, type, condition, image; click Acknowledge; optional comments/questions (cannot be added after acknowledging); moves to Archived.
- Admin: Org > Assets > Asset Acknowledgement > Pending Acknowledgements (Asset ID, Name, Assigned To, Assigned On, Condition); actions: View Request (employee comments), Remind (email), Recover Asset, Edit Asset Details. Completed Acknowledgements tab for audit. Employees cannot manage pending acknowledgements.
- Src: 39946711448593-Managing-Asset-Acknowledgement

**Asset damage charges**
- Charge at recovery or when marking unavailable (not only at exit). Via Employee Profile > Assets > Assigned Assets > Actions (...) > Recover Asset; or Org > Assets > Asset List > select asset > employee list > Recover Asset. Form: tick "Charge employee for asset damages", amount, collection method, date, reason, optional supporting docs; "Save & Recover". Email to employee and asset manager.
- Collection modes: Collect from Payroll (ad-hoc deduction; status Collected after payroll processed); Collect from Outside (cash etc.; privileged user manually marks Collected); Collect During Exit (F&F) (stored on profile, auto applied in Full-and-Final).
- "Asset Damage Charges" tab shows employees/managers pending charges and status. Asset History: Org > Assets > select asset > View Audit History (past damage incidents, amounts, recovery status).
- Src: 39946821166481-Recovering-Asset-damage-charges

**Asset reports** (Org > Assets > Reports; admins)
- 3 reports: All Assets in Each Asset Type (filters: asset categories, types, status, location, warranty status, warranty expiration date; Run; Excel download; save view; schedule send; column options via three dots), All Assets (Excel download, column options, save view), Recovered Assets (filters: recovered-on date, category, type, location; Excel or PDF). Downloads always include all columns regardless of in-app column selection.
- Src: 39946717866769-Asset-Reports

### Assets
- Roles: Asset Manager role (add/assign assets, approve requests/changes) assigned via Global Settings > Roles and Permissions > User Roles > Asset Manager > Manage Users, with scope (department, location, business unit) + Add New Scope (39946652605713).
- **Asset request settings**: Org > Assets > Settings > Asset Request Settings > Edit Settings; checkbox "Allow employees to raise new/replacement requests"; approval chain Level 1, 2… (+Add New Level; e.g. Reporting Manager then Asset Manager; Level 2 only after Level 1 approves); optional **Auto-approve after N days** (if Level 1 doesn't act, request moves to Level 2 — it bypasses L1, not final approval); Finish Setup/Save Changes (39946601089169).
- **Unavailable status**: Org > Assets > Settings > Unavailable Status > + Add Reason (name + description). Defaults: Damaged, Lost, Sold, Under Repair — editable/deletable. Set on asset: Org > Assets > Asset List (category filter on left) > three dots > **Mark as Not Available** > reason, optional Asset Condition, optional note (39946667064081, 39946514900113). **Asset Condition** tab in Settings: Add Condition (e.g. Fair, Good, Poor) with description.
- **Damage charges** (new, Upd 2025-12-10): can be levied at recovery or when marking unavailable, not only at exit. Options: **Collect from Payroll** (ad-hoc deduction in that payroll cycle; status becomes "collected" after payroll processed), **Collect from Outside** (cash/other; authorized user manually sets "collected"), **Collect During Exit** (recorded on profile; auto-deducted in full and final settlement) (39946779972369).
- Assign assets: individually via employee profile > Assets tab > Assign Asset (category, type, location; date; optional condition, image, note — **images only possible for individual assignment**). Bulk: Org > Assets > Asset List > **Bulk add/update assets** > Excel template > upload > match/ignore columns > preview > Complete (39946515179025).
- Edit assigned asset details: Org > Assets > Assigned Assets > three dots > Edit Asset Details, or employee profile > Assets tab; Update Asset (39946627916561). Delete asset: Org > Assets > Asset List > category > Actions > Options > Delete Asset > Confirm — **permanently deletes** (39946664947985). Audit history: Asset List > category > three dots > **View Audit History** (who edited what and when) (39946525906961).
- Employee view: profile icon > Profile > Assets > Assigned Assets tab (39946627047825). Admin list of employees with assets: Org > Assets > Assigned Assets (employee, department, location, employment status, asset details) (39946555600657).
- Reports (Org > Assets > Reports): **Recovered Assets** (date range; filters Asset Category/Type/Location; shows condition and recovery date) (39946559708433); **All Assets** (filters Category, Type, Status, Location, Warranty Status, Warranty Expiry; Excel) (39946525925649).

## 17. Self-service, logins, home, mobile app

### UI refresh (Home, Welcome, Profile)
- New banner and personalised welcome message on Home, theme variations; redesigned Welcome page for new joiners; Profile page with rounded photos and colour-themed banner; light and dark mode; 5 theme colours; responsive; no setup needed.
- Src: https://help.keka.com/hc/en-us/articles/39946846471185-Visual-Refresh-for-Home-Welcome-and-Profile-Pages (2025-12-18)

### Kiosk (attendance)
- Create: Global Settings > **Kiosk Management** > + New Kiosk > name > auth method **Facial Recognition with PIN (fallback)** or **PIN-only** (if PIN-only, facial recognition cannot be enabled) > Save > **Generate Key** (unique key links device to account) (39946774381329).
- PIN fallback: Kiosk app > People tab > employee > **Show Login Code** (39946792534417).
- Offline: data stored locally, auto-syncs when internet returns; failed sync shows notification bottom-left with last sync time; click > **Sync Now** (Upd 2026-01-06). Suited to factories, warehouses, construction sites (39946789457681).

### Logins, invites, authentication
- **View disabled logins**: Org > Employees > Logins tab > Login Registrations > Login Status filter > "Login Disabled"; can export, filter by department, location, employment type. [39946668803089]
- **Enable disabled login**: global search > profile > three dots top right > Enable Login > Confirm. Disabling exists for resignation, long absence, role change (stub: 39946892606737). Existing credentials work again. [39946618969745]
- **Resend invite**: single - global search > Resend Invite. Bulk - Org > Employees > Logins > Login Registrations > Login Status = "Invited - Not Registered" > select > Invite Employee. Employees register via emailed invite to work email. [39946524081297]
- **Bulk invite**: Org > Dashboard > Quicklinks > Bulk Operations > Bulk Invite Employees > filter Department, Location (unregistered) > select all > Invite Employee. [39946516942353]
- **Unblock email**: Org > Employees > Logins > Login Registrations > employee with Email Status Blocked > three dots > Unblock Email. [39946498821777]
- **Admin sends password reset link**: global search > Actions > Reset Password > Confirm; emailed to registered address. [39946625358481]
- **Login history**: Org > Employees > Logins > Login History > date range (source, IP address, login time recorded). Report: Org > Dashboard > Employee Reports > Logins > Login History > Business Unit mandatory + other filters > Run > Download. [39946529907729, upd 2026-10-30]
- **Authentication modes (admin)**: Global Settings (gear by org name) > Integration and Automation > Authentication tab > enable/disable modes; Microsoft 365 and Google Workspace one-click login (no password/OTP); login icons appear on sign-in page. [39946568994705]
- **2FA login**: choose Keka Password > email, password, captcha > "Verify Your Identity" > Text Message or Email code > Login. [39946618199313, upd 2026-06-26]
- **Employee login methods** (employee guide): Microsoft Account, Google Account, Keka Password (email + password + captcha; code to email/mobile), Mobile OTP (mobile number + OTP + captcha). Admin can enable/disable each; captcha on password and mobile-OTP; must use work/school account not personal. [39946848342673, upd 2025-12-05]
- Stub: "2 Factor Authentication on keka" (39946899604497), IP network whitelisting video (39946882938641).

### Home dashboard / engagement / communication
- **Home widgets (admin)**: Home > Dashboard > gear next to Quick Access; Add a Widget, remove (x), gear to edit title/colour, drag via move icon, Done. Applies to all employees. [39946617979409]
- **Quick Links widget**: Home > Quick Access gear > Add on Quick Links widget > gear on widget: link Name + URL, multiple links; max 18 links. [39946573969169, upd 2026-09-24]
- **Daily Email Digest**: sent to all employees 9:00 AM by default; content: birthdays, anniversaries, peers on leave/WFH/on duty, praise received, pending actions. Customise: Global Settings gear > Communications > Email Digest > three dots > Edit: Subject, Time, Add Widget (Title, data), widget gear/x, live Preview > Update. [39946618840081]
- **Posts**: Home > Dashboard > Post tab; @mention, image, emoji; target Organization Wall (all) or Department Wall (department only). Posts cannot be edited, only deleted. [39946663314705]
- **Restrict wall posting**: Engage > Wall Settings > pencil > Organization Wall Settings uncheck posting options > Update (default: all employees can post). [39946499551633]
- **Announcement history**: Engage > Announcements > "Announcements by Me". [39946523571601]
- **Edit released poll**: Engage > Polls > Published Polls > three dots > Edit > Update. [39946564573969]
- **Employee dashboard (guide)**: Quick Access (left) widgets: Time (web clock-in/out, remote clock-in, WFH request, On Duty, Partial Day Off), Project Time, Inbox (Take Action), Holidays (View All), On Leave Today, Working Remotely, Leave Balances (Apply Leave, View All Balances), Quick Links; Wall (right): posts, announcements (notify, request acknowledgment, expiry time, audience, "Configure & publish"), polls (expiry, notify, anonymous), praise (reason, badge, attachments, audience), daily updates, wishes on birthdays/anniversaries; multi-department users switch department wall by dropdown. [39946758284689, upd 2026-10-21]
- **Employee profile (guide)**: name > View Profile; tabs About (Summary, "What I love about my job", interests, Timeline, Wall activity, Praise), Profile (mandatory fields red, completeness indicator), Job, Documents, Assets (Request Replacement via three dots), Actions > Resign. [39946863086993]
- **Employee directory / org tree (guide)**: Org > Employees > Organization Tree (Top of the Org / Me, expand/collapse, group by department, card shows designation, department, reporting structure, location; download PDF/image/CSV, Expanded Tree) and Employee Directory (default shows own department; search + filters; three-dot > Open Profile). [39946766647313, upd 2026-09-23]
- Stubs: awards, peer-to-peer rewards, announcements visibility override (39946954924817), Pulse surveys / single comprehensive survey mode (41513697752081, 41503612228497, 41503419174801, 39946877932561, 39946937359249).

### Mobile app
- **Homepage** (upd 2025-10-14; .../39946833086481-Exploring-the-All-in-One-Homepage-on-Keka-s-Mobile-App): Quick Access: Apply Leave (pick dates; "Specific Dates" shows teammates off; leave type, note, notify people, shows overlapping team leave); Apply WFH (dates, reason, notify, see similar requests); View/download Payslips; Raise internal Helpdesk Ticket (category, title, reason, attachments); Raise Expenses (expense with receipts or advance request; type e.g. travel/food, link project/cost centre, details, save to claim later or submit; "Add Advance/Travel Booking" for advances, multiple expenses per advance, "Submit Request"; bundle into one claim); Leave Balances (left + history); Shift widget (clock in, attendance history, regularization/adjustments, apply leave, work options: WFH/outside duty/partial day); "Off this Week" team leave; "Wish Them" (anniversaries, new joinees, birthdays); Announcements (react/comment); Upcoming Holidays (full list on tap).
- **Profile** (upd 2025-10-14; .../39946856750353-Manage-Your-Profile-with-the-Keka-Mobile-App): open via display picture top-left. Tabs: Summary (about, interests, hobbies, experience, current role, praises received, education, team details, add previous work experience), Timeline (promotions, achievements, milestones), Personal (view/edit contact, insurance, address - tap edit per section), Job (employee ID, title, notice period, business unit, department, worker type, assigned policies).
- **My Team** (upd 2025-10-14; .../39946818389137-Stay-Updated-with-Your-Team-Using-Keka-s-My-Team): upcoming leaves of peers, reporting manager details, list of department members, department updates (new members), praises within My Department.
- **Inbox** (upd 2025-10-14; .../39946833542161-Managing-Requests-and-Notifications-using-Inbox-in-Keka-Mobile-App): single tab of pending actions (approvals, feedback forms, updates); Archive = historical request records grouped by type.
- **Assets on mobile** (upd 2026-04-14; .../45406760050577-Mobile-Asset-Management-for-Employees): path Me -> Assets -> Asset Requests; list shows asset name, type (New/Replacement), date, status (Pending/Approved/Rejected/Assigned), approver; tap for detail. New Asset: dropdown if asset list configured else manual name, plus reason, Submit. Asset Replacement: choose assigned asset (available only if you have one) + reason. Goes through configured approval workflow, same as web, synced. Limits: one request at a time; asset availability not shown before requesting.
- **Announcements** (upd 2025-12-09; .../41763959822865-Create-Publish-and-Manage-Announcements-in-Mobile-App): creators with privileges: types Post, Poll, Praise; Announcements section -> Create Announcement -> choose type -> compose -> optional Save as Draft. Admins can target specific employees, schedule future date/time, set optional Announcement Closing Date. Actions: edit, Copy Link, Clone, View Stats (reach, engagement, acknowledgements), set closing date. Display: likes, comments, Acknowledge buttons visible upfront; reply to and emoji-react to comments.
- **Wall** (upd 2025-12-09; .../41765215042449-Using-the-Wall-to-Post-View-and-Engage-in-Keka): all see praise, general posts, polls. With posting privilege: Add Post -> Poll or Post -> write, attach files/images -> choose Wall or group -> Post/Cancel. Emoji reactions on posts and comments, see reaction list by tapping count, comments, Acknowledge where enabled; birthday and work anniversary posts.
- **Business Partners** shown on mobile (June 2026) - see A.

## 18. Approvals, inbox, workflow triggers and notifications

### Event triggers, email, webhook, Slack
- Path: Global Settings (gear in header) > Communications > Event Triggers; tabs per area (Employee, Documents etc.). Search event; "+ Add New Event" if missing; "+" on event row to add actions; "+ Add Action" types: Send Email, Webhook, Slack Notification. Status toggle enables/disables trigger.
- Email action: Name, Subject, recipients (To: addresses or roles), Select Template (Keka default or custom saved template) > Create. Welcome Event fires on new employee's joining day.
- Webhook action: Name, URL (Keka sends HTTP POST with JSON event), optional Headers and Params (auth tokens etc.). Can combine email + webhook on same event.
- Slack action: Name, Slack Incoming Webhook URL, Test button, then Create. Example: Documents tab > Employee Document Expiry Reminder.
- Slack app setup: api.slack.com/apps > Create New App > From Scratch > name+workspace > Incoming Webhooks toggle on > Add New Webhook to Workspace > pick channel > Allow > copy Webhook URL for Keka.
- Birthday trigger: Global Settings > Communications > Event Triggers > Employee tab > find Birthday Trigger > Status on > "+" under Action Types; default "Execute on the day"; +Add Action > Send Email (name, To recipients, subject, template). Optional "+Add Conditional Criteria" (date before/after criteria; default "Add Criteria to Trigger Actions" with operator "equal to" and value "working"; "+Add New Filter").
- Organization Document Added trigger: Settings > Communication > Documents > Organization Document Added (+ Add new event; status Enabled) > Add Action > Send Email. Recipients fixed to all employees (not modifiable). Fires when privileged user uploads in Org > Documents > Organization Documents.
- Src: 39946745090321, 39946613166609, 39946776607377, 39946750922129 (Upd 2025-12-17/18)

### Real-time notifications (Upd 2025-12-18)
- Bell icon in top bar; real-time alerts across modules (Helpdesk, Pulse, Announcements); notification sound; mark as read from dropdown; browser notification enable/disable prompt on first login. Src: 39946823531409

### Email & notifications
- **Email history**: Org > Employees > Logins > Login Registrations > three-dot > Email History; list + date-range filter (login credentials, invites) (39946809194385).
- **Event triggers** (default emails per module): Global Settings > Communications > Event Triggers > pick category > Status toggle on/off (39946691966225).
- **Daily email digest**: default sent daily to all employees; contents: pending tasks, birthdays, work anniversaries, team on leave. Global Settings > Communications > Email Digest > three dots > Disable/Enable (confirm) (39946685777041).
- **Reminders for missing employee documents**: Org > Documents > Employee Documents > **Pending on Employee** > By Employee / By Document > **Nudge All** (39946523959569).
- All Upd 2025-12-22.

### Approvals (generic workflow behaviour)
- Level skipping: "Auto-approve and skip this level if no action is taken in X days" -> moves to next approver, all levels except final. "Auto-approve if the approver is missing" skips a level when approver not registered in Keka, has left, or lacks assigned role (e.g. Reporting Manager role unassigned). Final approver skipped only if not registered in Keka. [39946619341969]

### Manager inbox / approvals (web)
- **Using the Keka inbox** (upd 2025-10-15; .../39946833842065-Using-the-Keka-inbox): central hub for tasks, requests, approvals. Visibility depends on org policies and subscription plan. Inbox menu -> "Take Action" tab lists Pending Tasks; click task for details; action buttons vary by type (leave: Approve/Reject; exit: "Take Exit Action" opens window to choose option, add comment, save). Status drop-down: Not Started / In Progress / Completed; Attach File; comment box + speech-bubble icon posts (notifies concerned employee immediately); must click Save. Notifications section (reply note/comment from notification). Archive = record of past THREE months of activities; click to see details.
- Manager Actions > Core HR: two video-only pages (Report Emailing Automation, upd 2025-11-26 .../39946911461777; Reporting Manager managing profile changes, upd 2026-05-11 .../39946699728657) - no detail text.
- Related: Full Hierarchy visibility for managers (A, May 2026); Keka MCP "Get pending approvals" (B).

## 19. Roles, privileges, business partners and security

### Roles & privileges
- Advanced Scoping for User Roles (Upd 2026-06-17): AND / OR / Nested scopes for role data scope. Categories: Location, Department, Business Unit, Sub Business Unit. Who: admins with Settings > Roles & Permissions / manage User Roles. Steps: Settings > Roles & Permissions > User Roles > pick role > Manage Users for Role > "+ Add New" scope block > "+ Add Condition / + Apply Logic" (drawer from right) > pick category/value; same-category values via OR; "+ Add Nested Scope" then change operator to AND and pick different category > "Apply Scoping Logic" > Add users > Save. Rules: group OR values of same category; AND only across different categories; AND within same field (Location==Delhi AND Location==Noida) returns zero employees. Examples: Dept==X AND (Location==Mumbai OR Pune).
- Granular import privileges (Upd 2026-01-08; Beta then GA): former single privilege "Core HR Privileges > Manage Data Imports" (35+ import actions) split into one privilege per import op, naming coreHRPrivileges.<Module>.<Action>Import; assignable individually in Admin UI. Legacy combined privilege still works; where enabled, atomic ones auto-enabled. User can import with either legacy or relevant atomic privilege.
- Src: 47821185158929, 42624377443345
- Related privileges named: "Manage document definitions" (document type country access), "Manage Letter Template" (letter templates), "Manage Probation Policies" (milestone probation), "create form/edit privileges" (probation feedback forms), "Private Candidate Permission" (confidential hiring).

### Branded email domain (new, 2026-08-20)
- Path: Global Settings > Communications > Email Settings tab > + Add Custom Domain: Display Name (sender name), Domain (e.g. company.com), Alias (default alias) > Next. Keka generates CNAME and TXT DNS records; add them in DNS provider exactly as shown, return and click Confirm. Verification completes only when all records validate (propagation delay possible).
- Src: https://help.keka.com/hc/en-us/articles/50023295489681-Configure-Your-Own-Branded-Email-Domain

### IP whitelisting
- Path: Org > Settings > IP Configurations (moved from Time Attend > Settings > IP Networks; data migrated). + Add IP address: network name (e.g. Office Network), IP range(s) (multiple per network); current IP shown; toggle in window to enable whitelisting now or just save. Enable later with "Whitelist Enabled" switch; confirm prompt.
- Once enabled, all other networks blocked incl. Global Admins; misconfiguration can lock out everyone. Safeguards: no whitelisted IPs = restriction off; first whitelisted IP must be your current one; cannot turn off current IP while others remain whitelisted. Affects web portal only; mobile app unaffected.
- Src: https://help.keka.com/hc/en-us/articles/39946765463697-Configuring-and-whitelisting-IP-Networks (2025-12-18)

### RBAC Core HR and employee-based privilege scoping (updated 2026-10-08)
- Role = what actions; Scope = which employees/configurations (Legal Entity, Location, Business Unit, Department etc.). Now covers employee-level permissions plus selected Core HR configuration permissions; country-specific configs follow Legal Entity > Country mapping (user scoped to India LE gets India configs; US+UK LEs gets both; Global Admin all). Lets local HR admins avoid depending on Global Admin.
- Employee-level permissions: Employee Profile Actions (Enable/Disable Login, Manage Mobile App Access, Send Password Reset Email, Change Employee Password, View/Download ID Card, View Audit); Login (View Employee Login History, View Employee Email History); Documents (Manage Bulk Upload Documents); Private Profiles (Manage Private Profiles).
- Configuration-level permissions: Exit (Notice Period Policies, Exit Surveys, Exit Task Templates, Exit Task Lists); Onboarding (Onboarding Task Templates); Employee Settings - country-specific (Customize Employee Profile Fields, Manage Identities Configuration) and non-country (Manage Job Titles, Manage Employee Settings, Manage Employee Timeline); Probation (Probation Policies, Probation Feedback Forms); Documents (Employee Document Definitions, Organisation Document Folders, Organisation Documents). Document template scopes only for LEs in admin's scope; LE selector shows only assigned LEs.
- Restriction: Customize Employee Profile Fields, Manage Identities Configuration, Manage Job Titles, Manage Employee Timeline, Manage Employee Settings only assignable to Legal-Entity-scoped roles (not BU/Location/Department-only scopes). Countries outside scope hidden; if multiple LEs map to same country admins of either can manage it; Global Admin sees all.
- Org-wide settings (scoped admin changes affect entire org): Resignation, Termination, Background Verification (BGV), Form I-9, Employee Timeline settings, Employees > Settings. Probation policy editable only when scope fully covers policy assignment (partial overlap hidden).
- Also scoped across Engage: Announcements, Polls, Surveys, Rewards.
- Src: https://help.keka.com/hc/en-us/articles/49585317866513-RBAC-Core-HR-Role-Based-Access-Control-and-Employee-Based-Privilege-Scoping

### Business Partners (HRBP etc.) (updated 2026-09-28)
- Dedicated stakeholders (HRBP, Finance BP, Legal BP, Payroll BP, Recruitment BP or custom) assigned to employee groups independent of reporting manager. Used in employee profiles, approval workflows, notification (email trigger) workflows. HR/Admins create roles, assign, configure permissions; managers and employees view assigned BPs on profile (also mobile app).
- Setup: Settings > Roles & Permissions > Business Partners tab > default role "HRBP Default" or Create Role (Create from Scratch or Clone Existing Role; Role Name, Description, permissions; Save). Assign: open role > +Add New > define employee scope > select user > Save. One BP per scope; employees matching multiple scopes get multiple BPs (e.g. BU=Private Wealth AND Dept=Wealth Management; BU=Private Wealth AND Location=Mumbai).
- Display: Employee Profile > Job Information > Organisation Details, one field per BP role (single, multiple, or "-" none), visible to employees and admins.
- Workflows: open workflow > add approval stage > select Business Partners > choose role; auto-routes to the employee's BP. Email triggers can select BPs. Manage Permissions on role > Save.
- Delete role only if no users assigned and at least one other BP role exists; removal strips it from BPs, profiles, approval workflows, email triggers.
- Src: https://help.keka.com/hc/en-us/articles/47900126216465-Business-Partners

### Advanced scoping for user roles (updated 2026-06-17)
- For admins with Settings > Roles & Permissions access / User Roles manage. Supports OR (same category, e.g. Location = Mumbai OR Pune), AND (different categories intersection), and Nested Scopes (group ORs, link to another category with AND, e.g. Department == X AND (Location == Mumbai OR Pune)). Categories: Location, Department, Business Unit, Sub Business Unit.
- Config: Settings > Roles & Permissions > User Roles > role (e.g. Asset Manager) > Manage Users for Role > [+ Add New] scope block > + Add Condition / + Apply Logic (drawer from right) > pick category/value > + Add Condition (OR) > + Add Nested Scope, switch operator to AND, different category inside > review visual > Apply Scoping Logic > Add users > Save.
- Rule: never AND values of same field (Location == Delhi AND Location == Noida returns zero employees).
- Src: https://help.keka.com/hc/en-us/articles/47821151617681-Advanced-Scoping-for-User-Roles

### Roles & Permissions (RBAC)
- Nav: Global Settings > Roles & Permissions. Tabs: **User Roles** (admin-responsibility based) and **Implicit Roles** (position based). Also a **Visibility** tab (see section 2 / legal entity restriction). Roles = access keys; permissions = what each role can do.
- Predefined User Roles named across articles: Global Admin (full access incl. financial data + executive dashboards; limit to few people), HR Executive (all employee data except financials), Project Admin (Projects module: team assignments, tasks, expenses), Asset Manager (assets: add/assign, approve asset requests), Payroll Admin (full payroll), HR Manager (all employee info incl. sensitive financial), Performance Admin (review cycles, feedback, goals), Requisition Manager (job requisitions in Keka Hire), Expense Manager (all expenses/approvals), Travel Desk Manager (travel booking requests/approvals), Help Desk Manager (helpdesk tickets/queries). The overview article also lists "Payroll Manager" as a predefined role. Audit Manager is a custom role created by admin (see Audit logs).
- Assign/remove users: Global Settings > Roles & Permissions > User Roles > select role > **Manage Users**; add by typing name and picking from dropdown; remove with X; **+Add new scope** to add conditions/filters (department, location, business unit etc. — scope per user); Save. **Only Global Admins can create, assign, or remove user roles.**
- Create custom role: User Roles > **+New Role**: Role Name, Role Description, then under Feature pick module (e.g. Attendance, Payroll) and tick Privileges (individually or all at once); Save.
- Hire custom role: dropdown next to +New Role > **+Add Hire custom role**; categories Permissions, Job, Offer Management, Others with checkboxes; Save; assignable to recruiters/hiring managers.
- Edit privileges of existing role: select role > pencil icon > Privileges > tick/untick > Update. Privileges tagged **'Global'** may need wider system access and are linked to other parts of the platform.
- Implicit roles (auto-assigned by job position): Reporting Manager, Department Head, Business Head. Use cases: approve leave/expenses, access direct-reports' documents, department-level requests/budget approvals, asset issuance or financial approvals, custom approval chains. Managed in Implicit Roles tab as a **matrix** (privileges on left, implicit roles/designations across top); buttons **Expand All**, **Edit Permissions** (checkboxes per privilege/role) then **Save Permissions**. Global Admins have full control of these.
- Restrict employee view across legal entities / business units: Global Settings > Roles & Permissions > **Visibility** tab > edit > choose **Legal Entity** > Save Configuration. Effects: employees cannot see, search, see activity of, or extract info on employees of other legal entity/BU. Gotchas: privileged users (those added in User Roles) exempt — effective view = scope of privilege UNION visibility-setting scope; special rights limited to privileged user's scope; reportee and reporting manager can always view each other; rest of product unchanged.
- Src: 39946719445393 (Upd 2025-12-18), 39946742389521 (2025-12-22), 39946612592017 (2025-12-22), 39946780051729 (2025-12-22)

### RBAC visibility ("Users" tab / View My Permissions) — new, Alpha
- New **Users** tab inside Roles & Permissions: admins see all users per role, scopes applied to each assignment, and resulting effective permissions; shows whether access is direct or inherited via scope-based role. "**View My Permissions**" for any user assigned a role: their roles, scopes, allowed actions, restricted actions with reason (global-only privilege, privilege unavailable in the selected scope, privilege not enabled for role).
- Availability: **Alpha, selected customers only**; RBAC-enabled customers find it under Roles & Permissions (article says Settings → Roles & Permissions → Users tab). Upd 2025-12-22.
- Src: 41029545376913

### Roles & privileges
- **Global Admin & custom roles**: Global Settings > Roles & Permissions > Global Admin section > Manage Users > search/click employee > Save. New role: + New Role > Name, Description, Features list, privileges > Save; then User Roles list > Manage Users for that role > add employees > Save. (Custom roles may be an add-on per preboarding FAQ #8 "Custom roles add-on".) [39946809827601]
- **Implicit roles permissions**: Global Settings > Roles and Permissions > Implicit Roles tab > Edit Permissions > edit per role > Save Permissions; employees must log out/in to see change. [39946591924753]
- **F&F access**: HR Manager only = no; Payroll Admin only = no; Global Admin = yes can process Full and Final settlement. Payroll Admin covers payroll imports and employee payroll data, not FnF. [52907537799697, upd 2026-11-11]
- Product Updates (rocket icon at top) visible only to privileged users (admins, product owners). [39946570042001]
- Support access log: Global Settings > Keka account & Billing > Support Access tab > Access Settings Log (history of support interactions). [39946658034705]

## 20. Audit logs

### Audit logs
- Tracks and reviews all user actions/changes in system. Nav: Org > Dashboard > Audit Logs. "View audit logs" shows report; "Download" exports.
- Create new audit log: "+ Create Audit log" on same page; filters = Date Range, Category, Sub Category, Attribute, Event; Apply -> preview of matching records; download full report once generated. Reset button clears filters. "No records found" = nothing matched filters/date range.
- Preview columns: Sub Category, Attribute, Event, Old Value, New Value, Impacted Entity Name, Action Taken By, Action Taken On.
- Category tag: Organisation Management. New (updated 2026-08-19).
- Src: 49982554230161-How-to-Check-and-Create-Audit-Logs

### Audit Logs
- Nav: Org > Dashboard > Audit Logs > **+ Create Audit Log**; select date range + filters (user, date range, department, action type) > Apply; export to **Excel**.
- Access: create custom role (Global Settings > Roles and Permissions > User Roles > +New Role, e.g. "Audit Manager"), tick Audit Logs permissions, then Manage Users on that role to assign employees. Only users with such role permission can view.
- Tracks changes in: Employees, Payroll, Leave, Attendance. Each entry: who, timestamp, create/update/delete, old and new values.
- Retention: generated audit reports kept up to **3 months**; logs can be queried for past **1 to 1.5 years**. Separate **Activity Log** tracks actions by a specific Keka user without opening profiles.
- Upd 2026-12-03 (recent). Src: 39946846551185

## 21. Reports and analytics

### Analytics dashboards (Org > Dashboard > Analytics)
**Headcount by Demographics** (Org > Dashboard > Analytics > Headcount by Demographics)
- Filters (drop-downs): Departments, Business Units, Locations, Date ranges.
- Age of Employees (years): distribution by age bands; hover = counts with gender split; shows overall avg age plus men/women averages.
- Years in Organisation: tenure distribution; min, max, average tenure. Raw data view/download for both graphs.
- Export icon per chart: PNG, PDF, Excel.
- "Distribution by Gender, Employment Type and Worker Type" section, 3 graphs: (1) Gender Distribution toggle by Departments / Business Units / Locations / Cost Centers / Job Titles; (2) Headcount by Employment Type (full-time vs part-time) across Departments/Locations/Business Units/Job Titles/Cost Centers; (3) Worker Type (permanent vs contingent e.g. contractors, interns) by Department/BU/Location/Job Title/Cost Center. Raw data downloadable; all charts export PNG/PDF/Excel.
- Src: 39946711997329-Using-Keka-Employee-Analytics-Tracking-your-demographics

**Growth & Retention** (Org > Dashboard > Analytics > Growth & Retention tab; "Org Analytics module")
- Filters: Legal Entities, Business Units, Departments, Date Range.
- Metric cards: Growth Rate (employee growth % over past year); Retention Rate (% of employees who started exit process but were retained); Attrition Rate (% of total exits over the year); Total Attrition (raw count in period). Click "Retained Employees" to list names; "View Employees" under Total Attrition shows exit list.
- Monthly Growth Graph (hover for numbers); Retention Rate Graph (monthly retention % of those in exit process); both export PNG/PDF/Excel, custom date filters.
- Src: 39946719372689-Tracking-Growth-Exits-and-Retention-using-Analytics

**Attrition Analysis** (Org > Dashboard > Analytics > Attrition Analysis)
- Filters: Departments, Location, Date Range, Exit Type.
- Attrition by time: Overall Attrition (monthly; company/department/location; toggle count vs percentage); Years in the Organization (tenure at exit); Months Since Salary Revision.
- Attrition by demographics/other: Age, Gender, Exit Type and Reason (voluntary/involuntary), Performance Rating, Compensation Range.
- Tip: combine filters (e.g. high performers + department). Advice to contextualize with performance/engagement before policy changes.
- Src: 39946683282577-Tracking-attrition-in-the-organization

### Report email scheduling (new; updated 2025-12-18)
- Works on any report in Keka (example: Org > left sidebar Org > Quick Reports section > pick report > enter inputs > Run).
- After report generated: click "Schedule" next to Download > "Email" > "Create a Schedule" panel: frequency Daily / Weekly (chosen day+time) / Monthly (chosen date+time); Time and Time Zone; To and CC recipients; Email Subject; optional message; Schedule > Confirm.
- Can schedule multiple reports with different frequencies. Recipients must have valid org email addresses.
- Src: 39946790828433-Keka-s-New-Report-Emailing-Automation

### Reports & misc
- Reports screen revamp (Upd 2026-04-08): left-pane category navigation; Favorites up to 6 per module; Recently Viewed last 6 across modules; Global Search and per-category search. Src: 39946838835089
- Employee geolocation report (Upd 2026-04-08): Time Attend > Settings > Geolocations > Employees > Download (Excel; sheets "Employees with Assigned Geolocations", "Employees Without Geolocations"). Admins of Time & Attendance. Src: 39407965218065

### Org Dashboard analytics - Business Unit filter (new, 2026-08-20)
- Path: Org > Dashboard > Analytics > Distribution charts (Gender, Employment Type, Worker Type, Nationality). Choose View (Department, Business Unit, Location, Job Title, Cost Center); each view gets a multi-select dropdown filter, all values selected by default; charts update dynamically.
- Only the Department view supports "Group by parent departments". Respects BU-Department linking where configured; available to all customers; for HR/Admin who can view headcount/distribution analytics. Filtering only, no change to computation.
- Src: https://help.keka.com/hc/en-us/articles/50024948074129-Business-Unit-Filter

### My Storyboard (persona dashboards)
- Persona storyboards: CHRO (Global Admin, company-wide), HR Manager (scoped to permissions), Reporting Manager (own team; performance/attrition). Widgets: add from library, reorder, resize; click widget for full-screen detail; global + widget-specific filters; export to Excel; chat within dashboards; share with users (select from HRMS or @mention in chat); shared users can view/filter/export but cannot change layout or re-share; manage-access view.
- Src: https://help.keka.com/hc/en-us/articles/39946827055889-Keka-s-My-Storyboard-Overview (2025-12-21)
- Custom widgets (new, 2026-06-24): Storyboard > My Storyboard > Add widget (+) in right panel > pick dataset (e.g. Project, Performance, Time Attend) and category (e.g. Attendance reports) > Next > Visualization: chart type (bar/line/pie), X-axis (Department/Location/BU), Y-axis (late arrivals, employee count, metrics), filters (e.g. date range), optional group by (e.g. department + gender); live preview > Widget Preview: Widget Name, Description, Category, chart + data table, optionally edit table config > Confirm creation. Then search widget library and click + to add to storyboard.
- Src: https://help.keka.com/hc/en-us/articles/48084744439185-Custom-Widgets-My-Storyboard

### Org Storyboard - Attrition
- AI-powered attrition insights: AI drilldown by department/gender/tenure etc., predefined AI prompts, built-in chat, Global Admins can share to stakeholders, filters (department, tenure...), predefined dashboard (non-customizable), group-by options, AI insights/recommendations.
- Src: https://help.keka.com/hc/en-us/articles/39946846391697-Keka-s-Org-Storyboard-Overview (2025-12-18)

### Org Dashboard
- Summary tab: Employees Overview (total, registered, invited-not-registered, yet to register); Pending Actions (documents, expenses, tickets, probations, join tasks, profile changes); Quicklinks (new employee, new poll, new announcement, Keka Hire; bulk: add employees, update data, bulk invite; bulk imports of job details, custom fields, employee documents); Quick Reports (all, registered, in probation, in notice); Other Reports (employee master, attrition, document status, pending salary revisions); Employee Login Summary (7/14/30 days graph); New Hires and Exits; Onboarding, Probation, Birthdays, Work Anniversaries lists.
- Analytics tab: Headcount by Demographics (Gender incl. Male/Female/Non-Binary/Transgender/Not Specified; Employment Type; Worker Type permanent/contract/freelancer/intern/not specified; Age; Years in Organization; headcount by gender/employment/worker type across departments); Growth & Retention (growth, retention, attrition rate bar graphs); Attrition Analysis (overall, by tenure, by months since salary revision, age/gender, exit type/reason/performance/compensation range). Each section: View Raw Data, Filters (BU, Department, Location, Date Range, Worker Type), Insights (largest/smallest dept, avg age, avg tenure), Export PNG/PDF/Excel.
- Employee Reports groups: Employee Info; Invites & Registrations; New Joins & Exits (probation, pending confirmation, onboarding, notice); Employee policies & Others (weekly-off shift scheduling, disciplinary actions); Logins (history, failures, disabled, never logged in, mobile app installs); Employee Demography (family, contact, blood group, education, experience, birthdays, work/marriage anniversaries); Employee Aggregates (job titles, departments, leave plans, org locations, attendance penalisation, expense policies).
- Src: https://help.keka.com/hc/en-us/articles/39946713096465-Org-Dashboard-Overview (2025-12-18)

### Reports & analytics (all under Org > Dashboard > Employee Reports unless noted)
- **Custom reports** (Upd 2026-08-16): Org > Dashboard > Employee Reports > **Create Custom Report** (top-right). Steps: Report Type (e.g. Employee Master Details) > Data View (drag-drop fields/sections to add/remove/rearrange) > Filter & Grouping (conditional filters + group options) > name, description, category > Save Report; appears under chosen category. Src: 39946825045905
- **Categories/reports named**: Employee Demography card (Family Info, Contact Info, Blood Group Info, Education Details, Past Experience Details, Birthday, Work Anniversary, Marriage Anniversary — 39946617953809); New Joins & Exits (Attrition Employee Reports, Relieved Employees, Probation Completed Employees, Employees in Probation, Employee in Notice Period, Onboarding Status Report); Employee Info (Reporting Managers Report, Employee Work Experience Report, Employee Master Details, All Employees); Employee Policies & Others (Import Logs, Group Heads Report).
- Filters and gotchas by report:
  - Attrition: filters Date Range, Business Unit, Department, Location, Cost Center, Legal Entity; Excel export (39946666071313).
  - Work Anniversary: pick Month + BU/Dept/Location/Cost Center/Legal Entity; export Excel or PDF (39946687402769). Birthday report: pick Month, filters BU/Dept/Location (39946546306449).
  - Reporting Managers Report (Employee Info): **Business Function mandatory**; optional Dept, Location, Cost Centers, Legal Entity; Excel/PDF (39946594033041).
  - Relieved Employees: choose Business Unit, then Run; extra filters Department, Location, Exit Type, Exit Reason (39946566018833).
  - Probation Completed Employees: **Business Unit mandatory**; Dept/Location/Cost Center/Legal Entity optional; PDF or Excel (39946575002897). Employees in Probation: filters BU, Dept, Location, Cost Center, Legal Entity; Excel/PDF (39946710696209).
  - Employee in Notice Period: filters BU, Dept, Location, Exit Type, Exit Reason (39946564937361).
  - Onboarding Status Report: filters Joining Date, BU, Dept, Location, Onboarding Status; shows not-started, completed tasks, skipped onboarding; Download icon; three-dots to choose columns (39946572487057).
  - Employee Work Experience Report: total, past and current experience; filters BU/Dept/Location; Excel/PDF (39946524878097).
  - Employee Master Details: **Business Unit mandatory**; filters Location, Department, Date of Joining, Employment Status; Excel (39946562372625). Alternate path: Org > Dashboard > Summary > Other Reports > Employee Master Details > "All Employees Master Data" page, select Business Function, View Report (39946802888593). New-employees report = Employee Master Details with date range, BU or "All" (39946561463185). Bulk PAN/Aadhaar details = Employee Master Details export; actual PAN/Aadhaar document files are in Org > Documents > Employee Documents > Verified Documents and **bulk download of those files is not confirmed** (52476124827921, Upd 2026-10-30).
  - All Employees report (Employee Info) with BU (mandatory) + Location filter, Excel/PDF — used to check employees per location for PT/LWF (39946738571537). Locations tab view: Org > Org Structure > Locations > location > Employees.
  - Education Details (single employee: profile > Education section shows degree, college, percentage/grade, start/end dates; bulk: Demography > Education Details, Excel/PDF — 39946691472529).
  - Group Heads Report: pick Group Type, Run; three dots to filter columns; PDF/Excel (39946694636945).
  - Cost Center-wise Expense report: **Org > Expense & Travel > Reports > Report Home > Cost Center-wise Expenses**; filters Submission Date, BU, Dept, Location, Cost Center (39946692206225). Expense Claim Report: Organization > Expenses module > Reports; filters; Run (39946526114961).
- **Scheduled reports via SFTP** (Strength and Growth plans only): first Global Settings > Integrations and Automation > Data Automation > **Create New Connection** (username+password or private key; Test Connection; Create). Then run report (Employee Reports or **Time and Attendance Reports**) > Run > **SFTP Schedule**: choose connection, file name, directory ("/" = main folder), Schedule. Covers employee and T&A reports only (39946752066961).
- **Data imports log**: Global Settings (gear) > Data Imports shows status pending/completed/failed with search; alternate Org > Dashboard > Employee Reports > Employee Policies & Others > **Import Logs** filter by status; shows data type, record count, date, status, who imported (39946563072913).
- Src dates: all Upd 2025-12-22 except custom report 2026-08-16.

## 22. Integrations and API

### Integrations / SSO / apps
**Apps marketplace (employee level)**: Me > Apps; integrations: Zoom, Microsoft Teams, Microsoft Outlook, Jira, Google Meet, Google Calendar; connect accounts to schedule meetings, sync calendars, update work status. Admin-level "Apps" in left nav (search bar, e.g. DocuSign, InstaVeritas, OnGrid, Azure AD; Background verification section for Checkr). Src: 39946498027793-Increasing-your-productivity-through-app-integrations

**Microsoft 365 tenant migration & SSO** (updated 2026-08-11)
- Basic Microsoft (Office 365) SSO uses Keka's shared sign-in app, not tied to org's Azure AD tenant; no reconfiguration needed if email/UPN unchanged. Users mapped on SSO login by primary email/UPN; if changed, mismatch = login issues. No duplicate profiles created. Data (profiles, attendance, leave, payroll, documents, performance) unaffected.
- Custom Active Directory OIDC (Microsoft Entra ID) SSO stores Tenant ID, Client ID, Client Secret: must create new Enterprise Application in destination tenant and update those in Keka before old tenant retired.
- Check SSO type: Settings > Integrations and Automations > Authentication.
- Destination tenant needs admin consent for Keka sign-in app (tenant-level, one-time). Pre-migration checklist: confirm UPNs unchanged, identify SSO type, new enterprise app, update IDs/secret, admin consent, pilot login test. Related: "Configurable SSO for Microsoft Active Directory (OIDC)".
- Src: 49702709034641-Microsoft-365-Tenant-Migration-and-Keka-SSO-What-You-Need-to-Know

**DocuSign (e-sign)**: Apps > search DocuSign > Connect > redirected to DocuSign, log in with admin credentials > grant permissions. Usage: when creating/editing an Offer Letter Template add Signature Steps to workflow (assign specific employees or roles, like approvals); choose DocuSign as digital signature provider on right side of offer-letter composition screen; Offer Letter Workflow panel shows completed approval steps, pending/completed signatures, overall progress. Related article "How to Generate a Document with DocuSign in Keka". Src: 39946820072209-Integrating-Docusign-in-Keka

**Azure AD (user provisioning)**
- Purpose: auto-create/update Azure AD accounts from Keka. Prereqs: HR knows domain name & email formula before adding employees; all employees already in Azure AD; a Global Administrator user to configure.
- Setup: Apps > Azure AD > Configure > summary > Connect > Step 1 "Sign in with Microsoft" (grant permissions) > Step 2 Preferences: "Add employees only" or "Add and update employees"; choose employee who receives one-time passwords for new accounts > Save.
- FAQ facts: cloud Azure AD only (no on-prem/local AD); one-way Keka -> Azure AD; synced fields: First Name, Last Name, Display Name, Employee Number, Job Title, Reporting Manager, Location, Worker Type, Mobile Number; if manager missing in Azure AD, Keka updates internally but not Azure (failures in Apps > Azure AD > Activity Log); matching email updates existing user (no duplicate); Microsoft Azure User Provisioning API used; account creation immediate; no intermediate data storage; one-time auto-generated password sent to recipient set in preferences (usually IT); preferences editable anytime; Activity Log (Apps > Azure AD > Activity Log) shows employee syncs, account creations, updates, errors/warnings; email IDs can't be updated via Keka (manual in Azure AD); broken connection = reconfigure/re-authenticate; conflicts overwritten with Keka values; "Update Employees" toggle off = only new hires synced; enabling Update Employees updates all existing employees too; manual Azure changes may be overwritten by next sync; rejoining employees: original email must exist in Azure AD before reactivating; removing employee from Azure = delete in Azure portal (Azure Active Directory > Users > Delete user); password reset via Azure AD self-reset or admin in Azure portal; Disable on Apps > Azure AD integration page stops sync immediately.
- Src: 39946697572241-Azure-AD-integration-with-Keka ; 39946768330513-Azure-AD-Frequently-Asked-Questions

**OneLogin SSO (OIDC)**: In OneLogin: Applications > Add App > "OpenID Connect" > display name Keka > Save; Configuration tab Login URL https://app.keka.com; Redirect URL = from Keka config page; Parameters tab Credentials "Configured by admins and shared by all users"; SSO tab Token Endpoint Authentication Method = POST; copy Client ID, Client Secret, Issuer URL. In Keka (privileged user): Settings > Integrations & Automation > Authentication > OneLogin card > Configure; enter Client ID, Client Secret, Issuer URL in "Authorization URL" field; Save. Src: 39946711883281-Configuring-OneLogin-SSO-with-Keka

**JumpCloud SSO (OIDC)**: JumpCloud Admin: User Authentication > SSO > + Add New Application > Custom OIDC App; Display Label Keka; SSO tab: grant types pre-checked/unchangeable; Redirect URL from Keka; Client Authentication Type "Client Secret POST"; Login URL https://app.keka.com; Standard Scope Email; User consent default auto; User Groups tab add users/groups; Activate; Client ID/Secret generated (disappear when window closed). Keka: Settings > Integrations & Automation > Authentication > JumpCloud card > Configure; Client ID, Client Secret, Authorization URL https://oauth.id.jumpcloud.com; Save. Src: 39946747563281-Configuring-JumpCloud-SSO-with-Keka

**Okta SSO (OIDC)**: Okta Admin: Applications > Create App Integration > OIDC - OpenID Connect > Web application; name Keka; Sign-in redirect URI = Keka's redirect URL with first word "app" replaced by "login"; grant type "Client Credentials"; Controlled access "Allow everyone in your organization"; copy Client ID, Client Secret, Authorization URL. Keka: Settings > Integrations & Automation > Authentication > Okta card > Configure/re-configure; enter 3 values; Save/Update. Src: 39946711361937-Configuring-Okta-SSO-with-Keka

**API access (used by BGV vendors)**: Global Settings (top-right) > Integrations and Automations > API Access tab > API Key section > Create Key (name it) > Set Scope > expand "Core HR Privileges" > tick BGVRequest Read and BGVReport Write > Copy > Save.

### Security, integrations, API
- **IP whitelisting**: Org → Settings → **IP Configurations** (earlier path Time Attend → Settings → IP Networks moved here). + Add IP Address > Network Name + IP range(s) > Add; toggle **Whitelist Enabled** per network > Confirm. Gotchas: once any IP whitelisted all others blocked, **including Global Admins**; wrong config can lock out whole org; must whitelist your own current IP first; cannot turn off whitelist for the IP you are using while others remain; with no IPs whitelisted any network allowed; **does not affect mobile app**. (39946772363025, Upd 2025-12-22)
- **Edit IP range for Web Clock-in/out**: Org > Settings > IP Configurations > pencil in Actions > Update; auto-updates the Capture Scheme where network is mapped (39946652647697, Upd 2026-04-07).
- **Slack notification**: Global Settings > Communications > Event Trigger tab > Documents > Employee Document Expiry Reminder > **+Add Action > Slack Notification** > name + Slack URL (webhook) > Test > Create (39946738383249). Example given is the document-expiry trigger only.
- **API access key**: Global Settings > Integrations and Automation > API Access > Create New Key: name, expiry date, scope. Gives Client ID, Client Secret and API Key, **shown only once**. **Max 5 active keys per org**; must reset an API to create more (39946599180177).
- **Support Access toggle**: Global Settings > Keka Account & Billing > Support Access tab > Access Enabled ON/OFF controls whether Keka Support can access your account (50731111731857, Upd 2026-09-10).
- **Billing portal**: billing.keka.com; only designated **Billing Users** (can be external, non-employees). Path for Global Admin who is Billing User: Global Settings > Keka Account & Billing > Billing > Access Billing Portal. Portal sections: Dashboard (subscription status, credit balance, plan), Invoices (view/download/pay), History, Users (portal access) (39946665467665).

## 23. Keka AI

### Keka AI - Keka MCP Connector (upd 2026-12-03; .../52711896556433-Keka-MCP-Connector)
- Connector brings Keka HR data into Claude chat (Claude Web, Desktop, Mobile only; other assistants "future iterations", ChatGPT not yet). Built and run by Keka. Follows existing Keka permissions (you see/do only what you can in Keka). Free: "included with all the plans right now"; user also needs a Claude account. Personal Claude accounts can connect if org enabled it.
- Audiences: employees (attendance, leave, holidays, pay/tax, requests), managers (team leave, pending approvals, team expense claims), admins (enable connector, audit log).
- Admin enable: Settings -> Keka MCP -> Initiate Setup -> approve Terms & Conditions -> turn on connector. If off, user sees "Keka MCP is not enabled for your organisation"; turning off later stops active connections from next request.
- Employee connect: Claude Settings > Connectors > Browse connectors > search Keka > Connect > choose region > Keka sign-in (Microsoft, Google or Keka credentials) > Allow. Test: "What's my leave balance?". Disconnect in Claude Settings > Connectors. Access ends if employee leaves org / permissions removed. (Applies once connector is in Claude directory.)
- Regions (wrong region = sign-in refused): India (Central India) https://mcp-cin.keka.com/mcp Available; US Central https://mcp-cus.keka.com/mcp, Europe North https://mcp-ne.keka.com/mcp, Southeast Asia https://mcp-sea.keka.com/mcp, UAE North https://mcp-uan.keka.com/mcp, Qatar Central https://mcp-qc.keka.com/mcp - all Coming Soon.
- 23 tools; 19 view-only, 4 actions (Apply leave, Apply WFH, Create helpdesk ticket, Manage helpdesk ticket). Only tools allowed by user's permissions appear (team tools only for managers). Before an action Claude shows details and asks approval; requests follow normal policies/approval flow.
  - Attendance: Get my attendance (records, missed punches); Get pending regularisation; Get WFH requests; Apply WFH (action).
  - Leave: Get leave summary (balance by type, past requests); Get my holiday calendar; Get team leave calendar (who is on leave in range); Apply leave (action).
  - Pay and tax: Get my payslips (period, link to Keka); Get salary breakup; Get my tax summary (FY, declared investments, TDS); Get Form 16 status (India only).
  - Expenses: Get expense claims status; Get team expense pending summary (total pending, claims waiting).
  - Approvals: Get pending approvals.
  - Helpdesk: Get helpdesk categories and closing reasons; Get my assigned tickets; Create helpdesk ticket (action); Manage helpdesk ticket (reply/close/reassign; action).
  - Onboarding: Get pending onboarding tasks. People: Get employee details by email (basic work details), Get employee celebrations (birthdays/anniversaries for months). Hiring: Get open positions (open vs filled by department, overdue jobs; default current quarter).
- Security: acts only as the user; OAuth 2.1 with PKCE via Keka login page; identity from sign-in not chat text; org isolation of requests/caches/logs; data stays in account region; tools return only needed fields; payslips/Form 16/letters open via link to Keka (must be signed in); Keka stores no chat history, no training on chats (Anthropic handling depends on user's Claude settings).
- Audit log: every request logged with time, employee, action, result (success/failed/denied); global admins see in Admin Audit Log in real time.
- Rate limits: org 20,000 req/min; per user 200 req/min; on exceed Claude shows "rate limit exceeded" with retry time, stays connected.
- NOT possible: approving requests, editing profile, HR admin tasks (still in Keka); some tools country-specific (Form 16 India only); Claude may pick wrong tool - verify pay/tax figures.
- Troubleshooting: tool missing = permissions lack it; "You don't have access to this information" = permissions; re-sign-in if session expired; support@keka.com.
- Example prompts: leave balance, missed punches, apply leave, request WFH, payslip, TDS so far, Form 16 ready, next holiday, raise helpdesk ticket; managers: team leave next week, what awaits approval, pending expense claims; combined: "best week in December for a 5-day trip", "everything I need to act on today".

### Other AI in the People area (from the help centre)
- **Attrition Storyboard (Oct 2025).** AI drill-downs on exit data, predefined prompts, chat, and sharing by Global Admins (section 21; 44227186679185).
- **OCR document parser (paid add-on, Mar 2025).** Extracts fields from identity documents. Arabic support and custom model training were added in Feb 2026 (section 8).
- **SpringVerify "AI-driven BGV" app (Apr 2025).** Reads uploaded documents and pre-fills BGV forms. It needs the Apps Pro add-on (Rs 10 PEPM) or the Keka API add-on (Rs 30 PEPM) (39946828365201).
- **AI 1:1 transcription and summary in Performance (Nov 2025, alpha).** Works through the MS Teams integration.
- **Pre-joining document parsing is not available.** The Pre Boarding FAQ lists it as feedback that has been noted (39946753229457).

### Keka AI per keka.com [marketing]
- Keka says AI is built into "PeopleOS" and inherits the user's permissions. It names three surfaces:
  - **Embedded AI:** suggests job descriptions, flags payroll anomalies and surfaces compliance gaps.
  - **Keka Copilot:** a chat assistant in Keka Web for employees, managers and HRBPs. It can apply leave, approve requests and pull reports. It also answers HRIS questions (headcount, attrition, compensation) with citations to the source record, answers org-chart questions, and guides new hires.
  - **MCP Server:** for Claude and ChatGPT.
- The page shows a "Join the waitlist" prompt. Payroll, Performance and Engagement AI are marked "Coming soon". Copilot is not yet documented in the help centre: the only Keka AI article is the MCP connector, and that connector cannot approve anything.
- PeopleOS claims [marketing]:
  - a single employee record, with field-level permissions that follow the data into reports, exports and APIs;
  - an "employee graph" that supports matrix, dotted-line and project structures;
  - policy automation by location, role, tenure, employment type and entity, with versioning.
- Sources: https://www.keka.com/keka-ai and https://www.keka.com/people-os

## 24. Release notes 2025-2026 (People-related)

### PART B - Release notes 2025 (Feature updates; "Updated" date is article update)
- **Mar 2025 - Keka Kiosk** (CORE HR): dedicated attendance app for blue-collar/frontline. Face recognition check-in/out (no phone/ID/manual input), fixed-location kiosk, works offline with local store then auto sync, multiple location support, eliminates buddy punching, real-time sync to Keka HRMS/payroll, built for high-volume shift teams (construction, manufacturing, logistics, retail, security). Paid add-on, integrates with Time & Attendance module. Related docs: Kiosk Employee View, create Kiosk and Key, regularise attendance in Kiosk, sync unsynced data. URL 39946777733521 (upd 2025-12-22)
- **Mar 2025 - Document parser for identity documents** (CORE HR): OCR add-on auto-extracts fields from employee identity docs (passports, visas, Aadhar etc.). Scope identity documents only; English supported (Arabic noted); India, US, GCC (UAE, Saudi, Qatar, Oman, Kuwait, Bahrain). Paid add-on enabled via admin portal. Docs on error handling and Move, bulk uploads, individual uploads. URL 39946784319505
- **Mar 2025 - BGV tenant-level checks**: partners define distinct BGV check lists per tenant; HR admins select relevant checks in Keka when raising BGV request; SpringVerify among first. URL 39946793269009
- **Mar 2025 - BGV "Report partially generated" status**: partners may upload multiple reports per BGV request (partial then final); customers see all partial reports. URL 39946814066961
- **Apr 2025 - Automated BGV with SpringVerify** (AI-driven BGV app, first partner-built app on Keka App Portal): reads employee-uploaded documents, pre-fills BGV forms from Keka data. Path: Apps > App Portal > SpringVerify (AI-Driven BGV), install/configure. Eligibility: new customers with add-on Apps Pro (Rs 10 PEPM) or Keka API (New) (Rs 30 PEPM); old SpringVerify app users keep config. URL 39946828365201
- **Jun 2025 - US Payroll Tax Documents** (PAYROLL): Tax Documents tab under Taxes for employees and contractors; compliance report "Tax Documents" for admins to download all users' forms. W-2, W-2c, 1099-NEC (contractors paid $600+/yr), W-9, state forms. URL 39946785384721
- **Aug 2025 - Perform: Salary revisions & promotions from review cycles**: new "Salary & promotion" tab in each review cycle (Perform menu > review cycle > tab). One-time workflow config per cycle: who recommends (direct manager, skip-level manager, performance admin), who approves (department head, HR, leadership, payroll admin). Recommend: salary revision amount or percentage + optional bonus, salary history shown, promotion (new title/grade/level + effective date) > Save recommendation. Approvers filter Pending approval > Approve or Send back with comments > Ready to finalise. Payroll Admin Finalise: updates employee Finance tab (salary) and Job tab (designation/grade) automatically. Then Generate letters (salary revision / promotion template, preview, publish). Permissions: Performance admins see only percentage change by default; Global admin can allow pay visibility at Roles > Permissions. Tab available to Performance admin, Payroll admin, HR manager, invited managers. Recommendations can be overridden by authorized admins before approval. Tips: filters by department/location/manager/band/rating; lock recommendations before approval; align effective dates with payroll cut-off. URL 39946861817489 (upd 2026-01-06)
- **Aug 2025 - Audit Logs**: records employee data updates, payroll changes, leave approvals, attendance adjustments. Entry: action type Create/Update/Delete, timestamp, user, old and new values. Filters: user, date range, department, action type. Export to Excel. Query logs up to 1 to 1.5 years; generated reports stored up to 3 months. Modules covered: Employees, Payroll, Leave, Attendance. NOT included: System Settings, Hire, Perform, PSA, EX. Access configured by assigning user roles. URL 39946831073297 (upd 2026-10-09)
- **Sep 2025 (release date 15-09-2025) - Confidential documents access control**: mark letter templates confidential (only users with permission "Manage confidential folders, letter templates & letters" can view/generate); mark employee document folders confidential (visible only with both "Manage confidential folders" and "Manage document definitions"). Web and mobile; cloned templates inherit confidential flag; reporting managers can get team document access via folder permissions without confidential access; employees always see own docs; hidden in letter templates grid, Employee Profile > Documents, reports, bulk uploads, verification tabs. Folder-level overrides. URL 39946861997969
- **Oct 2025 - Attrition Storyboard Dashboard** (Core HR): AI-powered storyboards over exit data; drilldown by departments, roles, locations, gender, tenure, time; predefined AI prompts, real-time collaboration, data sharing, filtering; shows rising/stabilizing/clustering attrition. URL 44227186679185 (upd 2026-02-26)
- **Dec 2025 - F&F Resettlement / Post-exit corrections** (Payroll): create additional F&F settlements for exited employees without reopening closed ones; separate F&F statement, original unchanged. Include: pending bonuses (pay full, partial, or void), ad-hoc payments (name, amount, taxable flag, notes), ad-hoc deductions (name, amount, notes), TDS auto-calculated by mapped payroll month with override (reason mandatory, audit-logged). URL 44234070340113 (upd 2026-09-02)
- **Dec 2025 - Perform Job Architecture: Levels & Tracks**: define global career levels (range e.g. Level 1-8; naming Numeric 1,2,3 or Alphanumeric L1,L2; preview), career tracks (Individual Contributor, Management, Executive) with start and end levels and description; optional job titles with experience, description, responsibilities, skills with expected rating and weightage; can configure levels/tracks before titles finalized. Note: avoid wrong overlap of level ranges across tracks. Future: career paths, pay bands, internal mobility. URL 44232029475217 (upd 2026-02-26)
- **Dec 2025 - Perform Job Architecture: Job Families & Career Paths** (premium add-on): hidden unless enabled at tenant/subscription level (if disabled Org Structure shows only Org Units). + Create Job Family (Name, Description required; renamable; left nav), sub-families (e.g. Engineering > Frontend/Backend/QA) inherit global attributes with override. Tabs per family: Career Path, Job titles (level mapping, years of experience, skills/responsibilities counts, View Details side panel). Career path builder: + Add Career Path, step = career level + job title; rules: levels in order (IC1>IC2>IC3), same title not on multiple levels in a path, must start at lowest level, lateral moves allowed (IC3 > M1), skipping levels flagged, reused titles across paths warned. Visual cards with arrows for admin and employee. Multi-track (IC and managerial) in same family. Alerts: broken order, duplicate titles, employees in family without career level. Roles: Super Admins enable add-on; HR/Org Admins manage. Path: Org > Job Architecture. URL 43046663188113 (upd 2026-05-06)

### 2026 items present in this chunk (for completeness)
- **Feb 2026 - OCR full identity field coverage & custom model training** (GCC identity docs; extracts all required/configured fields; improved mapping/parsing). URL 44724386168337 (upd 2026-07-20)
- **Feb 2026 - OCR missing fields & Arabic support**: Arabic text OCR; touchpoints: My Profile upload (employee), Employee Profile upload (admin), bulk upload by admin, via Tasks by employee, via Tasks by admin on behalf of employee. URL 44724292452497 (upd 2026-03-13)
- **Feb 2026 - Core HR Data Sets for Custom Report Builder**: predefined Employee and Organization datasets in CRB; employee and identity data migrated to Snowflake; existing reports migrated to CRB framework. URL 44655360079249 (upd 2026-03-11)
- **Feb 2026 - Enterprise Probation auto confirmation letters**: in probation policy enable "Auto-generate and issue confirmation letters"; choose/preview/default template at policy level; create/edit templates from Letter Templates module inside policy config (permission needed; new templates appear without refresh); manual override (change template, modify, manually issue before scheduled auto-issuance); generated letters tracked in Document Templates section with history/status. URL 44654336335121 (upd 2026-05-25)

### February 2026
- **Enterprise Probation - Milestone-Based Evaluation** (CORE HR; upd 2026-07-20; .../44653221177105-CORE-HR-Enterprise-Probation-Milestone-Based-Probation-Evaluation)
  - Probation policy can have single OR multiple evaluation milestones (e.g. monthly/quarterly checkpoints), instead of only a final review.
  - Each milestone can carry feedback forms for evaluators AND employees. Admin configures: different evaluators/evaluation levels, feedback-sharing settings, automated reviewer reminders.
  - Redesigned probation dashboard, 3 stages: In Probation (milestones not yet triggered) / Evaluation in Progress / Completed Actions (confirmed, auto-confirmed, terminated).
  - Per-employee probation timeline: start/end dates, scheduled milestones, reviewer feedback submissions, final confirmation decision.
  - Feedback visible to: reporting managers via My Team; employees under Performance -> Reviews -> Probation Feedback; HR admins via employee performance records. Admins can download structured probation feedback reports.
- **T&A Deputation Flow Handling** (upd 2026-03-11; .../44650776304017-T-A-Deputation-Flow-Handling)
  - For employees temporarily assigned to another country/location: HR admin uses "Update Leave Plan" action to pause (freeze) the home-country leave plan and assign a deputation (host-country) leave policy; employee accrues per host policy.
  - Existing balances are snapshotted/preserved; paused plan stored. On return, admin resumes previous plan via same Update Leave Plan flow: original policy active again, balances restored to pre-deputation values, deputation policy auto-deactivated.
  - Employee sees only active (host) policies/balances; home policy hidden while paused.
  - Limits: only ONE leave plan can be frozen per employee at a time; Resume option appears only when a frozen policy exists; feature enabled via backend configuration (controlled rollout, enterprise customers).
- **Payroll: Automated TDS during Resettlement** (upd 2026-03-24; .../44621816474513-PAYROLL-Automated-TDS-Calculation-During-Resettlement)
  - Resettlement = additional payments/adjustments after F&F (ad-hoc payments, bonuses, adjustments/corrections, ad-hoc deductions). TDS now auto-computed on taxable earnings and deducted; manual override only in exceptional cases.
  - TDS Override section: "Projected Amount (Interim)" earlier showed INR 0, now shows "Auto Calculated".
- **Payroll: Exit Settlement v2 (US)** (upd 2026-03-24; .../44619595970961-PAYROLL-Exit-Settlement-v2-Advanced-Exit-Payroll-Controls)
  - Final settlement (F&F) for US employees via payroll. New Finance step in exit workflow; after exit approved: Manage -> Finances -> Review and Finalise.
  - 2-step flow: Step 1 Pay Items Review (regular pay prorated if LWD inside pay cycle; additional earnings: bonuses, tips, severance, custom earnings; contractor reimbursements; pending expenses; asset damage charges). Admin can modify hours/amounts; totals recalc dynamically.
  - Proration by comp type: hourly = actual hours from workforce data; piece-based = admin enters pieces/hours; salaried = converted to hourly, payable hours in cycle; contractors paid per pay period = no proration.
  - Earnings with future pay date: pay early OR void. Amounts adjustable without changing comp configuration.
  - Statuses: Finalisation Pending -> Settlement Pending (finalised, not processed in payroll) -> Settled.
  - Settlement processed in the selected regular payroll cycle; afterwards termination date + inactive status auto-updated in payroll; paystub viewable/downloadable from exit section.
  - Validation of payroll data before review (missing employee details, payroll config issues, workforce/comp mismatches); blocking errors must be resolved first.
  - Also mentions (heading only, no detail): Exit Cancellation, Employee Rehire. Aim: meet state final-paycheck requirements.

### January 2026
- **No Probation / Notice Period for US employees** (upd 2026-02-27; .../44257496407569-CORE-HR-No-Probation-Notice-Period-for-US-Employees): options "--- No probation policy ---" / "--- No notice period policy ---"; duration treated as 0 days, no rules enforced; adjusts across onboarding, resignation, reporting, APIs. Controlled by backend configuration, not hard-coded to geography. Rationale: US employment-at-will.
- **Employee Documents by Country** (upd 2026-02-27; .../44257404175377-CORE-HR-Employee-Documents-by-Country; same content in .../44248295008529-Employee-Self-Service-Document-Generation upd 2026-02-26 and .../43770566379665-Country-Based-Access-for-Employee-Document-Types upd 2026-02-12)
  - Who: users with "Manage document definitions" permission.
  - Path: Org -> Documents -> Employee Documents -> Settings -> Document Type -> Edit Document Type; in Manage Document Type pop-up (above Form Fields) -> "Allow access to employees based on country (work location)" + multi-select country dropdown.
  - Shown only if org has >=2 countries mapped under Work Locations; hidden for single country. Dropdown lists all Work Location countries even with no employees.
  - Mandatory field; default for existing and new types = "Give access to employees of all countries" (enabled) -> no disruption.
  - Examples: Form 16 hidden from US employees; Form I-9 hidden from India employees. Folders with no relevant document types are not shown to employees.
- **PT Deduction During Exit (India)** (upd 2026-02-26; .../44249456585617-PT-Deduction-During-Exit-India): Professional Tax auto-evaluated in F&F from PT frequency (Half-Yearly / Monthly), exit month, wages in period, PT slab. Half-yearly: exit in contribution month = wages of period summed, slab found, full PT deducted in exit payroll; exit in non-contribution month = PT still deducted (default; configurable alternate "may be introduced in future"). Monthly: wages to exit date, slab, total PT payable computed, remaining PT adjusted in final run. Applies only where PT already configured; manual PT adjustment not needed in standard cases.
- **US Payroll Exit Settlement (F&F)** (upd 2026-02-26; .../44248435949969-US-Payroll-Exit-Settlement-Full-Final): guided 2-step flow; LWD-based proration; unused time-off encashment per policy; include/exclude overtime and shift differentials; expense claims/advances/settlements in exit workflow; asset damage recovery via payroll; track status to completion. Benefits: override employee/employer contributions; integrated benefits send termination details to providers via Check; NO automatic end-date adjustment if LWD changes after finalisation.
- **Employee Self-Service Document Generation** (upd 2026-02-12; .../43668542299921-Enabling-Employee-Self-Service-Document-Generation)
  - Admin: Org -> Documents -> Document Templates -> "Add new template" -> "Generate Document" (or edit existing generation template) -> Setup step toggle "Allow employees to generate this document." -> "Approver needed" toggle ON by default (recommended, optional); approver = specific employee or a role; approver verifies every employee-generated doc before available. Existing Document Workflow (signatures, acknowledgements) auto-applies.
  - Employee: My Profile -> Documents tab -> Actions -> "Generate documents" -> lists authorised doc types across folders -> "Generate" next to doc -> fill required fields -> submit; doc appears in folder (instant or after approval). Examples: salary certificates, NOCs, experience letters. Must be explicitly enabled; employees see only docs they may generate.

### March 2026
- **Mobile: Raise Asset Requests** (upd 2026-04-14; .../45725452629009-MOBILE-APP-Raise-Asset-Requests-on-Mobile): new, replacement requests; view/track all; statuses Pending/Approved/Rejected/Assigned; supports configured asset list (dropdown) or manual entry; only one active request at a time (same as web); follows existing approval workflow; synced mobile/web. (Detail in section C.)

### May 2026 (upd mostly 2026-07-01)
- **Recruiter contact details in Candidate Portal** (.../48302389016081-CORE-HR-Recruiter-Contact-Details-in-Candidate-Portal): shown after candidate accepts offer. Two modes, only one active: "Recruiter-defined per offer" (recruiter gives contact while generating offer letter) or "Common contact for all candidates" (admin configures in Candidate Portal settings). Existing customers auto-migrated to common contact; new accounts default to recruiter-defined; existing offers keep contact set at creation.
- **Prorate WFH quota by probation/joining date** (.../48300473264913-TIME-ATTEND-Prorate-WFH-quota-based-on-Probation-Joining-Dates): policy-level enable/disable; quota from remaining calendar days of policy period for mid-cycle joiners / probation completers; joining on/before period start = full quota; prorated quota rounded DOWN to nearest half-day; does not change existing employee quotas, only new allocations.
- **Exit & Onboarding task report with comments** (.../48295852073105-CORE-HR-A-report-of-the-Exit-Onboarding-task-with-Comments): new "Task Comments" column in Exit Tasks and Onboarding Tasks reports; chronological, each with employee display name, task role, comment, timestamp; user's date format and time zone; kept in Excel export; no limit on comment count/length.
- **Business Unit filter in Org Analytics** (.../48295149199761-CORE-HR-Business-Unit-Filter): workforce distribution charts filterable by Business Unit, Location, Job Title, Cost Center (plus Department); all values selected by default; "Group by parent departments" only when filtering by Department; supports linked Business Units/Departments.
- **Gender-based access in Org Documents** (.../48294098807953-CORE-HR-Gender-based-access-settings-acknowledgement-workflows-in-Org-Documents): org document folders can use Gender as access criterion alongside applicability; docs visible only to matching gender(s); acknowledgement requests (e.g. night-shift consent) sent only to eligible employees; existing folders default "All Genders"; enabled per customer or per country via feature flags.
- **LWD based on time zone** (.../48293755747601-CORE-HR-LWD-based-on-time-zone): portal access revoked at end of last working day in the employee's work-location time zone (was fixed IST); fallback UTC if no time zone configured; manual admin disablement takes precedence; manual access changes audit-logged.
- **Lifecycle Automation / Future Effective Dates** (.../48293498891665-CORE-HR-Lifecycle-Automation-Future-Effective-Dates): schedule future-dated updates to supported job details (departments, locations, reporting managers, job titles, cost centers, more); create individually or via bulk job-detail import; applied automatically on date with audit logs; edit/cancel before effect (audited); centralised dashboard for upcoming changes "available in later milestones"; policies auto-reassigned on effective date when Auto-Assigner enabled for supported fields. NOTE: contradicts the older platform-support FAQ (section G) which says future-dated job changes are not supported.
- **Send F&F statements to personal email** (upd 2026-06-23; .../47864887480337-Send-full-final-statements-to-employees-personal-email-addresses): see section F.
- **Full Reporting Hierarchy Visibility** (upd 2026-05-25; .../47021040566033-Full-Reporting-Hierarchy-Visibility-My-Team-Reports-Employee-Profile): managers download Leave and Attendance reports for full hierarchy L1..Ln via new "Full Hierarchy" filter under My Team -> Leave and My Team -> Attendance; reports have Reporting Manager column; download-only; restricted to own reporting chain and existing view/download permissions. Managers can also view/update permitted profile details of everyone in hierarchy: Job Details, Leave, Attendance, Profile Information (governed by existing permissions). Controlled by feature flags + pricing tiers, enabled per org from backend, org-wide. NOT supported: cross-team/peer visibility, custom hierarchy depth, dotted-line reporting; Finance/Payroll tabs excluded.

### June 2026
- **Mobile: Show Business Partners to employees** (upd 2026-08-10; .../49670403307793-MOBILE-APP-Show-Business-Partners-to-Employees-on-Mobile): when Business Partners feature enabled and roles configured, employee sees BP role name (e.g. HRBP, ITBP) and assigned users (none / one / many). Changes captured in Job Audit under "Business Partner Assignment & Change".

### September 2026
- **Confidential candidates in Hiring** (upd 2026-09-29; .../51367546573457-CORE-HR-Manage-Confidential-Candidates-in-Hiring): mark candidate Confidential -> access only Job Creator, Hire Admin, assigned Hiring Manager, assigned Interviewers, Super Recruiters with Private Candidate Permission. Can still source, screen, interview, move stages, archive. "Confidential" indicator in List and Board views. Hidden from reports, analytics, search, API for unauthorised users; related notifications suppressed. Phase 1 limits: no offers (create/release), no tasks, no onboarding/preboarding automations; can be added as employee but Initiate Onboarding stays disabled; only the Job Creator can mark/unmark.

### October 2026
- **Job Architecture (PERFORM)** (upd 2026-10-27; .../52365294417553-PERFORM-Job-Architecture-Managing-Job-Titles-Job-Families-Levels-and-Tracks): see section H.

## 25. Other

### Expenses (admin side)
- **Cap expense amount**: Org > Expenses & Travel > Policies & Settings > Expense & Travel Policies > select policy > Expense Category > Update Rules > tick "Expense amount is capped for given period" > period Day/Week/Month/Quarter/Half Year/Year/Tenure + limit > Save Rules (applies to future claims). [39946786052881]
- **Claim on behalf of employee** (admins and managers): profile > Expenses > Pending Expenses > Add Expense: Category, Project/Cost Center, Title, Date, Currency, Amount, receipt (Upload Receipt) > Update Expense > Submit Claim. [39946586716689]

### Misc stubs
- Keka Kiosk video (39946924656913), assets video (39946726569489), asset categories (39946844814225), assign shift and weekly off (39946885165713), email trigger for new hire joining day (39946892848017), data sheets during onboarding (39946909176977), employee self-service videos: loans, tax, financial info, app integrations, login (39946887634833, 39946878704785, 39946904008337, 39946903894289, 39946903872145).

---

## Gaps and "not possible" list (from Keka's own help centre)
- **Duplicate profiles cannot be merged.** You exit or disable the duplicate and copy data across by hand (39946862257937). Profiles can never be deleted, and a candidate added as an employee by mistake cannot be reverted (39946620557969).
- **No temporary deactivation** for sabbatical or long leave (39946817315345). Exited employees cannot be archived (exit overview).
- **Employee profile details cannot be bulk-updated.** Only job details, custom fields, addresses and experience can be imported (39946786383889).
- **Pay grades and bands cannot be bulk-assigned.**
- **Locations:** one per employee, no sub-locations, and the location import can only add, not update (39946667398929).
- **Reporting manager is mandatory.** If someone has no manager they must report to themselves. There is no separate L2 field; L2 is derived from the manager's manager (39946661531921).
- **Field visibility "Hidden for everyone" is org-wide**, not set per viewer (39946688026385). Custom fields cannot be bulk-updated for relieved employees.
- **The offer workflow is fixed.** It cannot take custom commercial fields (client rate, margin) or role-based field visibility (49970904381713).
- **Preboarding cannot:**
  - show whether the candidate opened the portal;
  - delete a candidate (archive only);
  - generate an offer without compensation;
  - put tables in offer emails;
  - run BGV before joining (listed as "coming soon");
  - parse uploaded documents (39946753229457).
- **Templates with custom attributes cannot be auto-issued** as probation letters (52476965849745). Performance-rating labels are not available as letter placeholders.
- **Bulk exit settlement leaves out** gratuity, ad-hoc pay, loans, arrears, notice buyout, LOP/TDS overrides and more, and it disables payroll profiles (39946765523473). Bulk exit still needs one-by-one asset recovery, task addition and team reassignment (52225065163409).
- **F&F:**
  - only Global Admin can process it; HR Manager or Payroll Admin alone cannot (52907537799697);
  - leave encashment beyond the balance needs a hack (reopen the LWD, edit the balance, then close again) (50940596467473);
  - the exit survey is silently not sent if the LWD falls inside the trigger window (39946631395601).
- **Exit delegation** of pending items covers exits only and is not retroactive (53420567541649).
- **Scheduled job changes:** employees cannot see them. Scoped admins cannot use the bulk import, and there is no single-record UI yet; the dashboard is "later milestone" (48025101711761).
- **Audit logs:**
  - cover only Employees, Payroll, Leave and Attendance; System Settings, Hire, Perform, PSA and EX are not included;
  - generated reports are kept for 3 months and queries go back 1 to 1.5 years (39946831073297).
- **API:** at most 5 active API keys. The bank integration is file-based only. There is no public status page and no public roadmap.
- **Inbox archive** keeps only the past 3 months (39946833842065).
- **Full-hierarchy visibility for managers** excludes the dotted-line chain and peers, and its depth cannot be customised (47021040566033).
- **Mobile:** one asset request at a time. IP whitelisting does not apply to the mobile app.

## Strengths
1. **Breadth in one record.** Profile, job, documents, assets, finances, performance and timeline sit on one profile. The candidate record maps to the employee record, and preboarding documents carry over.
2. **Effective-dated changes are growing up (2026).**
   - Employment-period framework with overlap validation and a payroll-processed lock (Apr 2026).
   - Future-dated job changes with a daily job, retries, audit, and Auto-Assigner policy re-mapping (Jun to Aug 2026).
   - Every field change asks "Correction of data" vs "Change", which decides whether it shows on the timeline. This is a simple, clean idea.
3. **Strong task engine** shared by preboarding, onboarding and exit:
   - triggers relative to offer, joining or LWD;
   - dependent tasks;
   - "Applies to" include and exclude rules;
   - approvers, checklists, mandatory attachment and reminders;
   - profile-field tasks that collect data straight into the record.
4. **Document depth.**
   - Typed document definitions with custom fields: mandatory, not-applicable, verification and expiry.
   - Confidential folders and templates, country- and gender-scoped access, and acknowledgement that can block the portal.
   - Word-based templates with validation, a clause library, and a document workflow (acknowledge, approve, DocuSign signature).
   - Self-service letter generation with approval, and auto-issued probation and confirmation letters.
5. **Exit is a real case file.**
   - Approval or acknowledgement chain, retain or cancel, and a rehire flag.
   - Asset recovery with damage charges routed to payroll, outside collection or F&F.
   - Team reassignment and inbox delegation (Nov 2026).
   - Portal cut-off in the employee's own time zone, backfill requisition, survey, tasks, and an F&F wizard with partial settlement and resettlement.
6. **Enterprise RBAC (2025 to 2026).**
   - Scoped roles with AND, OR and nested scopes; legal-entity-scoped configuration permissions; atomic import privileges.
   - Business Partners usable as approval stages; a "View my permissions" explainer; visibility walls by legal entity or business unit.
7. **Multi-country awareness.**
   - Country placeholder lists; country-scoped document types; US no-probation and no-notice options.
   - US I-9 with multiple verifiers and Section 1 re-initiation; GCC OCR and Arabic; tenure-based notice rules.
8. **Probation done properly (2026).** Milestone evaluations, multi-level evaluators (all or any), and multiple forms. Outcomes are confirm, extend or terminate, with letters issued automatically.
9. **Early AI and integration moves.** First-party MCP connector to Claude with 23 tools and OAuth 2.1 with PKCE; every call audited; rate limits published. The Copilot is announced [marketing].
10. **Productised admin quality-of-life.**
    - The same import wizard everywhere (template, match columns, preview errors, complete) with an import log.
    - Scheduled report email and SFTP, storyboards with custom widgets, and audit-log builder filters.

## Weaknesses / complaints
**From the help centre itself.** See the "not possible" list above. The main themes:
- No merge or delete, no temporary deactivation, and weak bulk profile edits.
- Hard-coded offer flow; add-on gating (OCR, Kiosk, Job Families, extra probation milestones, custom roles, SFTP only on Strength and Growth plans).
- Audit coverage gaps and short retention.
- Many features are Beta or Alpha, behind backend flags, or rolled out by milestone. Examples: scheduled-changes dashboard, RBAC Users tab, confidential candidates, full hierarchy, deputation.
- Several articles contradict each other. The 2025 FAQ says future-dated changes are unsupported; the 2026 release notes say they are supported. One article still contains unresolved draft notes.
- The help centre is login-gated for humans, and roughly 60 Video Academy pages are bare video embeds.

**From reviews [review]** (G2, Capterra and Software Advice blocked fetches; snippets and SoftwareSuggest used):
- **Support is the top complaint.** G2's comparison lists "Poor Customer Support" (about 145 mentions). Reviewers describe slow, multi-day responses and implementation teams that did not reply. One review mentions a helpdesk number that could not be reached.
- **Customisation is limited.** Rigid workflow and approval options; some changes need Keka support. One reviewer calls this a lack of customisation not expected from a full-service HRMS. (That quote appears on HROne's competitor page; weigh it accordingly.)
- **Reporting** lacks flexibility, filters and department-specific dashboards, so users export to Excel. Some reports are only on higher plans (SoftwareSuggest, Aug 2026).
- **Hire to Core HR mismatch.** The offer salary structure does not match the payroll structure and is fixed by hand during onboarding (G2). The link between hiring and post-onboarding work needs improvement. G2 lists "inefficient onboarding & exit processes" among complaints, though some reviewers praise both.
- **No file-management system** for storing and sharing documents (Capterra / SoftwareSuggest, Mar 2025). The document repository could be improved.
- **Mobile** lacks web features, is harder to navigate, and forces app updates before employees can log in.
- **Performance and reliability.** Lag or errors at month-end; slow loading; biometric sync lag of 2 to 3 days.
- **Setup takes long** for large teams. Policies, roles and workflows need careful planning (Jan and Aug 2026).
- **Login friction.** Daily captcha and 2FA prompts were called disruptive (Dec 2026).
- Sources:
  - https://www.g2.com/products/keka/reviews
  - https://www.g2.com/compare/keka-technologies-keka-hr-vs-greythr
  - https://www.capterra.com/p/149253/Keka/reviews/
  - https://www.softwaresuggest.com/keka/reviews
  - https://www.selecthub.com/p/hr-management-software/keka/
  - https://hrone.cloud/?p=53009

## Ideas for YukthiX
Each idea is matched to a Keka weakness, or to a Keka strength we must at least equal.

1. **Merge, archive and pause from day one.** Keka cannot do these. They are cheap trust wins.
   - A safe duplicate-merge (pick the surviving record, move history, keep an audit link).
   - "Archive exited employees" views.
   - A temporary "suspended / long leave" status that pauses login and approvals without an exit.
2. **One effective-dated change model for every job field**, both single-record and bulk. Single-record UI is included from the start.
   - Ask "correction vs change" on every edit, as Keka does, but let employees see their own upcoming changes.
   - Show a scheduled-changes dashboard from v1.
   - Validate against payroll-locked periods.
3. **Configurable offer and appointment forms.** Custom commercial fields with role-based visibility, for example a margin field that approvers see and candidates do not. This is Keka's documented gap. Follow the "company policy is configurable" rule.
4. **One task engine for pre-joining, onboarding, transfer and exit.** Use offer, joining, effective-date and LWD triggers, dependencies, include and exclude rules, and profile-field tasks that write to the record. Keka's model is the bar. Add a **"candidate opened / last seen" signal**, which Keka lacks.
5. **Documents with a real file manager.** Typed document definitions (mandatory, N/A, verify, expiry, country and gender scope, confidential) plus a folder and file view with share links. Reviewers ask for this. Offer OCR prefill in pre-joining as a built-in, not a paid add-on.
6. **Letters:**
   - Template plus clause library; allow custom attributes in auto-issued letters (Keka blocks this); expose performance and rating placeholders.
   - Self-service generation with an optional approver.
   - E-sign through a provider-agnostic step (DocuSign, Aadhaar eSign, Leegality) inside the same document workflow.
7. **Exit with no "bulk except..." caveats.** Bulk exit should carry asset recovery, tasks and team reassignment. Delegation of pending inbox items should work for transfers and manager changes too, not only exits, and should cover orphaned items retroactively.
   - Hand clean F&F data to payroll, including leave encashment overrides that do not need the reopen-the-LWD hack.
   - Warn when an exit survey will not fire because the LWD is inside its window.
8. **Audit everything, keep it long.** Every module and setting change, with retention set per company (long by default) and an in-app per-record history. Keka covers only 4 modules, keeps reports 3 months and queries 1 to 1.5 years. Keep "View my permissions" with reasons for denials: it is a strong admin UX.
9. **RBAC parity.** Scopes with AND, OR and nesting; legal-entity-scoped configuration permissions; Business Partner roles as approval stages; atomic import privileges. Make visibility walls per field and per viewer, not only org-wide hidden.
10. **Reports without Excel.** A custom report builder on the employee dataset with group-by, saved views, scheduled email and SFTP on every plan, and manager dashboards scoped to the full hierarchy including dotted lines. Keka excludes dotted lines.
11. **AI that can act, governed.** Keka's MCP is read-mostly and cannot approve. Ask YukthiX can offer:
    - approve or reject within the same permission model and audit trail;
    - "explain this record" answers with citations;
    - drafting letters from templates;
    - flagging exits that will miss a survey or have pending assets.
    Publish rate limits and an audit view, as Keka does.
12. **Support and setup as product.** In-app guided setup with templates per industry and country, a public status page, a public changelog and roadmap, and in-product help chat. Keka has none of these, and support is its most-cited weakness.
13. **Mobile parity for People tasks:** profile edits with approval, documents, letters and exit actions. Never block login on app version without a grace period.
14. **Keep login friction low.** Use passkeys and SSO-first, and apply step-up 2FA by risk rather than daily captcha (a Dec 2026 complaint).
