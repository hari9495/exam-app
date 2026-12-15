-- Answer 3306 (8): one reviewer digest per person per day. The daily job claims (company, user, day) in the same
-- transaction that builds the list; a second run or a second server finds the row taken and sends nothing.
CREATE TABLE "perf_review_digests" (
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "sent_on" DATE NOT NULL,
    "reviews" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "perf_review_digests_pkey" PRIMARY KEY ("organization_id", "user_id", "sent_on")
);

ALTER TABLE "perf_review_digests" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "perf_review_digests"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "perf_review_digests" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "perf_review_digests" FROM app_runtime;
