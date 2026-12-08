-- Security review of custom objects part 5 (items 3, 12, 13, 14).
--  * The purge never removes a deleted record a legal hold covers (an unreleased hold on its person or on the whole
--    company, whatever period the hold names); it returns the ids it purged so each batch is audited.
--  * custom_object_versions keeps who asked for a version that needed a second person; the one who publishes it is
--    never that person (maker-checker in the database too).
DROP FUNCTION IF EXISTS purge_custom_records(UUID, INTEGER);
CREATE FUNCTION purge_custom_records(p_org UUID, p_limit INTEGER) RETURNS TABLE (id UUID) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM public.app_current_org() THEN RAISE EXCEPTION 'The purge runs only inside its own company'; END IF;
  RETURN QUERY
  WITH pick AS MATERIALIZED (
    SELECT r.id FROM public.custom_records r
    WHERE r.organization_id = p_org AND r.deleted_at IS NOT NULL AND r.deleted_at < now() - interval '30 days'
      AND NOT EXISTS (SELECT 1 FROM public.audit_legal_holds h WHERE h.organization_id = r.organization_id AND h.released_at IS NULL
        AND (h.employee_id IS NULL OR h.employee_id = r.person_id))
    ORDER BY r.deleted_at, r.id
    LIMIT LEAST(GREATEST(coalesce(p_limit, 500), 1), 500)
    FOR UPDATE SKIP LOCKED),
  links AS (DELETE FROM public.custom_record_links l USING pick WHERE l.organization_id = p_org AND l.to_type = 'record' AND l.to_id = pick.id)
  DELETE FROM public.custom_records r USING pick WHERE r.organization_id = p_org AND r.id = pick.id
  RETURNING r.id;
END $$;
REVOKE ALL ON FUNCTION purge_custom_records(UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purge_custom_records(UUID, INTEGER) TO app_runtime;

ALTER TABLE "custom_object_versions" ADD COLUMN "requested_by" UUID;
ALTER TABLE "custom_object_versions" ADD CONSTRAINT "custom_object_versions_maker_checker" CHECK ("requested_by" IS NULL OR "requested_by" IS DISTINCT FROM "published_by");

-- A copy job's values show in each record's history (via 'copy').
ALTER TABLE "custom_record_changes" DROP CONSTRAINT "custom_record_changes_via_check";
ALTER TABLE "custom_record_changes" ADD CONSTRAINT "custom_record_changes_via_check" CHECK ("via" IN ('ui', 'api', 'import', 'copy'));
