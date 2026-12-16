-- Answer 3310 (14): a help article or a policy as a course item. The item keeps the source's id and its in-app link.
ALTER TABLE "learning_course_items" DROP CONSTRAINT "learning_course_items_kind_check";
ALTER TABLE "learning_course_items" ADD CONSTRAINT "learning_course_items_kind_check" CHECK ("kind" IN ('pdf', 'video', 'link', 'scorm', 'article', 'policy'));
ALTER TABLE "learning_course_items" ADD COLUMN "ref_id" UUID;
ALTER TABLE "learning_course_items" ADD CONSTRAINT "learning_course_items_ref_check" CHECK (("kind" IN ('article', 'policy')) = ("ref_id" IS NOT NULL));
-- They open a page, like a link: a url, no file.
ALTER TABLE "learning_course_items" DROP CONSTRAINT "learning_course_items_source_check";
ALTER TABLE "learning_course_items" ADD CONSTRAINT "learning_course_items_source_check" CHECK (("kind" IN ('link', 'article', 'policy') AND "url" IS NOT NULL AND "file_id" IS NULL) OR ("kind" NOT IN ('link', 'article', 'policy') AND "file_id" IS NOT NULL AND "url" IS NULL));
