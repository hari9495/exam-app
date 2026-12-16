-- Answer 3303 (13): WhatsApp for this kind of notification, chosen by the person (null: not chosen, so not sent).
-- Expense claim updates (approved, rejected, paid) use the kind 'expense.whatsapp'; nothing goes without the person's yes.
ALTER TABLE "user_notification_preferences" ADD COLUMN "whatsapp_enabled" BOOLEAN;
