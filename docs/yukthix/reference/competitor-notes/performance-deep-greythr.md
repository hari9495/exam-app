# greytHR: Performance, deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms or downloads were used.

## Method and sources
- **greytHR does have a real performance module ("greytHR PMS").** It is not a stub. It covers performance periods, goal plans, reviews, 360° feedback, calibration (bell curve), a PMS library, reports and a salary-revision link. It does **not** cover 1:1 meetings, 9-box, PIP tracking, skills, succession or AI help inside reviews, as far as the public pages show.
- **Help centre.** The admin help centre (`https://www.greythr.com/help-admin/`) and the employee web help (`https://www.greythr.com/help-ess-web/`) are public and server-rendered. Each page was fetched and read in full.
  - The Performance Management index (`help-admin/performance-management/`) lists **14 admin articles. All 14 were read:** add-smart-goals-greythr-pms, bulk-goals-upload-employees, calibrate-performance-reviews, create-360-feedback-greythr, create-goal-plans-greythr, create-review-cycle-greythr, import-historical-performance-review-data, manage-360-feedback-cycles, manage-goal-plans-greythr, manage-review-cycle-greythr, onboarding-goals-30-60-90-day, performance-management-system-guide, pms-library-setup-guide, setup-performance-period.
  - The ESS performance section (`help-ess-web/performance-management-ess/`) lists **5 articles. All 5 were read:** 360-feedback-nominate-evaluate, manage-team-goals-ess, performance-management-goals, performance-reviews-self-assessment, performance-reviews-team-growth.
  - **Release notes.** 16 monthly digests in `help-admin/greythr-monthly-update/` were read (Jun 2025 to Oct 2026; Aug-Sep 2026 is one digest). Every performance item is cited below. No November 2026 digest was found (two guessed slugs returned 404).
  - **Related articles read:** payroll/plan-employee-salary-revision (Revision Planner), payroll/approve-reject-salary-revisions, payroll/salary-revision-analytics-view, payroll/employee-salary-revision-history, letter-use-cases/announce-employee-promotion-letters, letter-use-cases/issue-salary-increment-letter, employee-settings/configure-employee-probation-period, workflows-use-cases/employee-confirmation-process-guide, request-hub-use-cases/sexual-harassment-reporting-workflow, greythr-navos/navos-ai-assistant-greythr, greythr-navos/data-privacy-security-navos, new-releases/connect-greythr-to-claude-chatgpt-mcp-connector, know-more-greythr/feature-comparison-starter-essential (plans and prices), and help-ess-mobile/explore-more-mobile-app/create-polls-write-posts-give-kudos. The mobile help index and its "explore more" index were also checked.
  - **[marketing]:** the product page `https://www.greythr.com/performance-management-system/` (fetched 14 Dec 2026) and the general guide `https://www.greythr.com/guides/guide-pms/`. The guide is general HR advice and says nothing product-specific, so it is not cited for features. The product page tabs for Reviews, Calibration, 360 and Reports load by script and could not be read; only the Goals tab text and the FAQ were visible.
  - **In total about 50 pages were read in full.** That is 14 + 5 + 16, plus 14 related articles, the product page and the guide. Two help indexes were also read.
- **Citations.**
  - `pm/<slug>` means `https://www.greythr.com/help-admin/performance-management/<slug>/`.
  - `ess/<slug>` means `https://www.greythr.com/help-ess-web/performance-management-ess/<slug>/`.
  - `mu/<slug>` means `https://www.greythr.com/help-admin/greythr-monthly-update/<slug>/`.
  - Other paths are under `https://www.greythr.com/help-admin/` unless given in full.
- "Upd" is the "Updated in" month shown on the article.
- **Plans and price.** PMS is **not available** on the Starter or Essential plan. **PMS Standard** is an add-on on the Growth plan at **₹35 per user per month**. **PMS Advanced** is an add-on on Growth at **₹45 per user per month**, and it is included in the Premium plan (know-more-greythr/feature-comparison-starter-essential, Upd Jun 2026). The product page FAQ also says "PMS pricing starts at Rs. 35 per user per month" [marketing]. No public page says which features are Standard and which are Advanced.

## Quick map (navigation)
- **Admin portal (9 dots > Performance Management):** Performance Period, Goal Plans, Reviews, 360° Feedback, Calibration and Library (Goals, Reviews, 360° Feedback, Unit of Measure) (pm/setup-performance-period, pm/create-goal-plans-greythr, pm/create-review-cycle-greythr, pm/create-360-feedback-greythr, pm/calibrate-performance-reviews, pm/pms-library-setup-guide).
  - Each object has Draft, Active and History tabs, and a View Details > Control Panel page (Not Started / In Progress / Completed cards and an employee list).
- **Reports (9 dots > Reports > Reports Gallery):** Goals Report, Goals Evaluation Report, Reviews Report (summary or detailed), Consolidated Reviews Report and Unified Comprehensive Reviews Report. 360° reports are built with Query Builder (pm/manage-goal-plans-greythr, pm/manage-review-cycle-greythr, pm/manage-360-feedback-cycles, mu/april-2026-release-updates).
- **Access (Settings > User Administration > User > User Roles):** categories Performance Review, PMS Library and Excel Importers V2. A separate **"PMS Admin" role** holds default PMS rights. Since Aug 2025 the generic Admin role no longer has them (mu/aug-2025-release-updates).
- **ESS (employee and manager):**
  - Performance > Goal Plan, with My Plans, Team Plans and Control Panel tabs.
  - Performance > Reviews, with My Reviews, Team Reviews, Control Panel and Ratings & Recommendations tabs.
  - Performance > 360° Feedback, with Nominations and Evaluations tabs.
  - A **"Performance – Things to Do"** home widget (ess/manage-team-goals-ess; ess/performance-reviews-team-growth; mu/march-2026-release-updates).
- **Order of set-up:** performance period > goal plans > review cycles and 360° cycles > calibration policy > publish. "Without it [the performance period], you cannot move forward with setting goals or conducting performance reviews" (pm/setup-performance-period, Upd Mar 2026).
- **Words greytHR uses:** "we refer to KRAs as Goal Plans … and the KPIs as Reviews" (pm/performance-management-system-guide, Upd Mar 2026).

---

## 1. Goals: OKRs, KRAs, weightage, cascading/alignment, check-ins, approval, templates, import
- **Performance period.** You give it a name, a duration and a description. You can set a quarterly, half-yearly, yearly or custom period. A new period is saved as a draft and must be activated, and "Once you activate the performance period, you cannot edit or change it" (pm/setup-performance-period, Upd Mar 2026).
- **Goal plan types:** Performance (specific targets), Developmental (skills and competencies), Organizational (long-term company objectives) and Others (special projects). The plan duration must sit inside the performance period, and you can attach an optional policy document (pm/create-goal-plans-greythr, Upd Nov 2026).
- **Goal plan set-up steps:**
  - **Select employees** with an employee filter.
  - **Set timelines:** how many days users may still change goals after the plan starts, and how long check-ins stay open after it ends.
  - **Goal controls:** weekly or monthly check-in reminders (with a "Remind On" day); weightage on or off; goal categories (Customer, Finance, Learning and Business Process, plus custom ones), each with a min and max goal count.
  - **User controls:** by default the Employee can view and update progress, the Manager can create, edit and delete, and the Manager's manager has nothing set.
  - Then a summary, save as draft, and activate. "Once the goal plan is activated, you cannot make changes" (pm/create-goal-plans-greythr).
  - Since Aug-Sep 2026 admins can **add their own roles** to a goal plan, each with Create, View, Edit, Delete and Update Progress rights. Roles cannot be added or removed after activation, but their rights stay editable (mu/august-september-2026-product-updates-greythr).
- **Goals and milestones.**
  - A goal has a category, weightage and due date. Goal weightage "must … match … 100".
  - Each goal is broken into milestones, and milestone weightage must also sum to 100. "The progress of the goal is achieved by tracking the progress of the milestones."
  - Milestones carry Start, Current and Target values. An optional **Unit of Measure** (%, $, Lakhs) comes from the library (ess/manage-team-goals-ess, Upd Oct 2026; ess/performance-management-goals, Upd Nov 2026; mu/july-2026-release-updates).
  - Overall goal-plan progress (%) is worked out from goal weightage and milestone updates (mu/may-2026-release-update).
  - Milestone progress can be shown as a value (1/2) or a percentage (mu/july-2026-release-updates).
- **OKR.** No page uses the word OKR for the product. The model is KRA-style weighted goals with measurable milestones. The SMART article shows goals entered against Specific, Measurable, Achievable, Relevant and Time-bound headings (pm/add-smart-goals-greythr-pms).
- **Cascading and alignment.** There is an "Organizational" plan type, and the SMART steps tell employees to "Align with department or company objectives". **No page describes linking a person's goal to a parent company or department goal**, and no alignment tree is shown (pm/create-goal-plans-greythr; pm/add-smart-goals-greythr-pms).
- **Approval.**
  - The employee creates goals as drafts and clicks Send for Approval. The goals are then locked: "You cannot edit the goals that are sent for approval". The employee can Withdraw them.
  - Statuses are Unassigned, Pending for approval, Assigned, and Needs modification (rejected) (ess/performance-management-goals).
  - The manager Accepts or Rejects, with remarks required on reject. Managers see direct and indirect reportees (ess/manage-team-goals-ess).
  - The admin "can also approve the goals if the manager is away or unavailable" (pm/manage-goal-plans-greythr, Upd Jun 2026).
  - Managers get an email when new goals await approval (mu/feb-2026-release-updates). Pending approvals and the "Pending With" approver are columns in the goals report (mu/aug-2025-release-updates).
- **Assigning goals.** Managers assign goals in ESS (Team Plans > Get Started > Unassigned Goals > Assign, with remarks). Admins assign them from the Control Panel (ess/manage-team-goals-ess; pm/manage-goal-plans-greythr).
  - Employees get an email when a manager, the manager's manager or an admin edits their goals. Bulk-upload edits do not send this email (mu/greythr-october-2026-product-updates).
- **Check-ins.** Each goal row has a Check-in icon. It opens a Check-in tab for "your thoughts or messages about the goal", next to an Activity Log tab. Attachments can be previewed in-app (ess/performance-management-goals; mu/august-september-2026-product-updates-greythr). The reminders are set in goal controls (above).
- **Key dates on cards.** "Set Goals By" and "Update Progress By" are shown on each plan card (ess/performance-management-goals; mu/january-2026-releases-greythr).
- **Templates: the Goals Library.**
  - Goal groups (category + goals + milestones) are tied to an employee group. They can be cloned, edited and deleted, and bulk-imported.
  - A sample goal group is provided.
  - Employees and managers can pick goals from the library (pm/pms-library-setup-guide, Upd Jun 2026).
  - Since Oct 2026 there is **"Clone" goals from another source**: weightage and due dates copy across, progress does not (mu/greythr-october-2026-product-updates).
  - Goal plans themselves can be cloned, but a new performance period must be chosen (pm/manage-goal-plans-greythr).
- **Import.**
  - **Goals Bulk Upload** works through the Excel Importer (Importer Type "Goals"): download a sample, map fields, check employee numbers, get an error file, then Import. It is available to admins, and to managers when the role has "Excel Importers V2" (pm/bulk-goals-upload-employees, Upd Jun 2026).
  - The same template updates Start, Current and End values and due dates on existing goals (mu/june-2026-release-updates).
  - **Retroactive goal plans** can be set up on past periods "for system migrations" (mu/october-2025-release-features; pm/create-goal-plans-greythr).
- **30/60/90-day onboarding goals.** This is a use case built on a normal goal plan. Its categories include "Probation Requirements" (pm/onboarding-goals-30-60-90-day).
- **Goal lock during review.**
  - Jul 2026: goal plans linked to a review are locked once the first assessment is submitted. No new goals can be added and no edits or progress updates are allowed, unless the review is reopened from level one (mu/july-2026-release-updates).
  - Aug-Sep 2026: the lock became an optional PMS setting (mu/august-september-2026-product-updates-greythr).

## 2. Continuous feedback, praise and private notes
- **There is no stand-alone "give/ask feedback anytime" feature in PMS.** Feedback in PMS happens through goal comments and check-ins (section 1), assessor comments in reviews (section 5) and 360° cycles (section 6). The product page says employees get "real-time feedback for course correction" and claims "real-time feedback capabilities" [marketing]. No help article describes ad-hoc feedback.
- **Praise and kudos (the Engage module, not PMS).**
  - In the mobile app: Engage > +Create > Kudos > pick a group > pick a teammate > "Recognize Values" (choose a quality) > message and reactions > Give.
  - Kudos appear on the Engage feed. Given and received kudos are listed under Explore > My Worklife > Kudos.
  - Engage also has posts and polls, and a poll can hide voter identities (help-ess-mobile/explore-more-mobile-app/create-polls-write-posts-give-kudos, Upd Sep 2024).
- **Private manager notes about a person.** None are described in PMS. The only "confidential, visible only to the admin" notes found are on salary revisions (payroll/employee-salary-revision-history).

## 3. 1:1 meetings
- **Nothing found.** No help article, release note or product-page text describes 1:1 meetings, agendas, talking points, action items or calendar links in greytHR PMS. The goal Check-in tab is the closest thing to it.

## 4. Review cycles: set-up, eligibility, phases, timelines, reminders, manager change mid-cycle, reopen
- **Rights.** Settings > User Administration > User > User Roles > Category "Performance Review" holds Activate Review Cycle, Create Review Cycle, PMS Review Cycle, Review Statistics and View Review Cycle (pm/create-review-cycle-greythr, Upd Sep 2026).
- **Set-up steps:** cycle details (name, performance period, **review duration**, description, guidelines for employees, assessors and reviewers) > select employees > add assessors > set timelines > rating scale > performance categories > recommendations > performance document controls > summary > activate (pm/create-review-cycle-greythr).
  - The review duration must sit inside the period. Several reviews can therefore run for one employee in one period, for example quarterly or project-based ones (mu/july-2025-release-updates).
- **Eligibility.**
  - Employees are picked with an employee filter. "Until" a date includes everyone who joined up to that date. "From–To" gives a joining-date range (pm/create-review-cycle-greythr).
  - The 360° set-up adds "Joining Month" and "Select Date to Exclude" (pm/create-360-feedback-greythr).
  - Admins can only manage employees in their "assigned employee shortlist".
  - Since Aug-Sep 2026, employees who become eligible after a cycle starts can be added at once (mu/august-september-2026-product-updates-greythr).
  - Resigned employees are flagged with a "Resigned" indicator in the goal and review control panels (mu/august-september-2026-product-updates-greythr).
  - **No rule is described** for long leave, notice period or excluding exits automatically.
- **Phases (assessors).**
  - Three assessor levels are set by default: **Self**, **Assessor 1**, ... up to **Final**. More can be added.
  - Each middle assessor gets the action "Can Rate and Comment" or "Can Override". Override "replaces the ratings and comments of the previous assessor".
  - The Final Assessor's actions are fixed as "Can Approve and Publish".
  - Self-assessment can be switched off. The review then starts at Assessor 1, and "the employee will not see the review record in their ESS portal". This setting cannot be changed after activation (pm/create-review-cycle-greythr; mu/december-2025-releases-greythr).
- **Timelines.** Assessors work one after another. If one finishes early, the next window opens early. Emails go out when a window opens and before it closes (pm/create-review-cycle-greythr).
  - **Admin reminder emails** go to the Final Assessor(s) 3 days before and on each stage's due date. They list employees who are Not Started, In Progress or Deadline Missed (mu/june-2026-release-updates).
  - Timelines can be edited after activation (settings icon > Set Timelines) (pm/manage-review-cycle-greythr).
  - There is **no escalation** to a higher person for a missed review stage. Escalation on a missed deadline exists only in Manpower Planning (mu/greythr-october-2026-product-updates).
- **Managing a cycle.** You can pause, resume or cancel it (remarks are required), delete a cancelled cycle, clone it (the period is not copied), notify people, pause single employees, delete cancelled employees, and see an Activity Log (pm/manage-review-cycle-greythr, Upd Jun 2026).
- **Send back.** Assessors can return an assessment to an earlier level, or to the employee, "when sufficient information is not available". This must be enabled at set-up (pm/create-review-cycle-greythr; ess/performance-reviews-team-growth; mu/feb-2026-release-updates). Since Jul 2026 a new due date can be set when sending back (mu/july-2026-release-updates).
- **Reopen.**
  - The admin picks employees > Reopen > picks the assessor level > sets a due date and remarks.
  - "All subsequent assessors will need to perform the assessment again before the due date" (pm/manage-review-cycle-greythr; mu/november-2025-releases).
  - The review status goes back to Active when any assessment is reopened (mu/september-2025-release-updates).
- **Manager change mid-cycle.** For **360°**, the admin can "Update Managers", and the new manager completes any nomination or evaluation not yet done (pm/manage-360-feedback-cycles, Upd Jun 2026). **For reviews, no article says** what happens to Assessor 1 when the manager changes.

## 5. Review forms: templates, question types, rating scales, competencies, core values, weightage, scores
- **Rating scale.**
  - You pick a **4-, 5-, 7- or 10-point** scale. It applies to all categories and to the final rating.
  - The final score can be shown as a whole number, or with 1 or 2 decimals.
  - With a "Custom Likert" scale you write your own descriptions. "For predefined scales, the descriptions are system-defined, not editable" (pm/create-review-cycle-greythr; mu/march-2026-release-updates).
- **Goal scoring inside the review.**
  - "Map rating scale to goal completion scores" lets you set score ranges per rating.
  - "Automatically update score based on goal progress" pre-fills the score from goal progress, and assessors can change it.
  - Assessors enter a score with a slider or a number, which maps to a rating (pm/create-review-cycle-greythr; ess/performance-reviews-self-assessment, Upd Dec 2026).
  - **Only Performance goal plans** are pulled into a review (ess/performance-reviews-self-assessment).
  - An aggregate goal score across assessors is shown at review level, for example "2.3 (69/100)" (mu/greythr-october-2026-product-updates).
- **Performance categories.** A default **Goals** category is always there. You add your own categories, for example teamwork, productivity or communication, each with a weightage (pm/create-review-cycle-greythr).
  - **Competencies and core values** are not separate objects. They would be set up as categories with questions. No competency library with levels or behaviours is described.
- **Templates: the Reviews Library.**
  - Reusable question groups (at least one question each) are picked into categories. They can be edited, cloned and deleted, and bulk-imported (fields Question Group and Question; duplicates are rejected).
  - "You can't add the same question more than once" (pm/pms-library-setup-guide; mu/june-2025-release-updates).
- **Weightage and score formula.**
  - Assessor weightages "add up to a total of 100".
  - Override assessors and the Final Assessor cannot carry weightage.
  - With self-assessment off, the self stage gets 0 weightage (pm/create-review-cycle-greythr).
  - The Rating Summary shows each category's weightage and rating, and an aggregate rating bar (ess/performance-reviews-team-growth). The exact formula is not published.
- **What assessors can see.** "Performance Document Controls" set this per assessor: Ratings, Comments, both, or Not Visible. The Final Assessor defaults to Not Applicable (pm/create-review-cycle-greythr).
  - Assessors with only "Rate and Comment" see earlier inputs in a side panel. Override assessors edit them in place, and each answer shows "Reviewed by {assessor name}" (ess/performance-reviews-team-growth).
- **The form.** The employee or manager sees a category bar, Focus mode, guidelines, and a rating summary before submit. "You cannot edit the submitted ratings" (ess/performance-reviews-self-assessment; ess/performance-reviews-team-growth).
- **Collaborator.**
  - An assessor may invite **one** peer to fill the assessment, if the admin enabled it. The assessment is read-only for the assessor until the peer submits.
  - The collaborator's name "will not be displayed anywhere: timelines, control panel, published document".
  - Self and Final assessors cannot invite (ess/performance-reviews-team-growth; mu/august-september-2026-product-updates-greythr).

## 6. Peer, 360 and upward reviews: nomination, approval, anonymity
- **360° Feedback is a separate cycle type** that can run at the same time as a review (pm/create-360-feedback-greythr, Upd Jun 2026).
- **Set-up steps:** cycle details > employees > assign evaluators > timelines > rating scale > categories > report view controls > summary > activate.
- **Nomination.**
  - The admin sets the total number of evaluators.
  - The employee and the manager can be added as evaluators by default.
  - The admin chooses who may nominate (Employee, Manager and/or Admin) and how many each may nominate.
  - Nominators can only pick people in an **Evaluator Group**. The group is set up under Workflow > Setup > Workflow Reviewer Types, as All Employees or a category-based group (pm/create-360-feedback-greythr).
  - In ESS, the nominator adds evaluators, who get an email (ess/360-feedback-nominate-evaluate, Upd Nov 2025).
  - **No approval step for nominations is described.**
- **Upward.** Evaluators can be "peers, managers, or subordinates", so upward feedback is possible inside 360° (ess/360-feedback-nominate-evaluate). There is no separate upward-review type.
- **Timelines.** The nomination and evaluation windows cannot overlap. Since Jul 2026 they can be extended after activation (pm/create-360-feedback-greythr; mu/july-2026-release-updates).
- **Questions.**
  - Categories come from the 360° Feedback Library or are blank.
  - Each question is Rating only, Comment only, or Rating and Comment, with optional "mandatory" flags.
  - "Include N/A" lets evaluators skip a question.
  - The scale is **5- or 10-point only** (pm/create-360-feedback-greythr; mu/november-2025-releases).
- **Anonymity.** "Names of the evaluators will be anonymous on the Published Report" is a checkbox. **No minimum number of responses** before results show is described. Report content visibility is set per role (pm/create-360-feedback-greythr).
- **Submit.** "Once submitted, you cannot change your feedback". The card disappears after submission or the deadline. The final rating is the average of all ratings. The employee downloads the published report as a PDF (ess/360-feedback-nominate-evaluate).
- **Managing a cycle.**
  - Pause, resume, cancel or delete it; delete cancelled employees; notify people; update managers.
  - Publish at cycle or employee level. Not all evaluators need to finish: "It is not mandatory for all evaluators to complete the process."
  - Query Builder gives custom reports (pm/manage-360-feedback-cycles).
  - Individual evaluator status (In Progress, Not Started, Deadline Missed, Completed) shows in a side drawer (mu/greythr-october-2026-product-updates).

## 7. Calibration, bell curve, 9-box, normalisation
- **Calibration policy.** Path: 9 dots > Performance Management > Calibration > Create Policy (new or clone).
  - The policy holds a performance period, a review duration, a description, a **5- or 10-point scale**, and the **distribution %** per rating band. The example is 4–5 = 10%, 3–4 = 25%, 2–3 = 40%, 1–2 = 20%, 0–1 = 5%.
  - You add the reviews to calibrate. "Only the reviews that match the exact Review Duration (start & end date) will show up" (pm/calibrate-performance-reviews, Upd Jun 2026).
- **Running it.**
  - A graph shows the Aggregate Ratings curve against the Expected bell curve.
  - **Calibrate** works at policy level (all active reviews) or at review level (chosen ones). The system "adjusts them based on the set distribution" and shows up/down icons and a Calibrated Ratings curve.
  - The admin can **edit or override** a calibrated rating.
  - **Finalise Ratings** pushes them into the reviews, and after that "you won't be able to make any changes".
  - Published, paused or cancelled reviews are skipped (pm/calibrate-performance-reviews).
- **Publish choice.** The admin publishes **either Aggregate or Calibrated** ratings, and "The employees will view it as a final rating" (pm/calibrate-performance-reviews; pm/manage-review-cycle-greythr).
  - The Control Panel records which one was published, and when (mu/september-2025-release-updates).
- **Reports and bulk.** A calibration report can be downloaded. Calibrated ratings can be bulk-edited with the Excel Importer type "Calibration" (pm/calibrate-performance-reviews). The Reviews Report has separate Aggregate and Calibrated columns (mu/december-2025-releases-greythr).
- **Audit of overrides.** "Calibration remarks now distinguish between manual override comments and system actions" (mu/august-september-2026-product-updates-greythr).
- **Calibration meetings.** No meeting, session or committee workflow is described. Calibration is an admin screen.
- **9-box.** **Not found** in any article, release note or the readable product-page text.
- **Release.** Calibration/Normalisation launched in July 2025 (mu/july-2025-release-updates).

## 8. Sharing results, acknowledgement, disputes
- **Publish.** The admin (as final assessor) reviews and approves. Bulk "Approve Assessments" exists, but records with salary effective date, payout month or arrears must be approved one by one.
  - Ratings & Recommendations > **Publish Ratings** (all, or chosen employees). Only reviewed assessments get published (pm/manage-review-cycle-greythr; mu/august-september-2026-product-updates-greythr).
- **What the employee sees.** The published document shows in ESS. It may include ratings, comments and goal evaluation, "based on the configured visibility". Employees, assessors and admins can download it as a PDF (ess/performance-reviews-self-assessment; mu/june-2026-release-updates; mu/july-2026-release-updates).
  - Which recommendations show in ESS is controlled at set-up (pm/create-review-cycle-greythr).
- **Acknowledgement.** **Not described** for review documents. "Require Employee Acknowledgement" exists only on generated letters, such as promotion and increment letters (letter-use-cases/announce-employee-promotion-letters).
- **Dispute.** There is no dispute or appeal workflow. The ESS article says: "In case of any discrepancy in the published document, you can share your thoughts with your manager and request to reopen" (ess/performance-reviews-self-assessment, Upd Dec 2026). Reopening is an admin action (section 4).

## 9. PIP
- **PIP is a recommendation, not a tracked plan.**
  - At set-up, the admin turns on recommendation types: Salary Increment, Change in Designation or Position, **PDP** and **PIP** (pm/create-review-cycle-greythr).
  - In the form, the assessor can "recommend a PDP … or a PIP … Additionally, you also have the option to attach a document outlining the expectations" (ess/performance-reviews-team-growth).
  - PDP/PIP actions appear in the Reviews Report (pm/manage-review-cycle-greythr).
- **Not found:** a PIP record with its own goals, check-ins, duration, outcome, approval chain or link to exit.

## 10. Salary revision, promotion, pay bands, payroll link
- **Recommendations in the review.**
  - Salary is entered as a %, with decimals allowed since Jan 2026.
  - "Organisation Unit" changes cover promotion, designation or unit, and several can be added. Attachments are allowed (ess/performance-reviews-team-growth; mu/january-2026-releases-greythr).
  - Assessors after the first can add, override, remove and view salary.
  - A **View Salary** permission shows the full salary structure, so the recommendation can be made per component or as an overall % (pm/create-review-cycle-greythr; mu/january-2026-releases-greythr).
- **Push to payroll.**
  - "Auto initiate Salary Revision workflow after review approval" starts the Request Hub salary-revision workflow once the final assessor approves.
  - Failures show "Salary revision initiation failed" with a reason, and a re-trigger "Initiate Salary Revision" button. Without auto-start, it can be started by hand from Ratings & Recommendations.
  - **Final assessors set the effective-from date and payout month, and add arrears** (pm/create-review-cycle-greythr, Upd Sep 2026; mu/january-2026-releases-greythr).
  - The salary-revision workflow has configurable reviewer levels and escalations, plus admin bulk upload, and it lands with payroll (mu/october-2025-release-features; mu/november-2025-releases; mu/january-2026-releases-greythr).
  - On the payroll side, revisions are approved or rejected on Payroll > Payroll Inputs > Salary Revisions (payroll/approve-reject-salary-revisions, Upd Feb 2026). "Adding the [effective] date helps the system to compute arrears" (payroll/employee-salary-revision-history).
- **Budget and pay bands.**
  - The **Revision Planner** (Payroll > Admin) is a what-if tool. You set a goal % on a CTC salary item, then edit % per salary slab band. It shows goal vs actual vs variation and exports to Excel (payroll/plan-employee-salary-revision, Upd Feb 2026).
  - It is **not linked to ratings**. No merit matrix (rating × position-in-band) is described.
- **Peer comparison and history.** You can compare salary with chosen peers (experience, designation, CTC, difference %), and the revision history shows median and max revision periods (payroll/employee-salary-revision-history). Salary Revision Analytics covers revised and not-revised employees over up to 30 months (payroll/salary-revision-analytics-view, Upd Aug 2026). **No compa-ratio and no gender pay-equity check** are described.
- **Letters.**
  - Promotion and Increment letter templates come through Employee > Admin > Generate Letter. They can be single or bulk, emailed or published to ESS, with "Require Employee Acknowledgement" (letter-use-cases/announce-employee-promotion-letters, Upd Jun 2026; letter-use-cases/issue-salary-increment-letter, Upd May 2025).
  - Letters are made by hand from templates. **No automatic letter from a review outcome** is described.

## 11. Skills, competencies, job architecture, career paths, growth plans, succession
- **Developmental goal plans** aim at "skills and competencies for long-term career development" (pm/create-goal-plans-greythr). **PDP** is a review recommendation (section 9).
- The 360° set-up says it helps in "identifying skill gaps" (pm/create-360-feedback-greythr). That is a statement of purpose, not a feature.
- The product FAQ claims "personalized development plans" [marketing].
- **Not found in any greytHR help page:** a skills library, an employee skill profile, a team skill matrix, a competency library with levels, learning recommendations, career paths or job levels, succession plans and high-potential pools.

## 12. Probation reviews
- **Probation period** settings: a default for everyone (Advanced Options or Employee Options), per employee (profile > Joining Details) or per category (a lookup table). The article notes "The company can terminate an employee on probation if his/her performance is unsatisfactory for justified termination reasons" (employee-settings/configure-employee-probation-period, Upd Sep 2024).
- **Employee Confirmation workflow** (Event Type "Employee Confirmed"): 1 to 5 reviewer levels, task lists, a custom form builder and mandatory attachments. It can start on the confirmation date (workflows-use-cases/employee-confirmation-process-guide, Upd Sep 2024).
- **No link to PMS is described.** A probation review is not a PMS review type. The nearest PMS item is the 30/60/90-day onboarding goal plan with a "Probation Requirements" category (pm/onboarding-goals-30-60-90-day). A confirmation letter template exists (letter-use-cases list).

## 13. Reports and analytics
- **Goals Report:** employee, manager, plan type, period, and goals assigned / not started / in progress / completed. It also shows Pending for Approval and Pending With; if the manager has exited, "the old manager's name appears until updated" (pm/manage-goal-plans-greythr).
- **Goals Evaluation Report:** goal-level progress, milestones, ratings and comments per assessor, category aggregate and final goal score. Plan-level progress was added in Oct 2026 (pm/manage-goal-plans-greythr; mu/november-2025-releases; mu/greythr-october-2026-product-updates).
- **Reviews Report:**
  - Category-level by default. "Generate Detailed Report" adds question-level detail, and "Include In-Progress Reviews" adds unfinished ones.
  - It shows assessors with their weightages, salary recommendations, PDP/PIP and remarks.
  - "Can be generated for one review cycle at a time" (pm/manage-review-cycle-greythr; mu/june-2025-release-updates).
- **Consolidated Reviews Report:** final ratings across the cycles of one period, for example Q1–Q4 (pm/manage-review-cycle-greythr). **Unified Comprehensive Reviews Report:** several reviews in one export (mu/april-2026-release-updates).
- **360°:** Query Builder custom reports, with export (pm/manage-360-feedback-cycles).
- **Calibration:** the aggregate vs expected curve graph and a download (pm/calibrate-performance-reviews). This is the only **rating-distribution view** described.
- **Grids.** The Control Panel grids support column grouping, pivot mode and numeric filters (pm/manage-goal-plans-greythr). Search and filters work across all PMS objects (mu/june-2026-release-updates).
- **History.**
  - Employees see past reviews in My Reviews, including imported ones tagged "IMPORTED" (rating/scale such as 4.2/5).
  - Managers see a read-only history in Team Reviews.
  - Admins see "Performance Review Documents" on the employee profile, Job tab (new Employee Information Manager only) (pm/import-historical-performance-review-data, Upd Oct 2026).

## 14. Confidentiality, permissions, audit, data retention
- **Roles.** The "PMS Admin" role holds default PMS rights. These were removed from the generic Admin role in Aug 2025 "to streamline access and improve control" (mu/aug-2025-release-updates).
  - Rights are per feature code (Performance Review, PMS Library, Excel Importers V2). Employees and managers get only "View Goal Plan Library" (pm/pms-library-setup-guide).
  - Admin scope is limited to the "assigned employee shortlist" (pm/create-goal-plans-greythr).
- **Visibility of content.** There are per-assessor document controls (section 5), 360° report view controls per role and anonymous evaluator names (section 6). The collaborator's name is hidden (section 5). The Final Assessor sees nothing by default.
- **Audit.**
  - **Activity Log** on goal plans and on each goal ("all the actions taken"), and an Activity Log on reviews (pm/manage-goal-plans-greythr; ess/performance-management-goals; pm/manage-review-cycle-greythr).
  - Remarks are required on pause, cancel, reopen and reject. Calibration override remarks are kept (section 7).
  - No page describes a field-level change history of ratings.
- **Retention and deletion.**
  - Cancelled cycles, and cancelled employees in goal plans, reviews and 360°, can be **deleted permanently**. "Click Confirm to permanently delete the selected employees." The plan is then removed from the ESS of the employee, the manager and the manager's manager (pm/manage-goal-plans-greythr; pm/manage-360-feedback-cycles; mu/december-2025-releases-greythr).
  - **No retention period, archive or DPDP erasure rule for PMS data** is described.
- **Sensitive feedback / POSH.** There is a separate Request Hub "Sexual Harassment Reporting" workflow. "The report is routed confidentially to the Internal Complaints Committee (ICC)". Escalation and auto-forward days can be set (request-hub-use-cases/sexual-harassment-reporting-workflow, Upd Feb 2025). It is **not linked to PMS feedback**; there is no "flag this feedback" route.
- **DPDP.** It is named only for the NAVOS AI assistant: "It aligns with … DPDPA (India's Digital Personal Data Protection Act)" (greythr-navos/data-privacy-security-navos, Upd Nov 2026). No PMS-specific DPDP text was found.
- **Historical import access** needs a support-enabled Advanced Option and three role permissions. "Admin permissions are not assigned by default" (pm/import-historical-performance-review-data).

## 15. AI features
- **None inside PMS.** No article or release note describes AI writing help, review summaries, bias checks or goal suggestions in PMS.
- **NAVOS** (the platform AI assistant, "live across all paid plans" [marketing]) gives AI search, a co-pilot and a chatbot. Its example of a PMS use is navigation only: "type 'Create a performance period'" and it opens that page (greythr-navos/navos-ai-assistant-greythr, Upd Nov 2026).
- **A statement of limits:** "The AI does not make autonomous decisions about employees, payroll, attendance, performance, or any sensitive HR data" (greythr-navos/data-privacy-security-navos).
- **greytHR MCP** (for Claude, ChatGPT and Gemini) lists Core HR, Leave, Attendance, Payroll and Exit. **Performance is not in the list** (new-releases/connect-greythr-to-claude-chatgpt-mcp-connector, Upd Dec 2026).
- The product page title says "AI-Powered", but no PMS AI feature is named [marketing].

## 16. Mobile, Slack/Teams, API, integrations
- **Mobile.** The ESS mobile help has sections for attendance, leave, salary, review requests, expense and "explore more". **There is no performance section**, and no article describes goals, reviews or 360° in the mobile app (help-ess-mobile index and explore-more-mobile-app index, 14 Dec 2026). Kudos are on mobile (section 2).
- **Slack / Teams.** Nothing found for PMS. Microsoft Teams appears only for Recruit interviews (see hiring-deep-greythr.md).
- **API.** The product FAQ says greytHR has "REST APIs, webhooks, and the Unite Marketplace" [marketing]. No PMS-specific API is documented. MCP excludes PMS (section 15).
- **Excel importers:** Goals, Goals Library, 360 Feedback Library, review questions, Calibration and Past Review Ratings (sections 1, 5, 7 and 13).
- **Migration.** Past review ratings can be imported (numeric, up to 2 decimals, plus scale) with review PDFs in a ZIP named per employee number (pm/import-historical-performance-review-data; mu/greythr-october-2026-product-updates).

## 17. Known limits (things the vendor's own pages say cannot be done)
- **Locked after activation:**
  - An activated performance period cannot be edited (pm/setup-performance-period).
  - An activated goal plan "cannot make changes". New roles cannot be added and roles cannot be removed after activation (pm/create-goal-plans-greythr; mu/august-september-2026-product-updates-greythr).
  - An activated review cycle cannot be edited (except timelines), and the self-assessment on/off setting cannot be changed (pm/create-review-cycle-greythr; pm/manage-review-cycle-greythr).
  - An activated 360° cycle "cannot edit/delete it"; only timelines became editable in Jul 2026 (pm/create-360-feedback-greythr; mu/july-2026-release-updates).
  - Deleting an active cycle or plan needs pause, then cancel, then delete (pm/manage-goal-plans-greythr; pm/manage-review-cycle-greythr; pm/manage-360-feedback-cycles).
- **Weightage:**
  - The Final Assessor cannot have weightage. Override assessors cannot have weightage. Weightages must total 100 (pm/create-review-cycle-greythr).
  - Goal and milestone weightage must each total 100 (ess/manage-team-goals-ess).
- **Scales:**
  - Reviews offer 4, 5, 7 or 10 points; predefined scale descriptions are "not editable".
  - 360° offers 5 or 10 only. Calibration offers 5 or 10 only (pm/create-review-cycle-greythr; pm/create-360-feedback-greythr; pm/calibrate-performance-reviews).
- **Calibration:**
  - It applies only to reviews created after it went live.
  - Only reviews with the exact review duration can be added.
  - Published, paused or cancelled reviews are skipped.
  - No changes are possible after Finalise.
  - Only non-activated policies can be deleted (pm/calibrate-performance-reviews).
- **Submitted work is locked:**
  - Submitted review ratings cannot be edited without a reopen (ess/performance-reviews-self-assessment).
  - Submitted 360° feedback "cannot change your feedback" (ess/360-feedback-nominate-evaluate).
  - Goals sent for approval cannot be edited (ess/performance-management-goals).
- **Send back** goes only to assessors whose timeline is still open, though a new due date has been possible since Jul 2026 (ess/performance-reviews-team-growth; mu/july-2026-release-updates).
- **Collaborator:** only one per assessment. Self and Final assessors cannot invite. No re-invite after a send-back or reopen. The collaborator must submit by the original due date (ess/performance-reviews-team-growth).
- **Reviews only pull Performance goal plans** (not Developmental, Organizational or Others) (ess/performance-reviews-self-assessment).
- **Bulk approval** cannot fill in the effective date, payout month or arrears (pm/manage-review-cycle-greythr).
- **Reports:**
  - The detailed Reviews Report covers one cycle at a time.
  - "Published and in-progress reviews cannot be combined in the same detailed report" (pm/manage-review-cycle-greythr).
  - Final 360° ratings appear in Query Builder only after publishing (pm/manage-360-feedback-cycles).
- **Historical import:**
  - "360° Feedback and Calibration data cannot be imported".
  - It is not on by default ("raise a support ticket").
  - Ratings must be numeric only.
  - A document without a matching rating is not shown (pm/import-historical-performance-review-data).
- **Unit of Measure:** a unit cannot be deleted while it is in use; hide it instead (pm/pms-library-setup-guide).
- **Plans:** PMS is not on Starter or Essential (feature-comparison-starter-essential).
- **AI and MCP:** NAVOS "does not make autonomous decisions about … performance". MCP does not list PMS (section 15).
- **No formal dispute path.** The employee is told to "share your thoughts with your manager and request to reopen" (ess/performance-reviews-self-assessment).

## 18. Matrix inputs

| # | Feature | greytHR value | Source | Note |
|---|---|---|---|---|
| 1 | Objectives with key results (OKR) | Partial | pm/create-goal-plans-greythr, ess/manage-team-goals-ess | Weighted goals with measurable milestones (start/current/target, unit); OKR not named |
| 2 | KRA / KPI goals with weightage | Yes | pm/performance-management-system-guide, pm/create-goal-plans-greythr | "KRAs as Goal Plans"; goal and milestone weightage each = 100 |
| 3 | Goal cascading / alignment (company > department > person) | Partial | pm/create-goal-plans-greythr | "Organizational" plan type only; no parent-child goal link described |
| 4 | Goal check-ins / progress updates | Yes | ess/performance-management-goals | Check-in tab per goal, milestone progress bar, weekly/monthly reminders |
| 5 | Goal approval by manager | Yes | ess/manage-team-goals-ess | Send for approval / withdraw / accept / reject with remarks; admin can approve for absent manager |
| 6 | Goal templates / library | Yes | pm/pms-library-setup-guide | Goals Library goal groups per employee group; clone goals (Oct 2026) |
| 7 | Goal bulk import | Yes | pm/bulk-goals-upload-employees | Excel importer for admins and managers; bulk update of values (Jun 2026) |
| 8 | Goals scored inside the review | Yes | pm/create-review-cycle-greythr | Goals category; score mapped to rating; auto-fill from progress; only Performance plans |
| 9 | Goal visibility (private / public) | ? | ess/manage-team-goals-ess | Manager sees direct and indirect reports; no private/public setting described |
| 10 | Goal reminders / "not updated" nudges | Yes | pm/create-goal-plans-greythr, pm/manage-goal-plans-greythr | Check-in reminders; Notify Not Started / In Progress |
| 11 | Goal progress from other tools (Jira, Salesforce etc.) | ? | - | Not mentioned |
| 12 | Continuous feedback (ask / give) | Partial | ess/performance-management-goals, [marketing] | Only goal comments/check-ins and 360 cycles; no ad-hoc feedback feature |
| 13 | Praise / kudos / badges tied to core values | Yes | help-ess-mobile/.../create-polls-write-posts-give-kudos | Engage Kudos with "Recognize Values" (outside PMS) |
| 14 | Public praise wall / social feed | Yes | help-ess-mobile/.../create-polls-write-posts-give-kudos | Engage feed: posts, kudos, polls, reactions |
| 15 | Private notes about a person (manager) | ? | - | Not described in PMS |
| 16 | Anonymous feedback | Partial | pm/create-360-feedback-greythr | 360 report can hide evaluator names; no anonymous ad-hoc feedback |
| 17 | 1:1 meetings with agenda and notes | ? | - | Not mentioned anywhere |
| 18 | 1:1 agenda templates | ? | - | Not mentioned |
| 19 | 1:1 action items carried over | ? | - | Not mentioned |
| 20 | 1:1 calendar sync / recurring meetings / video link | ? | - | Not mentioned |
| 21 | Review cycles configurable (period, eligibility, phases) | Yes | pm/create-review-cycle-greythr | Period + review duration, employee filter, assessor levels, timelines |
| 22 | Self review | Yes | ess/performance-reviews-self-assessment | Can be switched off per cycle (Dec 2025) |
| 23 | Manager review | Yes | ess/performance-reviews-team-growth | Assessor 1..n plus Final Assessor |
| 24 | Peer / 360 with nomination and approval | Partial | pm/create-360-feedback-greythr | Nomination by employee/manager/admin from evaluator group; no nomination approval described |
| 25 | Upward review (report rates manager) | Partial | ess/360-feedback-nominate-evaluate | Subordinates can be evaluators inside 360; no separate upward review |
| 26 | Peer anonymity with a minimum count | Partial | pm/create-360-feedback-greythr | Anonymous names checkbox; no minimum count |
| 27 | Review templates / form builder (sections, question types) | Yes | pm/pms-library-setup-guide, pm/create-360-feedback-greythr | Reviews Library question groups; categories; 360 rating/comment/both, mandatory, N/A |
| 28 | Rating scales configurable (points, labels, zero rating) | Partial | pm/create-review-cycle-greythr | 4/5/7/10 points; custom Likert labels; decimals; predefined labels not editable |
| 29 | Competencies rated in the review | Partial | pm/create-review-cycle-greythr | Only as custom categories/questions; no competency library |
| 30 | Core values rated in the review | Partial | pm/create-review-cycle-greythr | Only as custom categories/questions |
| 31 | Section weightage / overall score formula | Yes | pm/create-review-cycle-greythr | Category and assessor weightage (=100); aggregate rating; formula not published |
| 32 | Multi-level reviewers (second-level manager, HR) | Yes | pm/create-review-cycle-greythr | 3 levels default, add more; rate/comment or override; final approve and publish |
| 33 | Review shared with employee + acknowledgement | Partial | ess/performance-reviews-self-assessment | Publish to ESS + PDF; acknowledgement only on letters |
| 34 | Rating dispute / appeal | No | ess/performance-reviews-self-assessment | No workflow; "share your thoughts with your manager and request to reopen" |
| 35 | Several cycle types (annual, quarterly, continuous, ad hoc) | Yes | mu/july-2025-release-updates, pm/manage-review-cycle-greythr | Review duration lets many reviews per period; consolidated Q1–Q4 report |
| 36 | Probation review linked to confirmation | Partial | employee-confirmation-process-guide, pm/onboarding-goals-30-60-90-day | Separate confirmation workflow with form; not linked to PMS |
| 37 | Project-based / ad hoc review | Partial | mu/july-2025-release-updates | Review duration "project-based" use; no project link |
| 38 | Manager change mid-cycle (reviewer reassign / transfer of data) | Partial | pm/manage-360-feedback-cycles | "Update Managers" for 360 only; not described for reviews |
| 39 | Eligibility rules (joining cut-off, exits, long leave) | Partial | pm/create-review-cycle-greythr, mu/august-september-2026-product-updates-greythr | Joining date filters; add newly eligible; Resigned flag; no long-leave rule |
| 40 | Deadlines, reminders, escalation | Partial | pm/create-review-cycle-greythr, mu/june-2026-release-updates | Window emails, admin reminders 3 days before; no escalation |
| 41 | Reopen / roll back a submitted review | Yes | pm/manage-review-cycle-greythr | Reopen at a chosen assessor level with due date; send back |
| 42 | Calibration sessions | Partial | pm/calibrate-performance-reviews | Admin calibration policy screen; no meeting/session workflow |
| 43 | Bell curve / forced distribution guide | Yes | pm/calibrate-performance-reviews | Distribution % per band; system adjusts ratings to curve |
| 44 | 9-box grid | ? | - | Not mentioned |
| 45 | Rating normalisation / change with reason and audit | Yes | pm/calibrate-performance-reviews, mu/august-september-2026-product-updates-greythr | Admin override; remarks keep manual-override context; publish aggregate or calibrated |
| 46 | PIP with goals, check-ins and outcome | Partial | ess/performance-reviews-team-growth | PIP is only a recommendation + attached document |
| 47 | PIP approval workflow | ? | - | Not described |
| 48 | Salary revision / merit matrix linked to rating | Partial | pm/create-review-cycle-greythr | Assessor salary % recommendation; no rating-based merit matrix |
| 49 | Promotion recommendation workflow | Partial | ess/performance-reviews-team-growth | "Organisation Unit" recommendation; no separate promotion workflow |
| 50 | Pay bands / compa-ratio in comp review | Partial | payroll/plan-employee-salary-revision, payroll/employee-salary-revision-history | Revision Planner salary slabs; peer comparison; no compa-ratio |
| 51 | Revision pushed to payroll (effective date, arrears) | Yes | pm/create-review-cycle-greythr, mu/january-2026-releases-greythr | Auto-start salary revision workflow; final assessor sets effective date, payout month, arrears |
| 52 | Revision / promotion letters | Yes | letter-use-cases/announce-employee-promotion-letters, issue-salary-increment-letter | Templates, bulk, ESS publish, acknowledgement; manual, not auto from review |
| 53 | Increment budget pool | Partial | payroll/plan-employee-salary-revision | What-if goal % and band %; not tied to review |
| 54 | Pay-equity check (gender) | ? | - | Not mentioned |
| 55 | Skills library | ? | - | Not mentioned |
| 56 | Employee skill profile / ratings | ? | - | Not mentioned |
| 57 | Team skill matrix / gap | ? | - | Not mentioned |
| 58 | Competency library with levels and behaviours per role | ? | - | Not mentioned |
| 59 | Learning recommendations from review gaps | ? | - | Not mentioned |
| 60 | Individual development / growth plan | Partial | pm/create-goal-plans-greythr, ess/performance-reviews-team-growth | Developmental goal plan; PDP recommendation |
| 61 | Career paths / job architecture (levels, tracks) | ? | - | Not mentioned |
| 62 | Succession planning / high-potential pool | ? | - | Not mentioned |
| 63 | Rating distribution report | Partial | pm/calibrate-performance-reviews | Aggregate vs expected curve graph in calibration |
| 64 | Goal progress report | Yes | pm/manage-goal-plans-greythr | Goals Report and Goals Evaluation Report |
| 65 | Review completion / status dashboard | Yes | pm/manage-review-cycle-greythr, pm/manage-360-feedback-cycles | Control Panel status cards; evaluator status drawer |
| 66 | Performance history on the employee profile | Yes | pm/import-historical-performance-review-data | My Reviews / Team Reviews history; Performance Review Documents on profile |
| 67 | Report export (CSV / Excel) | Yes | pm/manage-review-cycle-greythr | Reports Gallery downloads; Query Builder export |
| 68 | Role-based visibility of ratings and review content | Yes | pm/create-review-cycle-greythr, mu/aug-2025-release-updates | Per-assessor document controls; 360 view controls; PMS Admin role |
| 69 | Audit log of review changes | Partial | pm/manage-goal-plans-greythr, pm/manage-review-cycle-greythr | Activity logs and required remarks; no field-level rating history described |
| 70 | Retention / deletion of review data | Partial | pm/manage-goal-plans-greythr, mu/december-2025-releases-greythr | Permanent delete of cancelled items; no retention policy |
| 71 | Sensitive feedback flag / POSH route | Partial | request-hub-use-cases/sexual-harassment-reporting-workflow | Separate POSH workflow to ICC; not linked to feedback |
| 72 | AI writing help for reviews and feedback | ? | - | Not mentioned |
| 73 | AI summary of a person's feedback / review | ? | - | Not mentioned |
| 74 | AI bias check on review text | ? | - | Not mentioned; NAVOS page says AI makes no performance decisions |
| 75 | AI goal suggestions / SMART check | ? | pm/add-smart-goals-greythr-pms | SMART is a manual guide; no AI |
| 76 | Mobile app for performance | ? | help-ess-mobile index | Mobile help has no performance section |
| 77 | Slack / Microsoft Teams integration (feedback, praise, 1:1) | ? | - | Not mentioned for PMS |
| 78 | Public API / webhooks for performance data | Partial | [marketing], new-releases/connect-greythr-to-claude-chatgpt-mcp-connector | General REST/webhooks claim; MCP excludes PMS |
