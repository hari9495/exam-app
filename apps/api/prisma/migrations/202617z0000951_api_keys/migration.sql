-- Platform tools group 7 part 1 (PLT-15 Developers): named company API keys. Each key is shown once when made; only
-- its SHA-256 hash and a short prefix are kept. A key carries the scopes it may use (never more than the person who made
-- it holds), ends on a set day, and can be rotated (a new key replaces it at once) or revoked. The older single company
-- key on organizations stays as it was. Every create, rotate and revoke is audited by the service.
CREATE TABLE "api_keys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "prefix" VARCHAR(20) NOT NULL,
    "key_hash" CHAR(64) NOT NULL,
    "scopes" TEXT[] NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "last_used_at" TIMESTAMPTZ(3),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_by" UUID,
    "rotated_from" UUID,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "api_keys_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "api_keys_rotated_from_fkey" FOREIGN KEY ("rotated_from") REFERENCES "api_keys"("id") ON DELETE SET NULL,
    CONSTRAINT "api_keys_hash_check" CHECK ("key_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "api_keys_scopes_check" CHECK (cardinality("scopes") > 0 AND "scopes" <@ ARRAY['candidates.read', 'exams.read', 'invitations.read']::TEXT[]),
    CONSTRAINT "api_keys_name_check" CHECK (length(btrim("name")) > 0)
);
CREATE UNIQUE INDEX "api_keys_key_hash_key" ON "api_keys" ("key_hash");
CREATE INDEX "api_keys_org_idx" ON "api_keys" ("organization_id", "created_at" DESC);

ALTER TABLE "api_keys" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "api_keys"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "api_keys" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
-- A key's secret and scopes never change after it is made: rotate makes a new row. Only last use and revocation move.
CREATE OR REPLACE FUNCTION api_keys_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.key_hash <> OLD.key_hash OR NEW.scopes <> OLD.scopes OR NEW.organization_id <> OLD.organization_id OR NEW.expires_at <> OLD.expires_at OR NEW.name <> OLD.name THEN
    RAISE EXCEPTION 'an API key never changes; rotate it instead' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
    RAISE EXCEPTION 'a revoked API key stays revoked' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER api_keys_guard BEFORE UPDATE ON "api_keys" FOR EACH ROW EXECUTE FUNCTION api_keys_guard();
REVOKE DELETE, TRUNCATE ON TABLE "api_keys" FROM app_runtime;

