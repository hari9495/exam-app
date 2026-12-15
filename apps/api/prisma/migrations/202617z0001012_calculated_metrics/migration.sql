-- Report builder part 4 (ANL-07; report-builder-design.md §2.2, §2.3): calculated metrics. A company adds a metric from
-- the standard ones: a formula of metric keys, numbers and + − × ÷ (checked by one parser, never SQL), a unit, an owner
-- (a holder of analytics.metrics.manage) and a sensitivity inherited from its inputs (raised, never lowered). A
-- definition carries the unpublished draft; each publish freezes a version (no UPDATE, as report_versions). Publishing
-- a Confidential version needs a second person (maker-checker, audited). Nothing here holds a figure. Both tables are
-- forced RLS and excluded from support sessions. Key analytics.metrics.manage: System Admins and the HR Admin template.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "metric_definitions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "key" VARCHAR(50) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'draft',
    "current_version" INTEGER NOT NULL DEFAULT 0,
    "draft" JSONB,
    "draft_by" UUID,
    "pending_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "metric_definitions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "metric_definitions_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "metric_definitions_org_key_key" UNIQUE ("organization_id", "key"),
    CONSTRAINT "metric_definitions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "metric_definitions_status_check" CHECK ("status" IN ('draft', 'published', 'retired')),
    CONSTRAINT "metric_definitions_key_check" CHECK ("key" ~ '^custom\.[a-z_]{2,40}$')
);

CREATE TABLE "metric_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "metric_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "formula" VARCHAR(300) NOT NULL,
    "unit" VARCHAR(10) NOT NULL,
    "description" VARCHAR(500) NOT NULL DEFAULT '',
    "sensitivity" VARCHAR(12) NOT NULL,
    "inputs" JSONB NOT NULL DEFAULT '{}',
    "note" VARCHAR(200) NOT NULL DEFAULT '',
    "made_by" UUID NOT NULL,
    "approved_by" UUID,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "metric_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "metric_versions_key" UNIQUE ("organization_id", "metric_id", "version"),
    CONSTRAINT "metric_versions_metric_fkey" FOREIGN KEY ("organization_id", "metric_id") REFERENCES "metric_definitions"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "metric_versions_version_check" CHECK ("version" >= 1),
    CONSTRAINT "metric_versions_sensitivity_check" CHECK ("sensitivity" IN ('Internal', 'Confidential')),
    -- Maker-checker: a Confidential version is approved by someone other than its maker.
    CONSTRAINT "metric_versions_checker_check" CHECK ("sensitivity" <> 'Confidential' OR ("approved_by" IS NOT NULL AND "approved_by" <> "made_by"))
);

-- A published version is history: never changed (a change is a new version).
CREATE FUNCTION metric_versions_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A published metric version cannot change.';
END $$;
CREATE TRIGGER metric_versions_no_update BEFORE UPDATE ON "metric_versions" FOR EACH ROW EXECUTE FUNCTION metric_versions_frozen();

ALTER TABLE "metric_definitions" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "metric_definitions"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "metric_definitions" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

ALTER TABLE "metric_versions" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "metric_versions"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "metric_versions" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'analytics.metrics.manage', 'Add and publish calculated metrics')
ON CONFLICT DO NOTHING;
INSERT INTO "role_permissions" ("role", "permission_id")
SELECT 'org_admin', p."id" FROM "permissions" p WHERE p."key" = 'analytics.metrics.manage'
ON CONFLICT DO NOTHING;
