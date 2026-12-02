-- Tier 3 item 94: files on a timesheet week (one or more), stored through the shared file pipeline (files: type and size
-- checks, SHA-256, virus scan). The person adds and removes them while the week is not approved; its approvers read them.
CREATE TABLE "timesheet_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "timesheet_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "timesheet_files_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "timesheet_files_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "timesheet_files_timesheet_fkey" FOREIGN KEY ("timesheet_id") REFERENCES "timesheets"("id") ON DELETE CASCADE,
    CONSTRAINT "timesheet_files_file_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE CASCADE
);
CREATE INDEX "timesheet_files_sheet_idx" ON "timesheet_files" ("organization_id", "timesheet_id");

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['timesheet_files']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
         WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))',
      t);
    EXECUTE format(
      'CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE
         USING ((SELECT app_support_session()) IS NULL)
         WITH CHECK ((SELECT app_support_session()) IS NULL)',
      t);
  END LOOP;
END $$;
