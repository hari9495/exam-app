-- Answer 3328: the resignation note and the exit interviewer notes are saved formatted (cleaned HTML); the limits
-- are counted on the words in the API, so the columns hold the tags too. Safe to rerun.
ALTER TABLE "exit_cases" ALTER COLUMN "reason_text" TYPE TEXT;
ALTER TABLE "exit_interview_answers" ALTER COLUMN "hr_notes" TYPE TEXT;
