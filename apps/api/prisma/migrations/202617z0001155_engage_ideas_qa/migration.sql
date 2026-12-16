-- Answer 3319 (3) and (4): the ideas box and ask-leadership Q&A sessions. Both are "asks": an idea, or a question in a
-- session; people upvote; HR (engage.moderate) sets the status with a reply. Anonymous asks keep no author at all
-- (company settings, off). Blocked words hold an ask for a moderator, as posts.
CREATE TABLE "eng_qa_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "about" VARCHAR(1000),
    "opens_on" DATE NOT NULL,
    "closes_on" DATE NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "eng_qa_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "eng_qa_sessions_dates_check" CHECK ("closes_on" >= "opens_on"),
    CONSTRAINT "eng_qa_sessions_title_check" CHECK (char_length(btrim("title")) >= 3)
);
CREATE INDEX "eng_qa_sessions_org_idx" ON "eng_qa_sessions"("organization_id", "opens_on" DESC);

CREATE TABLE "eng_asks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "session_id" UUID,
    "author_user_id" UUID,
    "title" VARCHAR(150),
    "body" VARCHAR(3000) NOT NULL,
    "status" VARCHAR(14) NOT NULL DEFAULT 'new',
    "reply" VARCHAR(3000),
    "replied_by" UUID,
    "replied_at" TIMESTAMPTZ(3),
    "state" VARCHAR(10) NOT NULL DEFAULT 'published',
    "held_reason" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "eng_asks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "eng_asks_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "eng_qa_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "eng_asks_kind_check" CHECK (("kind" = 'idea' AND "session_id" IS NULL AND "title" IS NOT NULL AND "status" IN ('new', 'under_review', 'planned', 'done', 'not_now'))
                                         OR ("kind" = 'question' AND "session_id" IS NOT NULL AND "title" IS NULL AND "status" IN ('new', 'answered', 'not_now'))),
    CONSTRAINT "eng_asks_state_check" CHECK ("state" IN ('published', 'held', 'hidden')),
    CONSTRAINT "eng_asks_reply_check" CHECK (("reply" IS NULL) = ("replied_at" IS NULL))
);
CREATE INDEX "eng_asks_list_idx" ON "eng_asks"("organization_id", "kind", "session_id", "created_at" DESC);

CREATE TABLE "eng_ask_votes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ask_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    CONSTRAINT "eng_ask_votes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "eng_ask_votes_ask_id_fkey" FOREIGN KEY ("ask_id") REFERENCES "eng_asks"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "eng_ask_votes_key" ON "eng_ask_votes"("ask_id", "user_id");

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['eng_qa_sessions', 'eng_asks', 'eng_ask_votes'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))', t);
    EXECUTE format('CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL)', t);
    EXECUTE format('CREATE POLICY portal_none ON %I AS RESTRICTIVE FOR SELECT USING (app_portal_person() IS NULL)', t);
  END LOOP;
END $$;
