-- Security review (8 Dec 2026): when the candidate's link was last sent (invite, resend, walk-in re-registration). The
-- public walk-in form makes a new link for an already-invited email at most once in 15 minutes, so a stranger
-- re-posting the form cannot keep killing a real candidate's link. Older rows stay NULL (no new link sent since).
ALTER TABLE "invitations" ADD COLUMN "link_sent_at" TIMESTAMPTZ(3);
ALTER TABLE "invitations" ALTER COLUMN "link_sent_at" SET DEFAULT CURRENT_TIMESTAMP;
