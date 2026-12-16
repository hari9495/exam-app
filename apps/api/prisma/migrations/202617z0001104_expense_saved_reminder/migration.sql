-- Answer 3303 (5): when a saved, not yet claimed spend was last part of a weekly reminder.
ALTER TABLE "expense_items" ADD COLUMN "reminded_at" TIMESTAMPTZ(3);
