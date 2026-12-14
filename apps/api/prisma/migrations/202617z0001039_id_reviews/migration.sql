-- Proctoring part 3 (answers 3195, 3196, 3201, 3222; proctoring-design.md §3.3, §3.7): the ID review queue. A manual
-- identity check a candidate asks for waits here instead of in the accommodation queue. One reviewer clears it;
-- refusing needs a second, different reviewer (proposed, then confirmed or sent back). Kept: who, when, the decision
-- and the reason -- never a document number, a face score or an ID photo (the phone check-in's photo is transient).
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "id_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    -- manual: the candidate asked for a manual identity check (PRC-24).
    "source" VARCHAR(12) NOT NULL DEFAULT 'manual',
    "status" VARCHAR(16) NOT NULL DEFAULT 'pending',
    "cleared_by" UUID,
    "cleared_at" TIMESTAMPTZ(3),
    "proposed_by" UUID,
    "proposed_at" TIMESTAMPTZ(3),
    "proposed_reason" VARCHAR(500),
    "refused_by" UUID,
    "refused_at" TIMESTAMPTZ(3),
    "reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "id_reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "id_reviews_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
    CONSTRAINT "id_reviews_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE CASCADE,
    CONSTRAINT "id_reviews_source_check" CHECK ("source" IN ('manual')),
    CONSTRAINT "id_reviews_status_check" CHECK ("status" IN ('pending', 'refusal_proposed', 'cleared', 'refused')),
    -- The two-person rule in the database too: whoever refuses is not whoever proposed.
    CONSTRAINT "id_reviews_two_people_check" CHECK ("refused_by" IS NULL OR "refused_by" <> "proposed_by")
);
-- One open check per invitation.
CREATE UNIQUE INDEX "id_reviews_open_key" ON "id_reviews" ("invitation_id") WHERE "status" IN ('pending', 'refusal_proposed');
CREATE INDEX "id_reviews_queue_idx" ON "id_reviews" ("organization_id", "status", "created_at");

ALTER TABLE "id_reviews" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "id_reviews" USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin())) WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "id_reviews" AS RESTRICTIVE USING ((SELECT app_support_session()) IS NULL) WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE TRUNCATE, DELETE ON TABLE "id_reviews" FROM app_runtime;
