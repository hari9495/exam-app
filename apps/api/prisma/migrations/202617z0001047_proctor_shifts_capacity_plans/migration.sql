-- Proctoring part 6 (PRC-14, PRC-09; answers 3231, 3232): the company's own proctor shifts against its online slots, and
-- a drive's capacity plan (waves). No YukthiX proctor pool (3232: a paid service later). No approval step and nothing
-- blocked (3231): a plan above the platform threshold alerts YukthiX support (a staff notice, kind capacity_plan_over).
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "proctor_shifts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "slot_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "removed_at" TIMESTAMPTZ(3),
    "removed_by" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "proctor_shifts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "proctor_shifts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "proctor_shifts_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "assessment_slots"("id") ON DELETE CASCADE,
    CONSTRAINT "proctor_shifts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "proctor_shifts_slot_user_key" ON "proctor_shifts" ("slot_id", "user_id") WHERE "removed_at" IS NULL;
CREATE INDEX "proctor_shifts_organization_id_idx" ON "proctor_shifts" ("organization_id");

CREATE TABLE "drive_capacity_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "walk_in_group_id" UUID NOT NULL,
    "expected" INTEGER NOT NULL,
    "per_wave" INTEGER NOT NULL,
    "gap_minutes" INTEGER NOT NULL,
    "first_wave_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "drive_capacity_plans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "drive_capacity_plans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "drive_capacity_plans_walk_in_group_id_fkey" FOREIGN KEY ("walk_in_group_id") REFERENCES "walk_in_groups"("id") ON DELETE CASCADE,
    CONSTRAINT "drive_capacity_plans_expected_check" CHECK ("expected" BETWEEN 1 AND 100000),
    CONSTRAINT "drive_capacity_plans_per_wave_check" CHECK ("per_wave" BETWEEN 1 AND 100000),
    CONSTRAINT "drive_capacity_plans_gap_check" CHECK ("gap_minutes" IN (60, 90, 120))
);
CREATE UNIQUE INDEX "drive_capacity_plans_walk_in_group_id_key" ON "drive_capacity_plans" ("walk_in_group_id");
CREATE INDEX "drive_capacity_plans_organization_id_idx" ON "drive_capacity_plans" ("organization_id");

ALTER TABLE "proctor_shifts" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "proctor_shifts" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "proctor_shifts" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "proctor_shifts" FROM app_runtime;

ALTER TABLE "drive_capacity_plans" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "drive_capacity_plans" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "drive_capacity_plans" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "drive_capacity_plans" FROM app_runtime;

-- Answer 3231: a plan above the platform threshold is a console notice for YukthiX support.
ALTER TABLE "staff_notices" DROP CONSTRAINT "staff_notices_kind_check";
ALTER TABLE "staff_notices" ADD CONSTRAINT "staff_notices_kind_check" CHECK ("kind" IN ('kept_records_removed', 'board_notice_due', 'breach_report_due', 'capacity_plan_over'));
