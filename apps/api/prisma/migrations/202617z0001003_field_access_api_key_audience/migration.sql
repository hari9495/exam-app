-- Custom objects part 3 (design §5, Public API): a named API key is an audience on the field access page
-- ("apikey:<key id>"), so a company can hide or mask an object's field for one integration.
ALTER TABLE "field_access_rules" DROP CONSTRAINT "field_access_rules_audience_check";
ALTER TABLE "field_access_rules" ADD CONSTRAINT "field_access_rules_audience_check" CHECK ("audience" IN ('self', 'manager', 'admin') OR "audience" ~ '^(role|apikey):[0-9a-f-]{36}$');
