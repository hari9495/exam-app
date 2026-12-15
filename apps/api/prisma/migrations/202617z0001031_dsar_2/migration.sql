-- DSAR part 2 (dsar-design.md sections 2, 3.4 and 4): requests from people who are not current employees (a former
-- employee keeps employee_id; a pre-boarding hire is the preboarding row; a candidate is the candidate row), one
-- checklist row per module holding the person's data (with how many records were found), and what was corrected per
-- row of a correction request (sealed with the company key: it is the person's data).

ALTER TABLE "data_requests" ALTER COLUMN "employee_id" DROP NOT NULL;
ALTER TABLE "data_requests" ADD COLUMN "preboarding_id" UUID;
ALTER TABLE "data_requests" ADD COLUMN "candidate_id" UUID;
ALTER TABLE "data_requests"
  ADD CONSTRAINT "data_requests_preboarding_fkey" FOREIGN KEY ("organization_id", "preboarding_id") REFERENCES "preboardings"("organization_id", "id") ON DELETE CASCADE,
  ADD CONSTRAINT "data_requests_candidate_fkey" FOREIGN KEY ("candidate_id") REFERENCES "candidates"("id") ON DELETE CASCADE,
  -- Exactly one subject, the one the principal kind names.
  ADD CONSTRAINT "data_requests_subject_check" CHECK (
    ("principal_kind" IN ('employee', 'former_employee') AND "employee_id" IS NOT NULL AND "preboarding_id" IS NULL AND "candidate_id" IS NULL)
    OR ("principal_kind" = 'offer' AND "preboarding_id" IS NOT NULL AND "employee_id" IS NULL AND "candidate_id" IS NULL)
    OR ("principal_kind" = 'candidate' AND "candidate_id" IS NOT NULL AND "employee_id" IS NULL AND "preboarding_id" IS NULL));
CREATE INDEX "data_requests_preboarding_idx" ON "data_requests" ("organization_id", "preboarding_id");
CREATE INDEX "data_requests_candidate_idx" ON "data_requests" ("organization_id", "candidate_id");

-- records: how many the module held when the request was logged (null: collected by hand, the module cannot be read
-- from the tracker). corrected_sealed: what the officer corrected, only on a correction row that is done.
ALTER TABLE "data_request_items" ADD COLUMN "records" INTEGER;
ALTER TABLE "data_request_items" ADD COLUMN "corrected_sealed" TEXT;
ALTER TABLE "data_request_items"
  ADD CONSTRAINT "data_request_items_records_check" CHECK ("records" IS NULL OR "records" >= 0),
  ADD CONSTRAINT "data_request_items_corrected_check" CHECK ("corrected_sealed" IS NULL OR ("action" = 'correct' AND "state" = 'done'));
