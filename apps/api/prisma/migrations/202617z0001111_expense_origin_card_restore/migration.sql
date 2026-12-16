-- 202617z0001105 redefined this check for 'trip' and left out 'card' (company-card lines, 20261540000000). Restore all four.
ALTER TABLE "expense_lines" DROP CONSTRAINT "expense_lines_origin_check",
    ADD CONSTRAINT "expense_lines_origin_check" CHECK ("origin" IN ('employee', 'field_day', 'trip', 'card'));
