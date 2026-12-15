-- Answer 3305 (17): professional tax off for one person (for example an exempt category), on their dated statutory
-- profile; the profile's reason is required and the change is audited. Off (false) by default: pay is unchanged.
ALTER TABLE "employee_statutory" ADD COLUMN "pt_off" BOOLEAN NOT NULL DEFAULT false;
