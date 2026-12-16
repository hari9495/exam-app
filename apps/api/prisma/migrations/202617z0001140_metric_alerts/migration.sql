-- Answers 3316 (1) and 3317 (4): metric alerts. HR sets a rule on a governed metric (a figure above or below a level,
-- over last month or the last three months), checked daily or on a chosen weekday at a chosen hour (India time),
-- optionally only when the figure changed since the last check. Each subscriber is checked with their own scope and
-- field access through the metric layer: no alert on a figure they cannot see or that covers fewer than the minimum
-- group. A rule holds no figure; a subscription keeps that person's last figure for "only if it changed".
-- Forced RLS, excluded from support sessions. Off by default (setting analytics.alerts).
SELECT set_config('app.is_super_admin', 'on', true);

CREATE TABLE "metric_alerts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "metric_key" VARCHAR(80) NOT NULL,
    "period" VARCHAR(10) NOT NULL,
    "operator" VARCHAR(10) NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "check_day" VARCHAR(5) NOT NULL DEFAULT 'daily',
    "check_hour" INTEGER NOT NULL DEFAULT 8,
    "only_if_changed" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "next_check_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "metric_alerts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "metric_alerts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "metric_alerts_period_check" CHECK ("period" IN ('last_1', 'last_3')),
    CONSTRAINT "metric_alerts_operator_check" CHECK ("operator" IN ('above', 'below')),
    CONSTRAINT "metric_alerts_day_check" CHECK ("check_day" IN ('daily', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')),
    CONSTRAINT "metric_alerts_hour_check" CHECK ("check_hour" BETWEEN 0 AND 23)
);
CREATE INDEX "metric_alerts_due_idx" ON "metric_alerts" ("active", "next_check_at");
CREATE INDEX "metric_alerts_org_idx" ON "metric_alerts" ("organization_id");

CREATE TABLE "metric_alert_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "alert_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "last_value" DOUBLE PRECISION,
    "last_checked_at" TIMESTAMPTZ(3),
    "last_alerted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "metric_alert_subscriptions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "metric_alert_subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "metric_alert_subscriptions_alert_id_fkey" FOREIGN KEY ("alert_id") REFERENCES "metric_alerts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "metric_alert_subscriptions_one_idx" ON "metric_alert_subscriptions" ("alert_id", "user_id");
CREATE INDEX "metric_alert_subscriptions_user_idx" ON "metric_alert_subscriptions" ("organization_id", "user_id");

ALTER TABLE "metric_alerts" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "metric_alerts"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "metric_alerts" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);

ALTER TABLE "metric_alert_subscriptions" ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "metric_alert_subscriptions"
  USING (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()))
  WITH CHECK (organization_id = (SELECT app_current_org()) OR (SELECT app_is_super_admin()));
CREATE POLICY support_session_excluded ON "metric_alert_subscriptions" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
