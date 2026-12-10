-- W-021. YX-SECOPS-05: the vulnerability register with its fix-by dates. YX-SECOPS-09: the sub-processor register
-- (published; changes announced 30 days ahead). YX-SEC-28: versioned legal documents and the append-only acceptances.

-- YX-SECOPS-05: YukthiX's own register (staff only). due_at = triaged_at + the SLA of the severity, set by the app.
CREATE TABLE "platform_vulnerabilities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" VARCHAR(200) NOT NULL,
    "severity" VARCHAR(8) NOT NULL,
    "source" VARCHAR(12) NOT NULL,
    "triaged_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'open',
    "closed_at" TIMESTAMPTZ(3),
    "note" VARCHAR(1000),
    "recorded_by" UUID NOT NULL,
    "closed_by" UUID,
    CONSTRAINT "platform_vulnerabilities_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "platform_vulnerabilities_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id"),
    CONSTRAINT "platform_vulnerabilities_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "users"("id"),
    CONSTRAINT "platform_vulnerabilities_title_check" CHECK (char_length(btrim("title")) BETWEEN 3 AND 200),
    CONSTRAINT "platform_vulnerabilities_severity_check" CHECK ("severity" IN ('critical', 'high', 'medium', 'low')),
    CONSTRAINT "platform_vulnerabilities_source_check" CHECK ("source" IN ('scan', 'pen_test', 'dependency', 'report', 'other')),
    CONSTRAINT "platform_vulnerabilities_status_check" CHECK ("status" IN ('open', 'fixed', 'accepted')),
    CONSTRAINT "platform_vulnerabilities_closed_check" CHECK (("status" = 'open') = ("closed_at" IS NULL) AND ("status" = 'open') = ("closed_by" IS NULL)),
    CONSTRAINT "platform_vulnerabilities_accepted_note_check" CHECK ("status" <> 'accepted' OR char_length(btrim(coalesce("note", ''))) >= 10)
);
CREATE INDEX "platform_vulnerabilities_open_idx" ON "platform_vulnerabilities" ("status", "due_at");
ALTER TABLE "platform_vulnerabilities" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_vulnerabilities_platform ON "platform_vulnerabilities" FOR ALL USING ((SELECT app_is_super_admin())) WITH CHECK ((SELECT app_is_super_admin()));

-- YX-SECOPS-09: the sub-processors YukthiX uses. A new one, or one taken off, takes effect at least 30 days after it is
-- announced (the app enforces this and tells every company's System Admins); the list is public.
CREATE TABLE "platform_sub_processors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "purpose" VARCHAR(300) NOT NULL,
    "location" VARCHAR(120) NOT NULL,
    "data_categories" VARCHAR(300) NOT NULL,
    "assessed_on" DATE NOT NULL,
    "next_review_on" DATE NOT NULL,
    "announced_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_on" DATE NOT NULL,
    "removal_announced_at" TIMESTAMPTZ(3),
    "removed_on" DATE,
    "recorded_by" UUID NOT NULL,
    CONSTRAINT "platform_sub_processors_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "platform_sub_processors_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id"),
    CONSTRAINT "platform_sub_processors_name_check" CHECK (char_length(btrim("name")) BETWEEN 2 AND 120),
    CONSTRAINT "platform_sub_processors_review_check" CHECK ("next_review_on" > "assessed_on" AND "next_review_on" <= "assessed_on" + 366),
    CONSTRAINT "platform_sub_processors_removed_check" CHECK (("removed_on" IS NULL) = ("removal_announced_at" IS NULL) AND ("removed_on" IS NULL OR "removed_on" >= "effective_on"))
);
CREATE UNIQUE INDEX "platform_sub_processors_name_key" ON "platform_sub_processors" (lower("name")) WHERE "removed_on" IS NULL;
ALTER TABLE "platform_sub_processors" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_sub_processors_platform ON "platform_sub_processors" FOR ALL USING ((SELECT app_is_super_admin())) WITH CHECK ((SELECT app_is_super_admin()));

-- YX-SEC-28: legal documents, versioned per kind and locale. organization_id NULL = YukthiX's own (terms, privacy notice),
-- readable by every company; a company's own documents are tenant data. A published version never changes.
CREATE TABLE "legal_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "kind" VARCHAR(30) NOT NULL,
    "locale" VARCHAR(10) NOT NULL DEFAULT 'en',
    "version" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "material" BOOLEAN NOT NULL,
    "placeholder" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_by" UUID,
    CONSTRAINT "legal_documents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "legal_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id"),
    CONSTRAINT "legal_documents_kind_check" CHECK ("kind" IN ('terms', 'privacy_notice', 'acceptable_use', 'employee_privacy_notice')),
    CONSTRAINT "legal_documents_version_check" CHECK ("version" >= 1),
    CONSTRAINT "legal_documents_body_check" CHECK (char_length("body") BETWEEN 20 AND 200000),
    CONSTRAINT "legal_documents_first_material_check" CHECK ("version" > 1 OR "material")
);
CREATE UNIQUE INDEX "legal_documents_version_key" ON "legal_documents" (coalesce("organization_id", '00000000-0000-0000-0000-000000000000'::uuid), "kind", "locale", "version");
ALTER TABLE "legal_documents" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "legal_documents"
  USING ("organization_id" IS NULL OR "organization_id" = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK ("organization_id" = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "legal_documents" FROM app_runtime;

-- YX-SEC-28: every acceptance, acknowledgement and withdrawal, append-only (never changed or deleted by the app).
CREATE TABLE "legal_acceptances" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "action" VARCHAR(14) NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_hash" VARCHAR(64),
    "user_agent" VARCHAR(300),
    CONSTRAINT "legal_acceptances_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "legal_acceptances_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id"),
    CONSTRAINT "legal_acceptances_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "legal_documents"("id"),
    CONSTRAINT "legal_acceptances_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id"),
    CONSTRAINT "legal_acceptances_action_check" CHECK ("action" IN ('accepted', 'acknowledged', 'withdrawn'))
);
CREATE INDEX "legal_acceptances_user_idx" ON "legal_acceptances" ("organization_id", "user_id", "document_id");
ALTER TABLE "legal_acceptances" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "legal_acceptances"
  USING ("organization_id" = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK ("organization_id" = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "legal_acceptances" FROM app_runtime;

-- YX-SEC-28: PLACEHOLDER texts so the mechanism runs end to end; the lawyer writes the real ones (APX-G), published as
-- version 2 (material), which asks everyone to accept again. Inserted as the platform (forced RLS; set_config, never a
-- FORCE RLS toggle), local to this migration's transaction.
SELECT set_config('app.is_super_admin', 'on', true);
INSERT INTO "legal_documents" ("organization_id", "kind", "locale", "version", "title", "body", "material", "placeholder") VALUES
  (NULL, 'terms', 'en', 1, 'YukthiX terms of use (placeholder)', 'PLACEHOLDER: not legal text. The lawyer writes the YukthiX terms of use (APX-G G-01). Until then this placeholder stands in so acceptance can be recorded and tested.', true, true),
  (NULL, 'privacy_notice', 'en', 1, 'YukthiX privacy notice (placeholder)', 'PLACEHOLDER: not legal text. The lawyer writes the YukthiX privacy notice (APX-G G-02). Until then this placeholder stands in so acknowledgement can be recorded and tested.', true, true);
