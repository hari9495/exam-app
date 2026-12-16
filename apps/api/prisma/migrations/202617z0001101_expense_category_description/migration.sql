-- Answer 3303 (9): a category can require a description on every bill (off by default).
ALTER TABLE "expense_categories" ADD COLUMN "description_required" BOOLEAN NOT NULL DEFAULT false;
