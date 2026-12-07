-- Question 3080 (founder approved): a Special class for the company's own employee fields, with its own key
-- (employee.special_fields.view), floored like Aadhaar and Special custom object fields. A Special value is kept only
-- sealed (value_encrypted, the organisation's key) with its mask (value_mask): never in the plain value columns, so it
-- is never searched, filtered, sorted or exported in the clear.
SELECT set_config('app.is_super_admin', 'on', true);

ALTER TABLE "custom_field_definitions" DROP CONSTRAINT "custom_field_definitions_data_class_check";
ALTER TABLE "custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_data_class_check"
  CHECK ("data_class" IN ('public', 'internal', 'personal', 'confidential', 'special') AND ("data_class" <> 'special' OR "entity_type" = 'employee'));

ALTER TABLE "custom_field_values" ADD COLUMN "value_encrypted" TEXT;
ALTER TABLE "custom_field_values" ADD COLUMN "value_mask" VARCHAR(40);
ALTER TABLE "custom_field_values" ADD CONSTRAINT "custom_field_values_sealed_check"
  CHECK ("value_encrypted" IS NULL OR ("value_text" IS NULL AND "value_number" IS NULL AND "value_date" IS NULL));

INSERT INTO "permissions" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'employee.special_fields.view', 'See Special company fields in full (encrypted; every full view recorded)')
ON CONFLICT DO NOTHING;
