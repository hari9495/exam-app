-- Founder answers 3189-3203 (8 Dec 2026, "fix the bugs first"): proctoring privacy fixes.

-- 1. The candidate's agreement to monitoring is a candidate_consents row (purpose 'proctoring') with the notice version
--    the candidate read, not only attempts.consent_at. The attempt points at it; the webcam and screen AI reviews run
--    only while it is there and not withdrawn.
ALTER TABLE "consent_notices" DROP CONSTRAINT "consent_notices_purpose_check";
ALTER TABLE "consent_notices" ADD CONSTRAINT "consent_notices_purpose_check" CHECK ("purpose" IN ('application', 'talent_pool', 'proctoring'));
ALTER TABLE "candidate_consents" DROP CONSTRAINT "candidate_consents_purpose_check";
ALTER TABLE "candidate_consents" ADD CONSTRAINT "candidate_consents_purpose_check" CHECK ("purpose" IN ('application', 'talent_pool', 'proctoring'));
ALTER TABLE "attempts" ADD COLUMN "proctoring_consent_id" UUID;
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_proctoring_consent_fkey" FOREIGN KEY ("proctoring_consent_id") REFERENCES "candidate_consents"("id") ON DELETE SET NULL;

-- 2. Attempts, proctoring events and face enrolments (pictures, screenshots, face data) are never read or changed
--    inside a support session, like every other candidate evidence table. organization_id is checked for nulls first.
SELECT set_config('app.is_super_admin', 'on', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "proctoring_events" WHERE "organization_id" IS NULL) THEN
    RAISE EXCEPTION 'proctoring_events has rows without organization_id; fix them before this migration';
  END IF;
  IF EXISTS (SELECT 1 FROM "face_enrolments" WHERE "organization_id" IS NULL) THEN
    RAISE EXCEPTION 'face_enrolments has rows without organization_id; fix them before this migration';
  END IF;
END $$;
ALTER TABLE "proctoring_events" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "face_enrolments" ALTER COLUMN "organization_id" SET NOT NULL;
CREATE POLICY support_session_excluded ON "attempts" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY support_session_excluded ON "proctoring_events" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY support_session_excluded ON "face_enrolments" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

-- 3. Invitation tokens are kept only as their SHA-256 (hex); the link the candidate holds keeps working because the
--    sign-in hashes what it is given. invitations has forced RLS, so the rewrite runs as super admin (this
--    transaction only).
SELECT set_config('app.is_super_admin', 'on', true);
UPDATE "invitations" SET "token" = encode(sha256(convert_to("token", 'UTF8')), 'hex');
