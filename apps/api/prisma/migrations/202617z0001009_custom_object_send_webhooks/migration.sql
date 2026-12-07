-- Custom objects (answer 3137): "Send changes to your webhook", per object, on by default. A System Admin turns it
-- off for an object whose changes the company's webhook should not hear about.
ALTER TABLE "custom_objects" ADD COLUMN "send_webhooks" BOOLEAN NOT NULL DEFAULT true;
