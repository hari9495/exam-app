# Menu audit: design kit vs live app, 16 Dec 2026 (input for answer 3359)

This was a read-only comparison of the kit menus with the live `apps/web/lib/yx-nav.ts`.

- **Rail:** the live rail is built from the kit's `SCREEN_RAIL` (`packages/yx-ui/src/screens/_kit/frames.tsx`), filtered by `buildNav`. The order matches; only Assess is missing (`yx-nav.test.ts` line 69 asserts `assess` is not shown).
- **Not checked:** `recruiter-nav.ts`, `staff-nav.ts`, `super-admin-nav.ts`, and all 71 Settings pages one by one.
- **Role filtering:** some differences may only be role filtering. Confirm each one.

## Per area (design file → findings)

### 1. Home (`platform-a/platform-kit.tsx` homePanel)
- Live adds "My first 30 days".
- The design has a "Me" group (Profile, Documents & letters, Delegation, Notification preferences, My data). Live places these under People › Me and the avatar menu, and calls "My data" "Privacy".
- The design contradicts itself here: `MeFrame` in `people-kit.tsx` puts Me under People. Decide which is right.

### 2. People (`people/people-kit.tsx` peoplePanel, MeFrame)
Live adds:
- **Top group:** My team, Company documents (moved up), Headcount and attrition.
- **Changes:** Job history, Identity and bank changes.
- **Exits:** Absconding.
- **Documents:** Letters, Asset suppliers, Asset contracts, Software licences, Asset bookings.
- **More:** Regulated declarations, Pre-clearance requests, custom objects.

Manager view:
- Buddies is ordered differently.
- Live adds Onboarding board, Life events, My checklist tasks.
- **Possible gap:** Buddies is shown only with an onboarding key.

Me:
- The design's "Calendar link" is in the avatar menu live.

### 3. Time (`time/time-kit.tsx` timePanel)
- **Design only:** Office days (team), Requests, Year-end in the main group.
- **Renamed:** Reports → Attendance reports; My office days → Office days.
- **Live adds, main group:** Open shifts, Auto-roster, Standby & call-outs, Field force, Leave, Overtime, Leave balances, Leave liability, Device punches, Industrial action, Presence days, Registers, Payroll feed.
- **Live adds, My time:** Open shifts to take, My field day, My standby, Team roster, My overtime, My work-from-home days.
- **Live adds, settings:** Policies, Holiday feeds, Licences, Year-end.
- **Possible gap:** the design hides My time from HR and payroll admins; live shows it to anyone with an employee record.

### 4. Pay (`pay/pay-kit.tsx` payPanel, myPayPanel; `ops/ops-kit.tsx` expenses)
- The design's Home and Runs become one live "Payroll home".
- **Live adds:** Inputs, Flexible benefits, Full and final, Pay periods, Reopen requests, Go-live readiness.
- **Design only:** One-time pay & holds.
- **Single links become groups:** the design's single links become live group headings with sub-links (Loans and advances, Arrears and recoveries, Earned wage access; Payment modes, Payroll files, Pay documents; Payroll reports, Actuarial valuation, Audit log).
- **Live adds, unlabelled group:** Special pay, Statutory bonus, Equity, Consultants, Declare for an employee.
- **Expenses:**
  - Expenses home → Expenses.
  - "Claims" is missing live.
  - Policy and Reports are swapped.
- **My pay:**
  - "Form 130" is missing live; Tax declarations is live only.
  - Pay documents → My pay documents.
  - The design has a separate My pay panel; live has it as a section.

### 5. Compliance (`ops/ops-kit.tsx` compliance)
- **Design only:** POSH (Internal Committee). Live has it under Helpdesk.
- **Live adds:** Statutory rules, Statutory coverage, Consultant TDS returns.
- **Order:** Missing IDs and TDS & Form 16 are swapped.

### 6. Hire (`hiring/hiring-kit.tsx` hirePanel)
- **Design only:** Pipeline, Offers & BGV. Live has Background checks.
- Vendors moved to the main group.
- **Live adds:** Dashboard, Report schedules, Requisitions, Talent CRM (it appears twice next to "Candidates & talent CRM"), Referrals, Internal jobs, Job boards, Hiring approvals, Candidate data retention, Test results, All referrals.
- Live has an "Assessments" group that belongs to Assess.

### 7. Assess (`proctoring/proctoring-shared.tsx` PRC_GROUPS, rail id `assess`)
- Live has no rail icon; the menu is a flat "Assessments" list under Hire.
- **Renamed:**
  - Review queue → Question review
  - Integrity queue → Integrity review
  - ID review queue → ID review
  - Evaluation → Marking
  - Results & reports → Test results (under Hire)
  - Company audit view → probably Proctoring activity
- **Design only:** Capacity planner, Accommodation queue, Campus kit & institutions, Live console, Connectivity.
- The design's groups (Drives & schedule, Live, Integrity) are flattened.

### 8. Performance (`growth/growth-kit.tsx` PANELS.performance)
- **Renamed:** Reviews & cycles → Review cycles.
- **Live adds:** What is expected of me, Goal map, Feedback I owe, Comp review, Market data, Reviewer blocks, Reports, Manager coach, Hand-over list, Rating disputes.
- **Possible gap:** employees lose Reviews & cycles and Skills & competencies; live needs manage keys for them.

### 9. Learning (`growth-kit.tsx` PANELS.learning)
- **Design only:** My tests.
- **Renamed:** Skills → My skills.
- **Live adds:** Team skills, Training checks, Course ratings, Skills library.
- The order differs.

### 10. Helpdesk (`ops-kit.tsx` helpdesk)
- **Renamed:** Chat → Chat with us; Speak-up → Speak up; Desk team → Team and shifts.
- **Live adds about 20 links:** Report an accident, My cases, Report misconduct, Ethics desk, Internal Committee, Speak-up set-up, Policy admin, Write policies with AI, Feature requests, My calendar, Known issues, Customers, IT budgets, People list, IT assets, IT suppliers, IT contracts, IT licences, IT bookings, Privacy requests.
- The order differs.

### 11. Analytics (`proctoring-shared.tsx` anlPanel)
- **Renamed:** Explorer → Metric explorer; Reports → Report library; Schedules → Schedules and exports; Alerts → Metric alerts.
- **Live adds:** Report builder.
- The order differs.

### 12. Engage (`growth-kit.tsx` PANELS.engage)
- **Live adds:** Team surveys.
- The order differs.

### 13. Projects (`hiring-kit.tsx` projectsPanel)
- **Renamed:** Bench & requests → Resource requests; Reports → Hours reports.
- The order differs.

### 14. Contract labour (`ops-kit.tsx` contract)
- **Design only:** Reports.
- **Live adds:** Attendance.
- **Group heading:** "As a contractor" → "We are the contractor".

### 15. Visitors (`ops-kit.tsx` visitors)
- **Renamed:** Invites → My visitors.
- **Design only:** Reports.

### 16. Settings (`settings/settings-screens.tsx`, `settings-groups.ts`, `registry-g*.ts`)
- **Structure:** the design shows a Groups list and the open group's pages; live shows fixed headed sections.
- The live app has no "Integrations & Developers" group; its items sit under Organisation. Billing & Account holds only "Contact YukthiX".
- **Design only:**
  - Leave policies (3.7)
  - Periods & locks (3.10)
  - Announcements (5.6)
  - Helpdesk (5.8)
  - Engage (5.9)
  - Performance (6.3)
  - Learning (6.4)
  - Assessments (6.5)
- **Renamed:** Letters → Letter templates; WhatsApp & SMS → Text messages (SMS); Loans & advances → Bonus & loan rules; Payslip layout → Payslip settings.
- **Live adds:** Field access, Automations, Run log, Workflows, Jobs & errors, and more.

## Summary
- **16 of 16 areas differ.**
- **Two causes:**
  - designed items never wired, renamed or regrouped live;
  - features added after the designs, which got live links but no kit menu entry.
- Some live menus are now long flat lists: Helpdesk about 30, Time about 35, Pay about 30.
