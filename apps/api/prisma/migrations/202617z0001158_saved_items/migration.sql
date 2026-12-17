-- Answer 3310 (4): a person's Saved list: help articles, policies and courses, for reading again later.
CREATE TABLE "saved_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "ref_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "saved_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "saved_items_kind_check" CHECK ("kind" IN ('article', 'policy', 'course'))
);
CREATE UNIQUE INDEX "saved_items_key" ON "saved_items"("user_id", "kind", "ref_id");
CREATE INDEX "saved_items_user_idx" ON "saved_items"("organization_id", "user_id", "created_at");

ALTER TABLE "saved_items" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "saved_items"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "saved_items" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY portal_none ON "saved_items" AS RESTRICTIVE FOR SELECT USING (app_portal_person() IS NULL);
