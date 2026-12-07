-- Item 103 with item 106: every custom object field is a governed field of field access, stored as source 'object'
-- with the key "<object key>.<field key>" (both never change once published), so caps, the second person and the
-- floors are the same code as for employee fields.
ALTER TABLE "field_access_rules" ALTER COLUMN "field_key" TYPE VARCHAR(100);
ALTER TABLE "field_access_changes" ALTER COLUMN "field_key" TYPE VARCHAR(100);
ALTER TABLE "field_access_rules" DROP CONSTRAINT "field_access_rules_source_check";
ALTER TABLE "field_access_rules" ADD CONSTRAINT "field_access_rules_source_check" CHECK ("field_source" IN ('builtin', 'custom', 'object'));
