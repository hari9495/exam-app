-- Answer 3328: a probation review is saved formatted (cleaned HTML); the limit is counted on the words in the API,
-- so the column holds the tags too. Safe to rerun.
ALTER TABLE "probation_reviews" ALTER COLUMN "comments" TYPE TEXT;
