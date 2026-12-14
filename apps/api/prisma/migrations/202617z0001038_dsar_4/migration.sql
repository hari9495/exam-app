-- DSAR part 4 (dsar-design.md 3.1-3.4, answers 3168 and 3173): a nominee or a representative asking for an employee or
-- former employee who died or cannot act, checked by two people; a candidate asking from their portal link (no sign-in,
-- so nobody logged it); the answer to a grievance (sealed: it may name the person's data); overdue notices once a day.

-- A candidate's own request from their portal link: nobody logged it.
ALTER TABLE "data_requests" ALTER COLUMN "logged_by" DROP NOT NULL;
ALTER TABLE "data_requests" ADD CONSTRAINT "data_requests_logged_by_check" CHECK ("logged_by" IS NOT NULL OR "channel" = 'candidate_portal');

-- asked_by: null when the person asks; 'nominee' (the active privacy_nominees row at the time) or 'representative'
-- (someone else for a person who died or cannot act; their name, relation and contact sealed). proof_by/at: the first
-- person who checked the documents; second_check_by: the second, never the same; nominee_code_at: the nominee read back
-- a one-time code sent to the nominee's contact on record. Identity is verified only after all of them.
ALTER TABLE "data_requests" ADD COLUMN "asked_by" VARCHAR(20);
ALTER TABLE "data_requests" ADD COLUMN "by_nominee_id" UUID;
ALTER TABLE "data_requests" ADD COLUMN "asker_sealed" TEXT;
ALTER TABLE "data_requests" ADD COLUMN "proof_by" UUID;
ALTER TABLE "data_requests" ADD COLUMN "proof_at" TIMESTAMPTZ(3);
ALTER TABLE "data_requests" ADD COLUMN "nominee_code_at" TIMESTAMPTZ(3);
ALTER TABLE "data_requests" ADD COLUMN "second_check_by" UUID;
-- The answer to a grievance; the day the last overdue notice went (one a day).
ALTER TABLE "data_requests" ADD COLUMN "reply_sealed" TEXT;
ALTER TABLE "data_requests" ADD COLUMN "overdue_notice_on" DATE;

ALTER TABLE "data_requests"
  ADD CONSTRAINT "data_requests_nominee_fkey" FOREIGN KEY ("by_nominee_id") REFERENCES "privacy_nominees"("id"),
  ADD CONSTRAINT "data_requests_asked_by_check" CHECK ("asked_by" IS NULL OR (
    "asked_by" IN ('nominee', 'representative')
    AND "principal_kind" IN ('employee', 'former_employee')
    AND "kind" IN ('access', 'erasure')
    AND "channel" = 'logged_by_officer')),
  ADD CONSTRAINT "data_requests_asker_check" CHECK ((COALESCE("asked_by", '') = 'nominee') = ("by_nominee_id" IS NOT NULL) AND (COALESCE("asked_by", '') = 'representative') = ("asker_sealed" IS NOT NULL)),
  ADD CONSTRAINT "data_requests_proof_check" CHECK (("proof_by" IS NULL) = ("proof_at" IS NULL) AND ("proof_by" IS NULL OR "asked_by" IS NOT NULL)),
  ADD CONSTRAINT "data_requests_second_check" CHECK ("second_check_by" IS NULL OR ("proof_by" IS NOT NULL AND "second_check_by" <> "proof_by")),
  ADD CONSTRAINT "data_requests_nominee_code_check" CHECK ("nominee_code_at" IS NULL OR COALESCE("asked_by", '') = 'nominee'),
  -- Two people and, for a nominee, the code: nothing is collected before.
  ADD CONSTRAINT "data_requests_on_behalf_verified_check" CHECK ("asked_by" IS NULL OR "identity_method" IS NULL OR (
    "identity_method" = 'documents_checked' AND "second_check_by" IS NOT NULL AND ("asked_by" = 'representative' OR "nominee_code_at" IS NOT NULL))),
  ADD CONSTRAINT "data_requests_reply_check" CHECK ("reply_sealed" IS NULL OR "kind" = 'grievance');

CREATE INDEX "data_requests_nominee_idx" ON "data_requests" ("by_nominee_id") WHERE "by_nominee_id" IS NOT NULL;
