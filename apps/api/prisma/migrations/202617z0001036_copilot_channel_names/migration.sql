-- Copilot part 3 (PLT-47 phone and chat): the web, the phone, and the three chat apps by name (the agent actions log
-- shows which). 'chat' was never written; no row has it. A chat app only prepares chat-safe actions (answer 3098).
ALTER TABLE "copilot_conversations" DROP CONSTRAINT "copilot_conversations_channel_check";
ALTER TABLE "copilot_conversations" ADD CONSTRAINT "copilot_conversations_channel_check" CHECK ("channel" IN ('web', 'phone', 'teams', 'slack', 'whatsapp'));
ALTER TABLE "copilot_proposals" ADD CONSTRAINT "copilot_proposals_channel_check" CHECK ("channel" IN ('web', 'phone', 'teams', 'slack', 'whatsapp'));
