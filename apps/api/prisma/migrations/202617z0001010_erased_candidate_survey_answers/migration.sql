-- Answer check 3107 (security review): candidates erased before erasure covered survey answers still had them. Erase
-- returns early for an already erased candidate, so this one-off clean-up removes their survey answers and strips their
-- rows from candidate surveys kept in the recycle bin (a restore must never bring them back). Data only; no schema.
SELECT set_config('app.is_super_admin', 'on', true);

DELETE FROM "survey_responses" sr
USING "candidates" c
WHERE c.id = sr.candidate_id AND c.organization_id = sr.organization_id AND c.erased_at IS NOT NULL;

UPDATE "recycle_bin_items" b
SET "data" = jsonb_set(b."data", '{__children,surveyResponse}', (
  SELECT COALESCE(jsonb_agg(x), '[]'::jsonb)
  FROM jsonb_array_elements(b."data"->'__children'->'surveyResponse') x
  WHERE NOT EXISTS (
    SELECT 1 FROM "candidates" c
    WHERE c.organization_id = b.organization_id AND c.id::text = x->>'candidateId' AND c.erased_at IS NOT NULL
  )
))
WHERE b.kind = 'survey'
  AND jsonb_typeof(b."data"->'__children'->'surveyResponse') = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(b."data"->'__children'->'surveyResponse') x
    JOIN "candidates" c ON c.organization_id = b.organization_id AND c.id::text = x->>'candidateId'
    WHERE c.erased_at IS NOT NULL
  );
