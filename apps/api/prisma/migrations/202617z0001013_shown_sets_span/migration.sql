-- Report builder part 3, security review MUST 2: each month of a chart is a figure too, so its people are kept. A set
-- now says which months it counted ("2026-01..2026-12", or one month "2026-12..2026-12"): a single month is compared
-- only when it is the same month (joiners and leavers between months are not differencing); two periods of several
-- months as before. Rows
-- from before this change have no span and are compared with everything.
SELECT set_config('app.is_super_admin', 'on', true);
ALTER TABLE "analytics_shown_sets" ADD COLUMN "span" VARCHAR(16);
