-- Answer 3303 (3): per diem lines made from a trip's legs and city tiers carry origin 'trip' (origin_ref: trip id and segment).
ALTER TABLE "expense_lines" DROP CONSTRAINT "expense_lines_origin_check",
    ADD CONSTRAINT "expense_lines_origin_check" CHECK ("origin" IN ('employee', 'field_day', 'trip'));
