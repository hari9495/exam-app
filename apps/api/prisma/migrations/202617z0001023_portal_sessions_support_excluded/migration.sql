-- Founder answer (8 Dec 2026, after the 3164-3188 recheck): the desk, staffing-client and contractor portal sessions
-- carry the RESTRICTIVE support_session_excluded policy like every other portal session table (alumni, pre-boarding,
-- pay, consultant): inside a support session no outside person's portal session is read, changed or planted.
CREATE POLICY support_session_excluded ON "sd_portal_sessions" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY support_session_excluded ON "staffing_portal_sessions" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
CREATE POLICY support_session_excluded ON "contractor_portal_sessions" AS RESTRICTIVE
  USING ((SELECT app_support_session()) IS NULL)
  WITH CHECK ((SELECT app_support_session()) IS NULL);
