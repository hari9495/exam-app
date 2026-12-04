-- Answer 3067: a document that proves a field of the employee record (a PAN card, an Aadhaar copy, bank proof, a
-- passport, a name change or address proof) follows that field's field access: Hidden hides it, Masked shows that it
-- exists without its file. YukthiX's starter types name their field; a company's own type may name one.
-- The starter rows have no company: write them as the platform (forced row-level security, this transaction only).
SELECT set_config('app.is_super_admin', 'on', true);
ALTER TABLE "document_types" ADD COLUMN "governed_field" VARCHAR(20);
ALTER TABLE "document_types" ADD CONSTRAINT "document_types_governed_field_check" CHECK ("governed_field" IS NULL OR "governed_field" IN
  ('personalEmail', 'personalPhone', 'address', 'dateOfBirth', 'gender', 'legalName', 'passport', 'pan', 'uan', 'esic', 'bankAccount', 'aadhaar'));
UPDATE "document_types" SET "governed_field" = CASE "key"
  WHEN 'pan_card' THEN 'pan' WHEN 'aadhaar' THEN 'aadhaar' WHEN 'bank_proof' THEN 'bankAccount'
  WHEN 'passport' THEN 'passport' WHEN 'name_change_proof' THEN 'legalName' END
WHERE "key" IN ('pan_card', 'aadhaar', 'bank_proof', 'passport', 'name_change_proof');
-- Address proof, a YukthiX starter type (a utility bill, rent agreement or the like).
INSERT INTO "document_types" ("organization_id", "key", "name", "sensitivity", "requires_verification", "allowed_mime", "max_mb", "expiry_tracked", "reminder_days", "upload_by", "governed_field") VALUES
  (NULL, 'address_proof', 'Address proof (utility bill, rent agreement or similar)', 'personal', false, ARRAY['application/pdf', 'image/jpeg', 'image/png'], 5, false, '{}', ARRAY['person', 'hr'], 'address');
