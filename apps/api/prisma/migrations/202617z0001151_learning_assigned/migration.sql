-- Answers 3324 (1) and 3310 (13): L&D assigns named people a course with a due date, and managers assign their own
-- team (company setting, on by default). These enrolments are 'assigned'; reports and reminders count them like any
-- other.
ALTER TABLE "learning_enrolments" DROP CONSTRAINT "learning_enrolments_source_check";
ALTER TABLE "learning_enrolments" ADD CONSTRAINT "learning_enrolments_source_check" CHECK ("source" IN ('rule', 'renewal', 'self', 'nominated', 'assigned'));
