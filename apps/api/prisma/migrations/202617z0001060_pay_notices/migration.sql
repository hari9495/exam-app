-- Answer 3305 (8): a notice payroll shows on the employee pay pages until its end date (for one legal entity, or all).
-- Not pay data: no pay guard, so every employee of the entity can read it. Ended early by setting ended_at; never deleted.
CREATE TABLE "pay_notices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "legal_entity_id" UUID,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(600) NOT NULL,
    "tone" VARCHAR(8) NOT NULL DEFAULT 'info',
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),
    "ended_by" UUID,

    CONSTRAINT "pay_notices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pay_notices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "pay_notices_legal_entity_id_fkey" FOREIGN KEY ("legal_entity_id") REFERENCES "legal_entities"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "pay_notices_tone_check" CHECK ("tone" IN ('info', 'warning')),
    CONSTRAINT "pay_notices_dates_check" CHECK ("ends_on" >= "starts_on")
);
CREATE INDEX "pay_notices_org_ends_idx" ON "pay_notices" ("organization_id", "ends_on");

ALTER TABLE "pay_notices" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "pay_notices" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "pay_notices" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "pay_notices" FROM app_runtime;
