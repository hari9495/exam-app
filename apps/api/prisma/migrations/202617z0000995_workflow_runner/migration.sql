-- Workflow runner part 2 (3062, 3071; workflow-runner-design.md §3): the runner. Business events start runs through
-- the workflow runner's own marker on the outbox (the automations keep automation_at, so neither delays the other);
-- each move of a run is a row here, written in the same transaction as the step before it, and a relay hands pending
-- moves to the queue (one job per move). A move delivered twice finds its step done (the idempotency key) and does
-- nothing. A paused workflow's moves are parked until it is switched on again.
ALTER TABLE "event_outbox" ADD COLUMN "workflow_at" TIMESTAMPTZ(3);
-- Events from before the runner existed never start a workflow.
UPDATE "event_outbox" SET "workflow_at" = CURRENT_TIMESTAMP;
CREATE INDEX "event_outbox_workflow_idx" ON "event_outbox"("occurred_at") WHERE "workflow_at" IS NULL;

CREATE TABLE "workflow_moves" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "step_id" VARCHAR(40) NOT NULL,
    "attempt" SMALLINT NOT NULL DEFAULT 0,
    "status" VARCHAR(10) NOT NULL DEFAULT 'pending',
    "due_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimed_at" TIMESTAMPTZ(3),
    "done_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflow_moves_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflow_moves_once_key" UNIQUE ("organization_id", "run_id", "step_id", "attempt"),
    CONSTRAINT "workflow_moves_run_fkey" FOREIGN KEY ("organization_id", "run_id") REFERENCES "workflow_runs"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "workflow_moves_status_check" CHECK ("status" IN ('pending', 'claimed', 'done', 'parked'))
);
CREATE INDEX "workflow_moves_due_idx" ON "workflow_moves" ("status", "due_at");
CREATE INDEX "workflow_moves_run_idx" ON "workflow_moves" ("organization_id", "run_id");

ALTER TABLE "workflow_moves" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "workflow_moves"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "workflow_moves" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
