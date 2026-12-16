-- Answer 3306 (3): the company's categories replace the fixed praise/suggestion list; the service checks the kind against perf.feedback.kinds.
ALTER TABLE "feedback_items" DROP CONSTRAINT "feedback_items_kind_check";
ALTER TABLE "feedback_items" ADD CONSTRAINT "feedback_items_kind_check" CHECK (length(btrim("kind")) BETWEEN 1 AND 40);
