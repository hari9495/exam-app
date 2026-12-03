-- Platform tools group 1 part 2: 'custom.' and a request type id is 43 characters (approval_policies already takes 60).
ALTER TABLE "wf_requests" ALTER COLUMN "request_type" TYPE VARCHAR(60);
