-- Answer 3347 (decided 16 Dec): the phone's attestation (Play Integrity / App Attest) at binding and again once a day
-- at refresh. attested_at is when it last passed.
SELECT set_config('app.is_super_admin', 'on', true);

ALTER TABLE "time_devices" ADD COLUMN "attested_at" TIMESTAMPTZ(3);
UPDATE "time_devices" SET "attested_at" = "key_bound_at" WHERE "key_bound_at" IS NOT NULL;
