-- Workflow runner part 3 (3062, 3071): an approval step of a workflow submits a request through the approvals engine
-- with the type 'workflow.<workflow id>' (one handler for all of them, as company request types use 'custom.<id>'),
-- routed by that workflow's approval policy (the starter route until one is saved).
ALTER TABLE "wf_requests" DROP CONSTRAINT "wf_requests_type_check";
ALTER TABLE "wf_requests" ADD CONSTRAINT "wf_requests_type_check" CHECK (
  "request_type" ~ '^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$'
  OR "request_type" ~ '^custom\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  OR "request_type" ~ '^workflow\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
);
