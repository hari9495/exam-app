-- Proctoring part 5 (answers 3176, 3192, 3196, 3198, 3201, 3202; proctoring-design.md §3.1, §3.5, §3.7): test centres,
-- their invigilators, the one shared portal_sessions table (invigilator is its first kind), and the desk check-in of a
-- booked candidate. A centre is a room with internet (3198): no centre server, no offline sync. No ID images are stored
-- (3196): the invigilator marks the ID seen, or admits or refuses with a reason.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "test_centres" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "address" VARCHAR(500) NOT NULL,
    "rooms" INTEGER NOT NULL DEFAULT 1,
    "seats" INTEGER NOT NULL,
    "network_notes" VARCHAR(1000),
    "archived_at" TIMESTAMPTZ(3),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "test_centres_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "test_centres_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "test_centres_rooms_check" CHECK ("rooms" BETWEEN 1 AND 200),
    CONSTRAINT "test_centres_seats_check" CHECK ("seats" BETWEEN 1 AND 5000)
);
CREATE UNIQUE INDEX "test_centres_name_key" ON "test_centres" ("organization_id", lower("name")) WHERE "archived_at" IS NULL;

CREATE TABLE "centre_invigilators" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "centre_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    -- Set when the invigilator is already a company user (3192: never made staff for this).
    "user_id" UUID,
    "removed_at" TIMESTAMPTZ(3),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "centre_invigilators_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "centre_invigilators_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "centre_invigilators_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "test_centres"("id") ON DELETE CASCADE,
    CONSTRAINT "centre_invigilators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE UNIQUE INDEX "centre_invigilators_email_key" ON "centre_invigilators" ("centre_id", lower("email")) WHERE "removed_at" IS NULL;
CREATE INDEX "centre_invigilators_email_idx" ON "centre_invigilators" ("organization_id", lower("email"));

-- Answers 3176 and 3192: ONE portal session table for every outside portal; each portal adds its kind to the check.
CREATE TABLE "portal_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    -- What the session reaches: for an invigilator, the centre_invigilators row.
    "subject_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "portal_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "portal_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "portal_sessions_kind_check" CHECK ("kind" IN ('invigilator'))
);
CREATE UNIQUE INDEX "portal_sessions_token_key" ON "portal_sessions" ("token_hash");
CREATE INDEX "portal_sessions_subject_idx" ON "portal_sessions" ("kind", "subject_id");

-- A slot may be at a centre (part 5); "place" stays for a one-off place.
ALTER TABLE "assessment_slots" ADD COLUMN "centre_id" UUID;
ALTER TABLE "assessment_slots" ADD CONSTRAINT "assessment_slots_centre_id_fkey" FOREIGN KEY ("centre_id") REFERENCES "test_centres"("id") ON DELETE SET NULL;
CREATE INDEX "assessment_slots_centre_idx" ON "assessment_slots" ("centre_id", "starts_at");

-- The desk check-in of one booking: attendance, seat, and the photo ID decision (no image).
CREATE TABLE "slot_checkins" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "status" VARCHAR(8),
    "seat" VARCHAR(12),
    -- seen: ID matched. admitted: admitted with a reason despite a doubt. refused: not admitted, with a reason.
    "id_check" VARCHAR(10),
    "id_reason" VARCHAR(500),
    "id_by" UUID,
    "id_at" TIMESTAMPTZ(3),
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "slot_checkins_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "slot_checkins_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "slot_checkins_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "slot_bookings"("id") ON DELETE CASCADE,
    CONSTRAINT "slot_checkins_status_check" CHECK ("status" IS NULL OR "status" IN ('present', 'late', 'absent')),
    CONSTRAINT "slot_checkins_id_check" CHECK ("id_check" IS NULL OR "id_check" IN ('seen', 'admitted', 'refused')),
    -- Admitting despite a doubt, or refusing, always carries the reason.
    CONSTRAINT "slot_checkins_reason_check" CHECK ("id_check" IS NULL OR "id_check" = 'seen' OR length(btrim("id_reason")) >= 10)
);
CREATE UNIQUE INDEX "slot_checkins_booking_key" ON "slot_checkins" ("booking_id");

ALTER TABLE "test_centres" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "test_centres" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "test_centres" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "test_centres" FROM app_runtime;

ALTER TABLE "centre_invigilators" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "centre_invigilators" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "centre_invigilators" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "centre_invigilators" FROM app_runtime;

ALTER TABLE "portal_sessions" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "portal_sessions" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "portal_sessions" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "portal_sessions" FROM app_runtime;

ALTER TABLE "slot_checkins" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "slot_checkins" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "slot_checkins" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "slot_checkins" FROM app_runtime;
