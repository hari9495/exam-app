-- Report builder part 6 (report-builder-design.md §7): month-end snapshots for headcount-type figures, kept in step with
-- employments and assignments by a trigger, and the indexes each report source's date filter needs.
SELECT set_config('app.is_super_admin', 'on', true);

-- One row per employment and month-end day (never pre-aggregated: scope and field access apply when read).
CREATE TABLE "report_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "source" VARCHAR(20) NOT NULL,
    "day" DATE NOT NULL,
    "employment_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "legal_entity_id" UUID,
    "department_id" UUID,
    "location_id" UUID,
    "grade_id" UUID,
    "employment_type_id" UUID,
    "taken_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_snapshots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "report_snapshots_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "report_snapshots_day_key" UNIQUE ("organization_id", "source", "day", "employment_id"),
    CONSTRAINT "report_snapshots_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "report_snapshots_source_check" CHECK ("source" IN ('heads'))
);

ALTER TABLE "report_snapshots" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "report_snapshots"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "report_snapshots" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

-- A change to an employment or an assignment makes the snapshot days on or after the date it touches stale: they are
-- deleted at once (in the writer's own transaction and company), and built again when a run next needs them.
CREATE FUNCTION report_snapshots_stale_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  org UUID;
  since DATE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    org := OLD.organization_id; since := OLD.valid_from;
  ELSIF TG_OP = 'INSERT' THEN
    org := NEW.organization_id; since := NEW.valid_from;
  ELSE
    org := NEW.organization_id; since := LEAST(OLD.valid_from, NEW.valid_from);
  END IF;
  DELETE FROM report_snapshots WHERE organization_id = org AND (since IS NULL OR day >= since);
  RETURN NULL;
END $$;
CREATE TRIGGER report_snapshots_stale AFTER INSERT OR UPDATE OR DELETE ON "employee_assignments"
  FOR EACH ROW EXECUTE FUNCTION report_snapshots_stale_assignment();

CREATE FUNCTION report_snapshots_stale_employment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  org UUID;
  since DATE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    org := OLD.organization_id; since := LEAST(OLD.joined_on, OLD.exited_on);
  ELSIF TG_OP = 'INSERT' THEN
    org := NEW.organization_id; since := LEAST(NEW.joined_on, NEW.exited_on);
  ELSE
    org := NEW.organization_id; since := LEAST(OLD.joined_on, NEW.joined_on, OLD.exited_on, NEW.exited_on);
  END IF;
  DELETE FROM report_snapshots WHERE organization_id = org AND (since IS NULL OR day >= since);
  RETURN NULL;
END $$;
CREATE TRIGGER report_snapshots_stale AFTER INSERT OR UPDATE OR DELETE ON "employments"
  FOR EACH ROW EXECUTE FUNCTION report_snapshots_stale_employment();

-- The date filters of the report sources (report-builder-design.md §7 "Indexes"; checked by report-performance e2e).
CREATE INDEX "report_employments_exited_idx" ON "employments" ("organization_id", "exited_on") WHERE "exited_on" IS NOT NULL;
CREATE INDEX "report_leave_days_day_idx" ON "leave_request_days" ("organization_id", "leave_on") WHERE "active";
CREATE INDEX "report_attendance_days_day_idx" ON "attendance_days" ("organization_id", "work_on");
CREATE INDEX "report_expense_claims_day_idx" ON "expense_claims" ("organization_id", ((submitted_at AT TIME ZONE 'Asia/Kolkata')::date));
CREATE INDEX "report_learning_assigned_idx" ON "learning_enrolments" ("organization_id", "assigned_on");
CREATE INDEX "report_learning_completed_idx" ON "learning_enrolments" ("organization_id", ((completed_at AT TIME ZONE 'Asia/Kolkata')::date)) WHERE "completed_at" IS NOT NULL;
CREATE INDEX "report_reviews_released_idx" ON "reviews" ("organization_id", ((released_at AT TIME ZONE 'Asia/Kolkata')::date)) WHERE "released_at" IS NOT NULL;
CREATE INDEX "report_sd_tickets_day_idx" ON "sd_tickets" ("organization_id", ((created_at AT TIME ZONE 'Asia/Kolkata')::date));
CREATE INDEX "report_custom_records_day_idx" ON "custom_records" ("organization_id", "object_id", ((created_at AT TIME ZONE 'Asia/Kolkata')::date)) WHERE "deleted_at" IS NULL;

SELECT set_config('app.is_super_admin', 'off', true);
