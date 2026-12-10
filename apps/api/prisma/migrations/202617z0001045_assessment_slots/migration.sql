-- Proctoring part 4 (answers 3197, 3201, 3202; proctoring-design.md §3.6, §3.7): bookable slots of a test and the
-- candidates' bookings. A booking takes a seat with one conditional update (booked < seats), so two candidates booking
-- the last seat at once never both get it. One live booking per invitation; a change frees the old seat in the same
-- transaction. A slot is online (place NULL) or at a named place (test centres come in part 5).
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "assessment_slots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "place" VARCHAR(120),
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "seats" INTEGER NOT NULL,
    "booked" INTEGER NOT NULL DEFAULT 0,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "assessment_slots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "assessment_slots_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "assessment_slots_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE,
    CONSTRAINT "assessment_slots_times_check" CHECK ("ends_at" > "starts_at"),
    CONSTRAINT "assessment_slots_seats_check" CHECK ("seats" BETWEEN 1 AND 5000),
    -- The seat count can never go past the seats, whatever the writer.
    CONSTRAINT "assessment_slots_booked_check" CHECK ("booked" >= 0 AND "booked" <= "seats")
);
CREATE INDEX "assessment_slots_week_idx" ON "assessment_slots" ("organization_id", "starts_at");
CREATE INDEX "assessment_slots_exam_idx" ON "assessment_slots" ("exam_id", "starts_at");

CREATE TABLE "slot_bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "slot_id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    -- booked: holds a seat. changed: the candidate moved to another slot. moved: the company moved it. cancelled: the
    -- slot was cancelled.
    "status" VARCHAR(12) NOT NULL DEFAULT 'booked',
    -- How many times this invitation has changed its slot (carried to the new booking), against the company's limit.
    "changes" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),
    CONSTRAINT "slot_bookings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "slot_bookings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "slot_bookings_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "assessment_slots"("id") ON DELETE CASCADE,
    CONSTRAINT "slot_bookings_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE CASCADE,
    CONSTRAINT "slot_bookings_status_check" CHECK ("status" IN ('booked', 'changed', 'moved', 'cancelled')),
    CONSTRAINT "slot_bookings_changes_check" CHECK ("changes" >= 0)
);
CREATE UNIQUE INDEX "slot_bookings_slot_invitation_key" ON "slot_bookings" ("slot_id", "invitation_id");
-- One live booking per invitation.
CREATE UNIQUE INDEX "slot_bookings_live_key" ON "slot_bookings" ("invitation_id") WHERE "status" = 'booked';
CREATE INDEX "slot_bookings_slot_idx" ON "slot_bookings" ("slot_id", "status");

ALTER TABLE "assessment_slots" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "assessment_slots" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "assessment_slots" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "assessment_slots" FROM app_runtime;

ALTER TABLE "slot_bookings" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "slot_bookings" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "slot_bookings" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "slot_bookings" FROM app_runtime;
