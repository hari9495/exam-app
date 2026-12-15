-- Answer 3303 (12): a per-diem rate can carry a supplement (a label and a percent of the day rate or a fixed amount per day),
-- and a category can be covered by the per diem (per diem only, or per diem or actual bills per day; company setting).
ALTER TABLE "per_diem_rates" ADD COLUMN "supplement" JSONB;
ALTER TABLE "expense_categories" ADD COLUMN "per_diem_covers" BOOLEAN NOT NULL DEFAULT false;
