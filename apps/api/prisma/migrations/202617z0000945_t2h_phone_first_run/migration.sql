-- T2-H (answer 2928): the phone first-run steps, shown once a person, remembered here (tour id phone_first_run).
ALTER TABLE "tour_progress" DROP CONSTRAINT "tour_progress_tour_check";
ALTER TABLE "tour_progress" ADD CONSTRAINT "tour_progress_tour_check" CHECK ("tour_id" IN ('employee', 'manager', 'payroll', 'admin', 'all', 'phone_first_run'));
