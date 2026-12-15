-- Answer 3306 (2): quick feedback given anonymously. The author stays in from_employee_id for the audited reveal only.
ALTER TABLE "feedback_items" ADD COLUMN "anonymous" BOOLEAN NOT NULL DEFAULT false;
