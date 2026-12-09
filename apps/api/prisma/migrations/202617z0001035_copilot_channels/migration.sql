-- Copilot part 3 (PLT-47 phone and chat): where a prepared action was prepared.
ALTER TABLE "copilot_proposals" ADD COLUMN "channel" VARCHAR(10) NOT NULL DEFAULT 'web';
