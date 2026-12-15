-- Custom objects part 2 verify review: the purge works in batches (at most 200 rows a call, so one run never outlives
-- its transaction; the caller removes the stored files after the commit), and resolves names safely: pg_temp last in
-- the search path and every table fully qualified, so a temporary table cannot stand in for public.custom_record_links.
DROP FUNCTION IF EXISTS purge_custom_object_files(UUID);
CREATE FUNCTION purge_custom_object_files(p_org UUID, p_limit INTEGER) RETURNS TABLE(ref TEXT) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM public.app_current_org() THEN RAISE EXCEPTION 'The purge runs only inside its own company'; END IF;
  RETURN QUERY
    DELETE FROM public.files f
    WHERE f.id IN (
      SELECT x.id FROM public.files x
      WHERE x.organization_id = p_org AND x.area = 'custom-object' AND x.created_at < now() - interval '24 hours'
        AND NOT EXISTS (SELECT 1 FROM public.custom_record_links l WHERE l.organization_id = x.organization_id AND l.to_type = 'file' AND l.to_id = x.id)
      ORDER BY x.created_at
      LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 200)
      FOR UPDATE SKIP LOCKED)
    RETURNING f.storage_ref::text;
END $$;
REVOKE ALL ON FUNCTION purge_custom_object_files(UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purge_custom_object_files(UUID, INTEGER) TO app_runtime;
