-- Answer 3310 (8): one company list of tags, shared by help articles, courses, policies and company documents.
CREATE TABLE "content_tags" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "content_tags_pkey" PRIMARY KEY ("id")
);
-- One tag per name in a company, whatever the case.
CREATE UNIQUE INDEX "content_tags_name_key" ON "content_tags"("organization_id", lower("name"));

CREATE TABLE "content_tag_links" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "ref_id" UUID NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "content_tag_links_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "content_tag_links_kind_check" CHECK ("kind" IN ('article', 'course', 'policy', 'document')),
    CONSTRAINT "content_tag_links_tag_fkey" FOREIGN KEY ("tag_id") REFERENCES "content_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "content_tag_links_key" ON "content_tag_links"("tag_id", "kind", "ref_id");
CREATE INDEX "content_tag_links_ref_idx" ON "content_tag_links"("organization_id", "kind", "ref_id");

ALTER TABLE "content_tags" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "content_tags"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "content_tags" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY portal_none ON "content_tags" AS RESTRICTIVE FOR SELECT USING (app_portal_person() IS NULL);

ALTER TABLE "content_tag_links" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "content_tag_links"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "content_tag_links" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY portal_none ON "content_tag_links" AS RESTRICTIVE FOR SELECT USING (app_portal_person() IS NULL);
