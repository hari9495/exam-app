-- Answer 3327: recall, the accept-by date, reminders and extend apply to every signing step. Each extra signer's step
-- has its own accept-by date and overdue notice; a letter can be recalled until it is final (the person and every
-- extra signer have signed), so after acceptance only while a signer step still waits.
ALTER TABLE "letter_cosigners" ADD COLUMN "accept_by" DATE;
ALTER TABLE "letter_cosigners" ADD COLUMN "overdue_told_at" TIMESTAMPTZ(3);

-- The guard of 202617z0001128_letter_recall, with recall allowed until the letter is final.
CREATE OR REPLACE FUNCTION letter_issues_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IN ('issued', 'superseded', 'recalled') THEN
    IF NEW.file_id IS DISTINCT FROM OLD.file_id OR NEW.sha256 IS DISTINCT FROM OLD.sha256 OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
       OR NEW.verify_code IS DISTINCT FROM OLD.verify_code OR NEW.data_enc IS DISTINCT FROM OLD.data_enc OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
       OR NEW.person_id IS DISTINCT FROM OLD.person_id OR NEW.candidate_id IS DISTINCT FROM OLD.candidate_id OR NEW.template_id IS DISTINCT FROM OLD.template_id
       OR NEW.signature_ref IS DISTINCT FROM OLD.signature_ref THEN
      RAISE EXCEPTION 'An issued letter never changes' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status <> OLD.status
       AND NOT (OLD.status = 'issued' AND NEW.status = 'superseded' AND NEW.superseded_by_id IS NOT NULL)
       AND NOT (OLD.status = 'issued' AND NEW.status = 'recalled' AND NEW.recall_reason IS NOT NULL
                AND NEW.accepted_at IS NOT DISTINCT FROM OLD.accepted_at AND OLD.completed_at IS NULL
                AND (OLD.accepted_at IS NULL
                     OR EXISTS (SELECT 1 FROM letter_cosigners s WHERE s.organization_id = OLD.organization_id AND s.letter_issue_id = OLD.id AND s.status IN ('waiting', 'open')))) THEN
      RAISE EXCEPTION 'An issued letter can only be superseded, or recalled before it is final' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.status = 'recalled' AND (NEW.accepted_at IS DISTINCT FROM OLD.accepted_at OR NEW.acceptance_file_id IS DISTINCT FROM OLD.acceptance_file_id
       OR NEW.recall_reason IS DISTINCT FROM OLD.recall_reason OR NEW.recalled_by IS DISTINCT FROM OLD.recalled_by OR NEW.recalled_at IS DISTINCT FROM OLD.recalled_at) THEN
      RAISE EXCEPTION 'A recalled letter never changes' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.accepted_at IS NOT NULL AND (NEW.accepted_at IS DISTINCT FROM OLD.accepted_at OR NEW.acceptance_file_id IS DISTINCT FROM OLD.acceptance_file_id) THEN
      RAISE EXCEPTION 'An acceptance is recorded once' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  IF OLD.reference_no IS NOT NULL AND NEW.reference_no IS DISTINCT FROM OLD.reference_no THEN
    RAISE EXCEPTION 'A reference number never changes' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.employment_id IS NOT NULL AND NEW.employment_id IS DISTINCT FROM OLD.employment_id THEN
    RAISE EXCEPTION 'A letter''s employment never changes' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
