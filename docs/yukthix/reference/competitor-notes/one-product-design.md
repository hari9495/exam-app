# One product only: design note (answer 3132, with 3135 and 3136)

Design-note writer, 7 Dec 2026. A design note only: nothing here is built. It answers 3132: a company may hold one
product, two or all three. The site promises "Use one or all three" and "nothing is typed twice"
(`apps/site/app/page.tsx:86`, `apps/site/lib/content.ts:66`). Billing is in `plans-billing-design.md`; this note is
built with its parts 0b and 2.

Every claim was checked on `test/yukthix-main` and cites file:line. Where the code contradicts an approved answer, the
line starts with **Code today**.

Rules this note follows: screens only from the design kit, new needs go into the kit first; refusals happen in the API
(3136); never take away what is already running (usage brief); brand wording (never "plan", "tiers", "premium",
"upgrade"; say recruiters, admins, candidates, not "users", in product text).

## 0. What the code does today

- **One gate exists.** `MODULES` lists 13 modules (`apps/api/src/org-structure/modules.ts:28-42`).
  `ModuleGateInterceptor` refuses a switched-off module with 403 `MODULE_OFF` and keeps the data (`modules.ts:76-94`).
- **Code today: People, Payroll and Compliance have no API paths** (`modules.ts:29,31,32`: `locked`, no `api`). Nothing
  can refuse them.
- **Code today: Assess is not a module.** Its routes (`/asmt`, `/exams`, `/attempts`, `/question-bank`, `/questions`,
  `/tags`, `/invitations`, `/analytics/questions`) match no module. "Assessments in Hire" is a display setting only
  (`apps/api/src/org-structure/settings-registry.ts:109`, read at `questions/bank/question-bank.service.ts:61`).
- **Code today: the Hiring regex has gaps** (`modules.ts:34`). It misses `/jobs` and `/jobs/requisitions`
  (`pipeline/pipeline.controller.ts:31,39`), `/pipeline/entries/...` (`interviews/interviews.controller.ts:20`,
  `offers/offers.controller.ts:31`), `/interviews`, `/offers`, `/offer-template` (`offers/offers.controller.ts:54,127`),
  `/drives` (`drives/drives.controller.ts:36`), `/organizations/job-boards`, `/analytics/hiring`, `/ai-jobs`.
- **Code today: the shared candidate list sits in Hiring.** `/candidates` is in the Hiring regex (`modules.ts:34`), but
  Assess invites candidates by id (`invitations/invitations.service.ts:143-190`) and uploads them through
  `POST /candidates/bulk-upload-invite` (`invitations/invitations.controller.ts:31`).
- **Code today: public routes are never gated.** The interceptor skips a request with no company sign-in
  (`modules.ts:84-85`), so careers apply, test start and offer reply pass whatever the company holds.
- **The web mirrors the gate** (`apps/web/lib/yx-modules.ts:18-29`). **Code today:** Assess pages live under
  `/yx/hiring/assessments` (`apps/web/lib/yx-nav.ts:497-510`), so they belong to Hiring (`yx-modules.ts:21`).
- **The web never reads products.** No file in `apps/web` reads `organization_products`. Menus come from keys and
  modules only (`yx-nav.ts:789-796`).
- **Sign-up makes an HR company only**: `DirectoryService.signUp(…, 'hrms')`
  (`apps/api/src/service-desk/public-desk.controller.ts:293-294`, `service-desk/directory.service.ts:115-129`). The seed
  gives `demo-org` `hrms` only (`apps/api/prisma/seed.ts:470-473`).
- **Sign-ins and employees are separate.** `users` and `employees` are two tables; `employees.user_id` is optional
  (`apps/api/prisma/schema.prisma:3237`). A person links them through roles (`apps/api/src/people/persons.ts:5-7,71`).
  A sign-in is linked to an employee record only by work email, never by the person themselves
  (`persons.ts:79-84`). Service Desk companies already run with sign-ins and persons but no employees
  (`directory.service.ts:160-174`).

## 1. Company shapes

### 1.1 The product-to-module map (data on `products.modules`, plans-billing-design.md section 2)

| Module (`MODULES` id) | API paths it must own (new or fixed in step 1) | Held by |
| --- | --- | --- |
| `people`, `time`, `pay`, `compliance`, `contract`, `projects`, `performance`, `learning`, `engage`, `visitors` | People: `/people`, `/lifecycle`, `/letters` (HR letters only), `/documents`, `/org/positions`, `/custom-requests`, `/request-types`, `/expenses`; Pay: `/payroll`, `/benefits`, `/tax`; Compliance: `/statutory`; the rest as today | `hrms` |
| `helpdesk` | as today (`modules.ts:38`) | `hrms` or `service_desk` |
| `hire` (Hiring and Staffing desk) | today's list plus `/jobs`, `/pipeline`, `/interviews`, `/offers`, `/offer-template`, `/drives`, `/organizations/job-boards`, `/analytics/hiring`, `/ai-jobs` | `hire` |
| `assess` (new) | `/asmt`, `/exams`, `/attempts`, `/question-bank`, `/questions`, `/tags`, `/invitations`, `/analytics/questions` | `assess` |
| `candidates` (new, shared) | `/candidates` (moved out of `hire`) | `hire` or `assess` |
| `analytics` | `/library` | any product; each report names its product |

**Always on (the shared core)**: sign-in, `/users`, `/access`, `/org` (company, locations, departments, settings,
modules), `/workflow` (approvals inbox), `/notifications`, `/workspace` (Home, search), `/account`, `/audit-logs`,
`/organizations/integrations`, webhooks, `/help`, `/recycle-bin`, `/calendar`. Offer letters use the letters engine
(`apps/api/src/offers/offer-letters.ts:4-7`), so offer-letter templates stay reachable for Hire.

A guard test lists every `@Controller` prefix and fails when one is neither in a module nor on the shared-core list.

### 1.2 What each shape gets

| Shape | On | Off (API answers `APP_NOT_HELD`, menu hidden) | Home |
| --- | --- | --- | --- |
| HR only | every HR module | `hire`, `assess`, `candidates` | today's role Homes (HR, finance, manager, employee) |
| Hire only | `hire`, `candidates`, shared core | every HR module, `assess` | recruiter Home (section 2.1) for everyone |
| Assess only | `assess`, `candidates`, shared core | every HR module, `hire` | Assess Home (section 2.2) |
| Hire + Assess | `hire`, `assess`, `candidates` | every HR module | recruiter Home with an Assess row |
| All three | everything | nothing | today's Homes; recruiter widgets as today |

For each shape the same function decides five things:

- **Modules and API**: `heldModules(tx, org)` (plans-billing-design.md section 3). Public routes check the product of
  the company they serve: careers apply and job pages (`hire`), test start (`assess`), offer reply (`hire`). A refusal
  there uses the neutral "not currently available" wording, never the company's state.
- **Menus**: `GET /org/modules` adds `product` and `held` to each module (today it returns id, label, on, locked,
  owner: `org-structure/org-settings.service.ts:266-281`). The web drops areas of unheld modules as it does for
  switched-off ones (`yx-nav.ts:794-796`).
- **Search**: `GET /workspace/search` returns candidates by key only today (`workspace/workspace.service.ts:315`) and
  people only to sign-ins with an employee record or HR keys (`workspace.service.ts:386`). Each group is dropped when
  its module is not held.
- **Notifications**: events of an unheld module are not created; statutory ones never suppressed (YX-NTF-14).
- **Settings pages**: a page belongs to a module (its `SETTINGS_PAGE_EDITORS` entry, `yx-nav.ts:156-226`); pages of
  unheld modules leave the Settings home. Billing, company, roles, security, integrations and audit stay.

## 2. Screens for Hire-only and Assess-only

### 2.1 Hire only

**Home.** Reuse the kit's recruiter Home: `RoleHomeScreen` persona `recruiter` with actions, "Your interviews today" and
"My open jobs" (`packages/yx-ui/src/screens/platform-a/shell-home.tsx:459`, widgets around `:360-410`). The data exists:
`HiringHomeService.home` returns `interviewsToday`, `offers`, `waiting` and `week`
(`apps/api/src/interviewing/hiring-home.service.ts:15-18,37`), served in `GET /workspace/home`
(`workspace.service.ts:215`).

- Open jobs with candidates by stage (exists).
- Candidates waiting on me (exists as actions from `waiting`).
- Interviews today (exists).
- Offers out (data exists in `offers`; **new kit widget** "Offers out": sent, waiting for the candidate, expiring).
- Hired, not yet handed over (**new kit widget**, section 4).
- Set-up lane for Hire (onboarding brief step 3: post a job to the careers page).

**Code today:** an admin of a Hire-only company would get the finance Home. The persona is picked from keys:
`payroll.run.view` → finance, `employee.profile.view` → HR (`apps/web/app/yx/(app)/home/home-view.tsx:111-113`), and a
System Admin holds every key. The persona must come from held products first.

**Menu.** Rail: Home, Hire, Settings (the kit's recruiter rail is `['home', 'hire', 'assess']`,
`shell-home.tsx:42-51`). The Hire panel is today's (`yx-nav.ts:458-516`) minus links that need HR:

| Link | Hire only |
| --- | --- |
| Dashboard, Jobs & requisitions, Requisitions, Interviews, Candidates & talent CRM, Talent CRM, Careers site, Job boards, Vendors, Hiring approvals, Candidate data retention, Recruiting costs, All referrals, Bias audits | kept |
| Headcount (`/yx/hiring/plans`) | kept; positions and grades are optional on a job (`pipeline/dto/create-job.dto.ts` fields all `@IsOptional`) |
| Referrals | kept; the bonus can only be marked paid outside payroll (section 3) |
| Internal jobs (`yx-nav.ts:483`) | hidden: needs employee records |
| Background checks (`yx-nav.ts:491`) | hidden: works on joiners (`lifecycle.bgv.manage`) |
| Staffing desk group | kept when the desk is on |
| Home panel: My requests (`yx-nav.ts:269`) | hidden: HR requests |

**Settings** (Settings home filtered to held modules):

| Page | Kit screen | Status |
| --- | --- | --- |
| Company & branding | Settings group 1, "Company & branding" (`packages/yx-ui/src/screens/settings/registry-g1-g2.ts:16`) | reuse |
| Locations, Structure (departments only) | group 1 (`registry-g1-g2.ts:129,202`) | reuse; Structure shows departments, hides grades and positions unless used |
| Team and roles | `RolesAccessScreen` (`apps/web/app/yx/(app)/settings/access/page.tsx:5,43`) | reuse with a filtered template list and a **new seat line** ("Uses 2 of 3 recruiter seats"; usage brief kit (b)) |
| Careers page | the live careers page (`/yx/hiring/careers`, `yx-nav.ts:484`) | reuse |
| Email templates | group 5.4 "Hiring emails" (`registry-g5-g6.ts:268`; kit `screens/settings/hiring-emails.tsx`) | reuse |
| Hiring | group 6.1 (`registry-g5-g6.ts:751-935`) | reuse; hide "Internal jobs" and the hand-off to onboarding |
| Offer letter templates | group 5.2 Letters (`registry-g5-g6.ts:92`) | reuse, offer-letter types only |
| Integrations | Settings 7.1 (HR system export exists: `apps/web/lib/yx-integration-pages.tsx:69`) | reuse |
| Billing | PLT-19 (plans-billing-design.md section 9) | kit update first |
| Security, Audit log, Data export & closure | groups 2.3, 2.10, 8.5 | reuse |

The page name "Team and roles" avoids "users" (brand line 123).

### 2.2 Assess only

**Home: new kit screen.** The kit has no Assess Home. A new `RoleHomeScreen` persona `assess` with:

- Tests live now and tests in draft.
- Invitations open, with attempts used and bought this month (the usage brief's allowance).
- Results to review: marking queue and integrity flags (data from `/asmt/marking` and `/asmt/integrity`).
- Attempts this month against the paid number, with Buy more (usage brief).
- Set-up lane: send a library test invite (onboarding brief step 3).

**Menu.** The kit draws Assess as its own rail area: `AreaId` has `assess` (`packages/yx-ui/src/screens/_kit/frames.tsx:31-32`),
the rail item "Assess" (`packages/yx-ui/src/components/shell.tsx:313`), and a panel `PrcFrame` with Question bank,
Review queue, Tests, Item analysis, Invitations & drives, Live, Integrity, Evaluation, Results & reports
(`screens/proctoring/proctoring-shared.tsx:18-37`). **Code today:** the live menu puts the same pages under Hire ›
Assessments (`yx-nav.ts:497-510`, answer 2001). An Assess-only company has no Hire, so Assess needs its own rail item
and its own page addresses (`/yx/assess/...`, open question 2). Pages that exist live and are reused: question bank,
tests, invitations, integrity, appeals, marking, fairness, item analysis, results
(`apps/web/app/yx/(app)/hiring/assessments/*`).

**Settings**:

| Page | Kit screen | Status |
| --- | --- | --- |
| Company & branding, Team and roles, Security, Audit log, Data export & closure, Billing | as Hire only | reuse / kit update for billing |
| Assessment settings | Settings 6.5 (`yx-nav.ts:686-687`) | reuse |
| Proctoring settings | PRC panel item "Proctoring settings" (`proctoring-shared.tsx:23`) | reuse |
| Test invitation emails | group 5.4 | **new kit section** next to "Hiring emails" (only hiring emails are drawn) |
| Integrations | Settings 7.1; event `attempt.submitted` exists (`integrations/integration-events.service.ts:46`) | reuse |

### 2.3 New kit screens (design first, before any wiring)

1. Assess Home (persona `assess`).
2. Two recruiter Home widgets: "Offers out" and "Hired, not handed over".
3. Settings home for one product (a story of the existing settings home with groups filtered).
4. Seat line on Team and roles (the usage brief's kit (b)).
5. Test invitation emails section in group 5.4.
6. PLT-40 Switch on card with price and the 30-day trial (section 5).
7. Product-ended read-only banner (a PLT-43 variant, section 5).
8. Hand-over panel on a hired candidate and the hand-over list (section 4).
9. Ready to onboard with a "From YukthiX Hire" source and the duplicate state (section 4).

## 3. Sign-ins without employee records

Recruiters, hiring managers, interviewers and Assess admins are sign-ins (`users`) with no employee record. Most hiring
code already uses sign-in ids. Every place that needs an employee record, and how it works without one:

| Place | What it does today | Without an employee record |
| --- | --- | --- |
| Hiring manager on a job | a sign-in id (`schema.prisma:1541`); names read from `users` (`hiring/requisitions.service.ts:242`) | works |
| Recruiter on a job | a sign-in id (`schema.prisma:1570`); picker from `GET /users/teammates` (`apps/web/lib/hooks/useUserDirectory.ts:30-37`) | works |
| Interview panel | `InterviewPanelist.userId` (`schema.prisma:2471`); interview-day picker lists active sign-ins (`interviewing/interview-days.service.ts:50`); scorecard access by panel or hiring manager (`interviewing/scorecards.service.ts:44-46,125`) | works |
| Hiring manager's requisitions | own department through the employee's assignment (`hiring/requisitions.service.ts:193-201`) | empty list of departments; falls back to jobs they manage or opened (`requisitions.service.ts:234`). Works |
| Older approval chains | `reporting_manager` walks `users.manager_id` (`approvals/approver-resolver.ts:8-15,33-35`); `hiring_manager` from the job (`:36-43`) | works; `users.manager_id` (`schema.prisma:269`) is set by the admin |
| Approvals engine `manager` and `chain_until` | follow the employee's assignment (`workflow/approvals-engine.service.ts:369-382,393-402`) | resolve to nobody; the step goes to the fallback (the company's admins, `requisitions.service.ts:100-102`). **In Hire-only and Assess-only the policy editor hides `manager` and `chain_until`**; `hiring_manager`, `users`, `user_group`, `key_holders` stay |
| "No approver" notice | links to `/yx/people/directory` (`approvals-engine.service.ts:536`) | link to the approval policy page instead when People is not held |
| Offer above the pay range | HR head found through the HR department's head employee (`offers/offer-builder.service.ts:240-242`), else holders of the offer-pay key | falls back to key holders. Works; Hire-only defaults the setting to "Hiring manager" |
| Offer builder | **needs a salary template from Payroll** (`offers/dto/offer-builder.dto.ts:11`, `offer-builder.service.ts:137-140`) and grade pay ranges (`:131`) | **Code today: no offer in Hire-only.** Needs a simple offer: CTC and lines typed, no template (open question 4) |
| Referral bonus | paid through payroll to the referrer's employee record (`referrals/referrals.service.ts:270-272`) | only "paid outside" (exists, `referrals.service.ts:262`) |
| Internal candidates | need the candidate's employee record (`talent/candidate-profile.service.ts:127-146`) | none exist; nothing to do |
| Rehire check | ex-employees (`pipeline/pipeline.service.ts:1231-1236`) | none exist; passes |
| Replacement of a leaver on a requisition | an employee id (`requisitions.service.ts:487`) | field hidden in Hire-only |
| Test results scope | "own" = candidates of jobs the reader manages or opened (`rbac/results-scope.ts:31-44`) | **Code today: an Assess-only reviewer without the "all" keys sees nothing** (no jobs). Add "own" = tests the reader wrote or is named reviewer on |
| Home and menu | `employee` = the sign-in has a manager on `/people/team` (`apps/web/app/yx/(app)/layout.tsx:157`); People calls for everyone (`layout.tsx:84,86`) | skip People, Time and Pay calls when HR is not held; persona from products (section 2.1) |
| Org chart, directory, My team | People pages | not shown (People not held) |
| Notifications | sent to sign-in ids (panel, hiring manager, approvers) | works |

**Roles.** The role templates exist: Recruiter, Hiring manager, Interview coordinator, Hiring admin
(`apps/api/src/access/role-templates.ts:183-219`). Changes:

- **Code today: the Recruiter template bundles Assess keys** (`role-templates.ts:191`) and
  `ats.candidate.manage` stands in for `pipeline:manage` (`packages/shared/src/rbac/ats-keys.ts:48`). Test invitations
  need `candidate:manage` (`invitations/invitations.controller.ts:26,32`; `assessments/delivery/delivery.controller.ts:71`).
  So anyone who may send a test may also move candidates, and would count as a recruiter seat.
- Add a key `asmt.invite` (send, resend, revoke invitations, add candidates for a test). Invitation routes accept
  `candidate:manage` or `asmt.invite`.
- Add a template **Assess admin**: `asmt.bank.manage`, `asmt.test.manage`, `asmt.proctor`, `asmt.evaluate`,
  `asmt.invite`, `assessments.settings.manage`. No `ats.*` key, so no recruiter seat.
- Add a template **Interviewer**: no key; sees their own interviews as a panellist (answer 511, `yx-nav.ts:477`).

**Seats (3118).** A recruiter seat = an active sign-in holding the recruiter key, resolved as the guard resolves it
(`recruiterKeyHolders`, `apps/api/src/hiring/recruiter-key.ts:9,14-25`). Hiring managers (`ats.requisition.raise`,
`ats.candidate.view`, `asmt.results.view`) and interviewers hold no recruiter key, so they cost nothing; their keys are
the limit: they cannot post jobs or move candidates (`pipeline:manage` on every move route,
`interviewing/interviewing.controller.ts:145-147`). Giving the recruiter key checks seats in the same transaction (usage
brief step 5). **Code today: a System Admin holds the recruiter key** (`recruiter-key.ts:7`), so each System Admin
would use a seat (open question 1).

## 4. The hired handover (3135) and adding HR later

**What exists.** Moving a candidate to a stage of category `hired` sets `didHire` once per move into hired
(`pipeline/pipeline.service.ts:1255`), emits `candidate.hired` to webhooks (`:1361-1365`) and queues an HR system export
(`:1371`, `hris/hris-export.service.ts:23-56`). The export payload carries the candidate id, job and accepted offer
(`hris/hris-payload.ts:14-21`); connectors exist for generic, BambooHR, Greenhouse, Lever and Workday
(`apps/api/src/hris/providers/`).

**Code today:**
- The webhook payload has no candidate id field, only `linkPath: /candidates/<id>` (`pipeline.service.ts:1361-1365`).
- No duplicate guard: `hris_export_deliveries` has no unique key (`schema.prisma:181-195`), and moving hired → offer →
  hired fires again (`pipeline.service.ts:1255`).
- No download of hires.
- Ready to onboard lists accepted offers only (`lifecycle/joining.service.ts:516`), so a hire whose offer was made
  outside YukthiX cannot be converted.

**Design (Hire only, and any company without HR).**

1. **Mark hired** = move to a `hired` stage, as today. In the same transaction write one row to a new table
   `hire_handovers` (company, candidate, job, pipeline entry, offer if any, hired at, by, `status`
   `ready` / `sent` / `downloaded` / `converted`, `employee_id` once converted). Unique `(organization_id,
   candidate_id, job_id)`: hiring the same person for the same job twice reuses the row.
2. **Duplicate check** before the row is written: the same candidate id, or the same email or phone, already handed
   over for another job, is shown to the recruiter ("Already handed over on 3 Nov for Plant Engineer") and needs a
   reason to send again. Never blocks the hire itself.
3. **Webhook event** `candidate.hired` gains `handoverId`, `candidateId`, `jobId`, `offerId` and an `eventId` equal to
   the handover id, so the customer's HR system can drop a repeat. The HR system export uses the same id and
   skips a handover already `sent`.
4. **Download**: Hire › Hired (new list, kit item 8): one CSV or Excel row per handover with the candidate id, name,
   email, phone, job, department, location, start date, offer CTC (only for holders of the offer-pay key), handover
   id. Marks rows `downloaded`. Audited (`hire.handover.downloaded`).
5. **Adding HR later: Convert to employee.** When `hrms` is switched on, People › Ready to onboard lists accepted
   offers (as today) **and** handovers not yet converted, with source "From YukthiX Hire". "Convert" opens the joiner
   form filled from the candidate, job and offer, the same path as today's `POST /lifecycle/ready-to-onboard/:offerId`
   (`lifecycle/lifecycle.controller.ts:227-231`, `lifecycle/joiners.service.ts:151`). The person check is the existing
   one: an email or phone that already belongs to a person is never linked silently (`persons.ts:49-56`,
   `POSSIBLE_SAME_PERSON`); ex-employees join on their own record (`joiners.service.ts:171-172`). The handover moves to
   `converted` with the employee id. Nothing is typed twice.
6. **Sign-ins that become employees.** Recruiters and hiring managers already have sign-ins. When HR adds their
   employee records, HR links each sign-in by work email (`persons.ts:79-84`); no new sign-in is made.

## 5. Switching products on and off

**Locked area (product not held).** Opening a page of an unheld product shows the PLT-40 card. Today the live card is
for modules only and has no price (`apps/web/app/yx/(app)/module-off.tsx:24-39`,
`packages/yx-ui/src/screens/platform-b/growth-screens.tsx:322-325`). Kit change first:

- Heading: "YukthiX Assess is not switched on for your company" (3115).
- What it does, one line; price from the catalogue ("₹96 a test attempt, at least ₹999 a month").
- "Try it for 30 days" when the product's trial is unused (3123), else only "Switch on".
- Billing starts at switch-on; the multi-product discount line when the company would then hold 2 products.
- A person without `org:manage_billing` sees who can.
- **Code today:** the design heading "This needs a paid plan" (`growth-screens.tsx:291`) breaks 3115.

**API refusal (3136).** A request to an unheld module answers 403 `APP_NOT_HELD`: "YukthiX Hire is not switched on for
your company. Your System Admin can switch it on in Settings › Products & billing." It never runs the handler.

**Switching off.** A product ends at the end of the paid month (plans-billing-design.md section 5). Before confirming,
the dialog lists what stops: open jobs leave the careers page, open invitations, interviews booked, offers out.

- **Already running is not taken away**: an attempt in progress finishes; an invitation already sent stays valid to
  its window's end; a candidate can still answer an offer already sent until it expires; booked interviews stay
  readable. Only new work is refused.
- **Data is kept** (`modules.ts:75`: data never touched). Status `ended`: the area stays in the menu with the
  read-only banner (kit item 7). GET requests and export work for the System Admin and the area's own key holders;
  every write answers `APP_NOT_HELD`.
- **Export**: Settings › Data export & closure (8.5) includes the ended product's data.
- **Candidate duties keep running**: retention and erasure jobs (Candidate data retention) run whether Hire is held or
  not; a candidate's erasure request is always served.
- **Switching on again** restores full use with nothing lost; a second trial is refused.

## 6. Build steps (each one builder, in order)

Every step follows `docs/yukthix/BUILD-STANDARD.md`, puts new company tables on the `rls-isolation` list, declares
every route in `endpoint-permissions.spec.ts`, and runs suites one at a time with `--maxWorkers=2`.

| Step | Billing part | Size | What |
| --- | --- | --- | --- |
| 1 | 2 (start) | M | Complete the module paths (section 1.1): People, Pay, Compliance paths; new `assess` and `candidates` modules; fix the Hiring gaps; the controller-prefix guard test. No product logic yet. |
| 2 | 0b | S | Sign-up with products (onboarding brief step 1): `POST /signup` `products`, `?product=`; a Hire-only or Assess-only company gets no HR rows. Seed two demo companies (Hire-only, Assess-only) with sign-ins for recruiter, hiring manager, interviewer, Assess admin, System Admin, none with an employee record. |
| 3 | 0b | M | Kit first: the 9 kit items of section 2.3, stories at 1278 × 635 with no page scroll; design-live guard updated. |
| 4 | 2 | M | `heldModules` and `APP_NOT_HELD` in `ModuleGateInterceptor`; `ended` = reads and export only; public routes check the product with the neutral wording; `GET /org/modules` returns `product` and `held`. |
| 5 | 2 | M | Web: menus, Settings home, Home persona and widgets from held products; skip People / Time / Pay calls when HR is not held; Assess as its own area (after open question 2). |
| 6 | 2 | M | Sign-ins without employees: `asmt.invite` key and route checks; Assess admin and Interviewer templates; seat counter on `recruiterKeyHolders`; results scope "own tests"; approvals policy editor hides `manager` / `chain_until` without HR; "No approver" link; Hire-only hides Internal jobs, Background checks, replacement of a leaver; referral bonus "paid outside" only. |
| 7 | 2 | S | Simple offer for Hire-only (after open question 4). |
| 8 | 2 | M | Hand-over: `hire_handovers`, duplicate check, webhook ids, HR export skip of sent rows, Hire › Hired list and download. |
| 9 | 2 | S | Convert to employee: Ready to onboard reads handovers; joiner form prefilled; handover `converted`. |
| 10 | 2 (end) | S | Switch on / off: PLT-40 live with price and trial; switch-off dialog with what stops; search, notifications and report library follow held products. |

**Tests, positive (P) and negative (N), per step:**

1. P: every controller prefix maps to a module or the shared list; switching Hiring off refuses `/jobs`, `/interviews`,
   `/offers`. N: a new controller with no mapping fails the guard test; `/org/modules` and `/users` never refused.
2. P: sign-up with `hire` only makes one `hire` row and no `hrms`; `?product=assess` pre-selects Assess. N: an unknown
   product or none refused; the seed run twice changes nothing.
3. P: each new story renders at 1278 × 635 without a page scroll; the design-live guard lists the new screens. N: no
   story text has "plan", "upgrade" or "users".
4. P: a Hire-only company reaches every Hire route; an `ended` Assess allows GET and export. N: Hire-only gets 403
   `APP_NOT_HELD` on `/people`, `/payroll`, `/statutory`, `/asmt`; a write to an `ended` product refused; a public test
   link of a company without Assess shows the neutral wording; company B's products never change company A's answers.
5. P: Hire-only System Admin sees Home, Hire, Settings and the recruiter Home; Assess-only sees the Assess Home. N: no
   People, Time or Pay link or call for Hire-only (network log shows none); an HR-only company never sees Hire.
6. P: an Assess admin sends invitations and uses no recruiter seat; a hiring manager and an interviewer are added at the
   seat limit; an Assess-only reviewer sees results of their own tests. N: an Assess admin cannot move a candidate
   (403); the 4th recruiter of 3 seats refused; a policy step `manager` cannot be saved in Hire-only.
7. P: a Hire-only offer with a typed CTC is sent and accepted. N: an offer with no amount refused; the offer-pay figure
   hidden from a recruiter without the offer-pay key.
8. P: marking hired writes one handover, sends one webhook with the candidate id and the handover id; download lists
   it. N: hired → offer → hired sends no second webhook; the same email hired for another job shows the duplicate
   warning and needs a reason; a recruiter without the offer-pay key gets no CTC column.
9. P: after HR is switched on, a handover converts to a joiner with every field filled; the handover shows
   `converted`. N: converting twice refused; an email that matches an existing person returns
   `POSSIBLE_SAME_PERSON`; a sign-in is never linked to an employee by the person themselves.
10. P: switch on from the card starts the 30-day trial; switch on after the trial bills from today. N: a second trial
    refused; a person without billing permission sees who can; switching Hire off leaves a running interview's
    scorecard readable and refuses a new job; candidates never see the company's state.

## 7. Open questions for the founder

1. **Does a System Admin of a Hire company use a recruiter seat?** Suggested: yes; a System Admin can post jobs and
   move candidates, and the ₹999 minimum already covers 10 seats. A company that wants a System Admin without a seat
   gives them a role without the recruiter key. *Checked: `recruiter-key.ts:7` (a System Admin holds the recruiter
   key), `apps/api/src/rbac/roles.ts:1-5` (org_admin is the fixed superuser), the usage brief's minimum ₹999.*
2. **Assess as its own rail item?** Suggested: yes, for every company holding Assess, with pages at `/yx/assess/...`;
   it is a separate product and Assess-only has no Hire to sit under. This replaces answer 2001's "Hire › Assessments".
   *Checked: the kit already draws it (`frames.tsx:31-32`, `shell.tsx:313`, `proctoring-shared.tsx:32-37`); live puts
   it under Hire (`yx-nav.ts:497-510`); Hire pages are gated as one module (`yx-modules.ts:21`).*
3. **How long can admins read and export a switched-off product?** Suggested: as long as the company is a customer,
   read-only, with candidate retention rules still running. *Checked: `modules.ts:75` (data kept),
   plans-billing-design.md section 5 (data kept when a product ends), usage brief ("export always available").*
4. **Offers in Hire-only without Payroll?** Suggested: yes, a simple offer: annual CTC and up to 10 typed lines, the
   offer letter template, approvals as today; the salary-template builder stays for companies with HR. Without it a
   Hire-only company cannot make an offer. *Checked: `offer-builder.dto.ts:11` (template required),
   `offer-builder.service.ts:131-140` (grade pay ranges and Payroll's salary templates), the Hire page promises "Offers
   with approvals" (`apps/site/lib/content.ts:60`).*
5. **"Included" hiring managers and interviewers: is there a number limit?** Suggested: no number; they are limited by
   what they can do (no posting, no moving candidates), as the site says "Hiring managers and interviewers are
   included". *Checked: `content.ts:67`, the Hiring manager and Interview coordinator templates
   (`role-templates.ts:194-209`) hold no recruiter key.*

## Where the code contradicts the approved answers

- **3136**: People, Payroll and Compliance have no API paths; Assess is not a module; Hiring misses `/jobs`,
  `/pipeline/entries`, `/interviews`, `/offers` and more; public routes are never gated (section 0).
- **3115**: "Plan & add-ons" menu label (`yx-nav.ts:692`); "Consider upgrading your plan" email (`quota.service.ts:71`);
  kit PLT-40 "This needs a paid plan" (`growth-screens.tsx:291`).
- **3118**: the key that sends tests (`candidate:manage` via `ats.candidate.manage`) also moves candidates
  (`ats-keys.ts:48`), so Assess staff would count as recruiter seats; the Recruiter template mixes Hire and Assess keys
  (`role-templates.ts:191`).
- **3135**: the hire webhook has no candidate id field; no duplicate guard on the export; no download; Ready to onboard
  needs an accepted offer (section 4).
- **3132**: sign-up and the seed make HR companies only; the web never reads products; a Hire-only admin would get the
  finance Home; Hire-only cannot make an offer (Payroll templates); Assess-only reviewers see no results.
- **3123 and Hire product page**: the live PLT-40 card has no price and no trial (`growth-screens.tsx:322-325`).

## Not checked

- Every web page's API calls (only the layout, Home, Hire menu and Assess pages were read).
- The exam runtime app (`apps/exam-runtime`) start flow, beyond the API gate skipping public routes.
- Which notification types each module emits (the rule is stated, not listed).
- Staffing desk and talent CRM pages beyond their menu entries.
