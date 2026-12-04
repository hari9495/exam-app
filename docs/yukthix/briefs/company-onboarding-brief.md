# Brief: company onboarding, from sign-up to first value and trial end

Written 4 Dec 2026 from a read of the code on `feat/yukthix-site` (same as `test/yukthix-main` for these files).
Follow `docs/yukthix/BUILD-STANDARD.md` from start to finish: feature sheet first, positive and negative tests, report.
Build from the kit: every screen named here is already drawn; wire it, never build a second, simpler version.

## Why

A company can sign up for a YukthiX HR trial on its own today, but after setting a password the admin lands on an
empty Home with nothing telling them what to do next, and nothing happens when the trial ends. The specs already
decide all of this (founder decisions 25–28 Sep 2026); it was never wired.

| Spec | What it says |
|---|---|
| APX-E §1.6, P20 YX-GRO-01 | The set-up hub is the **first-run landing page**. Each product the company has gets a quick-start lane of at most three steps to its first value, with starter templates applied in one click: **HR** imports employees from Excel and shows a payslip preview; **Hire** posts a job to the careers page; **Assess** sends a library test invite. |
| P20 YX-GRO-02 | First value per company × product is recorded in `tenant_milestones` from registered events. |
| P20 YX-GRO-03 | Trial nudges to the signed-up admin and System Admins on day 0, 1, 3, 7, 14, chosen from set-up hub progress; one a day at most; mutable in one click. |
| P20 YX-GRO-04 | "Switch on" card when an admin opens a product the company does not have, hits a trial limit, or reaches first value: what it does, the published price, billing starts at switch-on; Switch on, Talk to us, Not now. |
| P20 YX-GRO-05 | Above a size threshold (200 employees, 3 legal entities, 10 recruiters, 2,000 attempts expected; staff set the numbers) or on a migration request, raise `trial_talk_to_us` to sales within one business day. |
| P14 YX-TEN-08, P20 YX-GRO-06 | Trial 30 days, one 14-day extension (automatic at first value, otherwise self-serve on request; more only by staff with a reason). Without switch-on: read-only 30 days (view and full export; no payroll runs, tests sent, jobs published, messages to employees or candidates), reminders on read-only day 1, 15, 25, deletion on day 30 under YX-TEN-04 with a deletion certificate. Switching on before deletion restores everything. No card is ever charged for a trial. |
| APX-A | Notifications `trial.extended.admin`, `trial.readonly.started.admin`, `trial.readonly.reminder.admin`, `trial.deleted.certificate.admin`; schedules SCH-16, SCH-81, SCH-82, SCH-83. |

## What the code does today (checked)

- **Sign-up:** `/yx/trial` → `POST /signup` → `DirectoryService.signUp(…, 'hrms')`
  (`apps/api/src/service-desk/directory.service.ts`): company in `lifecycle: 'trial'`, `trialEndsAt` = today + 30,
  product `hrms` only, welcome email with a set-password link (`organizations.service.ts` `dispatchWelcomeEmail`).
  `/yx/start` does the same for Service Desk.
- **Set-up hub:** live at `/yx/settings/setup-hub` (`SetupHubService`, `apps/api/src/help/setup-hub.service.ts`):
  20 checks in Organisation, Roles & access, Time & Leave, Payroll, People, with `QuickStartPanel` drawn from those
  areas. It is reached only through Settings; Home does not mention it; the lanes are areas, not the per-product
  first-value lanes of YX-GRO-01.
- **Trial end:** `trialEndsAt` is stored and shown; staff can extend it in the console
  (`platform.service.ts`, `platform.company.trial_extended`). No job acts on it. No `tenant_milestones`, no nudges, no
  read-only state, no deletion.
- **Drawn, not live** (`packages/yx-ui/src/screens/platform-b/growth-screens.tsx`, rules in `platform-b-kit.tsx`,
  stories in `growth.stories.tsx`): `TrialExtensionDialog` (PLT-42, rule `trialExtension`), `TrialReadOnlyScreen` /
  `TrialReadOnlyPhone` (PLT-43, rule `readOnlyStatus`), `QuickStartPanel` lanes with `sampleData` and the first-value
  state (PLT-39), `SwitchOnCard` (PLT-40; today `SwitchOnScreen` is used only for switching a module on in
  `apps/web/app/yx/(app)/module-off.tsx`, which is not billing).

## What to build

1. **Product choice at sign-up.** `POST /signup` accepts `products` (any of `hrms`, `hire`, `assess`; at least one;
   default `hrms`) and creates one `organization_products` row per product. The trial page reads `?product=` so the
   website's product pages can pre-select it. `hire` and `assess` must exist in the catalogue first: they come from
   the usage-control brief step 1; if that has not landed, build this step last and say so.
2. **First-run landing.** Until every quick-start lane of the company's products is done or skipped, an admin's sign-in
   lands on the set-up hub, not Home. After that, Home. Never for employees, managers or candidates. A System Admin
   can always reach the hub from Settings as today.
3. **Quick-start lanes per product** (YX-GRO-01): replace the area lanes in `QuickStartPanel` with one lane per product
   the company has, each of at most three registered set-up steps ending in first value (HR: import employees → payslip
   preview; Hire: post a job to the careers page; Assess: send a library test invite). Lane steps are ordinary set-up
   steps: finishing one completes the matching hub check. The 20 area checks stay below as the go-live checks.
4. **First value** (YX-GRO-02): table `tenant_milestones` (company, product, milestone, reached_at, source event),
   written once per company × product by the events in step 3. Goes in the rls-isolation table list.
5. **Trial end job** (SCH-81…83), once a day, IST:
   - day 30: first value reached and no extension used → extend by 14 days, `trial.extended.admin`; otherwise
     read-only starts unless a product is switched on.
   - read-only: `trial.readonly.started.admin` on day 1, `trial.readonly.reminder.admin` on day 15 and 25.
   - read-only day 30: delete under YX-TEN-04 and email `trial.deleted.certificate.admin`.
   Idempotent: running twice on one day changes nothing.
6. **Read-only state, enforced in the API.** A guard refuses every write for a read-only company except data export,
   sign-in and switch-on, with one message. Payroll runs, tests sent, jobs published and messages are refused (the
   trial has no real payroll; this differs from read-only for an unpaid bill in the usage-control brief, where payroll
   keeps running). Candidates see the neutral "not currently available" wording. Screen: the drawn PLT-43 banner on
   every page for admins, with Switch on and Export all data.
7. **Extension on request** (PLT-42): Settings › Plan & add-ons offers "Extend by 14 days" with a reason when no
   extension is used; refused after one. Audited.
8. **Switch on** (YX-GRO-04, PLT-40 `SwitchOnCard`): shown at the three moments in the spec. Switch on ends that
   product's trial, sets its paid quantity (the purchase record from the usage-control brief) and restores full use
   from read-only. Only users with billing permission switch on; others see who can.
9. **Trial nudges** (YX-GRO-03) on day 0, 1, 3, 7, 14 from set-up hub progress, skipping steps already done; mute in
   one click. Add the notification keys to APX-A if missing, with their templates.
10. **Talk to us** (YX-GRO-05): raise `trial_talk_to_us` at the thresholds; staff console shows it.

Out of scope: sample data (P15; ask the founder whether it is in the first release), cancellation flow (YX-GRO-13),
referrals (YX-GRO-14), what's-new, payment collection.

## Trial limits: features only (founder, 5 Dec 2026)

A trial has **no limit on numbers** (employees, recruiter seats, test attempts). It limits **features** only, as the
spec says (P14 Q4, APX-E §1.6): no live bank files, no statutory filings, no partner add-ons, no bulk WhatsApp / SMS.
Each refused feature shows the Switch on card (step 8). Large companies are not blocked; they get "Talk to us"
(step 10). Enforce the feature limits in the API with the read-only guard of step 6, and test each one (refused in
trial, allowed after switch-on).

## Checks every builder misses

- New tables with `organization_id` (`tenant_milestones`) go in `apps/api/test/rls-isolation.e2e-spec.ts`.
- New company-facing screens need their entry in `apps/web/lib/yx-nav.ts`; new settings go in the settings registry.
- Every new controller method is declared in its `endpoint-permissions.spec.ts`.
- The trial job and the read-only guard never touch another company's data (test with two companies).
- Never test sign-in in the Claude browser pane; use headless Playwright.

## Tests (positive and negative)

- Sign-up with `hire` and `assess` creates both products; an unknown product or none is refused; `?product=hire`
  pre-selects Hire.
- First sign-in of the admin lands on the set-up hub; after lanes are done or skipped, Home; an employee never lands
  there.
- Finishing a lane step completes the matching hub check; first value is written once, not twice.
- Day 30 with first value: extended automatically once; day 30 without: read-only; a second extension request is
  refused; running the job twice in one day changes nothing.
- Read-only: export works, adding an employee, running payroll, sending a test and publishing a job are refused;
  candidates see only neutral wording; switch-on restores full use with no data lost.
- Reminders on read-only day 1, 15, 25 exactly once each; deletion on day 30 with the certificate email; another
  company in trial is untouched.
- Nudges skip a done step and stop when muted.
- Run suites one at a time, `--maxWorkers=2`.

## Report

What was built per step, the screens against their drawn designs (screenshots, live vs design), test counts, and the
the trial feature limits with their tests.
