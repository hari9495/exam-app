-- Copilot part 4 (PLT-63 / PLT-64): a plan is the prepared actions of one answer that share a plan id, in step order
-- (at most 8). Each step stays a signed proposal of the person's own and runs through the same confirm path. A step
-- after a failed one is skipped; Undo marks what it withdrew as undone.
ALTER TABLE "copilot_proposals" ADD COLUMN "plan_id" UUID, ADD COLUMN "plan_step" SMALLINT;
ALTER TABLE "copilot_proposals" ADD CONSTRAINT "copilot_proposals_plan_check" CHECK (("plan_id" IS NULL) = ("plan_step" IS NULL) AND ("plan_step" IS NULL OR "plan_step" BETWEEN 1 AND 8));
ALTER TABLE "copilot_proposals" DROP CONSTRAINT "copilot_proposals_status_check";
ALTER TABLE "copilot_proposals" ADD CONSTRAINT "copilot_proposals_status_check" CHECK ("status" IN ('proposed', 'running', 'confirmed', 'failed', 'cancelled', 'edited', 'expired', 'skipped', 'undone'));
CREATE UNIQUE INDEX "copilot_proposals_plan_step_key" ON "copilot_proposals" ("organization_id", "plan_id", "plan_step") WHERE "plan_id" IS NOT NULL;
