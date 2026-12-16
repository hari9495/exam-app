-- Answer 3332 (2): web forms. A public link (or a website embed) that lets anyone, without signing in, send an entry for
-- a custom object record or a request type. The admin picks which of the target's fields show (never a lookup of
-- company data), writes the consent and privacy text (DPDP) and sets an end date or a response limit. Every entry lands
-- "to review"; HR accepts it (the real record is made through the records or requests service, as the reviewer) or
-- rejects it. Files are kept in the shared files pipeline (pending until the virus scanner calls them clean).
-- Forced RLS, excluded from support sessions.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "web_forms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "target_kind" VARCHAR(20) NOT NULL,
    "target_id" UUID NOT NULL,
    "field_keys" TEXT[] NOT NULL DEFAULT '{}',
    "consent_text" VARCHAR(1000) NOT NULL,
    "privacy_text" VARCHAR(4000) NOT NULL,
    "ends_on" DATE,
    "response_limit" INTEGER,
    "token" VARCHAR(64) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "web_forms_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "web_forms_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "web_forms_target_check" CHECK ("target_kind" IN ('object', 'request_type')),
    CONSTRAINT "web_forms_ends_check" CHECK ("ends_on" IS NOT NULL OR "response_limit" IS NOT NULL),
    CONSTRAINT "web_forms_limit_check" CHECK ("response_limit" IS NULL OR "response_limit" BETWEEN 1 AND 100000),
    CONSTRAINT "web_forms_fields_check" CHECK (cardinality("field_keys") BETWEEN 1 AND 60)
);
CREATE UNIQUE INDEX "web_forms_token_key" ON "web_forms" ("token");
CREATE INDEX "web_forms_org_idx" ON "web_forms" ("organization_id");

CREATE TABLE "web_form_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "form_id" UUID NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "file_ids" UUID[] NOT NULL DEFAULT '{}',
    "status" VARCHAR(12) NOT NULL DEFAULT 'to_review',
    "consent_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_hash" VARCHAR(64) NOT NULL,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "result_id" UUID,
    "reject_reason" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "web_form_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "web_form_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "web_form_entries_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "web_forms"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "web_form_entries_status_check" CHECK ("status" IN ('to_review', 'accepting', 'accepted', 'rejected'))
);
CREATE INDEX "web_form_entries_form_idx" ON "web_form_entries" ("organization_id", "form_id", "created_at");
CREATE INDEX "web_form_entries_status_idx" ON "web_form_entries" ("organization_id", "status");

ALTER TABLE "web_forms" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "web_forms"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "web_forms" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

ALTER TABLE "web_form_entries" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "web_form_entries"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "web_form_entries" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
