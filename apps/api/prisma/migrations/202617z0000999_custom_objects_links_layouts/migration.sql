-- Item 103 part 2 (custom objects; design note custom-objects-design.md §1, §2 and §5): links from a record to a record
-- of another object of the same company and to its files (`custom_record_links`, for reverse lists, "restrict" on delete
-- and the file checks), and the page layouts per object and device (PLT-23: sections, order, hidden and locked fields).
-- Both are the company's tables (forced row-level security) and YukthiX support never reads them.
CREATE TABLE "custom_record_links" (
    "organization_id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "field_key" VARCHAR(40) NOT NULL,
    "to_type" VARCHAR(10) NOT NULL,
    "to_id" UUID NOT NULL,
    CONSTRAINT "custom_record_links_pkey" PRIMARY KEY ("organization_id", "record_id", "field_key", "to_id"),
    CONSTRAINT "custom_record_links_record_fkey" FOREIGN KEY ("organization_id", "record_id") REFERENCES "custom_records"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_record_links_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_record_links_type_check" CHECK ("to_type" IN ('record', 'file'))
);
CREATE INDEX "custom_record_links_to_idx" ON "custom_record_links" ("organization_id", "to_type", "to_id");
-- A file belongs to one record only (a file id cannot be attached to two records).
CREATE UNIQUE INDEX "custom_record_links_file_key" ON "custom_record_links" ("organization_id", "to_id") WHERE "to_type" = 'file';

CREATE TABLE "custom_object_layouts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "object_id" UUID NOT NULL,
    "device" VARCHAR(8) NOT NULL,
    "sections" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "custom_object_layouts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_object_layouts_object_device_key" UNIQUE ("organization_id", "object_id", "device"),
    CONSTRAINT "custom_object_layouts_object_fkey" FOREIGN KEY ("organization_id", "object_id") REFERENCES "custom_objects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_layouts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_layouts_device_check" CHECK ("device" IN ('desk', 'phone'))
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['custom_record_links', 'custom_object_layouts']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I
         USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
         WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))', t);
    EXECUTE format('CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE
         USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL)', t);
  END LOOP;
END $$;
