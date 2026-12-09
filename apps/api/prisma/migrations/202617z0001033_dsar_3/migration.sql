-- DSAR part 3 (dsar-design.md sections 3.4 to 3.6, answers 3168, 3169, 3172): what an erasure did on each checklist
-- row, in counts only ("3 documents, Aadhaar number"), never the values erased. The erasure log reads it back.
ALTER TABLE "data_request_items" ADD COLUMN "erased_note" VARCHAR(300);
ALTER TABLE "data_request_items"
  ADD CONSTRAINT "data_request_items_erased_check" CHECK ("erased_note" IS NULL OR ("action" = 'erase' AND "state" = 'done'));
