-- Answer 3227 (D-082): HR can set a field worker's mobile number for sign-in; it waits here until the person confirms the
-- one-time code sent to it, and only then becomes users.mobile_number (verified). Sign-in never reads these columns.
-- users already has forced RLS (tenant_isolation); the new columns inherit it.
-- Re-runnable (IF NOT EXISTS / DROP IF EXISTS): this was first numbered 1039 on one local database before being
-- renumbered to the reserved 1043, so it must also apply where the columns are already there.
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "pending_mobile_number" VARCHAR(16),
  ADD COLUMN IF NOT EXISTS "pending_mobile_set_by" UUID,
  ADD COLUMN IF NOT EXISTS "pending_mobile_set_at" TIMESTAMPTZ(3),
  DROP CONSTRAINT IF EXISTS "users_pending_mobile_number_e164_check",
  ADD CONSTRAINT "users_pending_mobile_number_e164_check" CHECK ("pending_mobile_number" IS NULL OR "pending_mobile_number" ~ '^\+[1-9][0-9]{6,14}$');
