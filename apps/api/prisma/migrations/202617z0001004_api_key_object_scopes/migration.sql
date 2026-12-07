-- Custom objects part 3 (design §5, Public API): a named key may also carry obj.<object>.view / create / edit.
CREATE FUNCTION api_key_scopes_ok(p TEXT[]) RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
  SELECT cardinality(p) BETWEEN 1 AND 60
     AND coalesce(bool_and(s IN ('candidates.read', 'exams.read', 'invitations.read') OR s ~ '^obj\.[a-z][a-z0-9_]{1,39}\.(view|create|edit)$'), false)
  FROM unnest(p) AS s
$$;
ALTER TABLE "api_keys" DROP CONSTRAINT "api_keys_scopes_check";
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_scopes_check" CHECK (public.api_key_scopes_ok("scopes"));
