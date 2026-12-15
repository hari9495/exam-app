-- Custom objects part 3 (PLT-26): saved list views. A view keeps a search, a filter, a sort and the columns shown; it
-- never widens what the list shows (the list checks scope and field access on every read). Shared views are made by
-- a System Admin; everyone else keeps their own (up to 20 per object).
CREATE TABLE "custom_object_views" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "object_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "query" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "custom_object_views_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_object_views_name_key" UNIQUE ("organization_id", "object_id", "user_id", "name"),
    CONSTRAINT "custom_object_views_object_fkey" FOREIGN KEY ("organization_id", "object_id") REFERENCES "custom_objects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_views_user_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_views_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_views_query_check" CHECK (jsonb_typeof("query") = 'object' AND pg_column_size("query") <= 4096)
);

ALTER TABLE "custom_object_views" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_object_views"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "custom_object_views" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
