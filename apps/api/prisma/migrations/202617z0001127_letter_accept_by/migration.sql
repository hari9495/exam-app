-- Answer 3318 (1): every letter waiting for acceptance gets an accept-by date and reminders (company settings, off by
-- default). The date never blocks acceptance: once it passes, HR is told once and the letter shows as overdue. These
-- columns are not part of the issued letter, so letter_issues_guard lets them change (an extended date, a reminder).
ALTER TABLE "letter_issues" ADD COLUMN "accept_by" DATE;
ALTER TABLE "letter_issues" ADD COLUMN "reminded_at" TIMESTAMPTZ(3);
ALTER TABLE "letter_issues" ADD COLUMN "overdue_told_at" TIMESTAMPTZ(3);
