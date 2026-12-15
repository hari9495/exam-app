-- Custom objects part 6 review D: a package's change count is stored when it is added, so the list never loads or
-- diffs the bundles.
ALTER TABLE "custom_object_packages" ADD COLUMN "changes" SMALLINT NOT NULL DEFAULT 0;
