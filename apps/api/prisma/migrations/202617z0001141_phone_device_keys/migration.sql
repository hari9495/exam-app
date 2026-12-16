-- Answer 3347 (phone app, part b): the phone's own key. A phone of the store app binds a P-256 public key (the private
-- half never leaves the phone's chip) with how it was attested; every punch it sends is signed and chained, and
-- chain_head is the hash of the last accepted one. A session signed in on that phone is bound to it
-- (sessions.device_key_id): its refresh must be signed by the phone, and a lost phone's session cannot refresh.
-- device_punch_flags: punches HR must look at (a lost phone's punch, a moved clock, a mock location, a bad signature);
-- a refused punch is never recorded as attendance. Forced RLS, excluded from support sessions.
SELECT set_config('app.is_super_admin', 'on', true);

ALTER TABLE "time_devices"
  ADD COLUMN "public_key" TEXT,
  ADD COLUMN "key_attestation" VARCHAR(10),
  ADD COLUMN "key_bound_at" TIMESTAMPTZ(3),
  ADD COLUMN "chain_head" CHAR(64),
  ADD CONSTRAINT "time_devices_key_attestation_check" CHECK ("key_attestation" IS NULL OR "key_attestation" IN ('play', 'appattest', 'dev'));

ALTER TABLE "sessions" ADD COLUMN "device_key_id" UUID;

CREATE TABLE "device_punch_flags" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "client_ref" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "punched_at" TIMESTAMPTZ(3) NOT NULL,
    "reason" VARCHAR(20) NOT NULL,
    "accepted" BOOLEAN NOT NULL,
    "punch_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    CONSTRAINT "device_punch_flags_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "device_punch_flags_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "device_punch_flags_reason_check" CHECK ("reason" IN ('lost_device', 'bad_signature', 'broken_chain', 'clock_moved', 'time_unchecked', 'mock_location'))
);
CREATE UNIQUE INDEX "device_punch_flags_one_idx" ON "device_punch_flags" ("organization_id", "device_id", "client_ref", "reason");
CREATE INDEX "device_punch_flags_open_idx" ON "device_punch_flags" ("organization_id", "reviewed_at", "created_at");

ALTER TABLE "device_punch_flags" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "device_punch_flags"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "device_punch_flags" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
