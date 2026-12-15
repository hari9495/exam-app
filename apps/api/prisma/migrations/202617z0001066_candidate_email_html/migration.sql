-- Answer 3328: a candidate email written in the editor keeps its cleaned HTML, so Resend sends the same formatted
-- email. Older rows (and plain emails) have none and resend their words as before. Safe to rerun.
ALTER TABLE "candidate_emails" ADD COLUMN IF NOT EXISTS "rendered_html" TEXT;
