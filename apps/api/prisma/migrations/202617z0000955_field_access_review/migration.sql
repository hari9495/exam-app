-- Item 106 security review. (1) An opening is a higher level OR more records while the new level still shows
-- something; the maker may apply only a true closing (Hidden, or neither the level nor the reach goes up).
-- (2) A cap changes only with the applied change that carries it: field_access_rules.change_id must name an applied
-- field_access_changes row for the same field and audience with the same level and reach.
ALTER TABLE "field_access_changes" DROP CONSTRAINT "field_access_changes_second_person_check";
ALTER TABLE "field_access_changes" ADD CONSTRAINT "field_access_changes_second_person_check" CHECK (
  "status" <> 'applied' OR "decided_by" IS DISTINCT FROM "raised_by"
  OR "to_level" = 'hidden'
  OR (array_position(ARRAY['hidden','masked','view','edit'], "to_level") <= array_position(ARRAY['hidden','masked','view','edit'], "from_level")
      AND array_position(ARRAY['own','team','entity','company'], "to_reach") <= array_position(ARRAY['own','team','entity','company'], "from_reach"))
);

ALTER TABLE "field_access_rules" ADD COLUMN "change_id" UUID;
-- Rows written before this migration take the latest applied change that matches them.
UPDATE "field_access_rules" r SET "change_id" = (
  SELECT c."id" FROM "field_access_changes" c
  WHERE c."organization_id" = r."organization_id" AND c."field_source" = r."field_source" AND c."field_key" = r."field_key"
    AND c."audience" = r."audience" AND c."status" = 'applied' AND c."to_level" = r."level" AND c."to_reach" = r."reach"
  ORDER BY c."decided_at" DESC NULLS LAST LIMIT 1);
ALTER TABLE "field_access_rules" ADD CONSTRAINT "field_access_rules_change_id_fkey" FOREIGN KEY ("change_id") REFERENCES "field_access_changes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION field_access_rules_by_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."change_id" IS NULL OR NOT EXISTS (
    SELECT 1 FROM "field_access_changes" c
    WHERE c."id" = NEW."change_id" AND c."organization_id" = NEW."organization_id" AND c."field_source" = NEW."field_source"
      AND c."field_key" = NEW."field_key" AND c."audience" = NEW."audience" AND c."status" = 'applied'
      AND c."to_level" = NEW."level" AND c."to_reach" = NEW."reach"
  ) THEN
    RAISE EXCEPTION 'field access caps change only through an applied field access change' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "field_access_rules_by_change" BEFORE INSERT OR UPDATE ON "field_access_rules"
  FOR EACH ROW EXECUTE FUNCTION field_access_rules_by_change();
