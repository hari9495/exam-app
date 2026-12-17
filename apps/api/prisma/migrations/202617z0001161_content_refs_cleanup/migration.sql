-- Answer 3310 (4), (8): no orphans. When a help article, course, policy or company document is deleted, its Saved
-- entries and tag links go with it, whatever path deleted it. A removed company document (removed_at set; there is no
-- restore) counts as deleted. An article in the recycle bin (deleted_at) can still be restored, so it keeps them until
-- it is purged.
CREATE OR REPLACE FUNCTION content_refs_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM saved_items WHERE organization_id = OLD.organization_id AND kind = TG_ARGV[0] AND ref_id = OLD.id;
  DELETE FROM content_tag_links WHERE organization_id = OLD.organization_id AND kind = TG_ARGV[0] AND ref_id = OLD.id;
  RETURN NULL;
END $$;

CREATE TRIGGER content_refs_cleanup AFTER DELETE ON "sd_kb_articles" FOR EACH ROW EXECUTE FUNCTION content_refs_cleanup('article');
CREATE TRIGGER content_refs_cleanup AFTER DELETE ON "learning_courses" FOR EACH ROW EXECUTE FUNCTION content_refs_cleanup('course');
CREATE TRIGGER content_refs_cleanup AFTER DELETE ON "policy_documents" FOR EACH ROW EXECUTE FUNCTION content_refs_cleanup('policy');
CREATE TRIGGER content_refs_cleanup AFTER DELETE ON "company_documents" FOR EACH ROW EXECUTE FUNCTION content_refs_cleanup('document');
CREATE TRIGGER content_refs_cleanup_removed AFTER UPDATE OF "removed_at" ON "company_documents" FOR EACH ROW
  WHEN (OLD.removed_at IS NULL AND NEW.removed_at IS NOT NULL) EXECUTE FUNCTION content_refs_cleanup('document');
