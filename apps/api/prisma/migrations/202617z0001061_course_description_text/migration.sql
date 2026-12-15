-- Answer 3328: a course description is saved formatted (cleaned HTML); the 2,000 characters are counted on the words
-- in the API, so the column holds the tags too.
ALTER TABLE "learning_courses" ALTER COLUMN "description" TYPE TEXT;
