-- Answer 3300 (1) / 3247: Pause, a status with a company reason. A pause is a long absence of kind 'pause' with the
-- reason HR picked, and what the company's settings said at the time about pay and sign-in (leave credits use the
-- existing "accrues" column). access_pause: none, scheduled (sign-in stops on the first day), active (stopped), ended (came back; an
-- extension stops it again).
ALTER TABLE "long_absences" ADD COLUMN "reason" VARCHAR(60);
ALTER TABLE "long_absences" ADD COLUMN "paid" BOOLEAN;
ALTER TABLE "long_absences" ADD COLUMN "access_pause" VARCHAR(10) NOT NULL DEFAULT 'none';
ALTER TABLE "long_absences" DROP CONSTRAINT "long_absences_kind_check";
ALTER TABLE "long_absences" ADD CONSTRAINT "long_absences_kind_check" CHECK ("kind" IN ('maternity', 'sabbatical', 'lwp', 'pause'));
ALTER TABLE "long_absences" ADD CONSTRAINT "long_absences_pause_check" CHECK (("kind" = 'pause') = ("reason" IS NOT NULL AND "paid" IS NOT NULL));
ALTER TABLE "long_absences" ADD CONSTRAINT "long_absences_access_check" CHECK ("access_pause" IN ('none', 'scheduled', 'active', 'ended') AND ("access_pause" = 'none' OR "kind" = 'pause'));

-- Return-to-work tasks start from a pause's first day back.
ALTER TABLE "journeys" DROP CONSTRAINT "journeys_subject_check";
ALTER TABLE "journeys" ADD CONSTRAINT "journeys_subject_check" CHECK ("subject_type" IN ('preboarding', 'exit_case', 'employment', 'employee_change', 'leave_request', 'long_absence'));
