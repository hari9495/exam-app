-- Answer 3328: a job description is written in the rich text editor. description keeps the plain words (AI drafting,
-- fit scoring, job boards, search and the careers page meta read it, unchanged); description_html is the cleaned,
-- formatted version the careers page shows. Older jobs have none and show their plain text as paragraphs.
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "description_html" TEXT;
