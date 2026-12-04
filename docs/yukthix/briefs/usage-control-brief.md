# Brief: paid limits per product (HR employees, Hire seats, Assess attempts), enforced

Written 4 Dec 2026 from a read of the code on `feat/yukthix-site` (same code as `test/yukthix-main` for these files).
Follow `docs/yukthix/BUILD-STANDARD.md` from start to finish: feature sheet first, positive and negative tests, report.

## Why

A company pays in advance for a number of units per product, and cannot use more than it paid for (founder, 4 Dec
2026). Example: paid for 10 HR employees, 2 Hire seats, 2 Assess attempts a month. The 11th employee, the 3rd
recruiter and the 3rd test start are refused until the company buys more.

| Product | Unit | Not counted | Price |
|---|---|---|---|
| YukthiX HR | each active employee | people who have left, from the month after the month of their last working day | ₹96 / $1, minimum ₹499 / $5 |
| YukthiX Hire | each recruiter seat | hiring managers and interviewers (the Hire page promises this) | ₹96 / $1, minimum ₹999 / $10 |
| YukthiX Assess | each test attempt a candidate starts, per month | staff practice or preview attempts | ₹96 / $1, minimum ₹999 / $10 |

## What the code does today (checked)

- **HR employees:** no limit anywhere.
- **Hire:** access is roles and permissions only (`candidate:manage`, `pipeline:manage`, `ats.requisition.raise`). No seat idea.
- **Assess:** `QuotaService.assertWithinLimit(…, 'proctoring_minutes')` exists in `apps/api/src/billing/quota.service.ts` but nothing calls it. No attempt count.
- **Old Prudent Hire quotas** (`apps/api/src/billing/usage.service.ts`, `plans` table): "seats" = every active login across all products; over the limit only emails the admins at 80% / 100% (`checkSoftLimit`, called from `users.service.ts`). Candidates the same. AI credits are the only hard block. These are per plan, not per product; do not build on `plans.seat_limit`.
- **Billing catalogue** (`products`, `product_prices`, `organization_products`): only `hrms` (₹96 from 4 Dec 2026; the ₹99 launch row stays as history) and `service_desk`. No `hire` or `assess`, and no purchased quantity.
- **Trial end:** `organizations.trial_ends_at` is stored and shown in Settings, but no job or check acts on it.
- **Suspension:** `isOrganizationActive` (`packages/shared/src/organizations/organization-status.ts`) blocks sign-in for a suspended company (`auth.service.ts`).
- **Patterns to copy:** the Service Desk says what a seat costs before it is saved (`seatCost` / `previewSeat` in `apps/api/src/service-desk/desks.service.ts`); `checkSoftLimit` de-duplicates 80% / 100% warnings in `billing_notices`; candidates never learn the employer's account is in trouble (`ORGANIZATION_INACTIVE_MESSAGE` comment: candidates get the neutral "not currently available" wording).

## The rule: block new use over the paid number, never take away what is already running

- Refuse the action that would go over the limit, at the moment it is asked for, in the API (the screen only explains).
- Never remove access or stop work that already exists: existing employees keep payroll, attendance and self-service;
  a recruiter already holding a seat keeps it; a candidate already in a test finishes it.
- Every refusal says what is used, what is paid, and how to buy more, to the admin. Candidates see only the neutral
  wording.
- **Buy on the spot.** The refusal offers the admin (with billing permission) an immediate purchase: "You have 10 of
  10. Buy more: ₹96 each for the rest of this month." Confirming raises the paid quantity at once, records the purchase
  (who, when, how many, price) for the next invoice, and the refused action goes through. An admin without billing
  permission sees who can buy. This is what keeps the block from leaving HR stuck on a joiner's first day; no
  competitor blocks HR employees, so this step is not optional.
- **Part month.** A purchase mid-month is charged for the days left in the month (unit price × days left ÷ days in the
  month, rounded to the paisa / cent). One tested function; the price comes from the catalogue.
- **Lowering.** The admin can lower the quantity for next month, never below what is used on the 1st; no refund for the
  current month. Competitors lock the number until renewal (Keka, HiBob, BambooHR, Factorial); we do not.

## What to build

1. **Catalogue.** A migration adding products `hire` (unit: recruiter seat) and `assess` (unit: test attempt) with
   their INR and USD prices and minimums above, `valid_from` the day it ships, reason given. Insert only,
   `ON CONFLICT DO NOTHING`; a price in force is never edited. Prices live in the catalogue, never in code.
2. **Paid quantity per company and product.** Store the number paid for (employees, seats, attempts a month) on the
   company's product, with history (who changed it, when, why; audited). Staff set it in the staff console company
   page. A company without a quantity for a product it has is treated as 0 for that product, not unlimited (fail
   closed), except during its trial (step 9).
3. **Counting, one tested function per product.**
   - **HR:** employees with an active employment today, plus people whose last working day falls in the current month
     (they stop counting on the 1st of the next month, so exits timed around the bill change nothing; Keka's
     "active one day in the month" rule).
   - **Hire seats:** active users holding recruiting-manage permissions (`candidate:manage` or `pipeline:manage`),
     each person once however many roles. **Not a seat:** hiring managers who only raise requisitions or review
     (`ats.requisition.raise` alone), interviewers who only give feedback, org admins with no recruiting permission.
     Confirm the interviewer and hiring-manager permission names in code and list them in the feature sheet.
   - **Assess:** attempts started in the current calendar month (IST). `attempts` has no `organization_id`: join through
     `exams` as `usage.service.ts` does. A retake is a new attempt. Find how staff practice or preview attempts are
     marked; if there is no mark, raise it as a question, do not guess.
4. **HR block.** Every path that makes a new active employee checks the limit in the same transaction: Add employee,
   People › Import (a file that would go over is refused before anything is saved, saying how many rows fit), joiner
   import and onboarding, rehire, contractor-to-employee conversion, and an accepted offer from YukthiX Hire becoming an
   employee. Find every path with a grep on employment creation and list them in the feature sheet.
5. **Hire block.** Giving recruiting access (role change, permission grant, role template applied to people, SSO or
   SCIM role mapping) checks seats. Before saving, the screen says "Uses 2 of 2 recruiter seats" or "No recruiter seat
   left: buy one more (₹96 a month)", or "Included: hiring managers and interviewers do not use a seat".
6. **Assess block at invitation, never on the test day.** Sending invitations is free but each open invitation holds a
   place in the month's allowance. A batch larger than what is left is refused before anything is sent ("12 places
   left this month; this batch has 40") with the buy-on-the-spot offer. A candidate invited within the allowance can
   always start, even if the month's count has moved on; the attempt counts when started. Cancelling an unstarted
   invitation frees its place. Unstarted invitations expire with the test window and free their place. The allowance
   resets on the 1st (IST); unused places do not roll over (market norm: HackerRank, TestGorilla). A start with no
   held place (e.g. a public test link) is checked at start and refused with the neutral wording when nothing is left.
7. **Warnings.** Email and in-app notice to the company's admins at 80% and 100% of each product's limit, once per
   product, threshold and month (`billing_notices`).
8. **Where it is seen.** Staff console company page (`platform.service.ts` detail around line 118 and
   `packages/yx-ui/src/screens/console/`): paid and used per product, this month and last. The company's Settings,
   Account / plan screen: the same, for the org admin, with Buy more (the same purchase as at a refusal) and Lower
   from next month, and the list of past purchases. Build from the kit; if no kit piece fits, add it to the kit first.
9. **Trial.** 30 days with **no limit on numbers** (founder, 5 Dec 2026): during a product's trial the paid-quantity
   checks of steps 4–6 do not apply. A trial limits features only (company-onboarding brief). Switching a product on during the trial ends its trial and starts paid use. Trial end,
   extension, read-only and deletion follow the existing spec **P14 YX-TEN-08** (schedules SCH-16 and SCH-81…83 in
   `docs/yukthix/design/APX-A-notifications.md`): one 14-day extension (automatic at first value, otherwise on
   request), then 30 days read-only with full export, reminders on read-only days 15 and 25, deletion on day 30 with a
   deletion certificate. Screens: `TrialExtensionDialog` (PLT-42) and `TrialReadOnlyScreen` / `TrialReadOnlyPhone`
   (PLT-43) in `packages/yx-ui/src/screens/platform-b/growth-screens.tsx`, rules in `platform-b-kit.tsx`
   (`trialExtension`, `readOnlyStatus`). The company-onboarding brief wires these screens; this brief owns the limits.
10. **Unpaid bill (states only; payment itself is out of scope).** Staff mark an invoice unpaid in the console.
    Reminder 7 days before the due date, then 15 days' grace with full use, then read-only for 15 days, then
    suspended (the pricing page states these numbers). **Data export is always
    available, also after suspension for non-payment** (BambooHR refuses it; we promise it). Candidates and employees
    see only neutral wording. **Payroll keeps running through the grace and the read-only days** (founder, 4 Dec 2026: unpaid
    salaries hurt the employees, not the company that did not pay): the read-only state still allows a payroll run,
    its approval and payslips, and nothing else new. After suspension, no payroll run.

Why these choices (competitor billing checked 4 Dec 2026, from their terms and help pages): most vendors sell a paid
number up front but bill the excess instead of blocking (Keka, greytHR, HiBob, BambooHR, Factorial); Manatal blocks
recruiter seats until bought, Zoho deactivates users over the licence count; assessment vendors count a credit at test
start, invitations are free and cancellable, credits expire each cycle; nobody lets you lower mid-term.

Out of scope (parked by the founder to the end with billing): collecting payment, payment gateway, invoice PDFs and
GST, the "YukthiX One" bundle, apps on or off per company. The purchase record from buy-on-the-spot is what a later
invoice reads.

## Checks every builder misses

- Any new table with `organization_id` goes in the table list in `apps/api/test/rls-isolation.e2e-spec.ts`.
- New company-facing screens need their Settings menu entry (`apps/web/lib/yx-nav.ts`); new settings go in the
  settings registry (`apps/api/src/org-structure/settings-registry.ts`).
- Every new controller method is declared in its `endpoint-permissions.spec.ts`.
- The check and the write are in one transaction, so two admins adding the 10th employee at the same moment cannot both
  succeed (test it with two concurrent requests).

## Tests (positive and negative)

- HR: the 10th employee of 10 is added; the 11th is refused with the message; an import of 5 rows with 3 places left
  is refused before anything is saved; an exit frees a place after the last working day, not before; an existing
  employee's payroll still runs when the company is at its limit; another company's employees never count (RLS).
- Hire: the 2nd recruiter of 2 is given access; the 3rd is refused; a hiring manager and an interviewer are added at the
  limit without using a seat; the same person with two recruiting roles uses one seat; removing a recruiter frees the
  seat; an SSO role mapping cannot get round the limit.
- Assess: the allowance's last attempt starts; the next is refused, and the candidate sees only the neutral wording;
  an attempt already in progress finishes; staff practice does not count; a new month resets the count; an invitation
  batch larger than what is left warns the admin.
- No quantity set for a product the company has: refused (fail closed), outside the trial.
- Buy on the spot: at the limit, the admin buys 5 more and the refused action then succeeds; the purchase is recorded
  with the part-month amount (test the day maths on the 1st, the 15th and the last day, and in a 28-day February); a
  user without billing permission cannot buy and is told who can.
- Lowering: takes effect on the 1st, not before; cannot go below the count in use; no refund line is created.
- Assess holds: an invited candidate starts after the month's other starts used the rest; cancelling an invitation
  frees its place; an expired invitation frees its place; a new month does not carry unused places.
- Trial: a company in trial adds its 200th employee, 5th recruiter and 500th attempt without a refusal; the day it
  switches on, the paid quantity applies. (Trial end and read-only tests belong to the company-onboarding brief.) Export works after suspension for non-payment.
- Unpaid bill: during the grace everything works; in the read-only days a payroll run, its approval and payslips succeed while adding an employee is
  refused; after suspension the payroll run is refused.
- Concurrency: two simultaneous requests for the last place, one succeeds and one is refused.
- Run suites one at a time, `--maxWorkers=2` (laptop memory rule).

## Report

What was built, every creation path covered (with the list), the seat rule as written (with the permission names),
test counts, screenshots of the console and Settings views against their design, and open questions.
