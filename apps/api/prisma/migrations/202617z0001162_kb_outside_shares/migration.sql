-- Answer 3310 (1): share one help article or policy with someone outside the company. The link works for 1, 7 or 30
-- days (never more than the company's maximum) and opens only with a password or an emailed code; "Stop sharing" ends
-- it at once. Only the SHA-256 of the 32-byte link token is stored; the password only as an argon2 hash.
CREATE TABLE "kb_outside_shares" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "ref_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "created_by" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "gate" VARCHAR(10) NOT NULL,
    "password_hash" TEXT,
    "email" VARCHAR(320),
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_by" UUID,
    "failed_tries" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "opens" INTEGER NOT NULL DEFAULT 0,
    "last_opened_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "kb_outside_shares_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kb_outside_shares_kind_check" CHECK ("kind" IN ('article', 'policy')),
    CONSTRAINT "kb_outside_shares_gate_check" CHECK (
      ("gate" = 'password' AND "password_hash" IS NOT NULL AND "email" IS NULL) OR
      ("gate" = 'email' AND "email" IS NOT NULL AND "password_hash" IS NULL)),
    -- 30 days is the longest any company may allow.
    CONSTRAINT "kb_outside_shares_days_check" CHECK ("expires_at" > "created_at" AND "expires_at" <= "created_at" + INTERVAL '30 days 1 minute')
);
CREATE UNIQUE INDEX "kb_outside_shares_token_key" ON "kb_outside_shares"("token_hash");
CREATE INDEX "kb_outside_shares_ref_idx" ON "kb_outside_shares"("organization_id", "kind", "ref_id");

ALTER TABLE "kb_outside_shares" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "kb_outside_shares"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "kb_outside_shares" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY portal_none ON "kb_outside_shares" AS RESTRICTIVE FOR SELECT USING (app_portal_person() IS NULL);

-- No orphans: deleting the article or policy also deletes its outside links.
CREATE OR REPLACE FUNCTION content_refs_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM saved_items WHERE organization_id = OLD.organization_id AND kind = TG_ARGV[0] AND ref_id = OLD.id;
  DELETE FROM content_tag_links WHERE organization_id = OLD.organization_id AND kind = TG_ARGV[0] AND ref_id = OLD.id;
  DELETE FROM kb_outside_shares WHERE organization_id = OLD.organization_id AND kind = TG_ARGV[0] AND ref_id = OLD.id;
  RETURN NULL;
END $$;
