-- Founder answers 3189-3203 (8 Dec 2026, "fix the bugs first"): proctoring privacy fixes.

-- 1. The candidate's agreement to monitoring is a candidate_consents row (purpose 'proctoring') with the notice version
--    the candidate read, not only attempts.consent_at. The attempt points at it; the webcam and screen AI reviews run
--    only while it is there and not withdrawn.
ALTER TABLE "consent_notices" DROP CONSTRAINT "consent_notices_purpose_check";
ALTER TABLE "consent_notices" ADD CONSTRAINT "consent_notices_purpose_check" CHECK ("purpose" IN ('application', 'talent_pool', 'proctoring'));
ALTER TABLE "candidate_consents" DROP CONSTRAINT "candidate_consents_purpose_check";
ALTER TABLE "candidate_consents" ADD CONSTRAINT "candidate_consents_purpose_check" CHECK ("purpose" IN ('application', 'talent_pool', 'proctoring'));
ALTER TABLE "attempts" ADD COLUMN "proctoring_consent_id" UUID;
-- NOT VALID then VALIDATE: adding the key does not hold a long lock on attempts while existing rows are checked.
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_proctoring_consent_fkey" FOREIGN KEY ("proctoring_consent_id") REFERENCES "candidate_consents"("id") ON DELETE SET NULL NOT VALID;
ALTER TABLE "attempts" VALIDATE CONSTRAINT "attempts_proctoring_consent_fkey";

-- 2. Attempts, proctoring events and face enrolments (pictures, screenshots, face data) are never read or changed
--    inside a support session, like every other candidate evidence table (organization_id is already NOT NULL on both
--    evidence tables since 202617z0000301).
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
