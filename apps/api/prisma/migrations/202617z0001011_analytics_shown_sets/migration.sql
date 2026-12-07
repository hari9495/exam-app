-- Report builder part 3 (differencing; report-builder-design.md §5.3): the people each figure result counted, per
-- viewer, so that two results whose counted people differ by fewer than analytics.min_group are never both shown (the
-- "all minus one person" trick). Each set is a fixed-size sketch of per-company keyed hashes of the employee ids
-- (256 buckets of a count and a hash sum), never the ids and never a value. Kept 30 days. Forced RLS, excluded from
-- support sessions, read and written by the report and metric services only.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "analytics_shown_sets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "plan_hash" VARCHAR(64) NOT NULL,
    "size" INTEGER NOT NULL,
    "sketch" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "analytics_shown_sets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "analytics_shown_sets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "analytics_shown_sets_viewer_idx" ON "analytics_shown_sets" ("organization_id", "user_id", "created_at");

ALTER TABLE "analytics_shown_sets" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "analytics_shown_sets"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "analytics_shown_sets" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
