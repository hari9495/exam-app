-- Custom objects part 5 (custom-objects-design.md sections 6 and 7): definition changes with data present, the jobs
-- that apply them, retention, and the purge of deleted records.
--  * custom_objects.archived_fields: fields removed from a published version. Their values stay for 30 days (publishing
--    the field back restores them), then the nightly sweep strips them in batches.
--  * custom_objects.pending_publish: a publish that loosens a class or changes the scope model or person field waits
--    here for a second person.
--  * custom_objects.retention_months and retention_from: "delete N months after <date field>" or "after the person
--    leaves" (0 = keep, the default). The nightly sweep deletes the records (restorable for 30 days, then purged).
--  * custom_object_jobs: each publish that changes how records are stored, and each "copy values" between two fields,
--    is a job applied in batches of 500. Records carry schema_version, so a half-done job resumes where it stopped.
ALTER TABLE "custom_objects" ADD COLUMN "archived_fields" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "custom_objects" ADD COLUMN "pending_publish" JSONB;
ALTER TABLE "custom_objects" ADD COLUMN "retention_months" SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE "custom_objects" ADD COLUMN "retention_from" VARCHAR(40);
ALTER TABLE "custom_objects" ADD CONSTRAINT "custom_objects_archived_check" CHECK (jsonb_typeof("archived_fields") = 'array');
ALTER TABLE "custom_objects" ADD CONSTRAINT "custom_objects_retention_check" CHECK ("retention_months" BETWEEN 0 AND 120 AND ("retention_months" = 0 OR "retention_from" IS NOT NULL));

CREATE TABLE "custom_object_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "object_id" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "target_version" INTEGER NOT NULL,
    "from_field" VARCHAR(40),
    "to_field" VARCHAR(40),
    "cursor" UUID,
    "status" VARCHAR(10) NOT NULL DEFAULT 'queued',
    "total" INTEGER NOT NULL DEFAULT 0,
    "done" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "error" VARCHAR(300),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    CONSTRAINT "custom_object_jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_object_jobs_object_fkey" FOREIGN KEY ("organization_id", "object_id") REFERENCES "custom_objects"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_object_jobs_kind_check" CHECK ("kind" IN ('apply', 'convert')),
    CONSTRAINT "custom_object_jobs_status_check" CHECK ("status" IN ('queued', 'running', 'done', 'failed')),
    CONSTRAINT "custom_object_jobs_convert_check" CHECK ("kind" <> 'convert' OR ("from_field" IS NOT NULL AND "to_field" IS NOT NULL))
);
CREATE INDEX "custom_object_jobs_open_idx" ON "custom_object_jobs" ("organization_id", "object_id", "created_at") WHERE "status" IN ('queued', 'running');
CREATE INDEX "custom_records_schema_idx" ON "custom_records" ("organization_id", "object_id", "schema_version");
CREATE INDEX "custom_records_deleted_idx" ON "custom_records" ("organization_id", "deleted_at") WHERE "deleted_at" IS NOT NULL;

ALTER TABLE "custom_object_jobs" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_object_jobs"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "custom_object_jobs" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE DELETE, TRUNCATE ON TABLE "custom_object_jobs" FROM app_runtime;

-- Deleted records go 30 days after they were deleted (their uniques, links, history and files with them: the row
-- cascades; links pointing at them from other records are removed here; files no record holds go in the file purge).
-- app_runtime cannot delete records, so this owner function does it, only inside the caller's own company, a capped
-- batch at a time (the batch picked once, as in purge_custom_object_files).
CREATE OR REPLACE FUNCTION purge_custom_records(p_org UUID, p_limit INTEGER) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE n INTEGER;
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM public.app_current_org() THEN RAISE EXCEPTION 'The purge runs only inside its own company'; END IF;
  WITH pick AS MATERIALIZED (
    SELECT r.id FROM public.custom_records r
    WHERE r.organization_id = p_org AND r.deleted_at IS NOT NULL AND r.deleted_at < now() - interval '30 days'
    ORDER BY r.deleted_at, r.id
    LIMIT LEAST(GREATEST(coalesce(p_limit, 500), 1), 500)
    FOR UPDATE SKIP LOCKED),
  links AS (DELETE FROM public.custom_record_links l USING pick WHERE l.organization_id = p_org AND l.to_type = 'record' AND l.to_id = pick.id)
  DELETE FROM public.custom_records r USING pick WHERE r.organization_id = p_org AND r.id = pick.id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION purge_custom_records(UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purge_custom_records(UUID, INTEGER) TO app_runtime;
