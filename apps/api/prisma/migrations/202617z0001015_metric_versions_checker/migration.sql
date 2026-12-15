-- Report builder part 4 security review (SHOULD 2 and 3): the second person is neither the draft's author nor the one
-- who asked to publish it, and a Confidential metric never becomes Internal without a second person.
SELECT set_config('app.is_super_admin', 'on', true);

-- Who asked to publish (made_by is the draft's author). A Confidential version's approver is neither of them.
ALTER TABLE "metric_versions" ADD COLUMN "requested_by" UUID;
ALTER TABLE "metric_versions" DROP CONSTRAINT "metric_versions_checker_check";
ALTER TABLE "metric_versions" ADD CONSTRAINT "metric_versions_checker_check" CHECK (
  "sensitivity" <> 'Confidential'
  OR ("approved_by" IS NOT NULL AND "approved_by" <> "made_by" AND ("requested_by" IS NULL OR "approved_by" <> "requested_by"))
);

-- Lowering a Confidential metric to Internal goes through a second person too.
CREATE FUNCTION metric_versions_no_silent_lowering() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  before_sens TEXT;
BEGIN
  IF NEW.sensitivity = 'Internal' AND NEW.approved_by IS NULL THEN
    SELECT v.sensitivity INTO before_sens FROM metric_versions v
      WHERE v.organization_id = NEW.organization_id AND v.metric_id = NEW.metric_id AND v.version < NEW.version
      ORDER BY v.version DESC LIMIT 1;
    IF before_sens = 'Confidential' THEN
      RAISE EXCEPTION 'A Confidential metric becomes Internal only with a second person''s approval.' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER metric_versions_no_silent_lowering BEFORE INSERT ON "metric_versions" FOR EACH ROW EXECUTE FUNCTION metric_versions_no_silent_lowering();

SELECT set_config('app.is_super_admin', 'off', true);
