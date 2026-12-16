-- Answer 3310 (11): items must be done in order (per course, off).
-- Answer 3310 (12): the course shows in the catalogue for self-enrolment (per course, on); hidden courses are still
-- assigned by L&D, managers and rules.
-- Answer 3310 (16): the signatory's name and title printed on the certificate (the company logo is a company setting).
ALTER TABLE "learning_courses" ADD COLUMN "items_in_order" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "learning_courses" ADD COLUMN "in_catalogue" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "learning_courses" ADD COLUMN "signatory_name" VARCHAR(120);
ALTER TABLE "learning_courses" ADD COLUMN "signatory_title" VARCHAR(120);
ALTER TABLE "learning_courses" ADD CONSTRAINT "learning_courses_signatory_check" CHECK ("signatory_title" IS NULL OR "signatory_name" IS NOT NULL);

-- Answer 3310 (10): when the person was reminded that they have not started (company setting, off), so once.
ALTER TABLE "learning_enrolments" ADD COLUMN "not_started_told_at" TIMESTAMPTZ(3);
