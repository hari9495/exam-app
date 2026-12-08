-- Copilot part 1 (copilot-design.md section 11 part 1; answers 3090-3096, 3099, 3104, 3105): the company copilot's
-- conversations, its messages and the turns each person used per India hour (the hourly and daily limits). A
-- conversation is the person's own (RLS: the company, then the person) and never read by YukthiX staff (3095): no staff
-- page reads these tables, and support sessions are excluded. The nightly clean-up deletes conversations past the
-- company's copilot.keep_days (super-admin context); the audit rows (no words) stay.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "copilot_conversations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "channel" VARCHAR(10) NOT NULL DEFAULT 'web',
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "turns" SMALLINT NOT NULL DEFAULT 0,
    CONSTRAINT "copilot_conversations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "copilot_conversations_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "copilot_conversations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "copilot_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
    CONSTRAINT "copilot_conversations_channel_check" CHECK ("channel" IN ('web', 'phone', 'chat')),
    -- Section 6: at most 40 turns in one conversation.
    CONSTRAINT "copilot_conversations_turns_check" CHECK ("turns" BETWEEN 0 AND 40)
);
CREATE INDEX "copilot_conversations_user_idx" ON "copilot_conversations" ("organization_id", "user_id", "last_at" DESC);
CREATE INDEX "copilot_conversations_last_idx" ON "copilot_conversations" ("last_at");

CREATE TABLE "copilot_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" VARCHAR(10) NOT NULL,
    "text" VARCHAR(4000) NOT NULL,
    -- The tool calls of an answer: name, arguments hash and row count (never the rows).
    "tools" JSONB NOT NULL DEFAULT '[]',
    "credits" SMALLINT NOT NULL DEFAULT 0,
    "outcome" VARCHAR(20),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "copilot_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "copilot_messages_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "copilot_messages_conversation_fkey" FOREIGN KEY ("organization_id", "conversation_id") REFERENCES "copilot_conversations"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "copilot_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "copilot_messages_role_check" CHECK ("role" IN ('user', 'assistant')),
    CONSTRAINT "copilot_messages_outcome_check" CHECK ("outcome" IS NULL OR "outcome" IN ('answered', 'limit', 'refused', 'error')),
    CONSTRAINT "copilot_messages_answer_check" CHECK ("role" = 'assistant' OR ("outcome" IS NULL AND "credits" = 0))
);
CREATE INDEX "copilot_messages_conversation_idx" ON "copilot_messages" ("conversation_id", "created_at");

-- Turns per person per India hour, counted with one atomic upsert that refuses past the hourly and daily limits.
CREATE TABLE "copilot_usage" (
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "hour" SMALLINT NOT NULL,
    "turns" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "copilot_usage_pkey" PRIMARY KEY ("user_id", "day", "hour"),
    CONSTRAINT "copilot_usage_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "copilot_usage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
    CONSTRAINT "copilot_usage_hour_check" CHECK ("hour" BETWEEN 0 AND 23),
    CONSTRAINT "copilot_usage_turns_check" CHECK ("turns" >= 0)
);

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['copilot_conversations', 'copilot_messages', 'copilot_usage'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))', t);
    -- The person only: nobody else in the company (HR, a System Admin) reads someone's copilot chat.
    EXECUTE format('CREATE POLICY owner_only ON %I AS RESTRICTIVE USING ((SELECT app_is_super_admin()) OR user_id = (SELECT app_current_user_id())) WITH CHECK ((SELECT app_is_super_admin()) OR user_id = (SELECT app_current_user_id()))', t);
    EXECUTE format('CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL)', t);
  END LOOP;
END $$;
REVOKE TRUNCATE ON TABLE "copilot_conversations", "copilot_messages", "copilot_usage" FROM app_runtime;
