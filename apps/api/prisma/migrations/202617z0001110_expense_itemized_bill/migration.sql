-- Answer 3313 (2): one bill itemized across categories. Its lines share bill_group_id (the first line's id) and the
-- bill's total; each line keeps its own category, amount, GST and policy check, and the lines must add up to the bill.
ALTER TABLE "expense_lines" ADD COLUMN "bill_group_id" UUID, ADD COLUMN "bill_total" DECIMAL(14,2);
ALTER TABLE "expense_lines" ADD CONSTRAINT "expense_lines_bill_total_check" CHECK ("bill_total" IS NULL OR ("bill_total" > 0 AND "bill_group_id" IS NOT NULL));
CREATE INDEX "expense_lines_bill_group_idx" ON "expense_lines" ("bill_group_id") WHERE "bill_group_id" IS NOT NULL;
