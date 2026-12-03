-- Item 106 verification review (clock skew): which applied change is the latest decides what a cap may carry (957), so
-- the time a change is raised and decided is the database's own, never the app server's clock.
CREATE OR REPLACE FUNCTION field_access_changes_db_clock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW."raised_at" := clock_timestamp();
  END IF;
  IF NEW."status" <> 'pending' AND (TG_OP = 'INSERT' OR OLD."status" = 'pending') THEN
    NEW."decided_at" := clock_timestamp();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "field_access_changes_db_clock" BEFORE INSERT OR UPDATE ON "field_access_changes"
  FOR EACH ROW EXECUTE FUNCTION field_access_changes_db_clock();
