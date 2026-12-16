-- Answer 3300 (10): a person's private locker. Their own files that HR cannot open (HR sees only how many there are).
-- The bytes are an ordinary stored file (files, virus-checked); removing one takes the row away and purges the bytes.
CREATE TABLE "locker_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "locker_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "locker_items_file_key" UNIQUE ("file_id"),
    CONSTRAINT "locker_items_file_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE CASCADE
);
CREATE INDEX "locker_items_person_idx" ON "locker_items" ("organization_id", "person_id");

ALTER TABLE "locker_items" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "locker_items"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "locker_items" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE UPDATE, TRUNCATE ON TABLE "locker_items" FROM app_runtime;
