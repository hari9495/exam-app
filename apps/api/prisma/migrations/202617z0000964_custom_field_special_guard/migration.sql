-- Question 3080, security review: a value of a Special company field is never written to the plain value columns, even
-- by a save that read the field's class before it became Special (the services also lock the definition row). The
-- trigger refuses such a write, so the guard does not depend on every code path.
CREATE FUNCTION custom_field_values_special_sealed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."value_text" IS NOT NULL OR NEW."value_number" IS NOT NULL OR NEW."value_date" IS NOT NULL)
     AND EXISTS (SELECT 1 FROM "custom_field_definitions" d WHERE d."id" = NEW."definition_id" AND d."data_class" = 'special') THEN
    RAISE EXCEPTION 'a Special field value is kept only sealed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "custom_field_values_special_sealed" BEFORE INSERT OR UPDATE ON "custom_field_values"
  FOR EACH ROW EXECUTE FUNCTION custom_field_values_special_sealed();
