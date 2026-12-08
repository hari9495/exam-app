-- DSAR part 1 (PLT-27; docs/yukthix/reference/competitor-notes/dsar-design.md, founder answers 3164-3173, 8 Dec 2026).
-- A request from a person about their own personal data (DPDP Act 2023): asked in Me › Privacy, or logged by the privacy
-- officer and then confirmed by the person signed in. The clock starts when identity is verified. The request text is
-- sealed with the company key. Its timeline is the audit log (no history table). Packs and other channels: later parts.

CREATE TABLE "data_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "ref" VARCHAR(20) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "principal_kind" VARCHAR(20) NOT NULL DEFAULT 'employee',
    "employee_id" UUID NOT NULL,
    "legal_entity_id" UUID,
    "channel" VARCHAR(20) NOT NULL,
    "logged_by" UUID NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "identity_method" VARCHAR(30),
    "identity_by" UUID,
    "identity_at" TIMESTAMPTZ(3),
    "due_on" DATE,
    "extended_to" DATE,
    "extension_reason" VARCHAR(30),
    "status" VARCHAR(20) NOT NULL,
    "outcome" VARCHAR(20),
    "refusal_reason" VARCHAR(30),
    "assignee_user_id" UUID,
    "note_sealed" TEXT,
    "response_ready_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "data_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "data_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "data_requests_employee_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE,
    CONSTRAINT "data_requests_kind_check" CHECK ("kind" IN ('access', 'correction', 'erasure', 'consent_withdrawal', 'nomination', 'grievance')),
    CONSTRAINT "data_requests_principal_check" CHECK ("principal_kind" IN ('employee', 'former_employee', 'candidate', 'offer')),
    CONSTRAINT "data_requests_channel_check" CHECK ("channel" IN ('me_privacy', 'alumni', 'preboarding', 'candidate_portal', 'logged_by_officer')),
    CONSTRAINT "data_requests_identity_check" CHECK ("identity_method" IS NULL OR "identity_method" IN ('signed_in', 'code_to_registered_contact', 'documents_checked')),
    CONSTRAINT "data_requests_identity_set_check" CHECK (("identity_method" IS NULL) = ("identity_at" IS NULL) AND ("identity_method" IS NULL) = ("due_on" IS NULL)),
    CONSTRAINT "data_requests_status_check" CHECK ("status" IN ('verifying_identity', 'collecting', 'response_ready', 'closed')),
    -- Nothing is collected before identity is verified.
    CONSTRAINT "data_requests_verified_check" CHECK ("status" = 'verifying_identity' OR "identity_method" IS NOT NULL OR "outcome" = 'refused'),
    CONSTRAINT "data_requests_outcome_check" CHECK ("outcome" IS NULL OR "outcome" IN ('done', 'partly_done', 'refused')),
    CONSTRAINT "data_requests_closed_check" CHECK (("status" = 'closed') = ("closed_at" IS NOT NULL) AND ("status" = 'closed') = ("outcome" IS NOT NULL)),
    CONSTRAINT "data_requests_extension_check" CHECK (("extended_to" IS NULL) = ("extension_reason" IS NULL) AND ("extension_reason" IS NULL OR "extension_reason" IN ('large_volume', 'records_abroad', 'legal_hold_decision'))),
    CONSTRAINT "data_requests_refusal_check" CHECK (("outcome" = 'refused') = ("refusal_reason" IS NOT NULL) AND ("refusal_reason" IS NULL OR "refusal_reason" IN ('identity_not_verified', 'legal_hold', 'kept_by_law', 'someone_elses_data', 'repeat_request', 'not_a_principal'))),
    CONSTRAINT "data_requests_number_check" CHECK ("number" > 0)
);
CREATE UNIQUE INDEX "data_requests_org_id_key" ON "data_requests" ("organization_id", "id");
CREATE UNIQUE INDEX "data_requests_number_key" ON "data_requests" ("organization_id", "number");
CREATE INDEX "data_requests_employee_idx" ON "data_requests" ("organization_id", "employee_id");

-- The kit's "Data pull by module" checklist and erasure log: one row per module the request touches.
CREATE TABLE "data_request_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "module" VARCHAR(30) NOT NULL,
    "action" VARCHAR(10) NOT NULL,
    "state" VARCHAR(10) NOT NULL DEFAULT 'todo',
    "kept_reason" VARCHAR(200),
    "done_by" UUID,
    "done_at" TIMESTAMPTZ(3),

    CONSTRAINT "data_request_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "data_request_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "data_request_items_request_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "data_requests"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "data_request_items_action_check" CHECK ("action" IN ('include', 'correct', 'erase', 'keep')),
    CONSTRAINT "data_request_items_state_check" CHECK ("state" IN ('todo', 'done', 'blocked')),
    CONSTRAINT "data_request_items_done_check" CHECK (("state" = 'todo') = ("done_at" IS NULL) AND ("done_at" IS NULL) = ("done_by" IS NULL)),
    CONSTRAINT "data_request_items_blocked_check" CHECK ("state" <> 'blocked' OR "kept_reason" IS NOT NULL)
);
CREATE UNIQUE INDEX "data_request_items_module_key" ON "data_request_items" ("organization_id", "request_id", "module");

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['data_requests', 'data_request_items']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
         WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))',
      t);
    -- dsar-design.md section 5: YukthiX staff never read requests (the console sees counts only).
    EXECUTE format(
      'CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE
         USING ((SELECT app_support_session()) IS NULL)
         WITH CHECK ((SELECT app_support_session()) IS NULL)',
      t);
  END LOOP;
END $$;

-- Answer 3168: handle (see and work requests in scope) and approve (the second person for refusals). Only the System Admin
-- holds them by default; the company names its privacy officer by granting them.
INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'privacy.request.handle', 'See and work data requests (DSAR) in scope'),
  (gen_random_uuid(), 'privacy.request.approve', 'Approve the refusal of a data request (second person)')
ON CONFLICT DO NOTHING;
INSERT INTO "role_permissions" ("role", "permission_id")
SELECT 'org_admin', p."id" FROM "permissions" p WHERE p."key" IN ('privacy.request.handle', 'privacy.request.approve')
ON CONFLICT DO NOTHING;
