-- Answer 3325 (3): HR keeps a scanned paper-signed copy of an issued letter (company setting, audited, virus-scanned).
-- Uploaded while the letter waits for acceptance, it closes the acceptance as "signed on paper". Kept once.
ALTER TABLE "letter_issues" ADD COLUMN "paper_file_id" UUID;
ALTER TABLE "letter_issues" ADD COLUMN "paper_by" UUID;
ALTER TABLE "letter_issues" ADD COLUMN "paper_at" TIMESTAMPTZ(3);
ALTER TABLE "letter_issues" ADD CONSTRAINT "letter_issues_paper_fkey" FOREIGN KEY ("organization_id", "paper_file_id") REFERENCES "files"("organization_id", "id");

CREATE OR REPLACE FUNCTION letter_issues_paper_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.paper_file_id IS NOT NULL AND (NEW.paper_file_id IS DISTINCT FROM OLD.paper_file_id OR NEW.paper_by IS DISTINCT FROM OLD.paper_by OR NEW.paper_at IS DISTINCT FROM OLD.paper_at) THEN
    RAISE EXCEPTION 'A paper-signed copy is kept once' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER letter_issues_paper_once BEFORE UPDATE OF "paper_file_id", "paper_by", "paper_at" ON "letter_issues" FOR EACH ROW EXECUTE FUNCTION letter_issues_paper_once();
