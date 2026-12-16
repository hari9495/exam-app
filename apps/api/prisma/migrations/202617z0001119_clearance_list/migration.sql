-- Answer 3308 (4): a company clearance list. Each item is due a number of days from the last working day (kept as days,
-- so a changed last day moves the due day too); overdue items remind their owner; HR can reopen a signed-off item with an
-- audited reason. Forward-only; RLS on clearance_items is unchanged (same rows, new columns).
ALTER TABLE "clearance_items"
  ADD COLUMN "due_days" INTEGER,
  ADD COLUMN "reminded_on" DATE,
  ADD COLUMN "reopened_at" TIMESTAMPTZ(3),
  ADD COLUMN "reopened_by" UUID,
  ADD COLUMN "reopen_reason" VARCHAR(300);
ALTER TABLE "clearance_items"
  ADD CONSTRAINT "clearance_items_due_days_check" CHECK ("due_days" IS NULL OR "due_days" BETWEEN -90 AND 180),
  ADD CONSTRAINT "clearance_items_reopen_check" CHECK (("reopened_at" IS NULL) = ("reopen_reason" IS NULL));
