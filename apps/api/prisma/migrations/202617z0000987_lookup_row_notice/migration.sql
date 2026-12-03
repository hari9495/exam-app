-- Platform tools group 3 part 3 (PLT-44 notice of change): a lookup row that lowers a value people get records the
-- notice issued to them (the change may apply only 21 days later) or the settlement / award it was made under.
ALTER TABLE lookup_rows
  ADD COLUMN notice_issued_on date,
  ADD COLUMN notice_ref varchar(200),
  ADD CONSTRAINT lookup_rows_notice_ref_check CHECK (notice_ref IS NULL OR length(btrim(notice_ref)) >= 5);
