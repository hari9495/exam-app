-- Answer 3324 (4): an announcement can be pinned until a date; the day after, the pin drops off by itself. No date
-- keeps today's behaviour (pinned until someone removes it).
ALTER TABLE "eng_posts" ADD COLUMN "pinned_until" DATE;
ALTER TABLE "eng_posts" ADD CONSTRAINT "eng_posts_pinned_until_check" CHECK ("pinned_until" IS NULL OR "pinned");
