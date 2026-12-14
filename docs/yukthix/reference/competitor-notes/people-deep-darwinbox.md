# Darwinbox: Core HR / People, deep competitor notes

Researched 14 Dec 2026. Only public sources were used: no sign-ups, logins or forms.

**Reliability labels**
- **[official-doc]**: Darwinbox API docs, help or KB pages, or a partner's integration guide that describes Darwinbox screens.
- **[marketing]**: a darwinbox.com product page, press release or blog post. These are vendor claims and were not verified.
- **[review]**: G2, Capterra, Gartner Peer Insights, or aggregators of them.
- **[3rd-party]**: an integration vendor or how-to site, or an analyst or journalist.

**Access limits**
- The Help Centre (help.darwinbox.com) and the AskDarwin KB (askdarwin.darwinbox.com) refused automated fetches (404/400). Search engines still index a few KB article titles, which are quoted below.
- G2, Capterra, Gartner and Business Wire returned HTTP 403. Review facts come from search snippets and the rfp.wiki aggregator.
- No official YouTube demo covering transfers or exits turned up.

Darwinbox has little public detail on probation, transfers, letters and exits. Treat those sections as low-confidence.

---

## 1. Employee records (single record, effective dating)
- One employee record from onboarding to offboarding. Data is effective-dated: assignments, skills and competencies keep their history. [marketing] https://darwinbox.com/products/core-hr
- One record spans legal entities, geographies and worker types. Several entities can run in one instance. [marketing] same URL.
- The FAQ describes a "graph-based data architecture" that updates on every employee transaction. [marketing] same URL.
- Customer claims [marketing]:
  - Straive: 19,000 employees unified.
  - Times Internet: employee data availability rose from 45% to 95%.
  - Arvind: org complexity down 66%.
  - JSW: configuration time down 40%.
- Reviewers score the unified record well, about 4.4–4.5 on rfp.wiki. Complex multi-entity setups take long to configure. [review] https://www.rfp.wiki/hr-office/hcm-suites-1000-employee-enterprises/hris-systems/darwinbox
- The API has a custom-section upsert (`/importapi/processCustomSection`), so the profile holds customer-defined sections. There are also education and past-work endpoints. [3rd-party summary of official API] https://getknit.dev/blog/darwinbox-api-directory-qrxqrz

## 2. Custom fields / extensibility
- **Amplify (low-code):**
  - Front-end scripting to change fields, auto-fill values and change display logic.
  - Back-end scripting for validations.
  - "Extensions": separate apps on cross-module data, e.g. asset management.
  - A GPT-based assistant to write scripts, with built-in checks against malicious code.
  - Changes apply on both web and mobile.
  - [marketing] https://darwinbox.com/innovations/extensibility
- Country-specific statutory fields come pre-seeded. The product offers 30 native languages plus AI translation. [marketing] core-hr page.
- G2's feature list says admins can create custom objects, fields, rules, calculations and views. erpresearch marks custom fields as "not evidenced", so sources conflict. [review/3rd-party] https://www.g2.com/products/darwinbox/features , https://erpresearch.com/erp-add-ons/hcm-extensions/darwinbox
- No published limits on field count or field types.
- Complaint: advanced customisation often needs Darwinbox support rather than self-service. [competitor page citing G2] https://www.omnihr.co/faqs/darwinbox-common-complaints

## 3. Org structure, positions, position management
- Hierarchies cover org, position, location, project and cost centre. [marketing] core-hr.
- **Job-based, position-based or hybrid** models are supported, including FTE fractions and **concurrent roles**. [marketing] core-hr.
- Also listed: career architecture, staffing models and role design with local-language labels. [marketing] core-hr.
- **Scenario planning in a sandbox**: shows the policy and cost impact of an org change, then routes it for approval. [marketing] core-hr.
- API masters: business unit, department, designation, designation name, **position** (`/orgmasterapi/createposition`), cost centre and location. Project and project-team masters also exist. [3rd-party summary of official API] getknit URL above.
- No public detail on position control, i.e. blocking a hire when no budgeted vacancy exists.

## 4. Org chart / directory
- "Dynamic org views" for visualising structure. [marketing] core-hr.
- The Cortex Experience Layer can show org charts as cards inside Teams, Slack or Copilot. [marketing] https://darwinbox.com/innovations/artificial-intelligence-in-hr
- The mobile page does not list a directory or org chart. Social features run through "Vibe", an internal social feed. [marketing] https://darwinbox.com/innovations/mobile-hrms
- No public detail on directory search or privacy controls.

## 5. Onboarding and pre-boarding
- Source for this section is the onboarding product page [marketing] https://darwinbox.com/products/employee-onboarding unless a line says otherwise.
- **Offer letters:** template-based digital offer letters with custom approval flows, version tracking and digital sign-off.
- **Pre-joining:**
  - Hires upload documents and complete forms before day one.
  - Policy and document sign-off can happen pre-joining.
  - Smart forms have validation, auto-calculation and conditional fields.
- **AI OCR** checks documents such as passports and social-security IDs, including authenticity.
- **Statutory forms** are auto-generated from captured data: PF transfer, ESI declaration, insurance.
- **Journeys** vary by role, grade and location, with geography-specific compliance.
- People: managers, mentors or buddies are assigned from day zero. Welcome pages carry video, leadership messages and handbooks. Onboarding surveys collect feedback.
- **Bulk onboarding:** mass start and bulk data upload.
- Tracking: real-time dashboards by team, department and location, plus automated reminders.
- Flow: data passes from ATS to Onboarding to Core HR and Payroll.
- Customer claims [marketing]:
  - Emcure: onboarding process cut 70%.
  - Niva Bupa: candidate drop-out cut 45%.
  - L&T: 30 HR person-days freed per month.
  - Kotak: "100% automation" of BGV.
- **API lifecycle** [official API via Knit]:
  - Hires sit as "pending employee" until activated.
  - Endpoints: `/importapi/add` (add pending), `/importapi/activate`, `/importapi/deletePendingEmployee`.
- **Onboarding Agent (2025–26)** [marketing] https://darwinbox.com/innovations/artificial-intelligence-in-hr/super-agent
  - Starts onboarding and updates joining dates.
  - Assigns buddy, SPOC and manager, and chases pending tasks.
  - The FAQ also cites access provisioning.
  - diginomica saw a demo that scheduled meetings and ordered equipment in non-HR tools. [3rd-party] https://diginomica.com/evolution-action-darwinbox-rapidly-develops-agentic-ai-mass
- The product page does not mention asset or IT provisioning. Assets appear only as an Amplify extension example.
- Reviews rate onboarding tasks, documents and e-sign well (about 4.2). Multi-country onboarding needs process redesign, and historical data migration is slow and manual. [review] rfp.wiki.

## 6. Document collection and the document store
- Central document store with automated policy assignment, **maker-checker** controls and e-signature support. [marketing] core-hr.
- API: `/Employeedocs/StandardDoc` adds standard documents to a profile. [official API via Knit]
- ESS: employees request or **self-generate HR documents** on mobile. [marketing] mobile-hrms.

## 7. Background verification (BGV)
- Partner model: Darwinbox does not run checks itself. It exposes BGV APIs: `/Bgv/candidatelistv2`, `candidatedetailv2`, `filedownloadv2`, `reportsubmissionv2`. [official API via Knit]
- SpringVerify integration [official-doc, partner KB] https://support.springworks.in/portal/en/kb/articles/darwinbox-integration-flows-configuration-options
  - **Pre-offer BGV** starts from Recruitment and uses only application data. The candidate is not notified. One interim report comes back and there is no final report.
  - **Post-offer BGV** happens in Onboarding. The trigger is configurable: form submission, candidate activation or first form update.
  - Interim results arrive per check. The final report lands in the "Verification Reports" section of the onboarding form.
  - Darwinbox's configurable status list (e.g. Red, Amber, Green) must match the vendor's statuses exactly.
  - To link a Recruitment record to its Onboarding record, "Candidate Auto Numbering" must be enabled.
  - A pre-offer guide says data is pulled every 6 hours. https://support.springworks.in/portal/en/kb/articles/pre-offer-bgv-setup-guide-darwinbox-springverify-integration
- Cortex lists a "Recruiter Interview Agent" that runs pre-BGV assessments. [marketing] AI page.

## 8. E-sign and letters
- **Letter templates:** build an HTML template in-app, or import a DOCX that uses Darwinbox variables, whose names must match the system variables. [official-doc, KB snippet] https://askdarwin.darwinbox.com/kb/article/466-how-to-edit-the-offer-letter
- **Confirmation-extension letter** is generated automatically when the confirmation process completes. This is a KB article title, so letters hook into lifecycle events. [official-doc, title only] https://askdarwin.darwinbox.com/kb/article/1221-generating-a-confirmation-extension-letter-on-confirmation-process-completion
- A **Bulk Offer Generation** app is listed in the Darwinbox Marketplace. [official listing, page refused fetch] https://marketplace.darwinbox.com/en-US/apps/405362/bulk-offer-generation
- The HR helpdesk ("Integrated Docs Management") includes "generate HR letters". [marketing] https://darwinbox.com/products/hr-service-management
- **E-sign:**
  - The product claims native digital sign-off for offers and policies.
  - eMudhra **emSigner** integration: initiate, assign signing roles and authentication levels, send by email or Darwinbox notification, track, then store signed copies back in Darwinbox with an audit trail. [3rd-party partner] https://emudhra.com/en/emsigner/technology-partnerships-darwinbox
  - signNow says no Darwinbox integration exists yet. [3rd-party]
  - I found no public evidence of Aadhaar eSign or DSC support.

## 9. Probation / confirmation
- A confirmation process exists. The API offers `/UpdateEmployeeDetails/approvedconfirmation` to fetch approved confirmations. [official API via Knit]
- Confirmation **extension** is supported, with an auto-generated letter (see section 8). [official-doc title]
- No public detail on probation length rules, reminders, or manager-assessment forms.

## 10. Transfers, promotions, job changes
- The core-hr FAQ mentions only "job changes". [marketing] Effective-dated records imply change history.
- Journeys trigger on Core HR changes such as hire, promotion and exit, and assign tasks to HR, the manager and the employee. Templates include promotion and maternity return. [marketing] https://darwinbox.com/products/journeys
- 140+ pre-configured ESS/MSS actions run through "smart approvals". Transfers and promotions are presumably among them, but this is not itemised. [marketing] core-hr.
- No transfer or promotion endpoints appear in the public API directory.

## 11. Lifecycle workflows and approvals
- No-code workflows: HR changes processes without IT. [marketing] core-hr.
- **Flow Assist:** AI builds a workflow from plain language. The "Flow Generation Agent" builds approval and document-routing flows. [marketing] core-hr, super-agent.
- **Workflow simulator** tests approvals and exceptions before rollout. A **process summarizer** explains an existing flow. [marketing] core-hr.
- **Approval channels:** email, MS Teams and **WhatsApp**, and mobile approve/reject. [marketing] core-hr, mobile-hrms.
- Studio no-code automation builder includes pre-deployment testing. [marketing] extensibility.
- The API can fetch custom workflow details. [3rd-party]

## 12. Separation, exit and clearance
- **ESS path:** Profile → Employee Life Cycle → "Separation" (label set by the company) → New Request. [3rd-party how-to] https://softwarefinder.com/resources/how-to-resign-in-darwinbox
  - Fields: resignation date (auto), reason (dropdown), notice-period last date (auto from policy), optional requested last date with justification, and attachments.
  - Approvals run L1 manager, then HRBP. Status shows as Pending.
  - The guide does not describe withdrawal.
- 2017 blog [marketing, old]:
  - Separation runs resignation → manager approval → HR approval.
  - IT and Finance clearances run **in parallel**. Exit interviews are enforced by the workflow.
  - Claim: one customer cut F&F time from 62 days to 13.5. The post never names Darwinbox explicitly.
  - https://darwinbox.com/blog/add-process-to-parting-exit-management
- API: `/importapi/deactivate` deactivates an active employee. [official API via Knit]
- Journeys cover the "exit" stage. [marketing] journeys.
- rfp.wiki found "little dedicated evidence" on offboarding. Asset and compliance checklists depend on configuration quality. [review]
- **Not found publicly:** clearance-form configuration, asset-return tie-in, exit-interview form builder, notice buy-out or waiver rules, relieving or experience letters, and alumni.

## 13. Exit interviews
- Mentioned only in the 2017 blog and in general content. There is no product page.
- The Signal Layer flags attrition risk before exit (see section 19).

## 14. F&F hand-off
- Payroll is native, so separation feeds F&F inside the same suite. The 2017 blog makes the F&F claim. [marketing]
- 2025: a "next-generation payroll" upgrade promises 100% online, audit-ready payroll. [marketing/press] https://theprint.in/ani-press-releases/darwinbox-launches-next-generation-payroll-upgrade-enabling-100-per-cent-digital-payroll-processing-first-time-ever-in-india/2270880
- The **Payroll Agent** watches for anomalies and policy breaches. [marketing] super-agent.
- Reviewers flag payroll as the weakest module, about 3.8–4.0. [review] rfp.wiki.

## 15. Rehire
- No public evidence of a rehire flow (linking the old record or new ID, or eligibility flags).
- The API has `/importapi/activate`, but that is for pending hires.

## 16. Bulk import / data migration
- Bulk onboarding with bulk data upload. [marketing] onboarding.
- **Data Import Agent** (2025–26) ingests and validates bulk data with automated checks. [marketing] super-agent.
- Import APIs cover employees, education, past work, custom sections, locations and masters. [official API via Knit]
- Reviewers rate migration readiness about 3.7. Historical data loads are slow. [review] rfp.wiki.

## 17. ESS / MSS and mobile
- 140+ pre-built ESS/MSS actions. [marketing] core-hr.
- **Mobile ESS** [marketing] https://darwinbox.com/innovations/mobile-hrms
  - Self-generated HR documents, payslips and compensation history.
  - CTC proration and total-rewards statements.
  - Loans, advances and benefits claims.
- **Mobile attendance and MSS** [marketing] same URL.
  - Geotag and geofence check-in, and face-recognition attendance.
  - Approvals and goal-plan approvals.
  - One-to-one helpdesk chat, and WhatsApp push.
- **Darwin voicebot** [marketing] same URL.
  - Click-free actions by voice, voice search, and voice FAQ browsing.
  - The PH HRMS page also mentions a voicebot for attendance ESS: https://explore.darwinbox.com/org/ph/darwinbox-hrms
- Offline access for key actions. [marketing] llms.txt summary https://darwinbox.com/llms.txt
- **Mobile reviews** [review] https://www.g2.com/products/darwinbox/reviews , https://www.capterra.com/p/150606/Darwinbox-HR/reviews/
  - Praised for leave, payslips and approvals.
  - Complaints: the app hangs, and **the web has more features than the app**.

## 18. Audit and security
- Role-based access, audit trails and maker-checker. Certifications: GDPR, SOC 1, SOC 2, ISO 27001, ISO 9001 and CCPA. [marketing] core-hr.
- Agent actions are logged as "receipts". Agents run within the user's role and approvals, and high-impact steps get human review. [marketing] Cortex press, super-agent.
- Audit depth depends on configuration. [review] rfp.wiki.

## 19. Analytics
- 200+ pre-built HR report templates, pivot reports, real-time dashboards and downloadable profiles. [marketing] core-hr.
- **People Analytics** [marketing] https://darwinbox.com/products/people-analytics
  - Pre-built and custom dashboards.
  - **AI attrition prediction** with retention-factor dashboards.
  - "Ask a question" natural-language search.
  - Emailed insight subscriptions, and role-scoped analytics.
- **Analytics Agent** answers headcount, attrition and tenure questions in plain language with charts. [marketing] super-agent.
- Reviews say custom reporting is weak and people export to Excel, about 4.1. [review] rfp.wiki.

## 20. Integrations / API
- **Studio iPaaS:**
  - 200+ connectors across 60+ apps.
  - 300+ recipes.
  - 250+ APIs: REST plus GraphQL.
  - Custom API builder and webhooks, with AES-256 and PGP encryption.
  - Integration dashboard.
  - [marketing] extensibility.
- The core-hr page gives different numbers: "80+ open APIs" and "500+ connectors". It also lists SCIM and SSO connectors. [marketing] The two pages disagree.
- **Public API docs** are on Postman at https://api-docs.darwinbox.com/view/metadata/SWDzg2Pp [official-doc]
  - Endpoints are all POST to `{subdomain}.darwinbox.in`.
  - Employee master: `/masterapi/employee`, full or delta by last-modified date.
  - Auth: an API key plus a dataset key. Knit reports a SHA512 token over admin email, secret and epoch. Access goes through integrations@darwinbox.in and is restricted to privileged users.
  - No rate limits are published.
  - [3rd-party] https://getknit.dev/blog/a-to-z-of-integrating-with-darwinbox-api
- Unified-API vendors (Merge, Knit, Bindbee) all carry Darwinbox connectors.
- MS Teams app: https://explore.darwinbox.com/lp/darwinbox-on-ms-teams [marketing]

## 21. AI (Sense, Darwin, Cortex, agents): 2025–2026 timeline
- **Darwinbox Sense** is the umbrella name for embedded and agentic AI: recommendations, assistance, payroll anomaly detection. [marketing] llms.txt and AI page.
- **Darwin** is the voice bot and assistant on mobile. **Gen AI Virtual Assistant** is the helpdesk assistant, pitched as an "HR-centric LLM", on web, mobile, Teams and Slack, with 140+ pre-built FAQs. [marketing] mobile-hrms, hr-service-management.
- **May 2025: MCP server (beta)** exposes Core HR actions, e.g. fetching an employee or starting a leave request, as MCP tools. About 20 tools were live with 100+ planned. [press] https://www.businesswire.com/news/home/20250512497368/en
- **Sep 2025: Super Agent**, one chat interface across HR, IT, Finance and CRM. Agents included:
  - Recruiter (6 sub-agents), Screening, Requisition, Onboarding.
  - Employee Support (14 areas), Candidate Support.
  - Flow Generation, Configuration, Data Import.
  - Payroll, Performance Coach, Analytics.
  - Every change needs confirmation. Answers cite sources, conversations are kept and the trail is audited.
  - [marketing] super-agent page; [press] https://www.businesswire.com/news/home/20250915758813/en
- **Oct 2025:** diginomica (Brian Sommer) counted more than a dozen agents and judged them impressive for the company's size. He criticised the recruiting agent for assuming the pre-ATS steps stay unchanged. Figures: about 1,000 customers and 4M users. [3rd-party analyst] diginomica URL above.
- **Aug 2026: Cortex**, an "AI-native HCM", now in pilot or early access with no GA date. [press] https://newsroom.darwinbox.com/darwinbox-launches-cortex-ai-native-hcm-platform
  - **Signal Layer** spots pay gaps, manager changes and engagement dips across modules.
  - **Context Graph** maps people, policies and workflows, so HR can describe a policy and have it configured.
  - **Agent Platform** keeps agents inside permissions and logs every action as a receipt. Forward Deployed Engineers build custom agents with customers.
  - **Experience Layer** carries cards and chat into Teams, Copilot, Slack and Glean.
  - Pilots: Visteon, Transcarent.
- Other AI items [marketing]:
  - Employee Biography Generator, Career Growth Agent, Goal Generation Agent. AI page.
  - Flow Assist, workflow summarizer, AI translation, OCR document validation. core-hr, onboarding.
- **Nov 2026: Claude connector** with 280+ tools, 100+ of them write actions. [press] https://www.uniindia.com/business-wire-india/darwinbox-launches-claude-connector-with-280-hr-tools-across-the-employee-lifecycle-102634/242085
  - Covers ESS (leave, regularisation, shift change, expenses), recruiting and onboarding start.
  - Actions run as the signed-in user with role permissions and existing approvals, and need confirmation before every update.
  - Also on Slack and Copilot.
- Analysts [marketing citing Gartner and Forrester]:
  - Gartner Magic Quadrant: Challenger, Cloud HCM, 2024–2026. Visionary (2025), then Leader (2026), in Talent Acquisition.
  - Forrester Wave: Strong Performer.
  - Darwinbox claims 1,400+ enterprises and 4.5M–6M employees.

## 22. Helpdesk (part of the ESS experience)
- Smart ticketing with auto-create, routing and escalation, SLA tracking and alerts, AI-first support with hand-off to humans, and a multi-repository knowledge base. [marketing] hr-service-management.

---

## Strengths
- **One suite, one record:** Core HR, onboarding, payroll, talent and helpdesk share one effective-dated record, so lifecycle events flow downstream without integration work.
- **Org modelling:** job, position or hybrid; concurrent roles; FTE fractions; project and cost-centre hierarchies; a scenario sandbox.
- **Low-code depth:** no-code workflows plus a simulator, Flow Assist, and Amplify scripting and extensions that work on web and mobile.
- **Approvals everywhere:** email, Teams, WhatsApp, mobile, Slack, and now Claude and Copilot.
- **India statutory onboarding:** PF, ESI and insurance forms auto-generated, OCR document checks, BGV partner flows with pre- and post-offer stages.
- **AI lead:** an early MCP server (May 2025), Super Agent (Sep 2025), Cortex (Aug 2026), and a Claude connector (Nov 2026). Governance is strong: role-scoped actions, confirmation before each change, action receipts.
- **Ratings:** Gartner Peer Insights about 4.6–4.75 from 600+ reviews. G2 4.4.

## Weaknesses / complaints
- **Performance:** slow loading and lag under high data volume or at peak cycles are the most common G2 complaint (about 14, 13 and 9 mentions per Omni HR's tally, a competitor source). rfp.wiki rates performance 3.9.
- **Learning curve and complexity:** customisation often needs Darwinbox support. Multi-entity policy setup takes long. [review]
- **Mobile parity:** the web does more than the app, and the app sometimes hangs. [review]
- **Reporting:** custom reports are weak and users export to Excel. [review]
- **Support and implementation:** delays at peak periods. 3–6+ month rollouts with variable partner quality. Some say billing starts at signing, not go-live. [review aggregator]
- **Payroll** is the weakest module and thin outside APAC and MENA. This matters for F&F. [review]
- **Opacity:** most help docs sit behind a login. API access is gated, with POST-only endpoints and no published rate limits. Product pages disagree (80+ vs 250+ APIs, 200+ vs 500+ connectors).
- **Thin public offboarding story:** no product page for exit, clearance, rehire or alumni. Exit content dates back to 2017.

## Ideas for YukthiX
1. **Effective-dated job history plus scenario sandbox:** let HR model a re-org or transfer as a draft, preview headcount and cost impact, then send it through approvals. This matches Darwinbox's sandbox at a lighter weight.
2. **Workflow simulator / dry run:** before activating an approval flow, show who would approve for a sample employee. It is cheap to build and Darwinbox markets it as a differentiator.
3. **Lifecycle-event letters:** generate letters automatically on confirmation, confirmation extension, transfer, promotion and relieving, from DOCX templates with variable checking. Darwinbox validates variable names on DOCX import, so do the same and show unknown variables before saving.
4. **Pre- and post-offer BGV adapter:** a vendor-neutral BGV interface with a configurable trigger (submit / activate / first update), per-check interim results, and a status list mapped to the vendor's statuses.
5. **Offboarding as our differentiator:** Darwinbox's public story is weak here. Ship a polished resignation flow:
   - Notice computed from company policy (configurable).
   - Requested-early-date with reason.
   - Withdrawal allowed.
   - Parallel clearances: IT, Finance, Admin, asset return.
   - Exit-interview form.
   - Relieving and experience letters.
   - F&F hand-off to payroll.
   - Rehire eligibility flag plus a rehire flow that links the old record.
6. **Pending-employee state:** model the pre-joiner as a pending employee that gets activated. This matches Darwinbox's API, keeps onboarding data out of active headcount, and makes bulk import and rollback safe.
7. **Mobile parity guard:** treat "web-only feature" as a defect class. Reviewers punish Darwinbox for it.
8. **Performance budget:** keep list and profile pages fast at 10k+ employees, and test with seeded volume. Slowness is the top complaint against Darwinbox.
9. **Ask YukthiX agent guardrails:** copy Cortex's pattern:
   - Act as the signed-in user with RLS and role permissions.
   - Confirm before every write.
   - Cite sources in answers.
   - Log each action as an audit "receipt".
   - Offer an MCP or Claude connector later.
10. **Approvals via WhatsApp/Teams/email links:** Darwinbox's WhatsApp approvals suit the Indian market. Consider signed one-click approve links (secure, expiring) as a cheap first step.
11. **Built-in report builder plus export:** Darwinbox users complain about custom reports, which is a gap our report builder (report-builder-design.md) can close.
12. **OCR on uploaded IDs (later):** checks PAN, Aadhaar and passport at pre-boarding. Keep it optional, behind a company setting.
