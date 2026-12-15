-- Answer 3303 (11): the forex mark-up (bank mark-up plus GST, a company setting) added to a foreign bill converted at the company rate.
ALTER TABLE "expense_lines" ADD COLUMN "fx_markup_pct" DECIMAL(5,2);
