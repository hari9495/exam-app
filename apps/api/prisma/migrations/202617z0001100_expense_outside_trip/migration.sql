-- Answer 3303 (2): a claim line dated outside its trip's dates (plus the company's grace days) is flagged for the approver.
ALTER TABLE "expense_flags" DROP CONSTRAINT "expense_flags_kind_check",
    ADD CONSTRAINT "expense_flags_kind_check" CHECK ("kind" IN ('same_receipt', 'same_invoice', 'look_alike', 'look_alike_image', 'split', 'just_under', 'old_receipt', 'outside_employment', 'on_leave', 'per_diem_overlap', 'ocr_mismatch', 'gstin_invalid', 'gst_maths', 'einvoice_invalid', 'over_limit', 'fx_rate', 'outside_trip'));
