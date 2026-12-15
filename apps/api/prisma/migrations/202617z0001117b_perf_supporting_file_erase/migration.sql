-- Answer 3306 (7): the person who attached a supporting file may remove it while the check-in or self review is open
-- (the wrong file may hold personal data). The app may not delete rows itself; this owner's function removes only that
-- person's own link and its stored-file row, inside the caller's company, and returns the storage reference so the
-- app can purge the bytes after the commit.
CREATE FUNCTION erase_perf_supporting_file(p_org UUID, p_id UUID, p_user UUID) RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_file UUID;
  v_ref TEXT;
BEGIN
  IF p_org IS NULL OR p_user IS NULL OR (p_org IS DISTINCT FROM app_current_org() AND NOT app_is_super_admin()) THEN RAISE EXCEPTION 'Erasure runs only inside its own company'; END IF;
  DELETE FROM perf_supporting_files s WHERE s.organization_id = p_org AND s.id = p_id AND s.created_by = p_user RETURNING s.file_id INTO v_file;
  IF v_file IS NULL THEN RETURN NULL; END IF;
  DELETE FROM files f WHERE f.organization_id = p_org AND f.id = v_file AND f.area = 'perf-support' RETURNING f.storage_ref INTO v_ref;
  RETURN v_ref;
END $$;
REVOKE ALL ON FUNCTION erase_perf_supporting_file(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION erase_perf_supporting_file(UUID, UUID, UUID) TO app_runtime;
