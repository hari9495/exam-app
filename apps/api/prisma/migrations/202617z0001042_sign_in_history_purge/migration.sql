-- W-013 F-2: ended sign-in sessions and the sign-in log are deleted after the company's auth.sign_in_history.keep_days
-- (365 by default, never under 365: the YukthiX floor). login_events stays append-only for the app (no DELETE grant), so
-- deleting goes through this function, as purge_not_found_refs: inside one company's context only (or, for the
-- platform's own rows with no company, the super-admin context), never newer than 365 days, at most p_limit rows of each
-- table per call so the nightly sweep deletes in small batches, each in its own transaction.
CREATE OR REPLACE FUNCTION purge_sign_in_history(p_days INTEGER, p_limit INTEGER)
RETURNS TABLE (sessions_deleted BIGINT, events_deleted BIGINT) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  org UUID := app_current_org();
  platform BOOLEAN := org IS NULL AND app_is_super_admin();
  cutoff TIMESTAMPTZ;
BEGIN
  IF org IS NULL AND NOT platform THEN
    RAISE EXCEPTION 'Sign-in history is deleted inside one company only';
  END IF;
  IF p_days IS NULL OR p_days < 365 THEN
    RAISE EXCEPTION 'Sign-in history is kept at least 365 days';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 10000 THEN
    RAISE EXCEPTION 'Sign-in history is deleted 1 to 10000 rows at a time';
  END IF;
  cutoff := now() - make_interval(days => p_days);

  -- A session that ended (revoked, or past its idle or absolute expiry) before the cutoff; live sessions never go.
  DELETE FROM "sessions" WHERE id IN (
    SELECT s.id FROM "sessions" s
    WHERE (s.organization_id = org OR (platform AND s.organization_id IS NULL))
      AND s.last_seen_at < cutoff
      AND COALESCE(s.revoked_at, LEAST(s.idle_expires_at, s.absolute_expires_at)) < cutoff
    LIMIT p_limit);
  GET DIAGNOSTICS sessions_deleted = ROW_COUNT;

  DELETE FROM "login_events" WHERE id IN (
    SELECT e.id FROM "login_events" e
    WHERE (e.organization_id = org OR (platform AND e.organization_id IS NULL)) AND e.created_at < cutoff
    LIMIT p_limit);
  GET DIAGNOSTICS events_deleted = ROW_COUNT;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION purge_sign_in_history(INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purge_sign_in_history(INTEGER, INTEGER) TO app_runtime;
