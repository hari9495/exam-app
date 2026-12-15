-- Answer 3328: these texts are now saved as cleaned HTML. The word limits stay in the API (counted on the words,
-- not the tags), so the columns must hold the tags as well: varchar(n) -> text (no table rewrite in Postgres).
ALTER TABLE "goals" ALTER COLUMN "description" TYPE TEXT;
ALTER TABLE "goal_templates" ALTER COLUMN "description" TYPE TEXT;
ALTER TABLE "goal_checkins" ALTER COLUMN "note" TYPE TEXT;
ALTER TABLE "feedback_items" ALTER COLUMN "text" TYPE TEXT;
ALTER TABLE "one_on_ones" ALTER COLUMN "shared_notes" TYPE TEXT;
ALTER TABLE "one_on_one_private_notes" ALTER COLUMN "text" TYPE TEXT;
ALTER TABLE "reviews" ALTER COLUMN "acknowledge_comment" TYPE TEXT;
ALTER TABLE "review_entries" ALTER COLUMN "comment" TYPE TEXT;
ALTER TABLE "review_disagreements" ALTER COLUMN "text" TYPE TEXT;
ALTER TABLE "review_disagreements" ALTER COLUMN "hr_note" TYPE TEXT;
ALTER TABLE "pips" ALTER COLUMN "expectations" TYPE TEXT;
ALTER TABLE "pips" ALTER COLUMN "support" TYPE TEXT;
ALTER TABLE "pips" ALTER COLUMN "employee_comment" TYPE TEXT;
