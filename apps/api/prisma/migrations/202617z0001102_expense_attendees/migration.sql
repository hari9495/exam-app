-- Answer 3303 (8): a category (meals, entertainment) can ask who attended; the names sit on the line. Off by default.
ALTER TABLE "expense_categories" ADD COLUMN "ask_attendees" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "expense_lines" ADD COLUMN "attendees" TEXT[] NOT NULL DEFAULT '{}';
