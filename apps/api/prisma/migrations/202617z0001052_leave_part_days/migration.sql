-- Answer 3299 (b) / (c): quarter days and leave in hours. A day of leave may be any share of a day (0.25, 0.75, hours);
-- the request keeps the hours asked for.
ALTER TABLE "leave_request_days" DROP CONSTRAINT IF EXISTS "leave_request_days_portion_check";
ALTER TABLE "leave_request_days" ADD CONSTRAINT "leave_request_days_portion_check" CHECK ("portion" >= 0 AND "portion" <= 1);
ALTER TABLE "leave_requests" ADD COLUMN IF NOT EXISTS "hours" NUMERIC(4, 1);
ALTER TABLE "leave_requests" DROP CONSTRAINT IF EXISTS "leave_requests_hours_check";
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_hours_check" CHECK ("hours" IS NULL OR ("hours" > 0 AND "hours" < 24));
