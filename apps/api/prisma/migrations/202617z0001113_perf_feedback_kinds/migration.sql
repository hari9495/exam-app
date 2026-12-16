-- Answer 3306 (3): feedback takes one of the company's categories (perf.feedback.kinds), up to 40 characters.
ALTER TABLE "feedback_items" ALTER COLUMN "kind" TYPE VARCHAR(40);
