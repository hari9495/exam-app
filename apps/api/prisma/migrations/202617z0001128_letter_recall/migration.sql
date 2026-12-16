-- Answer 3325 (1): HR recalls an issued letter nobody has accepted yet, with a reason (company setting, audited). The
-- person sees it as recalled and can no longer accept it. The database allows issued -> recalled only while it is not
-- accepted and with the reason; a recalled letter never changes again.
ALTER TABLE "letter_issues" ADD COLUMN "recall_reason" VARCHAR(500);
ALTER TABLE "letter_issues" ADD COLUMN "recalled_by" UUID;
ALTER TABLE "letter_issues" ADD COLUMN "recalled_at" TIMESTAMPTZ(3);
ALTER TABLE "letter_issues" DROP CONSTRAINT "letter_issues_status_check";
ALTER TABLE "letter_issues" ADD CONSTRAINT "letter_issues_status_check" CHECK ("status" IN ('draft', 'discarded', 'pending_approval', 'rejected', 'held', 'rendering', 'awaiting_signature', 'issued', 'superseded', 'withdrawn', 'recalled'));

-- The guard of 202617z0000561_offer_letters_issued, plus: issued -> recalled before acceptance, and recalled is final.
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
       AND NOT (OLD.status = 'issued' AND NEW.status = 'recalled' AND OLD.accepted_at IS NULL AND NEW.accepted_at IS NULL AND NEW.recall_reason IS NOT NULL) THEN
      RAISE EXCEPTION 'An issued letter can only be superseded, or recalled before it is accepted' USING ERRCODE = 'check_violation';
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
