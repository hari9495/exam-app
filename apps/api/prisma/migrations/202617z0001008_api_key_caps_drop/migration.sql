-- Custom objects part 3 security review (SHOULD 9): a revoked API key's field access caps go with it. The app may not
-- delete caps (a deleted cap would open a field); this owner function does, inside the caller's own company, only for
-- the "apikey:<id>" audience of a key that is already revoked, so no person's or role's cap can be touched.
CREATE OR REPLACE FUNCTION drop_api_key_caps(p_org UUID, p_key UUID) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INTEGER;
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM app_current_org() THEN RAISE EXCEPTION 'Caps are dropped only inside their own company'; END IF;
  IF NOT EXISTS (SELECT 1 FROM api_keys k WHERE k.organization_id = p_org AND k.id = p_key AND k.revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Only a revoked key''s caps are dropped';
  END IF;
  DELETE FROM field_access_rules r WHERE r.organization_id = p_org AND r.audience = 'apikey:' || p_key::text;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION drop_api_key_caps(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION drop_api_key_caps(UUID, UUID) TO app_runtime;
