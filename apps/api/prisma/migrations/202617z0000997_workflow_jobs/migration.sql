-- Workflow runner part 4 (3062, 3063, 3071): Jobs & errors (PLT-38). A failed or stopped run can be skipped from the
-- list with a reason (it stays in the run log; the skip is audited). Retries keep using the run's retry budget
-- (retries_left, next_retry_at) and a new attempt per retry (the step's idempotency key run:step:attempt).
ALTER TABLE "workflow_runs" ADD COLUMN "dismissed_at" TIMESTAMPTZ(3);
ALTER TABLE "workflow_runs" ADD COLUMN "dismissed_by" UUID;
ALTER TABLE "workflow_runs" ADD COLUMN "dismiss_reason" VARCHAR(300);
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_dismiss_check" CHECK (("dismissed_at" IS NULL) = ("dismiss_reason" IS NULL));
CREATE INDEX "workflow_runs_failed_idx" ON "workflow_runs" ("organization_id", "status") WHERE "dismissed_at" IS NULL AND "status" IN ('failed', 'stopped', 'retry_wait');
