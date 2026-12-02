-- Tier 3 item 90 (answer 2748): a person's private, read-only calendar feed link (ICS) with their own leave, holidays,
-- one-on-ones and learning sessions. The link's secret is stored only as a keyed hash; regenerating replaces it (the old
-- link stops at once) and turning it off deletes the row. Only the person (their own user) ever reads or writes it.
CREATE TABLE "calendar_feeds" (
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calendar_feeds_pkey" PRIMARY KEY ("organization_id", "user_id"),
    CONSTRAINT "calendar_feeds_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "calendar_feeds_user_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "calendar_feeds_hash_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$')
);

ALTER TABLE "calendar_feeds" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "calendar_feeds"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "calendar_feeds" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
-- One's own link only: nobody else in the company reads or replaces it (HR included).
CREATE POLICY calendar_feeds_owner_only ON "calendar_feeds" AS RESTRICTIVE
  USING (user_id = app_current_user_id() OR (SELECT app_is_super_admin()))
  WITH CHECK (user_id = app_current_user_id() OR (SELECT app_is_super_admin()));
