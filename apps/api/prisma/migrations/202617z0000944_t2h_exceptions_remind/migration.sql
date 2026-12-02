-- T2-H (answer 2926): Remind on the attendance exceptions uses the nudges table (once a person per India day).
ALTER TABLE "nudges" DROP CONSTRAINT "nudges_item_check";
ALTER TABLE "nudges" ADD CONSTRAINT "nudges_item_check" CHECK ("item" IN ('check_in', 'hybrid_plan', 'licence_renew', 'exceptions'));
