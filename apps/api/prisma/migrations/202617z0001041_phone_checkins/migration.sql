-- Phone check-in (answers 3221, 3222): the laptop shows a QR code with a short-lived, single-use token bound to the
-- invitation; the phone's browser takes a selfie, the ID front and back, and 4 room photos. The ID photos are transient:
-- paths kept here only while the check is open, dropped on the decision, on abandon and on timeout. The review itself
-- waits in the ID review queue (source 'phone'); a reviewer may ask the candidate to take the photos again ('retake').
-- The company setting asmt.id_check (off | person | required) is the default; a test may choose its own (exams.id_check).
SELECT set_config('app.is_super_admin', 'on', true);

ALTER TABLE "id_reviews" DROP CONSTRAINT "id_reviews_source_check";
ALTER TABLE "id_reviews" ADD CONSTRAINT "id_reviews_source_check" CHECK ("source" IN ('manual', 'phone'));
ALTER TABLE "id_reviews" DROP CONSTRAINT "id_reviews_status_check";
ALTER TABLE "id_reviews" ADD CONSTRAINT "id_reviews_status_check" CHECK ("status" IN ('pending', 'refusal_proposed', 'cleared', 'refused', 'retake'));

ALTER TABLE "exams" ADD COLUMN "id_check" VARCHAR(10);
ALTER TABLE "exams" ADD CONSTRAINT "exams_id_check_check" CHECK ("id_check" IS NULL OR "id_check" IN ('off', 'person', 'required'));

CREATE TABLE "phone_checkins" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    -- sha256 of the QR token (the token itself is never stored); single use: opened_at is set once.
    "token_hash" CHAR(64) NOT NULL,
    -- sha256 of the key the phone gets when it opens the code; every upload carries it.
    "key_hash" CHAR(64),
    "status" VARCHAR(10) NOT NULL DEFAULT 'waiting',
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "opened_at" TIMESTAMPTZ(3),
    "done_at" TIMESTAMPTZ(3),
    "id_front_path" VARCHAR(1000),
    "id_back_path" VARCHAR(1000),
    "selfie_path" VARCHAR(1000),
    "room_paths" VARCHAR(1000)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(1000)[],
    "id_review_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "phone_checkins_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "phone_checkins_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "phone_checkins_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE CASCADE,
    CONSTRAINT "phone_checkins_id_review_id_fkey" FOREIGN KEY ("id_review_id") REFERENCES "id_reviews"("id") ON DELETE SET NULL,
    CONSTRAINT "phone_checkins_status_check" CHECK ("status" IN ('waiting', 'opened', 'done', 'abandoned')),
    CONSTRAINT "phone_checkins_room_check" CHECK (cardinality("room_paths") <= 4)
);
CREATE UNIQUE INDEX "phone_checkins_token_hash_key" ON "phone_checkins" ("token_hash");
CREATE INDEX "phone_checkins_invitation_idx" ON "phone_checkins" ("invitation_id", "created_at");
CREATE INDEX "phone_checkins_review_idx" ON "phone_checkins" ("id_review_id");
CREATE INDEX "phone_checkins_sweep_idx" ON "phone_checkins" ("status", "expires_at");

ALTER TABLE "phone_checkins" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "phone_checkins" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "phone_checkins" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "phone_checkins" FROM app_runtime;
