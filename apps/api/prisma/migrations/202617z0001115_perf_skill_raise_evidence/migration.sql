-- Answer 3306 (5): a raise of a skill level can carry a file (a certificate or a document) next to the reason.
ALTER TABLE "learning_skill_levels" ADD COLUMN "evidence_file_id" UUID;
ALTER TABLE "learning_skill_suggestions" ADD COLUMN "evidence_file_id" UUID;
