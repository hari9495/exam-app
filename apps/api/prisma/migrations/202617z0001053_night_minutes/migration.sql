-- Answer 3299 (f): late-night hours tracked separately for pay, per location (attendance.night_hours).
ALTER TABLE "payroll_feed_rows" ADD COLUMN IF NOT EXISTS "night_minutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "payroll_feed_rows" DROP CONSTRAINT IF EXISTS "payroll_feed_rows_night_minutes_check";
ALTER TABLE "payroll_feed_rows" ADD CONSTRAINT "payroll_feed_rows_night_minutes_check" CHECK ("night_minutes" >= 0);
