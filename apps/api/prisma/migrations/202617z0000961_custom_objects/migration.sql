-- Plan group 2, item 103, part 1 (custom objects; design note custom-objects-design.md, founder answers 3037, 3072,
-- 3073): a company's own objects in ONE generic table with JSONB, never DDL at run time. Definitions are drafted and
-- published as frozen versions; records keep Public, Internal and Personal values in `data` and Confidential and
-- Special ones apart in `protected` (Special encrypted, never indexed or searched). Every table is the company's
-- (forced row-level security) and YukthiX support never reads it.
CREATE TABLE "custom_objects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "key" VARCHAR(40) NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "plural_label" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500),
    "scope_model" VARCHAR(16) NOT NULL DEFAULT 'entity',
    "person_field" VARCHAR(40),
    "title_field" VARCHAR(40),
    "self_service" BOOLEAN NOT NULL DEFAULT false,
    "status" VARCHAR(10) NOT NULL DEFAULT 'draft',
    "published_version" INTEGER,
    "draft" JSONB NOT NULL DEFAULT '{"sections":[],"rules":[]}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "custom_objects_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_objects_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "custom_objects_org_key_key" UNIQUE ("organization_id", "key"),
    CONSTRAINT "custom_objects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_objects_key_check" CHECK ("key" ~ '^[a-z][a-z0-9_]{1,39}$'),
    CONSTRAINT "custom_objects_scope_check" CHECK ("scope_model" IN ('follows_person', 'owner', 'entity', 'restricted')),
    CONSTRAINT "custom_objects_status_check" CHECK ("status" IN ('draft', 'active', 'retired'))
);

CREATE TABLE "custom_object_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "object_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "definition" JSONB NOT NULL,
    "published_by" UUID,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "custom_object_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_object_versions_object_version_key" UNIQUE ("object_id", "version"),
    CONSTRAINT "custom_object_versions_object_fkey" FOREIGN KEY ("organization_id", "object_id") REFERENCES "custom_objects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_versions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- A published version is frozen (as request_type_versions).
CREATE FUNCTION custom_object_versions_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a published object version never changes' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER "custom_object_versions_frozen" BEFORE UPDATE ON "custom_object_versions" FOR EACH ROW EXECUTE FUNCTION custom_object_versions_frozen();

CREATE TABLE "custom_object_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "object_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "added_by" UUID,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "custom_object_members_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_object_members_key" UNIQUE ("organization_id", "object_id", "user_id"),
    CONSTRAINT "custom_object_members_object_fkey" FOREIGN KEY ("organization_id", "object_id") REFERENCES "custom_objects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "custom_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "object_id" UUID NOT NULL,
    "schema_version" INTEGER NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "protected" JSONB NOT NULL DEFAULT '{}',
    "title" VARCHAR(200),
    "person_id" UUID,
    "owner_user_id" UUID,
    "legal_entity_id" UUID,
    "location_id" UUID,
    "department_id" UUID,
    "idx_text1" VARCHAR(200),
    "idx_text2" VARCHAR(200),
    "idx_num1" NUMERIC(18, 4),
    "idx_date1" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),
    CONSTRAINT "custom_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_records_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "custom_records_object_fkey" FOREIGN KEY ("organization_id", "object_id") REFERENCES "custom_objects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_records_size_check" CHECK (pg_column_size("data") + pg_column_size("protected") <= 65536)
);
CREATE INDEX "custom_records_updated_idx" ON "custom_records" ("organization_id", "object_id", "updated_at" DESC) WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_person_idx" ON "custom_records" ("organization_id", "object_id", "person_id") WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_place_idx" ON "custom_records" ("organization_id", "object_id", "legal_entity_id", "location_id") WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_owner_idx" ON "custom_records" ("organization_id", "object_id", "owner_user_id") WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_text1_idx" ON "custom_records" ("organization_id", "object_id", "idx_text1") WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_text2_idx" ON "custom_records" ("organization_id", "object_id", "idx_text2") WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_num1_idx" ON "custom_records" ("organization_id", "object_id", "idx_num1") WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_date1_idx" ON "custom_records" ("organization_id", "object_id", "idx_date1") WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_title_idx" ON "custom_records" ("organization_id", "object_id", lower("title") text_pattern_ops) WHERE "deleted_at" IS NULL;
CREATE INDEX "custom_records_data_gin" ON "custom_records" USING GIN ("data" jsonb_path_ops);

-- Unique fields without per-object DDL: written in the record's transaction, so a race loses with a 409.
CREATE TABLE "custom_record_uniques" (
    "organization_id" UUID NOT NULL,
    "object_id" UUID NOT NULL,
    "field_key" VARCHAR(40) NOT NULL,
    "value_norm" VARCHAR(300) NOT NULL,
    "record_id" UUID NOT NULL,
    CONSTRAINT "custom_record_uniques_pkey" PRIMARY KEY ("organization_id", "object_id", "field_key", "value_norm"),
    CONSTRAINT "custom_record_uniques_record_fkey" FOREIGN KEY ("organization_id", "record_id") REFERENCES "custom_records"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_record_uniques_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "custom_record_uniques_record_idx" ON "custom_record_uniques" ("organization_id", "record_id");

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['custom_objects', 'custom_object_versions', 'custom_object_members', 'custom_records', 'custom_record_uniques']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I
         USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
         WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))', t);
    EXECUTE format('CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE
         USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL)', t);
  END LOOP;
END $$;
-- Versions are kept; records are soft-deleted (the purge sweep comes with part 5).
REVOKE DELETE, TRUNCATE ON TABLE "custom_object_versions" FROM app_runtime;
REVOKE DELETE, TRUNCATE ON TABLE "custom_records" FROM app_runtime;
