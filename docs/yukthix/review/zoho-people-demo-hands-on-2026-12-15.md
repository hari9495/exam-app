# Zoho People (demo login) — Performance and Offboarding hands-on, 15 Dec 2026

Founder's own demo login, on a higher-edition trial the founder started (the base plan refused both modules:
"upgrade to higher edition"). Create-and-delete was OK'd by the founder. Only made-up names were used.
No personal data or company content was copied.

## Performance

**Settings read:**
- **Methods:** KRA, Goals, KRA + Goals, or KRA vs Goals (goals linked to KRAs). Feedback, skill set, competency and a summary questionnaire can be added.
- **Goals:** optional weight, extra view/add/edit/delete rights by an employee-form field, and an archive option (own goals only, or all).
- **Feedback:** to the department or the whole company, peer-to-peer or 360, an anonymous option, categories (Positive, Negative, Training, Observation, Reward), and feedback requests.
- **Appraisal review settings:**
  - Order of sections.
  - Employee's feedback on the appraisal, with automatic reopen rules.
  - Salary hike as a percentage or an amount.
  - Multi-rater types.
  - Normalisation, with a reason field and an acknowledgement decline option.
- **Restrictions:**
  - Hide the completed self-review from the reviewer until it is published.
  - The final reviewer can end the review early.
  - Reviewers can't also be multi-raters.
  - **Exclude people serving their notice period.**
  - **Exclude people on probation.**
  - Hide multi-rater status.
  - Documents on goal ratings.
  - Ratings in mail merge.
- **Continuous review:** monthly, with a review window (for example, the 6th to the 9th), self then manager, a 0–5 rating, reminders, and exemptions.
- **Templates:** Yearly with Hike, Self + Multi-Rater, and Self + Review.

**Test run (all deleted):**
1. Made the cycle "YX test cycle - delete me" from the Yearly with Hike template. It has 8 steps:
   - Basic details: name, period, notes, guideline document.
   - Applicability: date of joining, plus employee type and designation filters. I limited it to the "CEO" designation, so the only appraisee was the founder.
   - Self appraisal: KRA, goals, competency and questions, each with rating, comment and a mandatory flag.
   - Manager review: reviewer levels and final-level approval.
   - Ratings: stars, decimals, an N/A option, custom rating bands, module weights, round-off, hiding scores, and rating guidelines.
   - Publish: manual or automatic, who shares the results, and an employee feedback option.
   - Appraisal letter and e-sign.
   - Period configuration: self period, review period and publish period.
2. Started the cycle. Zoho warned that applicability, reviewers, email alerts and the rating scale lock after the start. The status board showed self and manager stages, Completed/Pending, Remind, Backup and Complete Appraisal.
3. Added the goal "YX test goal - delete me". The self-appraisal form showed the goal with a rating and comment, the final score, and a **mandatory self-appraisal document upload**. I stopped there because I won't upload files from the founder's computer.
4. Deleted the cycle (Zoho warns this can't be undone) and the goal. Checked that neither remains.

## Offboarding

**Setup (3 steps, saved):**
1. Preferences: notice period on (standard 30 days, or taken from an employee field) and an HR partner.
2. Permissions: who can raise a resignation (employee, reporting manager, HR partner), a termination, or a deceased record.
3. Clearances: IT, HR and Admin.

**Settings read:**
- **Exit flows:** resignation, termination and deceased. Each flow has applicability, its own notice, an HR partner, approval levels, and an option to update the employee status on approval.
- **Clearances:** owner and due date (default: the last working day).
- **Exit interview:** template with an intro, 13 starter questions, and a thank-you message.
- **Documents:** experience letter and relieving letter.
- **Workflows:** triggers on added, edited, completed, status updated, cancelled and revoked.
- **Configuration:**
  - The employee may give a preferred last working day.
  - **Restrict the last working day to working days, shifting to the next or the previous working day.**
  - The last working day is shown to the employee either on submission or only after approval.
  - The date of exit is updated on approval (resignation) or on submission (termination), or on the last working day. Deceased is always immediate.

**Test run:**
- Filled a resignation for the sample employee Christopher Brown (reason Higher Studies, note "YX test exit - delete me", replacement "Decide later").
- The submit confirmation needs a tick: "once submitted the request cannot be deleted". Because the founder asked for create-and-delete, I did **not** submit, and discarded the form. The Track Offboarding list is still empty.

**Left behind:**
- The offboarding setup (the default "General" flow, with IT, HR and Admin clearances).
- The People trial, which the founder started.
- The Performance and Offboarding services stay as the trial set them.

## Code check against YukthiX

| Zoho | YukthiX | Where |
|---|---|---|
| Hide self-review from reviewer until published | Yes: setting `perf.self_review.visible_to_manager` (after the manager's draft) | performance/reviews.service.ts:588 |
| Normalisation | Yes: calibration | performance/calibration-*.ts |
| Employee feedback / reopen | Yes: disagreement + dispute escalation | performance/disputes.service.ts |
| Goal weight, check-ins | Yes | performance/goals.service.ts, coach.service.ts |
| Peer / 360 / anonymous feedback | Yes | performance/peer-*.ts, feedback.service.ts |
| Hike after review | Yes: comp review | performance/comp-*.ts |
| Exclude new joiners (probation) | Partly: `cutoffMonths` (default 3) leaves out people with fewer months served | performance/review-rules.ts:15,58 |
| **Exclude people serving notice** | **No**: someone with an accepted resignation and a future exit date gets the rule `included` and a full review. Only people already gone (`exitedOn <= today`) become `leaver` | performance/review-rules.ts:57-59 |
| Monthly continuous review | No (goal check-ins only); not proposed | — |
| Mandatory self-review document | No; not proposed | — |
| Who can raise a resignation (self / manager / HR) | Self (`me/resignation`) and HR (`exits`, `lifecycle.exit.manage`) | lifecycle/exits.controller.ts:47,123 |
| Preferred last working day | Yes: `requestedLwd` | lifecycle/exits.service.ts:307 |
| Notice period | Yes: per policy, days or months | lifecycle/exit-rules.ts |
| **Last working day on a weekend or holiday** | **No shift**: `standardLwd` counts calendar days or months and can land on a Sunday or a holiday. Working days are used only for the wage deadline | lifecycle/exit-rules.ts:45,105 |
| Clearances by department | Yes: `exit.clearance_departments` | lifecycle/exit-rules.ts |
| Exit interview, letters, withdraw, deceased, retirement | Yes | lifecycle/exits.service.ts |
