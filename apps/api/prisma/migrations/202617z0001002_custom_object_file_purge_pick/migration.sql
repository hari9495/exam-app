-- The batch is picked once (a materialised CTE): an IN (... LIMIT ... FOR UPDATE SKIP LOCKED) subquery may be run again
-- by the planner and delete more than the batch. Same rules otherwise (pg_temp last, every table fully qualified).
CREATE OR REPLACE FUNCTION purge_custom_object_files(p_org UUID, p_limit INTEGER) RETURNS TABLE(ref TEXT) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM public.app_current_org() THEN RAISE EXCEPTION 'The purge runs only inside its own company'; END IF;
  RETURN QUERY
    WITH pick AS MATERIALIZED (
      SELECT x.id FROM public.files x
      WHERE x.organization_id = p_org AND x.area = 'custom-object' AND x.created_at < now() - interval '24 hours'
        AND NOT EXISTS (SELECT 1 FROM public.custom_record_links l WHERE l.organization_id = x.organization_id AND l.to_type = 'file' AND l.to_id = x.id)
      ORDER BY x.created_at, x.id
      LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 200)
      FOR UPDATE SKIP LOCKED)
    DELETE FROM public.files f USING pick WHERE f.id = pick.id
    RETURNING f.storage_ref::text;
END $$;
