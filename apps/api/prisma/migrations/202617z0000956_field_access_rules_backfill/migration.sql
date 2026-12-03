-- Item 106 review: 955's backfill of field_access_rules.change_id ran under forced row-level security without a
-- company, so it matched nothing. Run it again as the platform (this transaction only); the trigger checks each row.
SELECT set_config('app.is_super_admin', 'on', true);
UPDATE "field_access_rules" r SET "change_id" = (
  SELECT c."id" FROM "field_access_changes" c
  WHERE c."organization_id" = r."organization_id" AND c."field_source" = r."field_source" AND c."field_key" = r."field_key"
    AND c."audience" = r."audience" AND c."status" = 'applied' AND c."to_level" = r."level" AND c."to_reach" = r."reach"
  ORDER BY c."decided_at" DESC NULLS LAST LIMIT 1)
WHERE r."change_id" IS NULL;
