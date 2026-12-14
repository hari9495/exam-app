# Darwinbox: Attendance, deep competitor notes

Researched 14 Dec 2026. Only public sources were used: no sign-ups, logins, forms or downloads.

## Method and sources

Same method as people-deep-darwinbox.md and leave-deep-darwinbox.md: public product pages first, then anything showing real settings (API lists, connector tool lists, partner pages), then blogs and review snippets.

**Reliability labels**
- **[docs]**: Darwinbox API docs (directly or via Knit), or a public list of Darwinbox's own MCP / Claude-connector tool names. Tool names prove an action exists, not its rules.
- **[marketing]**: darwinbox.com or explore.darwinbox.com product page, or a press release.
- **[blog]**: Darwinbox blog, or a third-party article or vendor page.
- **[review]**: G2, Capterra, AWS Marketplace, App Store, rfp.wiki (AI-assisted aggregator), or snippets of them.

**Sources read**
- Product pages: https://darwinbox.com/products/time-and-attendance , https://darwinbox.com/products/workforce-management , https://explore.darwinbox.com/lp/time-and-attendance-us , https://darwinbox.com/innovations/mobile-hrms , https://darwinbox.com/products/localization , https://darwinbox.com/llms.txt
- Connector tool lists: https://agentman.ai/agentskills/connections/mcp-server/darwinbox-mcp , https://claude.com/connectors/darwinbox-mcp
- API: https://getknit.dev/blog/darwinbox-api-directory-qrxqrz , https://getknit.dev/blog/a-to-z-of-integrating-with-darwinbox-api , https://cdn.jsdelivr.net/gh/prithvidbox/darwinbox-mcp@main/README.md (unofficial)
- Blog: https://darwinbox.com/blog/track-better-act-smarter-with-our-leave-and-attendance-module (Jul 2019)
- Third-party: https://ampletrails.in/?p=3467 (eSSL/Matrix bridge vendor), SoftwareOne listing https://platform.softwareone.com/product/time-attendance/PCP-9808-3868
- Reviews: rfp.wiki (URL in leave notes), AWS Marketplace review list, App Store listing (snippets)
- Earlier repo note: attendance-research-2026-12.md (says liveness on face check-in; source not re-found this time)

**Not accessible**
- Help Centre / AskDarwin need a login.
- Darwinbox Marketplace "Facial Recognition" app page (https://marketplace.darwinbox.com/en-US/apps/405332/facial-recognition) was seen in search only, not fetched.
- No public page on late-mark/penalty rule settings, overtime formulas, or supported biometric device models.
- Gartner WFM reviews page not fetched.

---

## Quick map

| Area | What is public | Confidence |
|---|---|---|
| Capture channels | Web, mobile, biometric, geo-fence, geo-tag, face, IP restriction, "15+ options" | Medium [marketing] |
| Shifts | Multi-shift, shift policies by group/company, change, swap, weekly-off change | Medium [docs][marketing] |
| Rosters | Rostering incl. WFH/office rosters; demand-based scheduling | Medium [marketing] |
| Overtime | Exists; thresholds per location; no formula shown | Low-Medium [marketing][docs] |
| Late / early | Late-mark and early-out policies exist | Medium [docs] |
| Penalties | "Flexible leave deduction engine"; auto-LOP complaints | Medium [marketing][review] |
| Regularisation | Exists, policy-guided, mobile; no bulk regularisation | Medium [docs][review] |
| Absconding | Absconding workflow | Medium [marketing] |
| Timesheets | Project-linked timesheets | Medium [marketing][docs] |
| Payroll link | Attendance feeds payroll (LOP, OT) | Medium [marketing] |

---

## 1. Capture channels (punch-in)
- "Multi-channel inputs (IP restriction for web/mobile clockin, Biometric, Geo-check in)". [marketing] time-and-attendance
- Workforce management: "Track time your way, 15+ options". [marketing]
- Web clock-in modes: **no approval, manager approval, IP-based restriction, geofencing, facial recognition, biometric**. [blog 2019]
- **Multiple check-ins per day**. [marketing]
- Touch-free options: virtual ID cards. [marketing][blog]
- Connector tools: `darwinbox_record_attendance_current_day`, `darwinbox_fetch_todays_clockin_details`, `darwinbox_get_locations_for_clock_in`. So clock-in is tied to allowed locations. [docs]
- API: `POST /AttendancePunchesApi` (add punches) and `POST /attendanceDataApi/backdatedattendance`. This is how devices or other systems push punches. [docs via Knit]

## 2. Geo-fence and geo-tag
- "Geofencing & Geotagged attendance". Field staff tag location anywhere; on-site staff check in inside a set perimeter. [marketing] mobile-hrms
- Admins set geographic limits; employees check in/out only inside them. [blog 2019]
- Reviews: "Punch-in and geo-fence edge cases appear in employee reviews" (rfp.wiki); App Store reviewer reported GPS check-in problems. [review]

## 3. Face recognition
- "A.I. powered facial recognition" for touchless check-in. [marketing]
- A "Facial Recognition" app is listed in the Darwinbox Marketplace (title only). [docs, title only]
- An earlier repo note says Darwinbox does **liveness** on face check-in; I could not re-find a public source this time. **Treat liveness, offline mode and kiosk/shared-device mode as unknown.**

## 4. Biometric devices
- Biometric devices are supported. [marketing]
- **No public list of supported devices or integration method** (ADMS push, SQL pull, vendor API).
- A third-party bridge vendor (Ampletrails) says it can push eSSL and Matrix punches to Darwinbox. Vendor claim. [blog]
- The punches API above is the likely path for device data. [docs]

## 5. Shifts and weekly offs
- Shift policies at group or company level; many shifts across locations. [blog 2019]
- "Multi-shift support"; centrally configured shift patterns. [marketing] FAQ
- Employee actions (tools): `apply/submit_shift_change`, `apply/submit_shift_swap`, `apply/submit_weeklyoff_change`, `apply/submit_assign_shift_weeklyoff`, `get_assigned_shifts`. [docs]
  - So employees can **swap shifts with a colleague** and **change their weekly off**, not only request a new shift.
- Employees can see the history of shift policies and weekly offs assigned to them (audit trail). [blog 2019]
- Mobile: "View your shift or request for a shift change". [marketing] time-and-attendance-us
- Aarti Industries: 150+ locations and 40+ shifts on one platform. [marketing] payroll page

## 6. Rosters and scheduling
- "Rostering and scheduling"; "One-View Attendance" for a manager's reportees. [marketing][blog]
- **WFH rostering:** managers roster staff for home or office on given days and track home vs office attendance. [blog 2019]
- Workforce management: demand-based "smart schedules" using employee preferences, business goals and labour demand; rule-based scheduling; manager dashboards. [marketing]
- Customer claims: 100% rostering automation for 4,300+ employees; Straive rosters and overtime for 19K+ staff in 8 countries. [marketing]
- Connector: "Get attendance roster" (unofficial MCP). [docs, unofficial]
- rfp.wiki: "Advanced scheduling depth trails pure WFM products for complex rostering" (4.0). [review]

## 7. Overtime
- Overtime is in scope; "Calculate and comply easily"; overtime thresholds configurable per location. [marketing] workforce-management
- Tool: `darwinbox_get_overtime_details`. [docs]
- Comp-off can be configured from overtime (see leave notes). [blog]
- **Unknown:** OT rate rules (1.5x/2x), daily vs weekly OT, OT approval, Factories Act limits.

## 8. Late marks, early outs and penalties
- Tools: `darwinbox_get_late_mark_policy`, `darwinbox_get_early_out_policy`, `darwinbox_get_attendance_policy`, `darwinbox_get_attendance_config`. So late-mark and early-out are **separate policies**. [docs]
- Policy frame: grace time, buffer time, early clock-out, leave based on total work duration. [blog 2019]
- "Flexible leave deduction engine" adjusts leave based on attendance. [marketing] time-and-attendance-us
- Reviewers: the system "will automatically apply unpaid leave". [review] AWS Marketplace
- **Unknown:** the exact rules (e.g. 3 lates = half day), caps per day, deduction order (which leave first).

## 9. Regularisation and corrections
- "Regularization and approvals on-the-go". [marketing]
- Regularisation is "guided by policy". [blog 2019]
- Tools: `darwinbox_submit_attendance_update`, `darwinbox_get_locations_for_attendance_update`, `darwinbox_submit_clock_in_data_correction`, `darwinbox_revoke_attendance_request`, and `submit_shift_change_regularize` (fix the shift for a past day). [docs]
  - So there are three kinds of fix: attendance update (with location), punch-time correction, and past-day shift correction. Requests can be withdrawn.
- Nudges: "Proactive nudges to regularize attendance". [marketing]
- Claim: 50%+ fewer attendance adjustment requests, 100% SLA adherence; "auto escalation on SLA breach". [marketing]
- **Complaint:** "we cant able to apply attendance regularization in bulk" — each date separately. [review] AWS Marketplace

## 10. Absconding
- "Absence management (absconding workflows)". [marketing] Rules unknown (days absent before trigger, notices).

## 11. Team view and manager tools
- Quick view of team status; email digests; WhatsApp notifications. [marketing]
- Tools: `darwinbox_get_team_attendance`, `get_attendance_logs`, `get_employee_attendance_log`. [docs]
- AI flags for punctuality and burnout risk. [marketing] workforce-management

## 12. Timesheets
- "Timesheets integrated with projects". [marketing]
- API: `POST /attendanceDataApi/timesheetdatewise` gets an employee's timesheet by date. [docs via Knit]

## 13. Payroll link and compliance
- Attendance "flows directly into payroll"; punch-to-pay automation. [marketing]
- Location-specific working-hour limits, OT thresholds and rest periods, enforced through scheduling and attendance. [marketing] workforce-management
- Localization page names no Indian law. [marketing]
- **Unknown:** India-specific registers (Form 12/25 muster rolls), contract-labour handling.

## 14. Mobile and voice
- Check-in from anywhere, regularise, approve, push notifications. [marketing] mobile-hrms
- Voicebot for daily attendance and regularisation. [blog 2019]
- App Store reviewer: attendance management missing in the app compared to desktop. [review]

## 15. Customer claims (all [marketing])
- Delhivery: 23K+ employees across 1,200+ cities.
- L&T Metro: 70+ locations; about 30 HR person-days per month freed.
- Aarti Industries: 94% workforce management accuracy.
- Rostering: 100% automation for 4,300+ staff.

---

## Things Darwinbox does that a small/mid Indian company would care about
1. **Several capture modes per policy**: web with or without approval, IP-restricted, geo-fence, face, biometric. A company picks per group.
2. **Allowed check-in locations** per employee, shown in the app.
3. **WFH vs office roster** by day, with attendance tracked against it.
4. **Shift swap and weekly-off change** as employee requests, not only "change my shift".
5. **Separate late-mark and early-out policies** with grace and buffer time.
6. **Three kinds of correction**: attendance update, punch-time correction, past-day shift fix; requests can be withdrawn.
7. **Nudges to regularise** before payroll cut-off, and SLA escalation on pending approvals.
8. **Absconding workflow** for staff who stop turning up.
9. **Attendance-driven leave deduction** that flows into payroll as LOP (and in leave, the employee can swap the LOP for paid leave).

Gaps YukthiX can beat: **bulk regularisation** (a named review complaint), mobile parity for attendance, clear published late-mark rules, and a published list of supported biometric devices.
