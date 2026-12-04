-- Item 106 verification review. (N2) A cap must carry the LATEST applied change for its field and audience (an older
-- applied change can no longer be reused after a later one closed the field); deleting a cap would open the field
-- again, so the app may not delete caps (company deletion still removes them through the organisation).
-- (N1) A row for System Admins with no role: the audience 'admin'.
CREATE OR REPLACE FUNCTION field_access_rules_by_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE latest uuid;
BEGIN
  SELECT c."id" INTO latest FROM "field_access_changes" c
  WHERE c."organization_id" = NEW."organization_id" AND c."field_source" = NEW."field_source"
    AND c."field_key" = NEW."field_key" AND c."audience" = NEW."audience" AND c."status" = 'applied'
  ORDER BY c."decided_at" DESC NULLS LAST, c."raised_at" DESC LIMIT 1;
  IF NEW."change_id" IS NULL OR latest IS DISTINCT FROM NEW."change_id" OR NOT EXISTS (
    SELECT 1 FROM "field_access_changes" c
    WHERE c."id" = NEW."change_id" AND c."to_level" = NEW."level" AND c."to_reach" = NEW."reach"
  ) THEN
    RAISE EXCEPTION 'field access caps change only through an applied field access change (the latest one)' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

REVOKE DELETE, TRUNCATE ON TABLE "field_access_rules" FROM app_runtime;

ALTER TABLE "field_access_rules" DROP CONSTRAINT "field_access_rules_audience_check";
ALTER TABLE "field_access_rules" ADD CONSTRAINT "field_access_rules_audience_check" CHECK ("audience" IN ('self', 'manager', 'admin') OR "audience" ~ '^role:[0-9a-f-]{36}$');
