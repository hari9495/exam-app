-- Answer 3328: a change plan and review and a problem workaround are saved formatted (cleaned HTML); the limits are
-- counted on the words in the API, so the columns hold the tags too. Safe to rerun.
ALTER TABLE "sd_changes" ALTER COLUMN "plan" TYPE TEXT;
ALTER TABLE "sd_changes" ALTER COLUMN "review" TYPE TEXT;
ALTER TABLE "sd_problems" ALTER COLUMN "workaround" TYPE TEXT;
