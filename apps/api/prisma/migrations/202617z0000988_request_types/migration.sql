-- Platform tools group 1 part 1 (PLT-24): company-defined request types. A type is a P18 form (sections of typed
-- fields and form rules, checked by the shared forms engine; data, never code), who may raise it, its risk and its
-- effect (part 1: the request is kept as a record). The draft is edited freely; Publish copies it into a numbered
-- version that never changes, so a request made with version 3 keeps version 3. The approval route lives in
-- approval_policies under 'custom.<type id>' (the approval policy editor, PLT-12).
CREATE TABLE "request_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(300),
    "risk" VARCHAR(10) NOT NULL DEFAULT 'normal',
    "raised_by" VARCHAR(12) NOT NULL DEFAULT 'self',
    "mobile" BOOLEAN NOT NULL DEFAULT true,
    "attachments" BOOLEAN NOT NULL DEFAULT false,
    "effect" VARCHAR(20) NOT NULL DEFAULT 'record',
    "draft" JSONB NOT NULL DEFAULT '{"sections":[],"rules":[]}',
    "status" VARCHAR(10) NOT NULL DEFAULT 'draft',
    "published_version" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "request_types_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "request_types_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "request_types_name_key" UNIQUE ("organization_id", "name"),
    CONSTRAINT "request_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "request_types_risk_check" CHECK ("risk" IN ('low', 'normal', 'high')),
    CONSTRAINT "request_types_raised_by_check" CHECK ("raised_by" IN ('self', 'self_proxy')),
    CONSTRAINT "request_types_effect_check" CHECK ("effect" IN ('record')),
    CONSTRAINT "request_types_status_check" CHECK ("status" IN ('draft', 'published', 'retired')),
    CONSTRAINT "request_types_published_check" CHECK (("status" = 'draft') = ("published_version" IS NULL))
);

CREATE TABLE "request_type_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "form" JSONB NOT NULL,
    "settings" JSONB NOT NULL,
    "published_by" UUID,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "request_type_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "request_type_versions_key" UNIQUE ("organization_id", "type_id", "version"),
    CONSTRAINT "request_type_versions_type_fkey" FOREIGN KEY ("organization_id", "type_id") REFERENCES "request_types"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "request_type_versions_version_check" CHECK ("version" >= 1)
);

-- A published version is history: it is never changed (a request keeps the version it was made with).
CREATE FUNCTION request_type_versions_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A published request type version cannot change.';
END $$;
CREATE TRIGGER request_type_versions_no_update BEFORE UPDATE ON "request_type_versions" FOR EACH ROW EXECUTE FUNCTION request_type_versions_frozen();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['request_types', 'request_type_versions']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
         WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))',
      t);
    EXECUTE format(
      'CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE
         USING ((SELECT app_support_session()) IS NULL)
         WITH CHECK ((SELECT app_support_session()) IS NULL)',
      t);
  END LOOP;
END $$;
