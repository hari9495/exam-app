-- W-021 YX-SEC-28: a deleted company takes its own legal documents and its people's acceptances with it (the app itself
-- can never change or delete them; the cascade runs as the table owner).
ALTER TABLE "legal_documents" DROP CONSTRAINT "legal_documents_organization_id_fkey",
  ADD CONSTRAINT "legal_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE;
ALTER TABLE "legal_acceptances" DROP CONSTRAINT "legal_acceptances_organization_id_fkey",
  ADD CONSTRAINT "legal_acceptances_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
  DROP CONSTRAINT "legal_acceptances_user_id_fkey",
  ADD CONSTRAINT "legal_acceptances_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
