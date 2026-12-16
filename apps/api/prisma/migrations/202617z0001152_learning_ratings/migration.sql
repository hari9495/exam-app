-- Answer 3310 (15): a learner rates a course once after finishing it (company setting, off).
-- Answer 3324 (3): N days after someone finishes a course (default 30), their manager is asked once to rate 1-5 how
-- they use it, with a note; shown in the course report (company setting, off).
-- Both are rows of learning_feedback on the enrolment; they belong to no session.
ALTER TABLE "learning_feedback" ALTER COLUMN "session_id" DROP NOT NULL;
ALTER TABLE "learning_feedback" DROP CONSTRAINT "learning_feedback_kind_check";
ALTER TABLE "learning_feedback" ADD CONSTRAINT "learning_feedback_kind_check" CHECK ("kind" IN ('reaction', 'check', 'course', 'manager'));
ALTER TABLE "learning_feedback" DROP CONSTRAINT "learning_feedback_scores_check";
ALTER TABLE "learning_feedback" ADD CONSTRAINT "learning_feedback_scores_check" CHECK (
  ("kind" = 'reaction' AND "session_id" IS NOT NULL AND "overall" BETWEEN 1 AND 5 AND "trainer" BETWEEN 1 AND 5 AND "applying" IS NULL)
  OR ("kind" = 'check' AND "session_id" IS NOT NULL AND "overall" IS NULL AND "trainer" IS NULL AND "applying" IN ('yes', 'partly', 'no', 'early'))
  OR ("kind" IN ('course', 'manager') AND "overall" BETWEEN 1 AND 5 AND "trainer" IS NULL AND "applying" IS NULL)
);
CREATE INDEX "learning_feedback_enrolment_idx" ON "learning_feedback"("organization_id", "enrolment_id");

-- When the manager was asked for 3324 (3), so the daily run asks once.
ALTER TABLE "learning_enrolments" ADD COLUMN "manager_rating_asked_at" TIMESTAMPTZ(3);
