-- Report builder part 2 (ANL-05; report-builder-design.md §2.3, §4, §5; answers 3074-3077): saved reports. A report is
-- a definition (name, owner, the roles it is shared with) and frozen versions of its plan (JSON, checked by parseReport,
-- with the metric versions it pins). Sharing shares the definition, never a result: each viewer runs it with their own
-- scope and field access. Nothing here holds a result, a value or a file. Both tables are forced RLS, excluded from
-- support sessions. Keys: analytics.reports.build (build and save) and analytics.reports.share (share with roles),
-- for System Admins and the HR Admin template (answer 3075).
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "report_definitions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "shared_role_ids" UUID[] NOT NULL DEFAULT '{}',
    "status" VARCHAR(10) NOT NULL DEFAULT 'active',
    "current_version" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_definitions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "report_definitions_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "report_definitions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "report_definitions_status_check" CHECK ("status" IN ('active', 'retired'))
);
CREATE INDEX "report_definitions_owner_idx" ON "report_definitions" ("organization_id", "owner_user_id");
CREATE INDEX "report_definitions_shared_idx" ON "report_definitions" USING GIN ("shared_role_ids");

CREATE TABLE "report_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "plan" JSONB NOT NULL,
    "metric_versions" JSONB NOT NULL DEFAULT '{}',
    "saved_by" UUID NOT NULL,
    "saved_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "report_versions_key" UNIQUE ("organization_id", "report_id", "version"),
    CONSTRAINT "report_versions_report_fkey" FOREIGN KEY ("organization_id", "report_id") REFERENCES "report_definitions"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "report_versions_version_check" CHECK ("version" >= 1)
);

-- A saved version is history: never changed (a change is a new version).
CREATE FUNCTION report_versions_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A saved report version cannot change.';
END $$;
CREATE TRIGGER report_versions_no_update BEFORE UPDATE ON "report_versions" FOR EACH ROW EXECUTE FUNCTION report_versions_frozen();

ALTER TABLE "report_definitions" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "report_definitions"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "report_definitions" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

ALTER TABLE "report_versions" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "report_versions"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "report_versions" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'analytics.reports.build', 'Build and save reports on the metric layer'),
  (gen_random_uuid(), 'analytics.reports.share', 'Share saved reports with roles')
ON CONFLICT DO NOTHING;
INSERT INTO "role_permissions" ("role", "permission_id")
SELECT 'org_admin', p."id" FROM "permissions" p WHERE p."key" IN ('analytics.reports.build', 'analytics.reports.share')
ON CONFLICT DO NOTHING;
