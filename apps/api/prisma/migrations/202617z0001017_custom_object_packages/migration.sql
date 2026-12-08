-- Item 103 part 6 (PLT-25, design note custom-objects-design.md section 5 "Packages"): a versioned JSON bundle of
-- object definitions (never records) added to a company as a package. One System Admin asks for promotion; a second
-- one promotes it (maker-checker): the objects' drafts are written, then published as any other. Kept for the audit
-- trail (no DELETE for the app role); the company's deletion removes them with the company.
CREATE TABLE "custom_object_packages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "package_version" VARCHAR(30) NOT NULL,
    "bundle" JSONB NOT NULL,
    "checksum" CHAR(64) NOT NULL,
    "objects" SMALLINT NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'uploaded',
    "uploaded_by" UUID,
    "uploaded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requested_by" UUID,
    "requested_at" TIMESTAMPTZ(3),
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "result" JSONB,

    CONSTRAINT "custom_object_packages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_object_packages_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "custom_object_packages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_packages_status_check" CHECK ("status" IN ('uploaded', 'requested', 'promoted', 'declined')),
    CONSTRAINT "custom_object_packages_objects_check" CHECK ("objects" BETWEEN 1 AND 30),
    -- The second person: whoever promotes is neither the one who asked nor the one who added the package.
    CONSTRAINT "custom_object_packages_maker_checker" CHECK ("status" <> 'promoted' OR ("decided_by" IS NOT NULL AND "decided_by" IS DISTINCT FROM "requested_by" AND "decided_by" IS DISTINCT FROM "uploaded_by"))
);
CREATE INDEX "custom_object_packages_org_idx" ON "custom_object_packages" ("organization_id", "uploaded_at" DESC);

ALTER TABLE "custom_object_packages" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_object_packages"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "custom_object_packages" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE DELETE, TRUNCATE ON TABLE "custom_object_packages" FROM app_runtime;
