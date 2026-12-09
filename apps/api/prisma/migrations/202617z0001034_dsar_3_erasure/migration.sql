-- DSAR part 3 (answer 3169): a data request erases a former employee's (or a never-joined offer's) Special documents on
-- the person's word, without the company's nightly job switched on and without waiting for the Special-data period.
-- The app still may not delete documents itself: this owner function does it, only for an erasure request of this
-- company that is being worked (identity verified, a handler assigned) and is about this very person, and never for
-- someone working here, serving notice or joining again. Deletes exactly what erase_special_documents deletes.
CREATE OR REPLACE FUNCTION erase_special_documents_by_request(p_org UUID, p_person UUID, p_request UUID) RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ids UUID[];
  files UUID[];
BEGIN
  IF p_org IS NULL OR p_org IS DISTINCT FROM app_current_org() THEN RAISE EXCEPTION 'Erasure runs only inside its own company'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM data_requests r
    LEFT JOIN employees e ON e.organization_id = r.organization_id AND e.id = r.employee_id
    LEFT JOIN preboardings p ON p.organization_id = r.organization_id AND p.id = r.preboarding_id
    WHERE r.organization_id = p_org AND r.id = p_request AND r.kind = 'erasure' AND r.status = 'collecting'
      AND r.identity_method IS NOT NULL AND r.assignee_user_id IS NOT NULL AND coalesce(e.person_id, p.person_id) = p_person
  ) THEN
    RAISE EXCEPTION 'Only an erasure request being worked erases this person''s Special data';
  END IF;
  IF EXISTS (SELECT 1 FROM employees e JOIN employments m ON m.organization_id = e.organization_id AND m.employee_id = e.id
             WHERE e.organization_id = p_org AND e.person_id = p_person AND (m.exited_on IS NULL OR m.exited_on >= current_date))
     OR EXISTS (SELECT 1 FROM preboardings p WHERE p.organization_id = p_org AND p.person_id = p_person AND p.status = 'invited') THEN
    RAISE EXCEPTION 'Only a former employee''s Special data is erased';
  END IF;
  SELECT coalesce(array_agg(id), '{}') INTO ids FROM documents
    WHERE organization_id = p_org AND person_id = p_person AND type_key IN ('aadhaar', 'bgv_report', 'disability_certificate');
  IF cardinality(ids) = 0 THEN RETURN 0; END IF;
  SELECT coalesce(array_agg(file_id), '{}') INTO files FROM document_versions WHERE organization_id = p_org AND document_id = ANY (ids);
  UPDATE bgv_checks SET result_document_id = NULL, updated_at = now() WHERE organization_id = p_org AND result_document_id = ANY (ids);
  UPDATE employee_profile_requests SET proof_document_id = NULL WHERE organization_id = p_org AND proof_document_id = ANY (ids);
  UPDATE disability_declarations SET certificate_document_id = NULL, updated_at = now() WHERE organization_id = p_org AND certificate_document_id = ANY (ids);
  DELETE FROM reverification_asks WHERE organization_id = p_org AND document_id = ANY (ids);
  UPDATE documents SET current_version_id = NULL WHERE organization_id = p_org AND id = ANY (ids);
  DELETE FROM document_versions WHERE organization_id = p_org AND document_id = ANY (ids);
  DELETE FROM files f WHERE f.organization_id = p_org AND f.id = ANY (files)
    AND NOT EXISTS (SELECT 1 FROM document_versions v WHERE v.organization_id = f.organization_id AND v.file_id = f.id);
  DELETE FROM documents WHERE organization_id = p_org AND id = ANY (ids);
  RETURN cardinality(ids);
END $$;
REVOKE ALL ON FUNCTION erase_special_documents_by_request(UUID, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION erase_special_documents_by_request(UUID, UUID, UUID) TO app_runtime;
