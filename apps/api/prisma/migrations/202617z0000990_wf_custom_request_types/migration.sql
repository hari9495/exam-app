-- Platform tools group 1 part 2: a company's own request types route as 'custom.<request type id>' (one handler for
-- all of them), so the workflow request type also accepts that shape.
ALTER TABLE "wf_requests" DROP CONSTRAINT "wf_requests_type_check";
ALTER TABLE "wf_requests" ADD CONSTRAINT "wf_requests_type_check" CHECK (
  "request_type" ~ '^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$'
  OR "request_type" ~ '^custom\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
);
