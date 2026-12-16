-- Answer 3320 (2): staff availability. A person's days they cannot work, every week (ISO weekday) or one date, each in
-- force from a date (at least the company's notice ahead); removing one ends it (valid_to), never deletes it.
CREATE TABLE "staff_unavailability" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "weekday" SMALLINT,
    "on_date" DATE,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "note" VARCHAR(200),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "staff_unavailability_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "staff_unavailability_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "staff_unavailability_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "staff_unavailability_employee_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "employees"("organization_id", "id"),
    CONSTRAINT "staff_unavailability_kind_check" CHECK (("weekday" IS NULL) <> ("on_date" IS NULL)),
    CONSTRAINT "staff_unavailability_weekday_check" CHECK ("weekday" IS NULL OR "weekday" BETWEEN 1 AND 7),
    CONSTRAINT "staff_unavailability_dates_check" CHECK ("valid_to" IS NULL OR "valid_to" >= "valid_from" - 1)
);
CREATE INDEX "staff_unavailability_employee_idx" ON "staff_unavailability"("organization_id", "employee_id");

-- Answer 3320 (3): give away a shift. Offered to a colleague (who agrees) or dropped, then the manager approves on the
-- approvals engine like a swap; the approved day is written to the roster.
CREATE TABLE "shift_giveaways" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "taker_employee_id" UUID,
    "work_on" DATE NOT NULL,
    "shift_id" UUID,
    "reason" VARCHAR(500) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'pending',
    "wf_request_id" UUID,
    "raised_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shift_giveaways_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "shift_giveaways_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "shift_giveaways_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "shift_giveaways_employee_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "employees"("organization_id", "id"),
    CONSTRAINT "shift_giveaways_taker_fkey" FOREIGN KEY ("organization_id", "taker_employee_id") REFERENCES "employees"("organization_id", "id"),
    CONSTRAINT "shift_giveaways_people_check" CHECK ("taker_employee_id" IS NULL OR "employee_id" <> "taker_employee_id"),
    CONSTRAINT "shift_giveaways_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected', 'withdrawn')),
    CONSTRAINT "shift_giveaways_reason_check" CHECK (char_length(btrim("reason")) BETWEEN 1 AND 500)
);
CREATE INDEX "shift_giveaways_employee_idx" ON "shift_giveaways"("organization_id", "employee_id", "work_on");
CREATE TRIGGER shift_giveaways_lock BEFORE INSERT OR UPDATE ON "shift_giveaways" FOR EACH ROW EXECUTE FUNCTION yx_time_lock_guard('work_on');

ALTER TABLE "roster_entries" DROP CONSTRAINT "roster_entries_source_check";
ALTER TABLE "roster_entries" ADD CONSTRAINT "roster_entries_source_check" CHECK ("source" IN ('manual', 'swap', 'open', 'auto', 'callout', 'giveaway'));

ALTER TABLE "staff_unavailability" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "staff_unavailability" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "staff_unavailability" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "staff_unavailability" FROM app_runtime;

ALTER TABLE "shift_giveaways" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "shift_giveaways" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "shift_giveaways" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "shift_giveaways" FROM app_runtime;
