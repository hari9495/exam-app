-- Report builder part 6 review: the stale-snapshot triggers deleted every day from the join date on any change to an
-- employment (an exit on 10 Feb also dropped June's days). Now only the days on or after a date that actually changed
-- are deleted, and nothing when no date (or person) changed. The delete runs with the super admin setting for that one
-- statement and the writer's own setting is put back, so a writer outside the company's context (a system job) can
-- never leave stale days behind. Only the changed row's company is touched (organization_id = the row's). Trigger
-- functions only: nothing an app query can call.
SELECT set_config('app.is_super_admin', 'on', true);

CREATE OR REPLACE FUNCTION report_snapshots_stale_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  org UUID;
  since DATE;
  was TEXT := current_setting('app.is_super_admin', true);
BEGIN
  IF TG_OP = 'DELETE' THEN
    org := OLD.organization_id; since := OLD.valid_from;
  ELSIF TG_OP = 'INSERT' THEN
    org := NEW.organization_id; since := NEW.valid_from;
  ELSE
    -- Any change to an assignment (its department, its dates, superseding it) touches the days from its start.
    org := NEW.organization_id; since := LEAST(OLD.valid_from, NEW.valid_from);
  END IF;
  PERFORM set_config('app.is_super_admin', 'on', true);
  DELETE FROM report_snapshots WHERE organization_id = org AND day >= since;
  PERFORM set_config('app.is_super_admin', COALESCE(was, ''), true);
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION report_snapshots_stale_employment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  org UUID;
  since DATE;
  was TEXT := current_setting('app.is_super_admin', true);
BEGIN
  IF TG_OP = 'DELETE' THEN
    org := OLD.organization_id; since := OLD.joined_on;
  ELSIF TG_OP = 'INSERT' THEN
    org := NEW.organization_id; since := NEW.joined_on;
  ELSIF OLD.employee_id IS DISTINCT FROM NEW.employee_id THEN
    org := NEW.organization_id; since := LEAST(OLD.joined_on, NEW.joined_on);
  ELSE
    -- LEAST ignores NULLs: only the dates that changed count; none changed, nothing is stale.
    org := NEW.organization_id;
    since := LEAST(
      CASE WHEN OLD.joined_on IS DISTINCT FROM NEW.joined_on THEN LEAST(OLD.joined_on, NEW.joined_on) END,
      CASE WHEN OLD.exited_on IS DISTINCT FROM NEW.exited_on THEN LEAST(OLD.exited_on, NEW.exited_on) END
    );
  END IF;
  IF since IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.is_super_admin', 'on', true);
  DELETE FROM report_snapshots WHERE organization_id = org AND day >= since;
  PERFORM set_config('app.is_super_admin', COALESCE(was, ''), true);
  RETURN NULL;
END $$;

SELECT set_config('app.is_super_admin', 'off', true);
