-- Item 106 (founder answers 3038, 3060, 3061): field access. A company may cap, per employee-record field and per
-- audience (the person themselves, their managers, or a role), how far that audience sees the field: hidden, masked,
-- view or edit (edit only raises the existing change request), and for which records (own, team, entity, company).
-- A cap only narrows what keys already open; with no rows nothing changes. Opening a cap again waits for a second
-- person (field_access_changes); closing applies at once. Built-in fields now; field_source takes custom fields next.
CREATE TABLE "field_access_rules" (
    "organization_id" UUID NOT NULL,
    "field_source" VARCHAR(10) NOT NULL,
    "field_key" VARCHAR(60) NOT NULL,
    "audience" VARCHAR(60) NOT NULL,
    "level" VARCHAR(8) NOT NULL,
    "reach" VARCHAR(8) NOT NULL,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "field_access_rules_pkey" PRIMARY KEY ("organization_id", "field_source", "field_key", "audience"),
    CONSTRAINT "field_access_rules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "field_access_rules_source_check" CHECK ("field_source" IN ('builtin', 'custom')),
    CONSTRAINT "field_access_rules_level_check" CHECK ("level" IN ('hidden', 'masked', 'view', 'edit')),
    CONSTRAINT "field_access_rules_reach_check" CHECK ("reach" IN ('own', 'team', 'entity', 'company')),
    CONSTRAINT "field_access_rules_audience_check" CHECK ("audience" IN ('self', 'manager') OR "audience" ~ '^role:[0-9a-f-]{36}$')
);

CREATE TABLE "field_access_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "field_source" VARCHAR(10) NOT NULL,
    "field_key" VARCHAR(60) NOT NULL,
    "audience" VARCHAR(60) NOT NULL,
    "from_level" VARCHAR(8) NOT NULL,
    "from_reach" VARCHAR(8) NOT NULL,
    "to_level" VARCHAR(8) NOT NULL,
    "to_reach" VARCHAR(8) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'pending',
    "raised_by" UUID NOT NULL,
    "raised_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "note" VARCHAR(500),

    CONSTRAINT "field_access_changes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "field_access_changes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "field_access_changes_status_check" CHECK ("status" IN ('pending', 'applied', 'sent_back')),
    CONSTRAINT "field_access_changes_levels_check" CHECK ("from_level" IN ('hidden', 'masked', 'view', 'edit') AND "to_level" IN ('hidden', 'masked', 'view', 'edit')),
    -- An opening (a higher level, or the same level further) is applied only by a second person; a closing may be
    -- applied by the person who made it.
    CONSTRAINT "field_access_changes_second_person_check" CHECK (
      "status" <> 'applied' OR "decided_by" IS DISTINCT FROM "raised_by"
      OR (array_position(ARRAY['hidden','masked','view','edit'], "to_level") < array_position(ARRAY['hidden','masked','view','edit'], "from_level"))
      OR ("to_level" = "from_level" AND array_position(ARRAY['own','team','entity','company'], "to_reach") <= array_position(ARRAY['own','team','entity','company'], "from_reach"))
      OR "to_level" = 'hidden'
    )
);
CREATE INDEX "field_access_changes_org_idx" ON "field_access_changes" ("organization_id", "status", "raised_at" DESC);

ALTER TABLE "field_access_rules" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE "field_access_changes" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "field_access_rules"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
-- A support session reads the caps too (no exclusion): every read must apply them, or the session would see more.
CREATE POLICY tenant_isolation ON "field_access_changes"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "field_access_changes" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
-- The change history is kept: no deletes by the app.
REVOKE DELETE, TRUNCATE ON TABLE "field_access_changes" FROM app_runtime;
