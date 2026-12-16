-- Answer 3327: up to 2 extra signers in a fixed order set on the template (company setting, off by default), after the
-- company signs and the person accepts. HR names each at issue; each gets an email link only when the one before has
-- signed, and signs with "I accept" plus an email one-time code. Each signature is added to the sealed acceptance
-- copy's certificate page (the issued file is never touched); the letter is final only when all have signed. A decline
-- stops it. The details are kept only with the letter (same retention and erasure; dropped with the company).
ALTER TABLE "letter_templates" ADD COLUMN "cosigner_roles" VARCHAR(60)[] NOT NULL DEFAULT '{}';
ALTER TABLE "letter_templates" ADD CONSTRAINT "letter_templates_cosigner_roles_check" CHECK (cardinality("cosigner_roles") <= 2);

ALTER TABLE "letter_issues" ADD COLUMN "final_file_id" UUID;
ALTER TABLE "letter_issues" ADD COLUMN "completed_at" TIMESTAMPTZ(3);
ALTER TABLE "letter_issues" ADD CONSTRAINT "letter_issues_final_fkey" FOREIGN KEY ("organization_id", "final_file_id") REFERENCES "files"("organization_id", "id");

CREATE OR REPLACE FUNCTION letter_issues_final_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.completed_at IS NOT NULL AND (NEW.final_file_id IS DISTINCT FROM OLD.final_file_id OR NEW.completed_at IS DISTINCT FROM OLD.completed_at) THEN
    RAISE EXCEPTION 'A letter signed by everyone is final' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER letter_issues_final_once BEFORE UPDATE OF "final_file_id", "completed_at" ON "letter_issues" FOR EACH ROW EXECUTE FUNCTION letter_issues_final_once();

CREATE TABLE "letter_cosigners" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "letter_issue_id" UUID NOT NULL,
    "step" SMALLINT NOT NULL,
    "role_label" VARCHAR(60) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "mobile" VARCHAR(20),
    "status" VARCHAR(10) NOT NULL DEFAULT 'waiting',
    "token_hash" CHAR(64),
    "opened_at" TIMESTAMPTZ(3),
    "reminded_at" TIMESTAMPTZ(3),
    "evidence" JSONB,
    "file_id" UUID,
    "decline_reason" VARCHAR(500),
    "signed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "letter_cosigners_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "letter_cosigners_step_key" UNIQUE ("organization_id", "letter_issue_id", "step"),
    CONSTRAINT "letter_cosigners_token_key" UNIQUE ("token_hash"),
    CONSTRAINT "letter_cosigners_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "letter_cosigners_letter_fkey" FOREIGN KEY ("organization_id", "letter_issue_id") REFERENCES "letter_issues"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "letter_cosigners_file_fkey" FOREIGN KEY ("organization_id", "file_id") REFERENCES "files"("organization_id", "id"),
    CONSTRAINT "letter_cosigners_step_check" CHECK ("step" BETWEEN 1 AND 2),
    CONSTRAINT "letter_cosigners_status_check" CHECK ("status" IN ('waiting', 'open', 'signed', 'declined', 'cancelled')),
    CONSTRAINT "letter_cosigners_open_check" CHECK ("status" <> 'open' OR "token_hash" IS NOT NULL),
    CONSTRAINT "letter_cosigners_signed_check" CHECK ("status" <> 'signed' OR ("signed_at" IS NOT NULL AND "evidence" IS NOT NULL AND "file_id" IS NOT NULL))
);

-- A signature or a decline is final.
CREATE FUNCTION letter_cosigners_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IN ('signed', 'declined', 'cancelled') AND ROW(NEW.status, NEW.evidence, NEW.file_id, NEW.signed_at, NEW.decline_reason, NEW.name, NEW.email, NEW.role_label, NEW.step)
     IS DISTINCT FROM ROW(OLD.status, OLD.evidence, OLD.file_id, OLD.signed_at, OLD.decline_reason, OLD.name, OLD.email, OLD.role_label, OLD.step) THEN
    RAISE EXCEPTION 'A finished signing step never changes' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER letter_cosigners_guard BEFORE UPDATE ON "letter_cosigners" FOR EACH ROW EXECUTE FUNCTION letter_cosigners_guard();

ALTER TABLE "letter_cosigners" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "letter_cosigners"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
-- Like letters and signatures (P02 Q8): YukthiX support never reads them.
CREATE POLICY support_session_excluded ON "letter_cosigners" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE DELETE, TRUNCATE ON TABLE "letter_cosigners" FROM app_runtime;
