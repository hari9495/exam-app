# greytHR: Leave management, a deep dive

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms or downloads were used.

## Method and sources

- **Admin help centre** (`https://www.greythr.com/help-admin/`). The site is a Gatsby app. Each topic page lists only 16 articles, so I read the full article list from the page-data JSON (`/greythr-help/page-data/help-admin/<topic>/<slug>/page-data.json`). I then read the article bodies as text. Topics used: leave-management, leave-settings, leave-and-attendance-reports, admin-tools, know-more-greythr, request-hub-use-cases.
- **Monthly release digests** (topic greythr-monthly-update, Apr 2024 to Oct 2026; no Nov or Dec 2026 digest was published yet). I pulled every leave line from them.
- **Freshdesk KB** (greytip.freshdesk.com) and the **community forum** (community.greythr.com), only through search results and snippets.
- **greythr.com leave product page and blog**, marked [marketing].
- **Review sites** only through search snippets, marked [review]. G2, Capterra and Software Advice block fetching (HTTP 403).
- Pages read: about 20 help articles, about 8 Freshdesk, community, blog and marketing pages, plus the 29 release digests that all three notes share.
- Not available: the "Leave and attendance policy comparison" article is only screenshots, so the plan-by-plan leave table could not be read. There is no official article on the sandwich rule.

Base URL for the help-admin paths below: `https://www.greythr.com/help-admin/`. As in Core HR, most settings articles say "contact greytHR support before changing settings".

## Quick map (where things live)

| Need | Nav path |
|---|---|
| Leave types, schemes, rules, options, weekend policy, reasons, reminders | Settings icon > System Settings > Leave > Leave Type / Leave Scheme / Leave Rules / Leave Options / Weekend Policy / Leave Reason / Leave Event Reminder |
| Reviewer levels | Settings > System Settings > Leave > Advanced Options ("Leave Reviewers and Levels From Workflow Settings") or Workflow > Setup > Workflow Levels |
| Reviewer per leave type | 9 dots > Workforce Management > Admin Tools > Leave Type Reviewer |
| Holiday list | 9 dots > Workforce Management > Admin Tools > Holiday List |
| Weekend override | 9 dots > Workforce Management > Admin Tools > Weekend Override |
| Lock leave apply | 9 dots > Workforce Management > Admin Tools > Lock Configuration |
| Grant leave by hand | 9 dots > Workforce Management > Leave > Leave Granter |
| Year end | 9 dots > Workforce Management > Leave > Year End Process |
| Per-employee leave, posting | 9 dots > Workforce Management > Leave > Employee Leave |
| Calendar, overview, recalculator | Workforce Management > Leave > Leave Calendar / Overview / Leave Recalculator |
| Manager rights | Settings > User Administration > User Roles > "Leave - Manager" |
| Reports | 9 dots > Reports > Reports Gallery (Leave section) |

---

## 1. Leave types

- **Path:** Settings > System Settings > Leave > Leave Type. There is also a **Leave Types Gallery** of ready-made types to copy.
- **Fields:** name, code, sort order, "Allow employee to apply" (off means admin-only or grant-only), description, type (for example a comp-off type or a type linked to LOP).
- Unlimited leave types [marketing]. The product page claims "over 50 parameters" for leave policy [marketing].
- **Special types seen in docs:** comp-off (CO), restricted holiday (RH), maternity (with its own date maths, see section 6), menstrual leave (age-based eligibility, Jan 2026), LOP/LWP.
- URLs: leave-settings/manage-leave-types-organization

## 2. Leave schemes (policies by group)

- **Path:** Settings > System Settings > Leave > Leave Scheme.
- A scheme is a leave policy mapped to a set of employees through an **employee filter**. Each scheme has its own rules for each leave type.
- Schemes can be **paused and resumed** (play/pause).
- Grants, reviewers and year-end settings all work per scheme.
- URLs: leave-settings/configure-leave-scheme-organization

## 3. Leave rules (per leave type, per scheme)

- **Path:** Settings > System Settings > Leave > Leave Rules. Each leave type card has sections for apply, encashment and grant.
- **Limits for availing:**
  - "Allow leave to be taken in excess of eligibility" means future or advance leave. The balance can go **negative**. The type's maximum limits still apply.
  - Per-type maximums apply. The articles I read did not list each limit field, so I could not confirm the exact set.
- **Workflow settings:**
  - Advance notice in days.
  - How many days into the next year a person can apply across the year boundary.
  - **Auto-approve when a manager or admin applies on behalf.**
- **Eligibility criteria (Jan 2026):** minimum and maximum age. The error message shows the allowed range (for example 18 to 52). It was added for menstrual leave.
- **Custom field on apply:** for example "salary advance needed?". Reviewers can change the value.
- **Stand-in employee** on the request. The manager can change it.
- **Policy as PDF:** the leave policy can be downloaded as a PDF for employees.
- URLs: leave-settings/configure-leave-rules-employees, leave-settings/enable-future-leave-balance; Jan 2026 release digest

## 4. Grants and accrual

- **Auto grant** by periodicity: monthly, quarterly, half-yearly or yearly, per scheme.
  - "Disable Auto Leave grant for new joinees" is a separate switch.
- **Pro-rata** for joiners by date of joining or confirmation date (leave policy guide).
- **Grant based on work days (Jun 2026):** "Grant based on previous month/year work days", using either the **calendar month** or the **attendance cycle**.
  - It is **not retroactive**.
  - It shows only when the Attendance module is on.
- **Manual Leave Granter:** Workforce Management > Leave > Leave Granter.
  - Pick all employees or new joiners, the periodicity and the scheme. Run it. Grant batches can be deleted.
- **Known limits from the FAQ:**
  - "1 EL for every 20 working days, carrying the remainder forward" is **not possible**.
  - Units are **0.5 or 1 day** only. **0.25 is not allowed.**
- Freshdesk: grant for new joiners (1060000050765), auto grant for new joiners (1060000066440).
- URLs: leave-management/grant-leave-employees-guide; Jun 2026 release digest

## 5. Leave options (company-wide switches)

- **Path:** Settings > System Settings > Leave > Leave Options.
- Current leave year.
- Which leave type is linked to **LOP/LWP**.
- When **comp-off expiry starts**: From Date or Accept Date.
- How many days ahead an employee can apply for next year's leave.
- Which transactions employees can see.
- **Holiday category**, and the **maximum General and Restricted holidays** a person can take.
- Restrict applying for previous-year leave.
- Restrict applying if taken plus applied would pass the balance.
- **Leave days calculator** choice: Old, Default or Attendance-based.
- **Lock year** (stops changes to a closed year).
- URLs: leave-settings/customize-leave-options-guide

## 6. Maternity leave

- The end date is **auto-calculated at 182 calendar days**. It is leap-year aware (Jan-Feb 2026).
- When maternity runs across two leave years, a policy setting either **splits it** across the years or **blocks** the request (Aug-Sep 2026).
- A **maternity request workflow in Request Hub**: 1 to 5 levels, escalation, auto-close. The policy can't be edited once it is active.
- URLs: request-hub-use-cases/setup-maternity-leave-policy, greythr-monthly-update/august-september-2026-product-updates-greythr; Jan-Feb 2026 release digests

## 7. Weekend policy and weekend override

- **Path:** Settings > System Settings > Leave > Weekend Policy.
- For each weekday, each of the 5 weeks in a month can be **Rest Day, Half Day, Working or Off**. This covers patterns such as 2nd and 4th Saturday off.
- **Weekend Override** (Admin Tools) turns an off day into a **working day only**. It can't do the reverse.
- URLs: leave-settings/define-weekend-policy-guidelines, admin-tools/override-employee-weekends-guide

## 8. Holiday lists

- **Path:** Workforce Management > Admin Tools > Holiday List.
- **Columns:** occasion, date, location, designation, attendance scheme, restricted (Y/N). So one list can carry different holidays per location or per group.
- Add from a **holiday master**, **paste rows from a spreadsheet**, export to Excel.
- **Holiday master 2026, phase 2 (Dec 2025)** added 8 more states: Gujarat, West Bengal, Uttar Pradesh, Himachal Pradesh, Telangana, Andhra Pradesh, Maharashtra and Punjab.
- **Restricted holidays (RH):** taken as a separate request, capped by Leave Options. Since Jan 2026 an RH can fall on the last working day. Freshdesk covers the RH date range (1060000056653).
- Mobile holiday calendar redesigned in Aug 2025.
- URLs: admin-tools/create-holiday-list-guide; Dec 2025 and Jan 2026 release digests

## 9. Sandwich rule (clubbing of weekends and holidays)

- **No official article.** greytHR's docs don't name a "sandwich rule" setting.
- greytHR's **leave policy design guide** (blog) lists "clubbing and covering" (counting the weekends or holidays in between) as a policy choice. The leave days calculator (Leave Options) also affects how days in a range are counted.
- A **community reply** says holidays are not counted as leave and that weekly offs depend on company policy (community.greythr.com/t/holiday-and-week-off-for-holidays/1478).
- The [marketing] leave page doesn't mention it either.
- **Treat this as a gap or at best a hidden setting.** For Indian companies, the sandwich rule is a common question.

## 10. Comp-off

- The comp-off leave type has its own **Grant Settings**:
  - Allow additional grant.
  - Check grant rules.
  - **Which attendance statuses are eligible** (for example worked on a weekly off or a holiday).
  - Use **excess hours from the OT policy** (see the attendance note: minimum hours for a half or full comp-off).
- **Expiry:** the admin sets an expiry date for each grant (Freshdesk 1060000051134). The blog says 30 to 90 days is typical and that alerts go out before expiry [marketing]. Leave Options decides whether expiry counts from the worked date or from the accept date.
- **"Restrict applying for OT and Comp Off grant on the same attendance date" (Mar 2026).** This stops paying twice for one day.
- **Accumulated comp-off slabs** (Jul 2026 and Aug-Sep 2026): grant comp-off from slabs of extra hours that build up.
- Employees request a comp-off grant. It then goes through the approval chain.
- Freshdesk: new comp-off policy (1060000049001).
- URLs: leave-settings/configure-leave-rules-employees, attendance-settings/define-comp-off-overtime-policy, admin-tools/view-auto-granted-ot-comp-off; Mar, Jul and Aug-Sep 2026 release digests

## 11. Encashment

- On the leave rule: "Can this leave type be encashed?" (released May 2025).
- **Limit by days:** maximum per year, and number of requests per year.
- **Limit by percentage** of the balance, with round-off to the nearest whole day or up. The article calls one option "floor" but describes it as rounding up (a docs error).
- Employees apply for encashment. It goes through approval and on into payroll.
- **Tax note (FAQ):** the ₹25 lakh exemption limit on leave encashment at retirement; an "Average Agent" works out the 10-month average salary.
- At **year end** a maximum encashable amount also applies (section 12). At **exit**, the F&F screen has a leave encashment step (see the payroll note).
- Freshdesk: encashment (1060000056266).
- URLs: leave-settings/leave-encashment-unused-balance; May 2025 release digest

## 12. Year end (carry forward, lapse, encash)

- **Path:** Workforce Management > Leave > Year End Process. Three tabs:
  - **Pending Applications:** clear these first.
  - **Year End Policy:** for each type, **maximum carry forward**, **maximum encashable**, **maximum leave transfer** (to another type).
  - **Manual Process:** run it now.
- **Auto run** defaults to the **7th of the first month** of the new cycle. The date can be changed.
- **Rollback** from the banner on Leave Overview. After a rollback, the year end must be run again by hand.
- Year-end batches can be deleted or downloaded.
- One-click year end [marketing].
- Community thread on stopping EL carry forward (community.greythr.com/t/disallow-carry-forward-of-earned-leaves/2192). Freshdesk: carry forward limit (1060000056513), year-end actions (1060000050758).
- URLs: leave-management/process-leave-year-end-activities

## 13. Approvals

- **Reviewer per scheme and type:** Admin Tools > Leave Type Reviewer. Set Reviewer 1 and Reviewer 2, or a **Reviewer Provider** policy (for example reporting manager then HR).
- **Workflow levels** (Workflow > Setup > Workflow Levels) when Advanced Options moves leave onto the shared workflow engine. That engine supports 1 to 5 levels, forward, escalation and auto-approve after N days.
- **Email actions (Apr 2025):** approve, reject or forward straight from the email. This covers apply, cancel, RH, grant and encashment.
- **Admin bulk actions (May 2026):** approve or reject many leave, encashment, comp-off, cancellation and RH requests at once.
- **Manager on behalf:** User Roles "Leave - Manager" has Apply Leave On Behalf, Cancel On Behalf and RH On Behalf. Auto-approve can apply (section 3).
- Escalations [marketing].
- URLs: admin-tools/add-leave-reviewer-guide, leave-settings/configure-leave-reviewer-settings, leave-settings/enable-manager-leave-access; Apr 2025 and May 2026 release digests

## 14. Admin pages

- **Employee Leave:** post transactions directly (grant, avail, adjust). Session names can be renamed (for example First Half or Second Half). Attachments. Download.
- **Leave Calendar:** who is off. Export.
- **Leave Overview:** analytics, and the year-end rollback banner.
- **Leave Recalculator:** recalculates a **resigned employee's** balance before F&F.
- **Lock Configuration** (Admin Tools): lock leave apply and mass override for an **employee filter or attendance cycle** between two dates. Used to freeze a closed payroll month.
- **Leave Event Reminder:** reminders for leave events.
- **Leave Reason:** a pick-list of reasons.
- URLs: leave-management/view-leave-calendar, leave-management/manage-employee-leave-details, leave-management/recalculate-employee-leave-balance, leave-management/employee-leave-summary-view, admin-tools/lock-configuration-details-setup, leave-settings/add-edit-leave-event-reminder, leave-settings/configure-leave-reasons-admin

## 15. State rules and compliance

- **No built-in state-wise leave table was found** in the help centre. The admin sets the numbers. The [marketing] page says only "as per government rules".
- A community thread mentions **Karnataka Shops and Establishments carry-forward caps**. The admin sets these by hand.
- **Holiday master by state** is the only state-aware leave data (section 8).
- Maternity: 182 days auto end date (section 6).
- Leave registers for inspections come from the statutory reports area (Form A muster roll under the Maternity Benefit Act and state muster rolls; see the payroll note).

## 16. Reports

- **Reports Gallery, Leave section:** Leave Availed, Backdated Leave, Leave Balance as on a day, Leave Encashment, Negative Balance, Leave Summary, Leave Transaction, Year-wise Summary.
- Export to Excel and PDF. Query Builder covers custom needs.
- URLs: leave-and-attendance-reports/attendance-leave-reports-guide

## 17. Employee and mobile side

- ESS: apply, cancel, see balance, see transactions, RH, comp-off grant request, encashment request, team calendar.
- Mobile: leave balance screen redesigned (Oct 2025), holiday calendar redesigned (Aug 2025).
- Stand-in employee and custom field on the request (section 3).

## 18. Plans

- Leave is in **Essential** (₹3,495 per month for 50 employees, plus ₹45 for each extra employee). Attendance-linked grants need the Attendance module (Growth plan, ₹5,495 per month for 50, plus ₹85 each) [marketing, see people-deep-greythr.md].
- The plan comparison table for leave features is only images, so I could not read it.

---

## Strengths

- **Scheme plus rule model:** one leave type, different rules per employee group, mapped by employee filter. It is easy to reason about.
- **Year end in one place:** carry forward, encash and transfer caps, an auto run date, and **rollback**.
- **Comp-off tied to attendance and OT:** eligible statuses, minimum hours, slabs, and a block on claiming OT and comp-off for the same day.
- **Maternity date maths** done for you (182 days, leap years, split across years).
- **Lock configuration** to freeze leave once a payroll month is closed.
- **Email approvals and admin bulk actions** keep approvers moving.
- **State holiday master** saves typing holiday lists.

## Weaknesses and gaps

From the docs (my reading):
- **No sandwich-rule setting by name.** It is not clear how weekends or holidays inside a leave range are counted.
- **No state-wise statutory leave defaults.** The admin must know the Shops and Establishments rules.
- **Accrual is coarse:** 0.5 or 1 day units, and no "1 day per N worked days, carry the remainder" rule.
- Work-day-based grants are **not retroactive**.
- Weekend override works one way only.
- Settings carry the usual "contact support before changing" warning. Many features are switched on by support.
- Docs contain small errors (the encashment round-off wording).

From reviews [review] (G2 about 1,280 reviews, 4.4/5; Capterra about 297, 4.3/5):
- Leave and attendance are often praised as easy for employees to use.
- Complaints: hard to configure without support, mobile app gaps, slow pages, and a balance mismatch when attendance and leave disagree.

## Things greytHR does that a small/mid Indian company would care about

1. **Holiday list per location** with a state holiday master, so a company with offices in two states doesn't have to type holidays twice.
2. **Restricted holidays** with a yearly cap. This is very common in Indian policies.
3. **2nd and 4th Saturday patterns** through the 5-week weekend policy.
4. **Year end with carry-forward and encash caps** and an automatic run on the 7th. The HR person can't forget it, and it can be undone.
5. **Comp-off for working on a holiday or a weekly off**, with expiry, and no double pay with OT.
6. **Negative or advance leave** for new joiners, with limits.
7. **Leave linked to LOP** so unpaid days flow into payroll automatically.
8. **Encashment with tax handling** (the ₹25 lakh limit and the 10-month average).
9. **Maternity 182-day auto end date.**
10. **Manager applies on behalf** and **approve from email.** Small-company managers don't log in every day.
11. **Lock the month** so nobody changes leave after payroll is run.
12. **Leave recalculator before F&F** so the exit settlement uses the right balance.
