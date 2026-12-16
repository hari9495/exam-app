-- Answer 3319 (1): an event is a post with a start, an optional end, venue, seat limit and reply-by day; people answer
-- Going / Maybe / Not going; the day before, Going and Maybe are reminded once.
ALTER TABLE "eng_posts" DROP CONSTRAINT "eng_posts_kind_check";
ALTER TABLE "eng_posts" ADD CONSTRAINT "eng_posts_kind_check" CHECK ("kind" IN ('announcement', 'update', 'poll', 'kudos', 'celebration', 'event'));
ALTER TABLE "eng_posts"
  ADD COLUMN "event_starts_at" TIMESTAMPTZ(3),
  ADD COLUMN "event_ends_at" TIMESTAMPTZ(3),
  ADD COLUMN "event_venue" VARCHAR(300),
  ADD COLUMN "event_seats" INTEGER,
  ADD COLUMN "event_reply_by" DATE,
  ADD COLUMN "event_reminded_at" TIMESTAMPTZ(3);
ALTER TABLE "eng_posts" ADD CONSTRAINT "eng_posts_event_check" CHECK (
  ("kind" = 'event') = ("event_starts_at" IS NOT NULL)
  AND ("kind" <> 'event' OR ("space_id" IS NOT NULL AND "author_user_id" IS NOT NULL AND char_length("body") <= 3000))
  AND ("event_ends_at" IS NULL OR "event_ends_at" > "event_starts_at")
  AND ("event_seats" IS NULL OR "event_seats" BETWEEN 1 AND 10000)
);

CREATE TABLE "eng_event_rsvps" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "answer" VARCHAR(10) NOT NULL,
    "answered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "eng_event_rsvps_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "eng_event_rsvps_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "eng_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "eng_event_rsvps_answer_check" CHECK ("answer" IN ('going', 'maybe', 'not_going'))
);
CREATE UNIQUE INDEX "eng_event_rsvps_key" ON "eng_event_rsvps"("post_id", "user_id");
CREATE INDEX "eng_event_rsvps_user_idx" ON "eng_event_rsvps"("organization_id", "user_id");

ALTER TABLE "eng_event_rsvps" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "eng_event_rsvps"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "eng_event_rsvps" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY portal_none ON "eng_event_rsvps" AS RESTRICTIVE FOR SELECT USING (app_portal_person() IS NULL);
