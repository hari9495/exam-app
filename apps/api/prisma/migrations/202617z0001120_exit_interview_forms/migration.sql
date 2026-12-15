-- Answer 3308 (3): a company's own exit interview form, in versions. Version 1 is the starter form in the code; each
-- published change is the next version, kept unchanged, and an interview answers the version it was sent with.
CREATE TABLE "exit_interview_forms" (
    "organization_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "form" JSONB NOT NULL,
    "intro" VARCHAR(1000) NOT NULL,
    "thanks" VARCHAR(1000) NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exit_interview_forms_pkey" PRIMARY KEY ("organization_id", "version"),
    CONSTRAINT "exit_interview_forms_version_check" CHECK ("version" >= 2)
);

ALTER TABLE "exit_interview_forms" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "exit_interview_forms"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "exit_interview_forms" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "exit_interview_forms" FROM app_runtime;
