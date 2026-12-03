-- Workflow runner part 1 (3062, 3071; docs/yukthix/reference/competitor-notes/workflow-runner-design.md): multi-step
-- workflow definitions, versioned like request types (a published version is frozen; a run keeps the version it
-- started with), and the run tables the runner (part 2) moves through: runs, one row per step attempt with an
-- idempotency key unique per company (a redelivered move finds its step done and does nothing), and waits. The
-- single-step automations (rules, rule_versions, automation_runs) are not touched. No script step exists (3036).

CREATE TABLE "workflows" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(300),
    "record_type" VARCHAR(40) NOT NULL,
    "scope_id" UUID,
    "owner_module" VARCHAR(20) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'draft',
    "draft" JSONB NOT NULL DEFAULT '{}',
    "layout" JSONB NOT NULL DEFAULT '{}',
    "current_version" INTEGER,
    "template_key" VARCHAR(40),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflows_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflows_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "workflows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "workflows_status_check" CHECK ("status" IN ('draft', 'active', 'paused', 'retired'))
);
CREATE UNIQUE INDEX "workflows_name_key" ON "workflows" ("organization_id", lower("name"));

CREATE TABLE "workflow_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workflow_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "definition" JSONB NOT NULL,
    "layout" JSONB NOT NULL DEFAULT '{}',
    "note" VARCHAR(300),
    "published_by" UUID,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflow_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflow_versions_key" UNIQUE ("organization_id", "workflow_id", "version"),
    CONSTRAINT "workflow_versions_workflow_fkey" FOREIGN KEY ("organization_id", "workflow_id") REFERENCES "workflows"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "workflow_versions_version_check" CHECK ("version" >= 1)
);

-- A published version is history: never changed (a run keeps the version it started with).
CREATE FUNCTION workflow_versions_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A published workflow version cannot change.';
END $$;
CREATE TRIGGER workflow_versions_no_update BEFORE UPDATE ON "workflow_versions" FOR EACH ROW EXECUTE FUNCTION workflow_versions_frozen();

CREATE TABLE "workflow_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "workflow_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "record_type" VARCHAR(40) NOT NULL,
    "record_id" UUID NOT NULL,
    "trigger" VARCHAR(40) NOT NULL,
    "event_id" UUID,
    "chain_id" UUID NOT NULL,
    "depth" SMALLINT NOT NULL DEFAULT 0,
    "status" VARCHAR(12) NOT NULL DEFAULT 'queued',
    "current_step" VARCHAR(40),
    "moves" INTEGER NOT NULL DEFAULT 0,
    "retries_left" SMALLINT NOT NULL DEFAULT 3,
    "next_retry_at" TIMESTAMPTZ(3),
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "deadline_at" TIMESTAMPTZ(3) NOT NULL,
    "error" VARCHAR(500),
    CONSTRAINT "workflow_runs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflow_runs_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "workflow_runs_version_fkey" FOREIGN KEY ("organization_id", "workflow_id", "version") REFERENCES "workflow_versions"("organization_id", "workflow_id", "version") ON DELETE CASCADE,
    CONSTRAINT "workflow_runs_status_check" CHECK ("status" IN ('queued', 'running', 'waiting', 'retry_wait', 'paused', 'done', 'failed', 'stopped', 'cancelled')),
    CONSTRAINT "workflow_runs_moves_check" CHECK ("moves" BETWEEN 0 AND 50),
    CONSTRAINT "workflow_runs_retries_check" CHECK ("retries_left" BETWEEN 0 AND 3),
    CONSTRAINT "workflow_runs_depth_check" CHECK ("depth" BETWEEN 0 AND 3)
);
CREATE INDEX "workflow_runs_open_idx" ON "workflow_runs" ("organization_id", "workflow_id", "status");
CREATE INDEX "workflow_runs_record_idx" ON "workflow_runs" ("organization_id", "record_type", "record_id");
CREATE INDEX "workflow_runs_started_idx" ON "workflow_runs" ("organization_id", "started_at");

CREATE TABLE "workflow_run_steps" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "step_id" VARCHAR(40) NOT NULL,
    "attempt" SMALLINT NOT NULL DEFAULT 0,
    "status" VARCHAR(10) NOT NULL DEFAULT 'pending',
    "idempotency_key" VARCHAR(120) NOT NULL,
    "trace" JSONB NOT NULL DEFAULT '[]',
    "result" VARCHAR(300),
    "error" VARCHAR(500),
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    CONSTRAINT "workflow_run_steps_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflow_run_steps_once_key" UNIQUE ("organization_id", "idempotency_key"),
    CONSTRAINT "workflow_run_steps_run_fkey" FOREIGN KEY ("organization_id", "run_id") REFERENCES "workflow_runs"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "workflow_run_steps_status_check" CHECK ("status" IN ('pending', 'running', 'waiting', 'done', 'failed', 'skipped')),
    CONSTRAINT "workflow_run_steps_attempt_check" CHECK ("attempt" BETWEEN 0 AND 3)
);
CREATE INDEX "workflow_run_steps_run_idx" ON "workflow_run_steps" ("organization_id", "run_id", "started_at");

CREATE TABLE "workflow_waits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "step_id" VARCHAR(40) NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "resume_at" TIMESTAMPTZ(3),
    "event_key" VARCHAR(120),
    "wf_request_id" UUID,
    "status" VARCHAR(10) NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflow_waits_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workflow_waits_run_fkey" FOREIGN KEY ("organization_id", "run_id") REFERENCES "workflow_runs"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "workflow_waits_kind_check" CHECK ("kind" IN ('timer', 'event', 'approval')),
    CONSTRAINT "workflow_waits_status_check" CHECK ("status" IN ('open', 'resumed', 'timed_out', 'cancelled')),
    CONSTRAINT "workflow_waits_shape_check" CHECK (("kind" = 'timer' AND "resume_at" IS NOT NULL) OR ("kind" = 'event' AND "event_key" IS NOT NULL AND "resume_at" IS NOT NULL) OR ("kind" = 'approval' AND "wf_request_id" IS NOT NULL))
);
-- One open wait per run (a run is one path).
CREATE UNIQUE INDEX "workflow_waits_one_open" ON "workflow_waits" ("organization_id", "run_id") WHERE "status" = 'open';
CREATE INDEX "workflow_waits_due_idx" ON "workflow_waits" ("status", "resume_at");
CREATE INDEX "workflow_waits_event_idx" ON "workflow_waits" ("organization_id", "event_key") WHERE "status" = 'open';
CREATE INDEX "workflow_waits_request_idx" ON "workflow_waits" ("organization_id", "wf_request_id") WHERE "wf_request_id" IS NOT NULL;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['workflows', 'workflow_versions', 'workflow_runs', 'workflow_run_steps', 'workflow_waits']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
         WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))',
      t);
    EXECUTE format(
      'CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE
         USING ((SELECT app_support_session()) IS NULL)
         WITH CHECK ((SELECT app_support_session()) IS NULL)',
      t);
  END LOOP;
END $$;
