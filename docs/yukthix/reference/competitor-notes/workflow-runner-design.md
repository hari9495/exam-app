# Multi-step workflow runner: design note (3062, 3063)

Builder 1, 3 Dec 2026. A design note only: nothing here is built. Founder answers 3062 and 3063 (3 Dec 2026, "ok for
3062-3063"): a **separate runner** that reuses the P19 automation engine's record types, triggers, conditions and
actions, with **its own run tables** (steps, waits, retry budget, an idempotency key per step); **no change** to the
existing single-step automations; the script step (PLT-61) stays out (3036); **Retry** later, and only for actions that
declare themselves safe to repeat (3063).

Screens it serves (plan group 4, `platform-tools-plan.md`): `WorkflowStudioScreen` (PLT-55), `TemplateGalleryScreen`
(PLT-56), `WorkflowVersionsScreen` (PLT-58), `RunLogScreen` (PLT-59) and `RunDetailScreen` (PLT-60), already live for
single-step runs, `AiBuildPanelScreen` (PLT-62) and `JobsErrorsScreen` (PLT-38).

## 1. What it reuses, and what it does not touch

| From the engine (`rules-engine/`) | How the runner uses it |
| --- | --- |
| `RecordTypeHandler` (key, module, triggers, `fields`, `fromEvent`, `load`, `parseAction`, `execute`, `system`, `tellAdmins`) | A workflow is for one record type; its trigger is one of the handler's triggers; each action step is checked with `parseAction` when the workflow is saved and run with `execute`. No module writes anything new to take part, except the `repeatSafe` flag below. |
| `conditions.ts` (`parseGroup`, `evaluate`, the trace, `LIMITS`) | Condition steps and branch conditions are P19 groups, parsed at save against the handler's fields, evaluated at run time with the trace kept per step. Data, never code; no `eval`. |
| The event outbox and the 5-minute time sweep | What starts a workflow: the same events and time triggers that start automations. |
| The approvals engine (`ApprovalsEngine`, approval policies) | An approval step submits a request through the engine like a module does; the decision resumes the run (section 4). |
| `MAX_DEPTH`, per-company run limits, retention, signed webhooks through the SSRF guard | Same values and the same code paths (section 4). |

Not touched: the `rules` / `rule_versions` / `automation_runs` tables, `AutomationService.handle()`, every module's
single-step rules (Desk set-up › Rules) and the Settings › Automations pages built in group 3. A workflow is a
different kind of thing with its own tables; the single-step engine keeps running as it does.

## 2. Data model

All tables carry `organization_id`, forced RLS (`tenant_isolation` and `support_session_excluded`, as group 3), a
`(organization_id, id)` key for composite foreign keys, and go on the `rls-isolation` list. No column holds a file;
`company-deletion` lists any `*_ref` / `*_key` column in `stored-files.ts` as "not a file" (the idempotency key).

### Definitions (versioned, like request types)

- `workflows`: id, name (unique per company), record_type (a registered handler key), owner_module, status
  (`draft` / `active` / `paused` / `retired`), current_version, version (row lock), created_by, timestamps.
- `workflow_versions`: workflow_id, version, `definition` (jsonb, below), published_by, published_at; a trigger refuses
  any UPDATE (frozen, like `request_type_versions`). Publishing a draft makes the next version.

The `definition` is data, parsed on save by one function (`parseWorkflow`) with hard limits:

```
{ trigger: Trigger,                               // one of the handler's triggers
  steps: Step[],                                  // up to 25 steps
  start: stepId }
Step =
  | { id, kind: 'condition', when: Group, then: stepId, else: stepId | null }       // a branch
  | { id, kind: 'action', action: Action, next: stepId | null }                   // handler.parseAction at save
  | { id, kind: 'wait', for: { hours: 1..720 } | { until: field (date) }, next }   // timer
  | { id, kind: 'wait_for', event: triggerKey, within: hours 1..720, next, timeout: stepId | null }
  | { id, kind: 'approval', policyKey, title, next, rejected: stepId | null }       // approvals engine
  | { id, kind: 'end', outcome: 'done' | 'stopped' }
```

Checked at save: every `next` / `then` / `else` names a step; the graph has no cycle (a loop is refused: a workflow is a
DAG run from `start`); every step is reachable; depth (the longest path) is at most 25; at most 5 branches from one
step; only the handler's fields, triggers and actions; no script step kind exists (3036).

### Runs

- `workflow_runs`: id, workflow_id, version (the one it started with; never changes), record_type, record_id,
  trigger, event_id, chain_id and depth (the engine's chain, so a workflow and the automations it causes share loop
  protection), `status` (below), current_step, started_at, finished_at, `deadline_at` (started_at + the run's time
  limit), error.
- `workflow_run_steps`: run_id, step_id, attempt, status (`pending` / `running` / `done` / `failed` / `skipped` /
  `waiting`), `idempotency_key` (unique per company: `run_id:step_id:n`, see section 5), trace (the
  condition trace, values hidden for private records as `automation_runs` does), result (what the action did, in words),
  error, started_at, finished_at.
- `workflow_waits`: run_id, step_id, kind (`timer` / `event` / `approval`), `resume_at` (timers and time-outs),
  `event_key` (an event type and record id to match), `wf_request_id` (approvals), status (`open` / `resumed` /
  `timed_out` / `cancelled`). Indexed on (status, resume_at) and on (organization_id, event_key) and wf_request_id.
- `workflow_retry_budget` (columns on `workflow_runs`): `retries_left` (default 3 per run), `next_retry_at`.

### Run states

```
queued → running → waiting ⇄ running → done
                 ↘ failed (retries left → retry_wait → running; none left → failed)
                 ↘ stopped (loop limit, company limit, deadline, a refused action, paused or retired workflow)
                 ↘ cancelled (the record is deleted or closed, or an admin cancels)
```

A step's own states: `pending → running → done | failed | skipped`, or `waiting` for wait, wait_for and approval
steps. A run moves one step at a time; each move is one database transaction with the tenant context set.

## 3. How a run moves (the runner)

One BullMQ queue `workflow-runner` (the queues already in use: `workflow`, bulk email), one job per **move**:
`{ organizationId, runId, stepId, attempt }`. The job:

1. opens `inCompany` for the run's company (the tenant context is set per job: a run never reads or acts on another
   company), runs the handler's `system(tx)`;
2. locks the run row (`FOR UPDATE`), checks it is still `running`, the step is the one expected and its idempotency
   key has no `done` row (else it returns: a duplicate delivery does nothing);
3. runs the step (condition, action, or registers a wait), writes the step row, the run's `current_step` and the next
   job **in the same transaction** through the outbox (`event_outbox` row `workflow.move`), so the next move is enqueued
   only if this one committed;
4. commits; the outbox relay enqueues the next job.

Starting: the engine's outbox reader and time sweep already decide which automations fire. The runner adds a second
consumer of the same events (`automation_at` stays the engine's marker; the runner keeps its own `workflow_at` marker
column on `event_outbox`, so neither delays the other). A matching active workflow creates a `workflow_runs` row and the
first move.

## 4. Waits and approvals: how a run resumes

- **Timers** (`wait` for hours or until a date field): a `workflow_waits` row with `resume_at`. A sweep every minute
  (`FOR UPDATE SKIP LOCKED`, 200 at a time, as the outbox reader) marks due waits `resumed` and enqueues the next move.
  A date field is read when the wait starts; if the record's date changes later, the wait keeps the date it was given
  (the trace says so).
- **Events** (`wait_for`): a wait with `event_key` = event type + record id and a time-out `resume_at`. The outbox
  consumer matches each event against open waits by (organization_id, event_key) before it starts new runs; the first
  match resumes; at the time-out the run takes the `timeout` step (or stops).
- **Approvals**: the step submits through `ApprovalsEngine.submit` with type `workflow.<workflow id>` (a family handler
  registered as `workflow.*`, the way request types register `custom.*`), subject = the run. The handler's `onDecided`
  marks the wait resumed and writes the next move into the outbox, inside the decision's own transaction (the engine runs
  `onDecided` exactly once per decision). Rejected takes the `rejected` step (or stops). Withdrawn, sent back or
  cancelled requests cancel the run. The route is the approval policy of `workflow.<id>`, edited on the approval policy
  editor like custom request types.

### Limits (all checked by the runner, refused at save where they are static)

| Limit | Value | Where |
| --- | --- | --- |
| Steps in a definition | 25 | save |
| Longest path (depth) | 25 moves | save |
| Branches from one step | 5 | save |
| Moves in one run | 50 (a branch may be revisited only through a new run) | run: then `stopped` |
| Wall-clock time of a run | 90 days (deadline_at) | run: then `stopped`, waits cancelled |
| One wait | 1 hour to 30 days | save |
| Runs started per company | the engine's `COMPANY_RUNS_PER_MINUTE` (300), shared with automations | run |
| Runs open per workflow | 1,000 (the oldest waiting are not dropped: new ones are refused and the admins told) | run |
| Fan-out | none: one run is one path; a step cannot start N children. "For each" is out of the first release. | save |
| Chain depth | `MAX_DEPTH` (3), shared with automations | run |
| Retries | 3 per run, backoff 1 min, 10 min, 1 hour | run |

## 5. Idempotency and exactly-once effects

- **Within the database**, a step's action runs in the move's transaction; the move commits the step row, its result
  and the next move together. A redelivered job finds the step `done` (by its idempotency key) and does nothing. So
  database effects (setting a field, creating a task, submitting an approval) happen exactly once.
- **Outside the database** (an email, a webhook, a notification): the action is not sent inside the move. The move
  writes an outbox row with the step's idempotency key; the relay sends it once and marks it sent (the existing
  after-commit pattern). The webhook carries the key as `Idempotency-Key` so the receiver can drop a repeat; a crash
  between sending and marking can send twice, which is why only actions marked `repeatSafe` may be retried (below).
- The **idempotency key** is `run_id:step_id:n`, where n counts deliberate re-runs of that step (a Retry); a
  redelivery reuses the same n, a Retry increments it. Unique index (organization_id, idempotency_key) in
  `workflow_run_steps`.
- **Retry (3063)**: off by default. An action type opts in by declaring `repeatSafe: true` in its handler (setting a
  field to a value, adding a tag, assigning; never "send an email" or "call a webhook" unless the receiver honours the
  key). Retry appears on the run log (PLT-59) only for a failed step whose action is repeat-safe and only while the run
  has retries left; it is audited. Automatic retries with backoff use the same rule.

## 6. Failure and time-out handling

- An action that throws a `RuleError` or a module refusal (the record is closed, the person left) fails the step: the
  run goes to `retry_wait` when the action is repeat-safe and retries are left, otherwise `failed`. The admins hear it
  through the handler's `tellAdmins`, as automations do.
- Infrastructure errors (the database or Redis briefly away) are BullMQ retries of the same move (same idempotency key),
  not the run's retry budget.
- A run past its `deadline_at` is `stopped`; its open waits are `cancelled`; an approval it started is withdrawn
  through the approvals engine (so nobody is left with a task for a dead run).
- Pausing a workflow stops new runs; running ones finish their current move and wait in `paused` until resumed (or are
  cancelled when it is retired). Retiring never deletes runs.
- The record deleted or closed: the next move finds no record (`load` returns null) and cancels the run.
- The Jobs and errors page (PLT-38) lists failed and stopped runs with their reason; the run detail (PLT-60) shows each
  step's trace, result and error.

## 7. Versions, audit and RLS

- **Versions**: a run keeps the version it started with (the foreign key `(organization_id, workflow_id, version)`
  to the frozen `workflow_versions` row). Publishing a new version affects new runs only; a running instance finishes
  on its own. Rolling back is publishing an earlier definition as the next version (PLT-58).
- **Audit** (`AuditService.recordIn`, never the record's values): `workflow.created`, `workflow.version_published`,
  `workflow.status_changed` (active, paused, retired), `workflow.run_cancelled`, `workflow.step_retried`.
  Run and step rows are the operational log, kept 30 days like `automation_runs` (the engine's retention sweep).
- **RLS and scope**: every table under forced RLS; the runner sets the company per job; the workflow's scope (a desk,
  a module) comes from the handler as for rules. Settings › Workflows needs `org.settings.manage`; a module's own
  workflows may also be edited by that module's admins where the handler says so. Private records keep their values
  out of traces (`Loaded.hide`).

## 8. AI build (PLT-62)

The AI drafts, a person publishes. The panel sends a description and the record type to the Ask YukthiX assistant
(the company's AI credits, 2749); the model is given only the handler's triggers, field keys and action types (never
records) and must answer with a `definition` in the JSON shape above. The answer goes through the same `parseWorkflow`
as a person's draft: anything invalid is refused with the parser's message, shown to the person. A valid answer is
saved as a **draft** version only, marked "drafted by AI" in the audit; publishing needs the person's click and the
usual checks (a dry run on recent records: part 2 in section 9). The AI never publishes, never activates, never sees record data,
and has no script step to write.

## 9. Size in parts

| Part | Size | What |
| --- | --- | --- |
| 1 | M | Definitions and versions: tables, `parseWorkflow` with its limits, Settings › Workflows list and the studio (PLT-55) and versions (PLT-58) live as drafts (no runner yet); template gallery (PLT-56) from the engine's recipes. API e2e for RLS, keys, versions, refused definitions. |
| 2 | M | The runner: the queue, moves, conditions, actions, the outbox handoff, idempotency, limits, the run log and detail (PLT-59, PLT-60) extended to multi-step runs; dry run of a draft on recent records. |
| 3 | S | Waits and approvals: timers, wait-for-event, approval steps through `workflow.*`, time-outs, pause and retire. |
| 4 | S | Failures: Jobs and errors (PLT-38), Retry for repeat-safe actions (3063), admins told. |
| 5 | S | AI build (PLT-62) as above. |
| — | — | Script step (PLT-61): out (3036). For-each fan-out: out of the first release. |

## 10. Tests

- **Unit** (`parseWorkflow`): every limit at its edge and one over; cycles, unreachable steps, unknown fields, triggers
  and actions refused; a script kind refused; the AI's sample answers through the same parser.
- **Runner, with a fake handler**: a straight run; a branch both ways; a duplicate job delivery does nothing (same
  idempotency key); a crash between action and commit leaves no effect and the redelivery runs it once; the chain stops
  at `MAX_DEPTH`; moves past 50 stop the run; the deadline stops it and cancels its waits.
- **Waits**: a timer resumes after the sweep (with a fixed clock, never today's date); an event resumes the right run
  and only once; a time-out takes the timeout step; two events at once resume once.
- **Approvals**: approved and rejected paths; withdrawn cancels the run; the decision and the next move commit
  together (a failure in the next move's write rolls back the decision's effect on the run, not the decision itself).
- **Retry**: offered only for repeat-safe actions with retries left; audited; a new idempotency key per Retry.
- **e2e (real database)**: RLS (company B sees no runs or definitions; a job for company A never touches B, even if
  queued with a tampered id: the run row is not found under B's context), keys (403), versions (a run keeps its
  version after a new publish), `rls-isolation` and `company-deletion` lists.
- **Walks**: the studio, versions, run log and detail at 1278 x 635 with no page scroll, as the System admin and as a
  person without the key.
