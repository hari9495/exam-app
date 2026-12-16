-- Answer 3303 (3): per diem lines made from a trip's legs and city tiers carry origin 'trip' (origin_ref: trip id and segment).
-- Keeps 'card' (company-card lines, 20261540000000): without it this step fails on any database that already has card lines (found on the dev database 16 Dec 2026). 1111 restores the same four values.
ALTER TABLE "expense_lines" DROP CONSTRAINT "expense_lines_origin_check",
    ADD CONSTRAINT "expense_lines_origin_check" CHECK ("origin" IN ('employee', 'field_day', 'trip', 'card'));
