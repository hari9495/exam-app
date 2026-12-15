-- Answer 3305 (13): the bonus rate is locked for the bonus year. With payroll.bonus.rate_lock = 'year', the first change
-- of the lowest or highest bonus rate in a bonus year keeps the value in force before it for that year; the change
-- applies from the next bonus year.
CREATE TABLE "bonus_rate_locks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "scope_type" VARCHAR(20) NOT NULL,
    "scope_id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "year_start" DATE NOT NULL,
    "value" VARCHAR(10) NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bonus_rate_locks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bonus_rate_locks_one_key" UNIQUE ("organization_id", "scope_type", "scope_id", "key", "year_start"),
    CONSTRAINT "bonus_rate_locks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "bonus_rate_locks_scope_check" CHECK ("scope_type" IN ('tenant', 'legal_entity')),
    CONSTRAINT "bonus_rate_locks_key_check" CHECK ("key" IN ('payroll.bonus.min_rate', 'payroll.bonus.max_rate'))
);

ALTER TABLE "bonus_rate_locks" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "bonus_rate_locks" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "bonus_rate_locks" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, UPDATE, DELETE ON TABLE "bonus_rate_locks" FROM app_runtime;
