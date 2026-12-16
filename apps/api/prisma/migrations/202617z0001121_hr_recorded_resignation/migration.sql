-- Answer 3308 (6), off by default (setting exit.resignation.hr_recorded): HR records a resignation that came by email
-- or on paper, with the letter attached as the person's confidential document; the employee can dispute it before it
-- is accepted, which withdraws it with their reason.
ALTER TABLE "exit_cases"
  ADD COLUMN "recorded_by" UUID,
  ADD COLUMN "received_via" VARCHAR(8),
  ADD COLUMN "letter_document_id" UUID,
  ADD COLUMN "disputed_at" TIMESTAMPTZ(3),
  ADD COLUMN "dispute_reason" VARCHAR(1000);
ALTER TABLE "exit_cases"
  ADD CONSTRAINT "exit_cases_received_via_check" CHECK ("received_via" IS NULL OR "received_via" IN ('email', 'paper')),
  ADD CONSTRAINT "exit_cases_recorded_check" CHECK (("recorded_by" IS NULL) = ("received_via" IS NULL) AND ("recorded_by" IS NULL) = ("letter_document_id" IS NULL)),
  ADD CONSTRAINT "exit_cases_dispute_check" CHECK (("disputed_at" IS NULL) = ("dispute_reason" IS NULL) AND ("disputed_at" IS NULL OR "recorded_by" IS NOT NULL));

ALTER TABLE "document_types" NO FORCE ROW LEVEL SECURITY;
INSERT INTO "document_types" ("organization_id", "key", "name", "sensitivity", "requires_verification", "allowed_mime", "max_mb", "expiry_tracked", "reminder_days", "upload_by") VALUES
  (NULL, 'resignation_letter', 'Resignation letter or email', 'confidential', false, ARRAY['application/pdf', 'image/jpeg', 'image/png'], 10, false, '{}', ARRAY['hr']);
ALTER TABLE "document_types" FORCE ROW LEVEL SECURITY;
