# YukthiX rules checklist: each founder rule and what catches it

Made 17 Dec 2026 (founder asked for one place so no rule is missed). BUILD-STANDARD.md says HOW to build; this file says, for every rule,
whether a check catches it on every change (AUTO), only when someone looks (MANUAL), or nothing yet (GAP).
Rule: every builder brief links this file; the lead ticks every row that the work touches before saying "done".
Monday 21 Dec: close the GAP rows first (a check where it is cheap), then audit area by area against this list.

## A. Screens and design

| # | Rule (source) | Caught by | Status |
|---|---|---|---|
| A1 | Live page IS the designed kit screen; never a second simpler copy (BUILD-STANDARD 1) | yx-ui design-guard (a)(b) + design-live-guard (d)(e); 3 known gaps in design-live-guard.known.json | AUTO |
| A2 | Menus, rail and settings menu match the design; menus go in the kit first (3359) | Nothing. design-live-guard checks screens, not the shell menus. This is how all 16 areas drifted (menu-audit-2026-12-16.md) | GAP: add a menu guard: live rail/menu entries == kit menu story, per area |
| A3 | Build only from the kit; no raw button/input/select/table (BUILD-STANDARD 18) | kit-guard (per-area counts, exceptions need a reason) | AUTO |
| A4 | New kit parts cite a founder answer or design section | scripts/kit-design-guard | AUTO |
| A5 | Success after an action = toast (5 s); no OK pop-ups (2) | ui-rules-guard (a), but only areas time, desk, pay, people, ops, auth, notifications | PARTIAL: widen AREAS to every area |
| A6 | Confirm buttons never disabled (3) | ui-rules-guard (b), same area limit as A5 | PARTIAL: widen AREAS |
| A7 | Pick-one = joined Segment, never chips (4) | Review only | MANUAL |
| A8 | Clickable looks clickable (5) | clickable-guard + check-affordance | AUTO |
| A9 | Spacing from tokens; blocks never touch; edges line up (6) | check-tokens (tokens); touching/alignment only by measuring script per drawer | PARTIAL |
| A10 | No page scroll at 1278 x 635 (7) | web e2e page-fit; 27 pages still on PAGE_FIT_STILL_TO_FIX | AUTO, 27 open |
| A11 | Dates as "3 Nov 2026" via formatDate (8) | Nothing; 43 raw toLocaleDateString / ISO-slice uses in apps/web/app/yx | GAP: guard like kit-guard with a shrinking count |
| A12 | Plain simple English (12) | kit-words test (kit only) | PARTIAL |
| A13 | Long text: rich editor where listed (3328) | long-text-guard | AUTO |
| A14 | Accessibility WCAG 2.1 AA on key screens | a11y-guard (axe, known list only shrinks) | AUTO |
| A15 | Brand name: never the old name (3211) | brand-name-guard | AUTO |

## B. Product rules

| # | Rule (source) | Caught by | Status |
|---|---|---|---|
| B1 | Every company policy choice: default + per-company HR setting, never hard-coded (9) | Review only | MANUAL |
| B2 | Every setting has a Settings menu entry and a kit entry | yx-settings-*.test per area; no check that a new setting got an entry | GAP: list settings keys vs menu entries |
| B3 | Suggest features, never add silently (14) | Lead reads the report | MANUAL |
| B4 | Positive AND negative tests for every page (13) | manual-tests.json tracker; not enforced | MANUAL |

## C. Data and security

| # | Rule (source) | Caught by | Status |
|---|---|---|---|
| C1 | RLS on every tenant table (10) | rls-isolation e2e: every table with organization_id has RLS enabled, forced, with a policy | AUTO |
| C2 | New tables join company deletion | company-deletion e2e tests the flow; not yet checked that every new table is covered | CHECK MONDAY |
| C3 | Never edit an applied migration; deploy only, never diff/reset/dev (11) | local-ci migrations group (fresh DB from zero) | PARTIAL: add a check that applied migration files never change |
| C4 | RLS data fixes use set_config, never toggle FORCE RLS | Review only | MANUAL |
| C5 | No secrets in code or repo (15) | gitleaks before every push and in CI | AUTO |
| C6 | Packages: high/critical vulnerabilities fail | npm audit in CI and Mobile | AUTO |
| C7 | Proven libraries, no hand-rolled crypto/auth/parsers (10) | Review only | MANUAL |

## D. How we work (the lead and builders)

| # | Rule | Caught by | Status |
|---|---|---|---|
| D1 | Walk through as the real role, live vs design element by element, before the founder sees it | Lead | MANUAL, never skip |
| D2 | Never repeat a builder's "done"; count and check myself | Lead | MANUAL |
| D3 | Heavy steps one at a time, maxWorkers=2; API tsc with 6 GB and exit code checked | Lead + briefs | MANUAL |
| D4 | Builders: own worktree, never push/merge, no browser pane, no downloads | Briefs | MANUAL |
| D5 | Every wait loop has a cap | Lead | MANUAL |
| D6 | Push only test/yukthix-main; main only via PR with green CI | Lead | MANUAL |
| D7 | Brief must list: rls-isolation table list, Settings menu entry, this checklist | Lead | MANUAL |
| D8 | Plain English to the founder; no ids; one question at a time | Lead | MANUAL |

## E. Simple for everyone (founder's product motto, 17 Dec 2026)

"Anyone can use it casually, without thinking deeper and without anyone helping them. Complicated = disaster."

| # | Rule | Caught by | Status |
|---|---|---|---|
| E1 | Each role's top tasks (apply leave, check in, see payslip, approve, add a person, run payroll, raise a request...) take 3 clicks or fewer from Home | Task-click walk per role (to build: one e2e per role that counts clicks) | GAP |
| E2 | One task = one screen or drawer: every field it needs is right there; never "go to another page first" | Area audit | MANUAL |
| E3 | Ask only what is needed; smart defaults filled in; rare fields under "More options" | Area audit | MANUAL |
| E4 | Every empty page says what it is for and has the one next-step button | Area audit (empty state per page) | MANUAL |
| E5 | No HR or tech jargon on screen; if a term is unavoidable, a one-line hint explains it | kit-words (kit only) + area audit | PARTIAL |
| E6 | A blocked action says why and what to do, in the same place (never a dead end) | ui-rules-guard (b) partly | PARTIAL |
| E7 | Anything can be found from one place: search / Ask YukthiX / help hub always visible (3362) | Not built yet (3362) | GAP |
| E8 | A new company is live in one sitting: setup with defaults, every step skippable and come-back-able | Area audit of setup | MANUAL |
| E9 | Works on a phone the same way (same words, same steps) | phone matrix + page-fit | PARTIAL |
| E10 | First-time test: someone who never saw YukthiX does the top tasks without help; every place they hesitate is a finding | Founder + real users before launch | MANUAL |

## F. Production-ready (20 checks from the "Production-ready AI code" playbook the founder shared, 18 Dec 2026)

Build side (in place, keep it): 1 authentication, 2 authorization (RBAC + RLS + negative tests), 3 input validation, 4 transactions,
5 rate limits (throttlers), 7 automated tests (CI), 8 secret scan (gitleaks), 9 dependency scan (npm audit, OSV), 16 phone sizes.
AUTO since 19 Dec: 6 error handling (a crash shows only "Internal server error"; guard test in packages/shared system-events-exception.filter.spec.ts). Partly: 10 migrations (forward-only proven; old and new app
running together during a release not tested), 13 request logging (check request IDs and that personal data is masked),
15 accessibility (key screens only), 19 code review (lead + second reviewer), 20 security testing (security review planned, ASVS L2).
GAP, all need the server (hosting comes after development, founder): 11 staging then production release pipeline,
12 monitoring and alerts with an owner, 14 load test (p95 time at normal vs peak), 17 encrypted backups + a rehearsed restore,
18 rollback plan. These MUST be done before the first pilot company puts real data in.

## Monday order (cheapest checks that close the biggest gaps first)
1. A2 menu guard (biggest miss so far), then the menu design pass (3359) makes it pass.
2. A5/A6 widen ui-rules-guard to every area (fix what it finds).
3. A11 date guard with a shrinking count.
4. C2 company-deletion coverage, C3 applied-migration guard, B2 settings-entry check.
5. Then the area-by-area audit for the MANUAL rows, starting with Leave (review plan of 14 Dec).
   Each area's audit starts with E: walk its top tasks as each role, count clicks, list every extra step, far-away field and confusing word.
