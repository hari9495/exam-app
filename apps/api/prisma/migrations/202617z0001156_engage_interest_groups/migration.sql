-- Answer 3319 (5): interest groups. Someone asks for a group, HR (engage.moderate) approves or declines it with a
-- reason; an approved group is a feed space people join and leave. A company setting, off.
ALTER TABLE "eng_spaces" DROP CONSTRAINT "eng_spaces_kind_check";
ALTER TABLE "eng_spaces" ADD CONSTRAINT "eng_spaces_kind_check" CHECK ("kind" IN ('company', 'location', 'department', 'interest'));
ALTER TABLE "eng_spaces" DROP CONSTRAINT "eng_spaces_ref_check";
ALTER TABLE "eng_spaces" ADD CONSTRAINT "eng_spaces_ref_check" CHECK (("kind" IN ('company', 'interest')) = ("ref_id" IS NULL));
ALTER TABLE "eng_spaces"
  ADD COLUMN "state" VARCHAR(10) NOT NULL DEFAULT 'active',
  ADD COLUMN "about" VARCHAR(300),
  ADD COLUMN "requested_by" UUID,
  ADD COLUMN "decided_by" UUID,
  ADD COLUMN "decided_at" TIMESTAMPTZ(3),
  ADD COLUMN "decline_reason" VARCHAR(300);
ALTER TABLE "eng_spaces" ADD CONSTRAINT "eng_spaces_state_check" CHECK ("state" IN ('active', 'requested', 'declined') AND ("kind" = 'interest' OR "state" = 'active') AND ("state" <> 'declined' OR "decline_reason" IS NOT NULL));
-- The one-space-per-kind key now leaves interest groups out (a company has many).
DROP INDEX "eng_spaces_key";
CREATE UNIQUE INDEX "eng_spaces_key" ON "eng_spaces" ("organization_id", "kind", COALESCE("ref_id", '00000000-0000-0000-0000-000000000000'::uuid)) WHERE "kind" <> 'interest';
-- One live group per name in a company (asked for or running).
CREATE UNIQUE INDEX "eng_spaces_interest_name_key" ON "eng_spaces"("organization_id", lower("name")) WHERE "kind" = 'interest' AND "state" IN ('active', 'requested');

CREATE TABLE "eng_space_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "space_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "eng_space_members_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "eng_space_members_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "eng_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "eng_space_members_key" ON "eng_space_members"("space_id", "user_id");
CREATE INDEX "eng_space_members_user_idx" ON "eng_space_members"("organization_id", "user_id");

ALTER TABLE "eng_space_members" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "eng_space_members"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "eng_space_members" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY portal_none ON "eng_space_members" AS RESTRICTIVE FOR SELECT USING (app_portal_person() IS NULL);
