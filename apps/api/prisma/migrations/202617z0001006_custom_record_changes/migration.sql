-- Custom objects part 3: field-by-field record history. One row per add or change, with each changed field's old and new
-- value for Public, Internal and Personal fields only. Confidential and Special fields record "changed" and never a
-- value (their values stay in the record's protected store). Every read is redacted again for the viewer.
CREATE TABLE "custom_record_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "object_id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changed_by" UUID,
    "via" VARCHAR(8) NOT NULL DEFAULT 'ui',
    "changes" JSONB NOT NULL DEFAULT '[]',
    CONSTRAINT "custom_record_changes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_record_changes_record_fkey" FOREIGN KEY ("organization_id", "record_id") REFERENCES "custom_records"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_record_changes_object_fkey" FOREIGN KEY ("organization_id", "object_id") REFERENCES "custom_objects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_record_changes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_record_changes_via_check" CHECK ("via" IN ('ui', 'api', 'import')),
    CONSTRAINT "custom_record_changes_changes_check" CHECK (jsonb_typeof("changes") = 'array' AND jsonb_array_length("changes") <= 200)
);
CREATE INDEX "custom_record_changes_record_idx" ON "custom_record_changes" ("organization_id", "record_id", "changed_at" DESC);

ALTER TABLE "custom_record_changes" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_record_changes"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "custom_record_changes" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
