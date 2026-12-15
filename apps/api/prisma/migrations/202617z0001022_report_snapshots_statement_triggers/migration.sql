-- Report builder part 6 security review (MUST 3, SHOULD 8, NICE 12): the stale-snapshot triggers ran once per changed
-- row and each run scanned the company's snapshot rows. Now they run once per statement over its changed rows
-- (transition tables): the earliest touched date per company is taken once, and only that company's 'heads' days on or
-- after it are deleted. Before deleting, each takes the company's snapshot lock shared (a build holds it alone: see
-- snapshots.ts), so a build can never read the old rows and write them back after this change commits. The delete
-- still runs with the super admin setting for that one statement and the writer's own setting is put back. A transition
-- table needs one trigger per event, so each table has three, all calling one function. search_path is pinned.
SELECT set_config('app.is_super_admin', 'on', true);

DROP TRIGGER IF EXISTS report_snapshots_stale ON "employee_assignments";
DROP TRIGGER IF EXISTS report_snapshots_stale ON "employments";

CREATE OR REPLACE FUNCTION report_snapshots_stale_assignment() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  orgs UUID[];
  sinces DATE[];
  was TEXT := current_setting('app.is_super_admin', true);
BEGIN
  -- Any change to an assignment (its department, its dates, superseding it) touches the days from its start.
  IF TG_OP = 'INSERT' THEN
    SELECT array_agg(org), array_agg(since) INTO orgs, sinces FROM (
      SELECT organization_id AS org, MIN(valid_from) AS since FROM new_rows GROUP BY 1) x;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT array_agg(org), array_agg(since) INTO orgs, sinces FROM (
      SELECT organization_id AS org, MIN(valid_from) AS since FROM old_rows GROUP BY 1) x;
  ELSE
    SELECT array_agg(org), array_agg(since) INTO orgs, sinces FROM (
      SELECT org, MIN(d) AS since FROM (
        SELECT organization_id AS org, valid_from AS d FROM old_rows UNION ALL SELECT organization_id, valid_from FROM new_rows) u
      GROUP BY 1) x;
  END IF;
  FOR i IN 1 .. COALESCE(array_length(orgs, 1), 0) LOOP
    CONTINUE WHEN sinces[i] IS NULL;
    -- Its own statement first: the delete below then reads after any build holding the lock has committed.
    PERFORM pg_advisory_xact_lock_shared(hashtext('snap:' || orgs[i]::text));
    PERFORM set_config('app.is_super_admin', 'on', true);
    DELETE FROM report_snapshots WHERE organization_id = orgs[i] AND source = 'heads' AND day >= sinces[i];
    PERFORM set_config('app.is_super_admin', COALESCE(was, ''), true);
  END LOOP;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION report_snapshots_stale_employment() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  orgs UUID[];
  sinces DATE[];
  was TEXT := current_setting('app.is_super_admin', true);
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT array_agg(org), array_agg(since) INTO orgs, sinces FROM (
      SELECT organization_id AS org, MIN(joined_on) AS since FROM new_rows GROUP BY 1) x;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT array_agg(org), array_agg(since) INTO orgs, sinces FROM (
      SELECT organization_id AS org, MIN(joined_on) AS since FROM old_rows GROUP BY 1) x;
  ELSE
    -- Only the dates that changed count (LEAST and MIN ignore NULLs); a row with none changed adds nothing.
    SELECT array_agg(org), array_agg(since) INTO orgs, sinces FROM (
      SELECT n.organization_id AS org, MIN(LEAST(
        CASE WHEN o.employee_id IS DISTINCT FROM n.employee_id THEN LEAST(o.joined_on, n.joined_on) END,
        CASE WHEN o.joined_on IS DISTINCT FROM n.joined_on THEN LEAST(o.joined_on, n.joined_on) END,
        CASE WHEN o.exited_on IS DISTINCT FROM n.exited_on THEN LEAST(o.exited_on, n.exited_on) END)) AS since
      FROM old_rows o JOIN new_rows n ON n.id = o.id
      GROUP BY 1) x;
  END IF;
  FOR i IN 1 .. COALESCE(array_length(orgs, 1), 0) LOOP
    CONTINUE WHEN sinces[i] IS NULL;
    PERFORM pg_advisory_xact_lock_shared(hashtext('snap:' || orgs[i]::text));
    PERFORM set_config('app.is_super_admin', 'on', true);
    DELETE FROM report_snapshots WHERE organization_id = orgs[i] AND source = 'heads' AND day >= sinces[i];
    PERFORM set_config('app.is_super_admin', COALESCE(was, ''), true);
  END LOOP;
  RETURN NULL;
END $$;

CREATE TRIGGER report_snapshots_stale_ins AFTER INSERT ON "employee_assignments"
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION report_snapshots_stale_assignment();
CREATE TRIGGER report_snapshots_stale_upd AFTER UPDATE ON "employee_assignments"
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION report_snapshots_stale_assignment();
CREATE TRIGGER report_snapshots_stale_del AFTER DELETE ON "employee_assignments"
  REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION report_snapshots_stale_assignment();

CREATE TRIGGER report_snapshots_stale_ins AFTER INSERT ON "employments"
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION report_snapshots_stale_employment();
CREATE TRIGGER report_snapshots_stale_upd AFTER UPDATE ON "employments"
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION report_snapshots_stale_employment();
CREATE TRIGGER report_snapshots_stale_del AFTER DELETE ON "employments"
  REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION report_snapshots_stale_employment();

SELECT set_config('app.is_super_admin', 'off', true);
