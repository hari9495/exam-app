-- Answer 3306 (7): supporting files on a goal check-in and on a self-review answer (a files row each, up to 5 per
-- check-in or answer). Kept with the record: the app never deletes them.
CREATE TABLE "perf_supporting_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "kind" VARCHAR(12) NOT NULL,
    "ref_id" UUID NOT NULL,
    "item_id" VARCHAR(60),
    "file_id" UUID NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "perf_supporting_files_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "perf_supporting_files_kind_check" CHECK ("kind" IN ('checkin', 'self_review'))
);
CREATE INDEX "perf_supporting_files_ref_idx" ON "perf_supporting_files" ("organization_id", "kind", "ref_id");

ALTER TABLE "perf_supporting_files" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "perf_supporting_files"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "perf_supporting_files" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE DELETE, TRUNCATE ON TABLE "perf_supporting_files" FROM app_runtime;
