-- Platform tools group 3 part 2 (PLT-34, PLT-36): lookup tables that rules read, and validation rules on People
-- records. Validation rules are P19 rules of kind 'validation' (versioned like automations); a lookup table maps a
-- People field (location, department, grade, designation or employment type) to a value, each row with valid-from and
-- valid-to dates, so a rule reads the value in force on the record's date.
ALTER TABLE "rules" DROP CONSTRAINT "rules_kind_check";
ALTER TABLE "rules" ADD CONSTRAINT "rules_kind_check" CHECK ("kind" IN ('automation', 'validation'));

CREATE TABLE "lookup_tables" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "key_field" VARCHAR(20) NOT NULL,
    "value_label" VARCHAR(60) NOT NULL,
    "value_type" VARCHAR(6) NOT NULL,
    "owner_user_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lookup_tables_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "lookup_tables_org_id_key" UNIQUE ("organization_id", "id"),
    CONSTRAINT "lookup_tables_name_key" UNIQUE ("organization_id", "name"),
    CONSTRAINT "lookup_tables_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "lookup_tables_key_check" CHECK ("key_field" IN ('location', 'department', 'grade', 'designation', 'employment_type')),
    CONSTRAINT "lookup_tables_type_check" CHECK ("value_type" IN ('number', 'text'))
);

CREATE TABLE "lookup_rows" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "table_id" UUID NOT NULL,
    "key_id" UUID NOT NULL,
    "value" VARCHAR(200) NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lookup_rows_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "lookup_rows_table_fkey" FOREIGN KEY ("organization_id", "table_id") REFERENCES "lookup_tables"("organization_id", "id") ON DELETE CASCADE,
    CONSTRAINT "lookup_rows_dates_check" CHECK ("valid_to" IS NULL OR "valid_to" >= "valid_from")
);
CREATE INDEX "lookup_rows_key_idx" ON "lookup_rows" ("organization_id", "table_id", "key_id", "valid_from");

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['lookup_tables', 'lookup_rows']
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
