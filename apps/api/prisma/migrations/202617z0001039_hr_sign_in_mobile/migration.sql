-- Answer 3227 (D-082): HR can set a field worker's mobile number for sign-in; it waits here until the person confirms the
-- one-time code sent to it, and only then becomes users.mobile_number (verified). Sign-in never reads these columns.
-- users already has forced RLS (tenant_isolation); the new columns inherit it.
ALTER TABLE "users"
  ADD COLUMN "pending_mobile_number" VARCHAR(16),
  ADD COLUMN "pending_mobile_set_by" UUID,
  ADD COLUMN "pending_mobile_set_at" TIMESTAMPTZ(3),
  ADD CONSTRAINT "users_pending_mobile_number_e164_check" CHECK ("pending_mobile_number" IS NULL OR "pending_mobile_number" ~ '^\+[1-9][0-9]{6,14}$');
