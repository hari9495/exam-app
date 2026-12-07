-- The audit chain's last-row lookup sees the whole chain (fix: "Unique constraint failed" on audit_logs, rows lost).
-- audit_chain_link() ran as the writer, so RLS hid rows of the chain the writer cannot read (a removed company's rows
-- lose their company link but keep their chain_key). It then took a chain_seq already used, and audit_logs_chain_idx
-- threw the new row away. Now the function runs as its owner with a fixed search_path, and the two lookups alone run
-- company-wide (FORCE RLS applies to the owner too, so app.is_super_admin is set for them and put back right after);
-- the row's own RLS check still runs as the writer. FORCE RLS is not touched.
CREATE OR REPLACE FUNCTION audit_chain_link() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_temp
AS $$
DECLARE
  last_seq BIGINT;
  last_hash CHAR(64);
  was TEXT := current_setting('app.is_super_admin', true);
BEGIN
  NEW.chain_key := coalesce(NEW.organization_id, '00000000-0000-0000-0000-000000000000'::uuid);
  PERFORM pg_advisory_xact_lock(hashtextextended('yx_audit_chain:' || NEW.chain_key::text, 0));
  PERFORM set_config('app.is_super_admin', 'on', true);
  SELECT a.chain_seq, a.row_hash INTO last_seq, last_hash FROM public.audit_logs a WHERE a.chain_key = NEW.chain_key ORDER BY a.chain_seq DESC LIMIT 1;
  IF last_seq IS NULL THEN
    -- Everything before was archived (or this is the first row): continue from the newest archive.
    SELECT x.to_seq, x.last_hash INTO last_seq, last_hash FROM public.audit_archives x WHERE x.chain_key = NEW.chain_key ORDER BY x.to_seq DESC LIMIT 1;
  END IF;
  PERFORM set_config('app.is_super_admin', coalesce(was, ''), true);
  NEW.chain_seq := coalesce(last_seq, 0) + 1;
  NEW.prev_hash := coalesce(last_hash, repeat('0', 64));
  NEW.row_hash := public.audit_row_hash(NEW.prev_hash, NEW.chain_seq, NEW.chain_key, NEW.id, NEW.actor_email, NEW.actor_name, NEW.actor_role, NEW.action, NEW.entity_type, NEW.entity_id, NEW.metadata_json, NEW.created_at);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION audit_chain_link() FROM PUBLIC;
