-- Answer 3303 (7): a petty cash box with a named holder. Top-ups are asked for and approved (never by the holder), spends
-- are recorded with their bills, and each month is reconciled: the cash counted against what the box should hold, with a
-- reason for any difference. Rows are never deleted (the box is closed; a top-up is rejected).
CREATE TABLE "petty_cash_boxes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "legal_entity_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "holder_employee_id" UUID NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" VARCHAR(8) NOT NULL DEFAULT 'open',
    "created_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "petty_cash_boxes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "petty_cash_boxes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "petty_cash_boxes_legal_entity_id_fkey" FOREIGN KEY ("legal_entity_id") REFERENCES "legal_entities"("id"),
    CONSTRAINT "petty_cash_boxes_holder_fkey" FOREIGN KEY ("holder_employee_id") REFERENCES "employees"("id"),
    CONSTRAINT "petty_cash_boxes_status_check" CHECK ("status" IN ('open', 'closed'))
);
CREATE UNIQUE INDEX "petty_cash_boxes_name_key" ON "petty_cash_boxes" ("organization_id", lower("name"));
CREATE INDEX "petty_cash_boxes_holder_idx" ON "petty_cash_boxes" ("organization_id", "holder_employee_id");

CREATE TABLE "petty_cash_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "box_id" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "status" VARCHAR(10) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "on_date" DATE NOT NULL,
    "category_code" VARCHAR(40),
    "description" VARCHAR(300),
    "bill_file_id" UUID,
    "period" CHAR(7),
    "expected" DECIMAL(14,2),
    "difference" DECIMAL(14,2),
    "reason" VARCHAR(500),
    "requested_by" UUID,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "petty_cash_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "petty_cash_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "petty_cash_entries_box_fkey" FOREIGN KEY ("box_id") REFERENCES "petty_cash_boxes"("id"),
    CONSTRAINT "petty_cash_entries_bill_fkey" FOREIGN KEY ("bill_file_id") REFERENCES "files"("id"),
    CONSTRAINT "petty_cash_entries_kind_check" CHECK ("kind" IN ('top_up', 'spend', 'reconcile')),
    CONSTRAINT "petty_cash_entries_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected', 'recorded')),
    CONSTRAINT "petty_cash_entries_amount_check" CHECK ("amount" >= 0),
    CONSTRAINT "petty_cash_entries_spend_check" CHECK ("kind" <> 'spend' OR ("bill_file_id" IS NOT NULL AND "category_code" IS NOT NULL AND "amount" > 0)),
    CONSTRAINT "petty_cash_entries_reconcile_check" CHECK ("kind" <> 'reconcile' OR ("period" IS NOT NULL AND "expected" IS NOT NULL AND "difference" IS NOT NULL AND ("difference" = 0 OR "reason" IS NOT NULL)))
);
CREATE INDEX "petty_cash_entries_box_idx" ON "petty_cash_entries" ("organization_id", "box_id", "on_date");
CREATE UNIQUE INDEX "petty_cash_entries_period_key" ON "petty_cash_entries" ("box_id", "period") WHERE "kind" = 'reconcile';

REVOKE DELETE, TRUNCATE ON TABLE "petty_cash_boxes", "petty_cash_entries" FROM app_runtime;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['petty_cash_boxes', 'petty_cash_entries']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
         WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))',
      t);
    -- P02 Q8: YukthiX support never reads expense money records.
    EXECUTE format(
      'CREATE POLICY support_session_excluded ON %I AS RESTRICTIVE
         USING ((SELECT app_support_session()) IS NULL)
         WITH CHECK ((SELECT app_support_session()) IS NULL)',
      t);
  END LOOP;
END $$;
