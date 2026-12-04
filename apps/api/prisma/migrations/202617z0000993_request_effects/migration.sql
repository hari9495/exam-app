-- Platform tools group 1 part 3: what an approved company request does beyond being kept as a record. A request type
-- lists up to three effects from a fixed allow-list (a task on a service desk, a document asked of the person, a pay
-- input that Payroll checks and sends: never paid automatically); the list is frozen with each published version. When
-- a request is approved, each effect of its version runs once: one row per request and effect, so a retry or a second
-- decision never runs it twice. A failed effect keeps its reason; the request stays approved.
ALTER TABLE "request_types" ADD COLUMN "effects" JSONB NOT NULL DEFAULT '[]';

-- A pay input from a company request (source 'request', reference 'cr:<request>:<effect>').
ALTER TABLE "one_time_pays" DROP CONSTRAINT "one_time_pays_source_check";
ALTER TABLE "one_time_pays" ADD CONSTRAINT "one_time_pays_source_check" CHECK ("source" IN ('manual', 'm05', 'm06', 'm09', 'm10', 'm08', 'm01', 'm11', 'loan', 'arrears', 'fnf', 'piece', 'incentive', 'tips', 'oncall', 'union', 'layoff', 'vrs', 'settle', 'ewa', 'bonus', 'request'));

CREATE TABLE "custom_request_effects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "effect_index" SMALLINT NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "result" VARCHAR(300),
    "link_type" VARCHAR(20),
    "link_id" UUID,
    "error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "custom_request_effects_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_request_effects_once_key" UNIQUE ("organization_id", "request_id", "effect_index"),
    CONSTRAINT "custom_request_effects_kind_check" CHECK ("kind" IN ('desk_request', 'document_request', 'pay_input')),
    CONSTRAINT "custom_request_effects_status_check" CHECK ("status" IN ('queued', 'running', 'done', 'failed')),
    CONSTRAINT "custom_request_effects_index_check" CHECK ("effect_index" BETWEEN 0 AND 2),
    CONSTRAINT "custom_request_effects_request_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "custom_requests"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "custom_request_effects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "custom_request_effects_log_idx" ON "custom_request_effects" ("organization_id", "updated_at");

ALTER TABLE "custom_request_effects" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_request_effects"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "custom_request_effects" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
