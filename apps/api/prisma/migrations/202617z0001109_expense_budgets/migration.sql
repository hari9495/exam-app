-- Answer 3313 (1): expense budgets per category, department, cost centre or person for a period. A claim that brings a
-- budget to the company's warning percent is flagged ('budget'); over the budget it is flagged, or refused when the
-- company says so. A budget is ended (ended_at), never deleted.
CREATE TABLE "expense_budgets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "scope_type" VARCHAR(12) NOT NULL,
    "scope_key" VARCHAR(80) NOT NULL,
    "label" VARCHAR(160) NOT NULL,
    "from_on" DATE NOT NULL,
    "to_on" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "created_by" UUID,
    "ended_at" TIMESTAMPTZ(3),
    "ended_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_budgets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "expense_budgets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "expense_budgets_scope_check" CHECK ("scope_type" IN ('category', 'department', 'cost_centre', 'employee')),
    CONSTRAINT "expense_budgets_dates_check" CHECK ("to_on" >= "from_on"),
    CONSTRAINT "expense_budgets_amount_check" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "expense_budgets_live_key" ON "expense_budgets" ("organization_id", "scope_type", "scope_key", "from_on", "currency") WHERE "ended_at" IS NULL;
CREATE INDEX "expense_budgets_org_idx" ON "expense_budgets" ("organization_id", "to_on");

REVOKE DELETE, TRUNCATE ON TABLE "expense_budgets" FROM app_runtime;
ALTER TABLE "expense_budgets" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "expense_budgets" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
-- P02 Q8: YukthiX support never reads expense money records.
CREATE POLICY support_session_excluded ON "expense_budgets" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);

ALTER TABLE "expense_flags" DROP CONSTRAINT "expense_flags_kind_check",
    ADD CONSTRAINT "expense_flags_kind_check" CHECK ("kind" IN ('same_receipt', 'same_invoice', 'look_alike', 'look_alike_image', 'split', 'just_under', 'old_receipt', 'outside_employment', 'on_leave', 'per_diem_overlap', 'ocr_mismatch', 'gstin_invalid', 'gst_maths', 'einvoice_invalid', 'over_limit', 'fx_rate', 'outside_trip', 'budget'));
