-- Answer 3300 (8): the kind of pay change, from the company's list (setting payroll.revision.reasons; starter list
-- Annual hike, Promotion, Mid-year revision, Adjustment, Correction). Optional; kept with the package of the change.
ALTER TABLE "compensation_packages" ADD COLUMN "revision_reason" VARCHAR(60);
