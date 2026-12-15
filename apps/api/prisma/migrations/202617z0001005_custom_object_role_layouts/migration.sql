-- Custom objects part 3 (design §5, PLT-23): a page layout per object, per role and per device (no role: the default
-- for everyone), with the forms engine's show / hide / require / lock rules. A layout only hides or locks; field access
-- still runs after it, so it never shows what the gate hides.
ALTER TABLE "custom_object_layouts" ADD COLUMN "role_id" UUID, ADD COLUMN "rules" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "custom_object_layouts" ADD CONSTRAINT "custom_object_layouts_role_fkey" FOREIGN KEY ("organization_id", "role_id") REFERENCES "permission_profiles"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "custom_object_layouts" ADD CONSTRAINT "custom_object_layouts_rules_check" CHECK (jsonb_typeof("rules") = 'array' AND jsonb_array_length("rules") <= 40);
ALTER TABLE "custom_object_layouts" DROP CONSTRAINT "custom_object_layouts_object_device_key";
CREATE UNIQUE INDEX "custom_object_layouts_object_device_key" ON "custom_object_layouts" ("organization_id", "object_id", "device") WHERE "role_id" IS NULL;
CREATE UNIQUE INDEX "custom_object_layouts_object_role_device_key" ON "custom_object_layouts" ("organization_id", "object_id", "role_id", "device") WHERE "role_id" IS NOT NULL;
