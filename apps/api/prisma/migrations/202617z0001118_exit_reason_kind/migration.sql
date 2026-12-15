-- Answer 3308 (2): company exit reasons, each voluntary or involuntary. A case keeps the kind its reason had when it was
-- given, so attrition splits by it even after the company renames or retires the reason.
ALTER TABLE "exit_cases" ADD COLUMN "reason_kind" VARCHAR(12);
ALTER TABLE "exit_cases" ADD CONSTRAINT "exit_cases_reason_kind_check" CHECK ("reason_kind" IS NULL OR "reason_kind" IN ('voluntary', 'involuntary'));
