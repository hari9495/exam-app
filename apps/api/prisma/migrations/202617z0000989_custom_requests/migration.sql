-- Platform tools group 1 part 2: a request made with a company's own request type. It keeps the version it was made
-- with (the foreign key pins the published version, which never changes). Answers are split by P02 data class: the
-- Sensitive (personal) ones are kept apart and shown only to the person, the one who raised it and those who may see
-- the person's personal data; approvers see the rest. Files answered on the form are ids of the upload pipeline's
-- files (scanned before anyone opens them). Its approval is the workflow request (wf_requests) it points to.
CREATE TABLE "custom_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "person_id" UUID NOT NULL,
    "requester_user_id" UUID,
    "raised_by_user_id" UUID NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "sensitive_answers" JSONB NOT NULL DEFAULT '{}',
    "wf_request_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "custom_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_requests_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "custom_requests_version_fkey" FOREIGN KEY ("organization_id", "type_id", "version") REFERENCES "request_type_versions"("organization_id", "type_id", "version") ON DELETE CASCADE,
    CONSTRAINT "custom_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "custom_requests_type_idx" ON "custom_requests" ("organization_id", "type_id", "created_at");
CREATE INDEX "custom_requests_person_idx" ON "custom_requests" ("organization_id", "person_id", "created_at");

ALTER TABLE "custom_requests" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_requests"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "custom_requests" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
