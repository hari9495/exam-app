# Darwinbox: Leave, deep competitor notes

Researched 14 Dec 2026. Only public sources were used: no sign-ups, logins, forms or downloads.

## Method and sources

Same method as people-deep-darwinbox.md: read the public product pages, then look for anything that shows real settings (API lists, connector tool lists, partner guides), then blogs and review snippets.

**Reliability labels**
- **[docs]**: Darwinbox API docs, a public list of Darwinbox's own MCP / Claude-connector tool names, or a partner guide that describes Darwinbox screens. Tool names prove an action exists; they do not show its rules.
- **[marketing]**: a darwinbox.com or explore.darwinbox.com product page, or a press release. Vendor claims, not verified.
- **[blog]**: a Darwinbox blog or glossary post, or a third-party article. Blogs often describe HR in general, not the product; I only quote lines that describe the product.
- **[review]**: G2, Capterra, AWS Marketplace, App Store, TrustRadius, rfp.wiki (an AI-assisted aggregator), or search snippets of them.

**Sources read**
- Product pages: https://darwinbox.com/products/time-and-attendance , https://darwinbox.com/products/workforce-management , https://explore.darwinbox.com/lp/time-and-attendance-us , https://darwinbox.com/innovations/mobile-hrms , https://darwinbox.com/products/localization , https://darwinbox.com/llms.txt
- Connector tool lists (Darwinbox's own MCP server, as listed by third parties): https://agentman.ai/agentskills/connections/mcp-server/darwinbox-mcp (full name list, about 278 tools) and https://claude.com/connectors/darwinbox-mcp (first 25 names)
- API: https://getknit.dev/blog/a-to-z-of-integrating-with-darwinbox-api , https://getknit.dev/mcp-servers/darwinbox-mcp-server.md , https://api-docs.darwinbox.com/view/metadata/SWDzg2Pp (only the employee master endpoint is readable)
- Blogs: https://darwinbox.com/blog/track-better-act-smarter-with-our-leave-and-attendance-module (Jul 2019), https://darwinbox.com/blog/unique-leave-policies (Nov 2016), https://darwinbox.com/blog/what-is-comp-leave , https://www.darwinbox.com/blog/13-types-of-leaves-in-india , https://darwinbox.com/hr-glossary/leave-encashment
- Reviews: https://www.rfp.wiki/hr-office/hcm-suites-1000-employee-enterprises/hris-systems/darwinbox , AWS Marketplace review list https://aws.amazon.com/marketplace/reviews/reviews-list/prodview-r35obla7dqtzy , App Store https://apps.apple.com/in/app/darwinbox/id1268513740 (snippets only)

**Not accessible**
- `darwinbox.com/products/leave-management` returns 404. There is **no dedicated leave product page**; leave sits inside Time & Attendance and Workforce Management.
- Help Centre and AskDarwin KB need a login (as found before). No leave KB article titles turned up in search this time.
- The Postman API docs page only renders the employee-master endpoint; leave endpoints are known only through Knit.
- G2 / Capterra full pages were not fetched (403 before); review facts are from search snippets.

**Overall:** the public story on leave is the thinnest of the three areas. The connector tool list is the best evidence of what leave actions exist. Rules (accrual maths, carry-forward caps, sandwich, state minimums) are **not public**.

---

## Quick map

| Area | What is public | Confidence |
|---|---|---|
| Leave types | Configurable list; tool `get_leave_types` | Medium [docs] |
| Accrual | "Policy-based accruals" praised; no rules shown | Low [review] |
| Carry-forward | Not found | Unknown |
| Encashment | Employee-requested encashment exists (`submit_leave_encashment`) | Medium [docs] |
| Comp-off | Comp-off balance exists; workflows configurable | Medium [docs][blog] |
| Short leave | Exists (`submit_short_leave`) | Medium [docs] |
| Sandwich rule | Not found | Unknown |
| Holidays | Holiday list, optional holidays, flexible-holiday date change | Medium [docs] |
| Approvals | Multi-channel (mobile, email, Teams, WhatsApp, voice, Claude) | Medium [marketing][docs] |
| Revoke / cancel | `revoke_leave`, `get_revokeable_leaves` | Medium [docs] |
| LOP replacement | `replace_unpaid_leave` | Medium [docs] |
| Attendance-driven deduction | "Flexible leave deduction engine" | Medium [marketing] |
| India state rules | Not found | Unknown |

---

## 1. Leave types and policy setup
- Leave policies can be set "per location" and "by employee attributes". [marketing] workforce-management, time-and-attendance-us
- The connector exposes `darwinbox_get_leave_types`, `darwinbox_get_leave_policy`, `darwinbox_get_leave_info` and `darwinbox_get_leave_form_details`. So the apply form is policy-driven (the form fields come from the policy). [docs] agentman list
- 2016 blog: the platform "is built to support any leave policy your organization may have". [blog, old]
- 2019 blog: leave policies can be tied to "overtime, grace time, buffer time, early clock-out", and to "leave based on total work duration". [blog]
- The India leave-types blog lists common Indian leave types (casual, sick, privilege/earned, maternity, paternity, comp-off, LOP, etc.), but as HR advice, not product settings. [blog]
- **Unknown:** the list of leave-type settings (paid/unpaid, gender, probation eligibility, min/max per request, document needed after N days, negative balance). Nothing public.

## 2. Accrual
- rfp.wiki: "Policy-based accruals and approvals are cited as everyday strengths" (Leave and Absence 4.3). Also: "Unusual leave policies and cross-country accrual edge cases need admin validation" and need UAT before go-live. [review]
- **Unknown:** monthly vs yearly credit, pro-rata for joiners/leavers, accrual on attendance days, rounding. No public setting.

## 3. Carry-forward and lapse
- Nothing public about carry-forward caps, lapse dates or year-end processing. The Darwinbox privilege-leave blog only says a policy "should cover" whether leave can be carried forward. [blog, general advice]
- **Unknown.**

## 4. Encashment
- Employees can **request encashment themselves**: tools `darwinbox_apply_leave_encashment` and `darwinbox_submit_leave_encashment`. [docs] agentman and claude.com lists
- There is a glossary entry on leave encashment, but it is general HR content. [blog]
- India payroll page lists F&F; encashment at exit is likely but not stated. See payroll notes.
- **Unknown:** encashment limits, formula (basic vs gross, divisor), tax treatment, whether it runs inside payroll.

## 5. Comp-off
- Tool `darwinbox_get_comp_off_balance` shows comp-off is a tracked balance. [docs]
- 2019 blog: organisation-specific rules for "comp off, overtime, absconding" are set up by configuration. [blog]
- Darwinbox comp-leave blog gives an example ratio (1 hour overtime = 1.5 hours comp-off), but says the rate is company policy. [blog, general]
- **Unknown:** how comp-off is earned (auto from holiday work vs request), expiry, half-day comp-off. No "apply for comp-off grant" tool appears in the public name list.

## 6. Short leave / permissions
- `darwinbox_apply_short_leave` and `darwinbox_submit_short_leave` exist. [docs] Short leave is likely the hour-based "permission" common in India. Rules unknown.

## 7. Sandwich rule
- **Not found** in any public Darwinbox source. A non-Darwinbox demo site lists "Sandwich & Encashment Rules" but it is not Darwinbox. Treat as unknown.

## 8. Holidays
- Tools: `darwinbox_fetch_holidays`, `darwinbox_get_holiday_details`, `darwinbox_fetch_optional_holidays`, `darwinbox_apply_optional_holiday`, `darwinbox_change_flexible_holiday_date`. [docs]
  - So there are **optional (restricted) holidays** that employees pick, and **flexible holidays** whose date the employee can move.
- Knit lists a native "fetch holidays" API in the leave module. [docs via Knit]
- **Unknown:** holiday calendars per location/state, holiday-on-weekend handling.

## 9. Applying, cancelling, revoking
- Apply: `darwinbox_submit_leave`. History and details: `get_leave_history`, `get_leave_details`, `get_leave_request_details`. [docs]
- **Revoke after approval:** `darwinbox_get_revokeable_leaves`, `darwinbox_revoke_leave`. So only some leaves are revocable (likely by policy or date). [docs]
- **Replace unpaid leave:** `darwinbox_replace_unpaid_leave` and `darwinbox_submit_replace_unpaid_leave`. This lets an employee swap an LOP day (often auto-marked from attendance) for a paid leave. [docs]
- Reviewers say the system "will automatically apply unpaid leave" — a recurring AWS Marketplace complaint. This fits the replace-LOP flow and the "flexible leave deduction engine". [review][marketing]
- Mobile: check balances, apply, approve. [marketing] mobile-hrms; App Store listing [review]
- Voicebot supports leave applications. [blog 2019; marketing mobile-hrms]

## 10. Leave balance API
- Knit: leave balance per employee for the current year, returning each leave type with **unit, available balance and used balance**. Native call is a POST in the leave module, next to "fetch leave transactions" and "fetch holidays". [docs via Knit]
- The third-party "darwinbox-mcp" GitHub project lists "Import leaves" and "Approve leaves". [docs, unofficial]

## 11. Approvals
- Manager approvals on mobile, email digests, WhatsApp notifications. [marketing] time-and-attendance
- Approval channels from the core HR page: email, MS Teams, WhatsApp, mobile. [marketing, see people notes]
- Nov 2026 Claude connector: employees "apply for leave" from Claude; runs as the signed-in user with existing approvals, confirms before each write. [marketing/press]
- **Unknown:** multi-level rules, auto-approve after N days, delegation.

## 12. Statutory and state rules (India)
- The localization page says leave and time policies can comply with "diverse local laws globally" but names no Indian law. [marketing]
- Workforce management: "location-specific policies" for leave and working hours. [marketing]
- **Unknown:** any built-in Shops and Establishments / Factories Act leave minimums per state, maternity 26-week rules, or ready-made state templates. Nothing public.

## 13. Reports and analytics
- Standard and custom leave reports. [blog 2019] 200+ report templates across HR. [marketing]
- AI flags for burnout risk in workforce management. [marketing]

## 14. Reviews on leave
- Mobile leave praised; improves adoption for deskless staff. [review] rfp.wiki, G2 snippets
- Auto-applied unpaid leave is a complaint. [review] AWS Marketplace
- Accrual edge cases need UAT. [review] rfp.wiki

---

## Things Darwinbox does that a small/mid Indian company would care about
1. **Replace an LOP day with paid leave** in self-service. Auto-LOP from attendance is common; letting the employee fix it themselves cuts HR tickets.
2. **Revoke an approved leave**, with a policy deciding which leaves can still be revoked.
3. **Optional holidays and flexible holiday dates** picked by the employee. Very common in Indian companies.
4. **Short leave / permission** as its own request type, separate from half-day.
5. **Employee-requested leave encashment** (not only at exit).
6. **Comp-off as a balance** visible to the employee.
7. **Policy-driven apply form**: the form shows only what the employee's policy allows.
8. **Leave on mobile, voice and chat tools** (WhatsApp notices, Teams, Claude), with approvals there too.
9. **Policy per location and per employee attribute**, so one company can run different rules by office or grade.

What Darwinbox does not show publicly, and so where YukthiX can be clearer: sandwich rule, carry-forward and lapse, accrual maths, and India state minimums. Spell these out in our help pages; Darwinbox buyers cannot read them before buying.
