-- Answers 3306 (4) and 3323 (1): a cycle can leave out people serving notice (default) and people on probation; each
-- is a row with its own rule so the pre-flight and the eligibility list say why, and HR can put them back with a reason.
ALTER TABLE "review_eligibility" DROP CONSTRAINT "review_eligibility_rule_check",
    ADD CONSTRAINT "review_eligibility_rule_check" CHECK ("rule" IN ('included', 'excluded_cutoff', 'leaver', 'transfer_split', 'protected_leave', 'override', 'notice', 'probation'));
