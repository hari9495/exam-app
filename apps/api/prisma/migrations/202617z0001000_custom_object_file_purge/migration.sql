-- Custom objects part 2 review: a custom-object file that no record holds (replaced, cleared, or uploaded and never
-- attached) is deleted a day after its upload. The app may not delete file rows; this owner function does, for that
-- area only, inside the caller's own company, never sooner than 24 hours, and returns the storage references to drop.
CREATE OR REPLACE FUNCTION purge_custom_object_files(p_org UUID) RETURNS TABLE(ref TEXT) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM app_current_org() THEN RAISE EXCEPTION 'The purge runs only inside its own company'; END IF;
  RETURN QUERY
    DELETE FROM files f
    WHERE f.organization_id = p_org AND f.area = 'custom-object' AND f.created_at < now() - interval '24 hours'
      AND NOT EXISTS (SELECT 1 FROM custom_record_links l WHERE l.organization_id = f.organization_id AND l.to_type = 'file' AND l.to_id = f.id)
    RETURNING f.storage_ref::text;
END $$;
REVOKE ALL ON FUNCTION purge_custom_object_files(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purge_custom_object_files(UUID) TO app_runtime;
