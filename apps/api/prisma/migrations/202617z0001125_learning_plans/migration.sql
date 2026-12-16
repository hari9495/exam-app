-- Answer 3300 (11): course categories (from the company's list) and learning plans: ordered courses, each due some
-- days after the plan is assigned. An assignment rule assigns either one course or a plan; the enrolments it makes
-- keep the plan and their step.
ALTER TABLE "learning_courses" ADD COLUMN "category" VARCHAR(60);
ALTER TABLE "learning_rules" ADD COLUMN "plan_id" UUID;
ALTER TABLE "learning_enrolments" ADD COLUMN "plan_id" UUID, ADD COLUMN "plan_step" SMALLINT;

CREATE TABLE "learning_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "steps" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "learning_plans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "learning_plans_name_key" UNIQUE ("organization_id", "name")
);

ALTER TABLE "learning_plans" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "learning_plans"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "learning_plans" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE DELETE, TRUNCATE ON TABLE "learning_plans" FROM app_runtime;
