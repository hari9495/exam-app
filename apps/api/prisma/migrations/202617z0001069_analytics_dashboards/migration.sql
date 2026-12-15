-- Answer 3336 (ANL-01, ANL-03): saved analytics dashboards. A dashboard is a name, its owner and its widgets: each widget
-- is a governed-metric query (metric, split, filter, period, chart), never a figure. Every viewer runs the widgets with
-- their own scope and field access. Sharing is with people or company roles who hold every widget's metric key (checked
-- by the API); a role may take it as its home dashboard. Forced RLS, excluded from support sessions.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "analytics_dashboards" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "widgets" JSONB NOT NULL DEFAULT '[]',
    "filters" JSONB NOT NULL DEFAULT '{}',
    "shared_user_ids" UUID[] NOT NULL DEFAULT '{}',
    "shared_role_ids" UUID[] NOT NULL DEFAULT '{}',
    "home_role_ids" UUID[] NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "analytics_dashboards_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "analytics_dashboards_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "analytics_dashboards_widgets_check" CHECK (jsonb_typeof("widgets") = 'array' AND jsonb_array_length("widgets") <= 24),
    CONSTRAINT "analytics_dashboards_home_check" CHECK ("home_role_ids" <@ "shared_role_ids")
);
CREATE INDEX "analytics_dashboards_owner_idx" ON "analytics_dashboards" ("organization_id", "owner_user_id");
CREATE INDEX "analytics_dashboards_users_idx" ON "analytics_dashboards" USING GIN ("shared_user_ids");
CREATE INDEX "analytics_dashboards_roles_idx" ON "analytics_dashboards" USING GIN ("shared_role_ids");

ALTER TABLE "analytics_dashboards" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "analytics_dashboards"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "analytics_dashboards" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
