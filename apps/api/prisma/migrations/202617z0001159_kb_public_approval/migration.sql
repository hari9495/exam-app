-- Answer 3310 (2): with the company's "second approver for public spaces" on, making a knowledge space public waits
-- for another space manager. The request is held on the space until someone else approves or declines it.
ALTER TABLE "sd_kb_spaces" ADD COLUMN "public_requested_by" UUID, ADD COLUMN "public_requested_at" TIMESTAMPTZ(3);
