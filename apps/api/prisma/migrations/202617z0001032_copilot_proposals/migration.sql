-- Copilot part 2 (copilot-design.md sections 3.2, 7 and 9; PLT-47 web, PLT-48): what the copilot prepared for the
-- person to confirm. An action tool never acts: it stores a proposal (the validated payload, its signature, the preview
-- the card shows, 15 minutes to confirm). Confirm runs the app's own path again, as the person, once. The person's own
-- rows (RLS: the company, then the person); the agent actions log reads the audit rows, never this table.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "copilot_proposals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    -- The chat it was prepared in (no foreign key: deleting the chat keeps the record of what was done).
    "conversation_id" UUID,
    "message_id" UUID,
    "tool" VARCHAR(40) NOT NULL,
    "payload" JSONB NOT NULL,
    "preview" JSONB NOT NULL,
    -- HMAC of the id, company, person, tool, payload and expiry with a key derived from the API secret.
    "signature" VARCHAR(64) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'proposed',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "decided_at" TIMESTAMPTZ(3),
    "result_id" UUID,
    "result_ref" VARCHAR(60),
    "reason" VARCHAR(500),
    CONSTRAINT "copilot_proposals_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "copilot_proposals_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "copilot_proposals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "copilot_proposals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
    CONSTRAINT "copilot_proposals_tool_check" CHECK ("tool" IN ('leave.apply', 'leave.withdraw', 'attendance.regularise', 'request.raise', 'expense.draft_claim')),
    CONSTRAINT "copilot_proposals_status_check" CHECK ("status" IN ('proposed', 'running', 'confirmed', 'failed', 'cancelled', 'edited', 'expired'))
);
CREATE INDEX "copilot_proposals_user_idx" ON "copilot_proposals" ("organization_id", "user_id", "created_at" DESC);
CREATE INDEX "copilot_proposals_open_idx" ON "copilot_proposals" ("expires_at") WHERE "status" = 'proposed';

ALTER TABLE "copilot_proposals" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "copilot_proposals" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY owner_only ON "copilot_proposals" AS RESTRICTIVE USING ((SELECT app_is_super_admin()) OR user_id = (SELECT app_current_user_id())) WITH CHECK ((SELECT app_is_super_admin()) OR user_id = (SELECT app_current_user_id()));
CREATE POLICY support_session_excluded ON "copilot_proposals" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE ON TABLE "copilot_proposals" FROM app_runtime;
