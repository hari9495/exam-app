# Zoho Payroll, Desk and Sign: demo create-and-delete, 15 Dec 2026 (evening)

Founder's demo Zoho login. Nothing sent, approved, paid or emailed.

## Payroll: draft pay run, then deleted
- Created the November 2026 regular pay run as a draft for the 3 demo employees (DEMO-001..003). Not approved, not paid, no payslips.
- Seen: overdue warning ("salaries must be credited by the 7th"), missing-PAN task, payroll cost and net pay, per-person
  edit with payable days, LOP days, "Adjust past LOP", add a one-time earning, reimbursements; tabs Taxes and deductions
  (PT by state) and Overall insights (paid, skipped, withheld, new joiners skipped, arrears released, LOP reversed,
  payment mode counts, component breakdown).
- Deleted with "Delete Pay Run"; the dashboard is back to "November 2026 READY, yet to process".
- YukthiX code check: LOP reversal (payroll/periods.service.ts), withhold and skip, missing-PAN warning, variance review,
  one-time pays all exist; wage deadline is answer 3314. No new gap.

## Desk automation
- Locked on the demo plan ("current edition does not support this feature"): assignment rules, workflows, Blueprint,
  supervisor rules, schedules, Automation Studio (visual flow builder: action, if, fork, delay blocks).
- Macros: the form opened (name, active, who can use it, actions = alerts or field updates) but saving was refused on this plan,
  so no macro exists. The field update made inside it ("YX test update - delete me", Status to On Hold) did save as a
  reusable action and cannot be deleted from the screens this plan allows. It is not attached to anything and does nothing.
- YukthiX code check: help-desk scenarios already do this and more in one click (status, priority, group, assignee, tags,
  note, reply; service-desk/dto.ts ScenarioActionsDto). No new gap.

## Sign
- Not started: the demo login has no Sign organisation yet; Sign asks to create one (14-day trial or free plan) first.
