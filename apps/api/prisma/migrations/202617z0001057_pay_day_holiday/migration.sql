-- Answer 3305 (1): a pay group's rule for a pay date on a weekend or holiday: the working day before, the working day
-- after, or no change. Pay groups that exist already keep today's behaviour ('none'); new ones get 'previous'.
ALTER TABLE "pay_groups" ADD COLUMN "pay_day_holiday" VARCHAR(8) NOT NULL DEFAULT 'none';
ALTER TABLE "pay_groups" ALTER COLUMN "pay_day_holiday" SET DEFAULT 'previous';
ALTER TABLE "pay_groups" ADD CONSTRAINT "pay_groups_pay_day_holiday_check" CHECK ("pay_day_holiday" IN ('previous', 'next', 'none'));
