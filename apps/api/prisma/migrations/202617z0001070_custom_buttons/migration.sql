-- Answer 3332 (1): custom buttons. A System Admin puts a button on a record page (a Service Desk ticket, a person, a
-- custom object record) that starts one published workflow with the 'manual' trigger on that record. The button shows
-- to the permission profiles listed; the API also checks the clicker can open the record and holds every right the
-- workflow's steps need. A run started by a button keeps who pressed it and the fields they could see (a webhook step
-- sends only those). Forced RLS, excluded from support sessions.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "custom_buttons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "label" VARCHAR(40) NOT NULL,
    "workflow_id" UUID NOT NULL,
    "profile_ids" UUID[] NOT NULL DEFAULT '{}',
    "confirm_text" VARCHAR(300),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "custom_buttons_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "custom_buttons_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_buttons_workflow_id_fkey" FOREIGN KEY ("workflow_id") REFERENCES "workflows"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "custom_buttons_profiles_check" CHECK (cardinality("profile_ids") BETWEEN 1 AND 50)
);
CREATE INDEX "custom_buttons_workflow_idx" ON "custom_buttons" ("organization_id", "workflow_id");

ALTER TABLE "custom_buttons" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "custom_buttons"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "custom_buttons" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

-- Who pressed the button, and the record's fields they could see then (only what a webhook step may send).
ALTER TABLE "workflow_runs" ADD COLUMN "started_by_user_id" UUID, ADD COLUMN "context" JSONB;
