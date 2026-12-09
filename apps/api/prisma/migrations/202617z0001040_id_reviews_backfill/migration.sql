-- Proctoring part 3 (answer 3195): manual identity checks still waiting in the accommodation queue move to the ID
-- review queue. The test owner keeps the other help asked for; a request for the identity check alone (no file) has
-- nothing left for them and goes.
SELECT set_config('app.is_super_admin', 'on', true);

INSERT INTO "id_reviews" ("organization_id", "invitation_id", "created_at")
SELECT "organization_id", "invitation_id", "created_at" FROM "accommodation_requests"
WHERE "status" = 'pending' AND 'identity' = ANY("kinds") AND "organization_id" IS NOT NULL
ON CONFLICT DO NOTHING;

DELETE FROM "accommodation_requests" WHERE "status" = 'pending' AND "kinds" = ARRAY['identity']::varchar(20)[] AND "evidence_path" IS NULL;
UPDATE "accommodation_requests" SET "kinds" = array_remove("kinds", 'identity')
WHERE "status" = 'pending' AND 'identity' = ANY("kinds") AND cardinality("kinds") > 1;
