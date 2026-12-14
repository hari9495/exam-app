# People / Core HR: competitor and Indian-law research (14 Dec 2026)

Purpose: input for the functional review of the YukthiX People module. It covers records, org structure, onboarding, lifecycle, exit, documents and letters, self-service and privacy.
Method: public help centres and official legal texts only. No sign-ups, logins or forms. The earlier picks in `compare-people-lifecycle.md` (17 Nov) still stand. This note adds sources and the law.

**Read this first: limits on what this note can prove**
- **Keka:** most help articles are public on `help.keka.com/hc/en-us/articles/...`. Some section index pages return 403 or a sign-in page, so a feature with no article found is marked `?`, not `No`.
- **greytHR:** public help on `greythr.com/help-admin/...` and `greythr.freshdesk.com`.
- **Zoho People:** public help on `help.zoho.com/portal/en/kb/people/...`.
- **Darwinbox:** has **no public help centre**. Its "Ask Darwin" portal (askdarwin.darwinbox.com) needs a customer login. Darwinbox cells therefore come from its own product pages and are marked **(pp)**. Read them as claims, not documented behaviour.
- **Legal confidence:**
  - **High:** official text opened and quoted. That means the PRS copy of the IR Code as enacted, the OSH Code gazette text, and the DPDP Act and DPDP Rules PDFs from MeitY.
  - **Medium:** law-firm or government summaries; the official text was not opened.
  - **Low:** a single secondary source, or sources conflict.
- labour.gov.in, indiacode.nic.in and egazette refused or timed out on automated fetches. Before any figure goes into code, open the gazette it points to.

---

## Part A: competitor feature comparison

Key: **Yes** = documented. **Partial** = documented with real limits. **No** = documented as absent. **?** = no public evidence found. **(pp)** = Darwinbox product-page claim, with no help doc available.

### A.1 Records and org structure

| # | Feature | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|
| 1 | Employee profile, configurable sections | Yes: field permissions (mandatory, visibility, edit, approval needed) [k1](https://help.keka.com/admin/managing-employee-profiles-on-keka-hr) | Yes: profile, ESS view [g1](https://www.greythr.com/help-ess-web/employee-activities/view-employee-profile-info) | Yes: forms-based, very flexible | Yes (pp): "single employee record" [d1](https://darwinbox.com/products/core-hr) |
| 2 | Custom fields | Yes: response types, can be mandatory [k2](https://keka.freshdesk.com/support/solutions/articles/84000383164-how-to-add-employee-custom-fields-) | ? | Yes: custom forms and fields (core of the product) | ? (pp page silent) |
| 3 | Effective-dated job changes | Yes: effective date on job-title change [k3](https://help.keka.com/hc/en-us/articles/39946666491921-How-to-check-History-of-changes-made-in-Job-details) | ? | Yes: HR Process applies changes on the effective date after approval [z1](https://help.zoho.com/portal/en/kb/people/administrator-guide/settings/employee-information/articles/employee-hr-process) | Yes (pp): effective dating [d1](https://darwinbox.com/products/core-hr) |
| 4 | Job and career history view | Yes: change-history window, searchable [k3](https://help.keka.com/hc/en-us/articles/39946666491921-How-to-check-History-of-changes-made-in-Job-details) | ? | Yes: career history page [z1](https://help.zoho.com/portal/en/kb/people/administrator-guide/settings/employee-information/articles/employee-hr-process) | ? |
| 5 | Org chart | ? (marketing only) | Yes: Everyone / My Team; admin turns it on for ESS [g2](https://www.greythr.com/help-admin/core-hr/organization-chart-manager-assignment/) | Partial: built from "Reporting To" (third-party guide; no Zoho article found) | Yes (pp): dynamic org views |
| 6 | Positions and headcount (position-based) | ? | ? | ? | Yes (pp): job-, position- and hybrid models, FTE, concurrent roles |
| 7 | Org design "what-if" sandbox | No evidence | No evidence | No evidence | Yes (pp): model changes and see cost before approval |
| 8 | Directory | Yes | Yes: admin sets which fields everyone can see [g3](https://greythr.freshdesk.com/support/solutions/articles/1060000049387-how-can-admin-configure-employee-details-in-employee-directory-) | Yes | Yes (pp) |
| 9 | Masked national IDs | ? (eye-to-reveal seen in-app, per `keka-pages.md`) | ? | Yes: UAN, PAN, Aadhaar, SSN masked by default and cannot be unmasked by setting [z2](https://help.zoho.com/portal/en/kb/people/administrator-guide/common-settings/articles/data-masking-in-form-fields) | ? |
| 10 | Bulk import and update | Yes: bulk add wizard; bulk job details (Global Admin only) [k4](https://help.keka.com/hc/en-us/articles/39946620557969-Adding-a-new-employee) [k5](https://keka.freshdesk.com/support/solutions/articles/84000383001-how-to-update-employee-job-details-in-bulk-) | Yes: Excel import; bulk reporting manager [g4](https://greythr.freshdesk.com/support/solutions/articles/1060000049638-how-can-admin-upload-reporting-manager-s-details-in-bulk-) | Yes: CSV import (community threads report row errors) | Yes (pp): bulk onboarding uploads |
| 11 | Audit trail | Yes: org-wide audit logs (create, update, delete; employee, payroll, leave) with role-based access [k6](https://help.keka.com/hc/en-us/articles/39946831073297-New-Feature-Audit-Logs-for-Transparent-Change-Tracking); finance audit log [k7](https://keka.freshdesk.com/support/solutions/articles/84000389085-audit-logs-for-employees-finance) | ? | ? (no People audit article found) | Yes (pp): audit trails |

### A.2 Onboarding and pre-boarding

| # | Feature | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|
| 12 | Pre-boarding candidate portal | Yes: candidate portal (tasks, offer accept, mobile browser) [k8](https://help.keka.com/hc/en-us/articles/39946667555857-Preboarding-Overview) | Partial: through greytHR Recruit [g5](https://www.greythr.com/help-admin/recruit/manage-hired-employees-recruit/) | Yes: separate portal; access expires after at most 120 days; candidate becomes a user [z3](https://help.zoho.com/portal/en/kb/people/administrator-guide/onboarding-service/articles/candidate-onboarding-flow) | Yes (pp): pre-joining, welcome pages |
| 13 | Document collection, pending vs submitted | Yes [k9](https://help.keka.com/hc/en-us/articles/39946627677585-How-to-collect-required-documents-during-candidate-s-preboarding) | Yes: admin accepts documents [g6](https://greythr.freshdesk.com/support/solutions/articles/1060000049100-how-can-admin-accept-employees-documents-) | Yes [z3](https://help.zoho.com/portal/en/kb/people/administrator-guide/onboarding-service/articles/candidate-onboarding-flow) | Yes (pp): plus OCR document checks |
| 14 | Document verification queue | Yes: "Pending Verification" tab; one-file rules for Aadhaar and PAN [k10](https://help.keka.com/hc/en-us/articles/39946717792145-Managing-Employee-Documents) | Yes: Identity Verification page (manual tick) [g7](https://greythr.freshdesk.com/support/solutions/articles/1060000048809-how-can-admin-mark-employee-s-id-verification-status-as-done-) | ? | Yes (pp): AI/OCR |
| 15 | Onboarding flows by rule (role, location) | Partial: hand-off from recruiter to HR [k11](https://help.keka.com/hc/en-us/articles/39946797210769-What-is-the-workflow-of-moving-a-candidate-from-Preboarding-to-onboarding) | ? | Yes: flows with "applicable for" rules [z4](https://help.zoho.com/portal/en/kb/people/administrator-guide/onboarding-service/articles/onboarding-flows-zoho-people) | Yes (pp): by role, grade, location |
| 16 | Background verification (BGV) link | Partial: a partner API exists for BGV requests [k12](https://developers.keka.com/docs/esign-partners-guide) | Yes: SpringVerify and InstaVeritas apps; form pre-filled after offer accepted [g5](https://www.greythr.com/help-admin/recruit/manage-hired-employees-recruit/) | ? | Yes (pp): "BGV automation"; vendors not named |
| 17 | E-sign | Yes: own signature placeholders plus DocuSign; TRUESigner in marketplace [k13](https://help.keka.com/hc/en-us/articles/39946820072209-Integrating-Docusign-in-Keka) [k14](https://help.keka.com/admin/creating-document-workflows-for-document-templates) | Partial: Zoho Sign only, offer letters in Recruit [g5](https://www.greythr.com/help-admin/recruit/manage-hired-employees-recruit/) | Yes: needs Zoho Sign; letters to one employee or many [z5](https://help.zoho.com/portal/en/kb/people/administrator-guide/files-document-management/articles/e-signature-templates) | Yes (pp): e-sign with maker-checker |
| 18 | Aadhaar e-sign (eSign under the IT Act) | ? (TRUESigner may cover it; not confirmed) | No evidence | No evidence | ? |
| 19 | DigiLocker pull of documents | No evidence | No evidence (Aadhaar typed in by hand) [g8](https://greythr.freshdesk.com/support/solutions/articles/1060000049797-how-can-admin-add-aadhaar-card-details-of-employee-) | No evidence | No evidence |
| 20 | Aadhaar / PAN checks | ? | Partial: bulk PAN-Aadhaar link status check [g9](https://greythr.freshdesk.com/support/solutions/articles/1060000085674-how-can-admin-verify-the-pan-aadhaar-link-status-of-employees-in-bulk-) | ? | ? |
| 21 | Buddy, tasks, welcome content | ? | ? | Yes | Yes (pp) |
| 22 | Statutory joining forms (PF, ESI nomination) generated | ? | ? | ? | Yes (pp): auto-generated PF, ESI and insurance forms |

### A.3 Letters and lifecycle

| # | Feature | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|
| 23 | Letter templates with merge fields | Yes: "Letter Generation" templates, limited by entity or designation, with permissions [k15](https://help.keka.com/hc/en-us/articles/39946772476817) | Yes: Generate Letter; email it, publish to ESS, or ask for acknowledgement [g10](https://www.greythr.com/help-admin/letter-use-cases/generate-employee-joining-letter/) | Yes: letter and mail-merge templates [z6](https://help.zoho.com/portal/en/kb/people/administrator-guide/common-settings/articles/letter-template) | Yes (pp): offer templates with version tracking |
| 24 | Employee acknowledges a letter | Yes: signer prompt in inbox [k14](https://help.keka.com/admin/creating-document-workflows-for-document-templates) | Yes [g10](https://www.greythr.com/help-admin/letter-use-cases/generate-employee-joining-letter/) | Yes (via e-sign) | Yes (pp): policy sign-offs |
| 25 | Probation and confirmation workflow | Partial: probation policies plus a report; no confirmation-letter article found | Yes: off by default and switched on through a support ticket; starts automatically near the probation end date [g11](https://greythr.freshdesk.com/support/solutions/articles/1060000049696-how-can-admin-enable-confirmation-workflow-) [g12](https://www.greythr.com/help-admin/letter-use-cases/generate-confirmation-letters-hr/) | Partial: date-based workflow triggers, including the confirmation date [z7](https://help.zoho.com/portal/en/kb/people/administrator-guide/common-settings/articles/workflow-zoho-people) | ? |
| 26 | Transfers and promotions with approval | Partial: effective-dated job change; no transfer workflow article found | ? | Yes: HR Process with approval, effective date and reason [z1](https://help.zoho.com/portal/en/kb/people/administrator-guide/settings/employee-information/articles/employee-hr-process) | Yes (pp): promotion journey template; transfer triggers [d2](https://darwinbox.com/products/journeys) |
| 27 | Employee timeline (life events) | Yes [k16](https://keka.freshdesk.com/support/solutions/articles/84000385393-how-to-check-the-history-of-an-employee-s-timeline-change-) | ? | Yes: career history | ? |
| 28 | Self-service profile edits with approval | Yes: field-level "approval required" [k1](https://help.keka.com/admin/managing-employee-profiles-on-keka-hr) | Partial: Request Hub workflows (profile-change article not confirmed) | Partial: photo approval | Yes (pp): 140+ ESS/MSS actions; approvals in Teams and WhatsApp |
| 29 | Mobile app | Yes: help centre has a Mobile App section | Yes: ESS mobile help [g13](https://www.greythr.com/help-ess-mobile/get-started-ess-mobile-app/view-profile-information) | Yes | Yes (pp) |

### A.4 Exit and offboarding

| # | Feature | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|
| 30 | Resignation by employee, or exit started by admin | Yes: "Initiate Exit" from the profile [k17](https://help.keka.com/hc/en-us/articles/39946630255761-Initiating-the-Exit-Process) | Yes: separation details [g14](https://www.greythr.com/help-admin/core-hr/employee-separation-details/) | Yes [z8](https://help.zoho.com/portal/en/kb/people/administrator-guide/offboarding/articles/offboarding-in-zoho-people) | Yes (pp) |
| 31 | Exit checklist and clearance tasks | Partial: covered by the exit overview [k18](https://help.keka.com/hc/en-us/articles/39946725816209-Employee-exits-on-Keka-Overview) | Yes: Off-boarding control panel; voluntary and involuntary exits; checklists [g15](https://www.greythr.com/help-admin/core-hr/manage-employee-offboarding-process/) | Yes: checklist in the exit form | Yes (pp): tasks to HR, manager and employee |
| 32 | Exit interview or survey | Partial: preset exit survey, but a manager or admin must switch it on | Yes: exit-interview details **mandatory before F&F** [g14](https://www.greythr.com/help-admin/core-hr/employee-separation-details/) | Yes: interview templates [z8](https://help.zoho.com/portal/en/kb/people/administrator-guide/offboarding/articles/offboarding-in-zoho-people) | ? |
| 33 | Hand-off to F&F | Yes: 5-step "Process and Settle"; choose the settlement month; split across cycles; exit statement [k19](https://help.keka.com/hc/en-us/articles/39946770277009-Processing-a-Full-and-Final-F-F-Settlement) | Yes: final settlement after separation | Partial: through Zoho Payroll | Yes (pp): F&F in payroll |
| 34 | Login cut-off on exit | ? | ? | Yes: any status other than "Active" turns off login [z9](https://www.zoho.com/people/help/adminguide/exit-management.html) | ? |
| 35 | Relieving and experience letters | Yes (templates) | Yes [g16](https://greythr.freshdesk.com/support/solutions/articles/1060000049074-how-can-admin-generate-employees-experience-letter-) | Yes: relieving letter templates | ? |
| 36 | Rehire | Yes: "Cancel & Rejoin" [k20](https://help.keka.com/admin/how-to-rejoin-exited-employee) | Yes: RehireCheck matches past staff, can use Aadhaar or PAN, and copies fixed info [g17](https://www.greythr.com/help-admin/core-hr/rehiring-employee-process-guide/) | Partial: a community thread says there is no rejoin provision; Zoho Payroll rehire works only once [z10](https://www.zoho.com/in/payroll/help/employer/employees/rehire-employees.html) | ? |
| 37 | Alumni portal (letters and payslips after exit) | No evidence | No evidence | Partial: an "Alumni" help section exists, but its contents could not be read [z11](https://help.zoho.com/portal/en/kb/people/administrator-guide/alumni) | No evidence |

### A.5 Platform, analytics and AI

| # | Feature | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|
| 38 | Company documents and policy library | Yes: Documents section [k21](https://help.keka.com/hc/en-us/sections/41579207509905-Documents) | Yes | Yes: Files service | Yes (pp): central documents |
| 39 | Reports and analytics | Yes | Yes | Yes | Yes (pp): 200+ templates |
| 40 | Open API and webhooks | Yes: developer portal | Partial: Unite marketplace apps | Yes | Yes (pp): 80+ APIs, SCIM/SSO, webhooks |
| 41 | AI assistant for HR data | ? | Partial: "NAVOS" search and navigation [g18](https://www.greythr.com/help-admin/) | Yes: Zia (admin-only by default) answers headcount questions and does bulk actions such as deactivating exited staff [z12](https://help.zoho.com/portal/en/kb/people/administrator-guide/zia-zoho-people/articles/zia-prompts) | Yes (pp): Sense, Flow Assist, process summariser |
| 42 | Data-protection compliance pages | ? | ? | Partial: GDPR article; **no DPDP article** [z13](https://help.zoho.com/portal/en/kb/people/administrator-guide/compliance) | ? |
| 43 | Exit and onboarding surveys | Partial (exit only) | ? | ? | Yes (pp): onboarding surveys |
| 44 | Statutory IDs on the profile (UAN, ESIC IP, PAN, Aadhaar) | Yes | Yes | Yes (masked) | ? |
| 45 | Policy acknowledgement with proof | ? | Partial: letter acknowledgement | Yes (via e-sign) | Yes (pp) |

### A.6 What SMEs complain about
- **greytHR:** reviewers name customer support as the main weakness ([Software Advice](https://www.softwareadvice.com/hr/greythr-profile/vs/keka/)). In this research, some core modules (such as the confirmation workflow) are off by default and need a support ticket to switch on ([g11](https://greythr.freshdesk.com/support/solutions/articles/1060000049696-how-can-admin-enable-confirmation-workflow-)).
- **Zoho People:**
  - Advanced features sit in higher plans, which small teams feel ([Capterra](https://www.capterra.com/compare/110931-149253/Zoho-People-vs-Keka)).
  - CSV imports fail with unclear errors (community thread).
  - The offboarding service may need enabling on request.
  - E-sign needs a separate Zoho Sign subscription.
- **Keka:**
  - G2 customisation score 8.1, against 8.4 for Zoho ([G2](https://www.g2.com/compare/keka-vs-zoho-people)).
  - Bulk job updates are limited to Global Admins.
  - Custom fields cannot be bulk-updated for relieved staff ([k2](https://keka.freshdesk.com/support/solutions/articles/84000383164-how-to-add-employee-custom-fields-)).
- **Darwinbox:** enterprise-priced; no public help centre, so buyers cannot self-serve the docs.
- **All four:** no documented DigiLocker pull, no documented Aadhaar offline (XML/QR) check, and no DPDP-specific tooling such as notices, erasure schedules or breach workflows in public help.

---

## Part B: Indian law affecting People / Core HR (as of 14 Dec 2026)

Status: the four Labour Codes have been in force since **21 Nov 2025** (S.O. 5321(E) for the OSH Code). The Central Rules under all four Codes were notified on **8 May 2026**: IR Rules G.S.R. 342(E); Model Standing Orders S.O. 2312(E). Sources: [Taxmann](https://www.taxmann.com/post/blog/govt-notifies-enforcement-of-occupational-safety-health-working-conditions-code), [PRS IR Rules 2026](https://prsindia.org/billtrack/industrial-relations-central-rules-2026), [KPMG](https://www.in.kpmg.com/taxflashnews/KPMG-Flash-News-Notification-of-final-Rules-on-Four-Labour-Codes.pdf). States notify their own rules; check the state for each establishment.

### B.1 Industrial Relations Code, 2020 (text: [PRS, Act as enacted](https://prsindia.org/files/bills_acts/acts_parliament/2020/Industrial%20Relations%20Code,%202020.pdf))

| Topic | Provision | What it means for the product | Conf. |
|---|---|---|---|
| Standing orders threshold | **s.28(1)**: applies where **300 or more** workers are employed, or were on any day in the preceding 12 months | Track headcount per establishment over a rolling 12 months; flag when it crosses 300 | High |
| Model standing orders | **s.29**: the Centre makes model standing orders, deemed adopted until the establishment's own are certified. Model Standing Orders 2026: Schedule A mining, B manufacturing, C services ([JSA](https://www.jsalaw.com/articles-publications/services-sector-employment-rules-take-shape-model-standing-orders-2026-under-the-industrial-relations-code-2020/)) | Worker classes in Schedule C: permanent, temporary, apprentice, probationer, badli, fixed-term, casual. Employment-type lists should map to these | High (s.29) / Medium (MSO content) |
| Service certificate | MSO 2026 (services): service certificate **within 10 days** of discharge, termination, retirement or resignation, stating designation, nature of work and period; a service card is kept ([JSA](https://www.jsalaw.com/newsletters-and-updates/jsa-prism-employment-law-may-2026/), [India Briefing](https://www.india-briefing.com/news/model-standing-orders-2026-india-compliance-guide-44800.html)) | The experience or service letter must have a due date of exit + 10 days and must not be blocked by clearance or F&F holds | Medium |
| Fixed-term employment | **s.2(o)**: written contract; pay and benefits **not less** than a comparable permanent worker; pro-rata statutory benefits; gratuity after **1 year** of service. **s.2(zh)**: expiry or non-renewal of a fixed term is not retrenchment | A fixed-term type needs an end date, a renewal or expiry flow, and a parity warning when its pay is below the permanent band for the same role | High |
| Retrenchment notice and pay | **s.70**: at least 1 year of continuous service → **1 month's** notice in writing (or pay instead) **plus 15 days' average pay per completed year**; notice to the government | The exit reason "retrenchment" needs its own flow: notice, compensation and a government-notice task | High |
| Large establishments | **s.77** and **s.79**: 300+ workers → **3 months'** notice and **prior government permission** to retrench (also lay-off s.78, closure s.80) | Block finalising a retrenchment exit when headcount is 300+ until the permission reference is filled | High |
| Re-skilling fund | **s.83**: the employer pays **15 days' last-drawn wages** per retrenched worker into the fund; it is credited to the worker within 45 days. The Rules say pay within 10 days (Medium) | Add to retrenchment F&F as an employer payable | High (s.83) / Medium (10 days) |
| Notice of change | **s.40**: **21 days'** notice before changing Third Schedule conditions (wages, hours, leave, shifts and so on) | Changing a policy that touches these should prompt a notice task | High |
| Grievance committee | **s.4**: **20+** workers → Grievance Redressal Committee (at most 10 members, equal sides) | Org setting: committee register | High |

### B.2 OSH Code, 2020: appointment letter
- **s.6(1)(f)**, quoted from the gazette: the employer shall "issue a letter of appointment to every employee on his appointment in the establishment, with such information and in such form as may be prescribed". Staff who had no letter at commencement must get one **within three months** (that is, by about 21 Feb 2026). **High.**
- The content and form are set by the OSH Central Rules 2026 and state rules. Sources disagree on whether a prescribed format is final, so check the gazette. **Medium.**
- Product impact:
  - The appointment letter is a required lifecycle document for every hire, separate from the offer letter.
  - Track it as "issued / acknowledged" and report anyone without one.

### B.3 Code on Social Security, 2020
| Topic | Provision | Product impact | Conf. |
|---|---|---|---|
| Aadhaar to establish identity | **s.142**: an employee or unorganised worker may be asked for Aadhaar to register or claim benefits, including dependants. In force from 3 May 2021 for data collection. One unverified report says ESIC made Aadhaar authentication mandatory in May 2026 ([AZB](https://www.azbpartners.com/bank/section-142-of-the-code-on-social-security-notified/), [PIB](https://labour.gov.in/sites/default/files/pib1716239.pdf)) | This is the legal basis to collect Aadhaar for EPF and ESIC; not for other uses | Medium |
| UAN / ESIC IP number | EPF and ESI registration continue under the Code (schemes carried over) | Profile fields with format checks; "new UAN vs existing UAN" at joining | Medium |
| e-Shram | **ss.113–114**: Aadhaar-linked registration for unorganised, gig and platform workers; aggregators pay 1–2% of turnover, capped at 5% of payouts ([PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2200767), [DLA Piper](https://knowledge.dlapiper.com/dlapiperknowledge/globalemploymentlatestdevelopments/2026/india-mandates-aggregator-onboarding-to-eshram-portal-to-expand-social-security-coverage)) | An optional e-Shram UAN field for gig and contract worker records | Medium |
| Fixed-term gratuity | One year (see IR s.2(o)(c)); the payment rule sits in SS Code s.53 | Gratuity eligibility depends on employment type | High (IR text) |

### B.4 DPDP Act 2023 and DPDP Rules 2025 (texts: [Act](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf), [Rules](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf), [PIB explainer](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf))

**Commencement:** the Rules were notified on **14 Nov 2025** (some sources say 13 Nov).
- Rule 1(2): Rules 1, 2 and 17–21 apply now.
- Rule 1(3): Rule 4 (consent managers) applies after 1 year.
- Rule 1(4): Rules 3 and 5–16, which are most of the obligations, apply **after 18 months, about 13–14 May 2027**.
- Build for May 2027 now. **High.**

| Topic | Provision | Product impact | Conf. |
|---|---|---|---|
| Employment as lawful use | **s.7(i)**: processing "for the purposes of employment or those related to safeguarding the employer from loss or liability…, or provision of any service or benefit sought by a Data Principal who is an employee" is allowed without consent | Core HR data needs no consent. Data beyond employment does: family members' details beyond benefits, optional "About me", candidate data before hire, alumni marketing. Commentators warn s.7(i) is not a licence for surveillance | High (text) / Medium (scope) |
| Notice | **s.5** and **Rule 3**: an itemised, standalone notice when consent is sought (purpose, way to withdraw, way to complain) | Candidate portal and optional fields need a notice and a consent record | High |
| Security | **s.8(5)** and **Rule 6**: encryption, access control, logging; **keep logs for 1 year** (Rule 6(1)(e)) | The audit log must be kept at least 1 year | High |
| Breach notice | **s.8(6)** and **Rule 7**: tell **each affected person without delay**. Tell the Board **without delay**, then a detailed report **within 72 hours** | An incident workflow with templates per tenant (YukthiX acts as processor; the tenant is the fiduciary) | High |
| Erasure | **s.8(7)**: erase when consent is withdrawn or the purpose is no longer served, **unless the law requires retention**; make processors erase too | Configurable retention per data class, keyed to the exit date, with statutory minimums (B.7). A former employee asks to be erased → refuse what law requires, erase the rest | High |
| Minimum retention | **Rule 8(3)**: keep personal data, traffic data and processing logs for **at least 1 year** from processing, then erase unless law requires longer. **Rule 8(2)**: 48-hour pre-erasure notice (only for Third Schedule classes; employers are not listed) | Floor of 1 year after exit for all data and logs | High |
| Rights | **Rule 14**: publish how to exercise rights; answer grievances **within 90 days**; nominees allowed | The DSAR flow needs a 90-day timer (see `dsar-design.md`) | High |
| Children | **s.2(f)**: a child is under **18**. **s.9**: verifiable parental consent; no tracking or behavioural monitoring of children | Workers aged 14–17 (adolescents) and apprentices: no monitoring features (geo-tracking, productivity scoring); a guardian consent record for non-employment data | High (text) / Medium (interplay with s.7(i)) |
| Penalties | Up to ₹250 cr (security failures); ₹200 cr (breach notice failures, children); ₹50 cr (other) | — | High |

### B.5 Aadhaar
- **s.8:** authentication only with informed consent, by entities allowed to authenticate. After Puttaswamy (2018), s.57 was struck down, so a private employer **cannot demand Aadhaar authentication**. UIDAI: private entities "cannot be compelled" ([UIDAI Act page](https://uidai.gov.in/en/aadhaar-act), [Act PDF](https://www.uidai.gov.in/images/Aadhaar_Act_2016_English.pdf)). **High.**
- **s.8A** (2019): offline verification (XML or QR) is allowed with consent and an explanation of use, and **does not require collecting or storing the Aadhaar number** ([Regulations 2021](https://www.uidai.gov.in/images/The_Aadhaar_Authentication_and_Offline_Verifications_Regulations_2021.pdf)). **High.**
- **s.29:** identity information is used only for the stated purpose, and the Aadhaar number must not be published or displayed. UIDAI's guidance for offline verifiers says a kept copy must be **masked and irretrievable** ([UIDAI do's and don'ts](https://www.uidai.gov.in/images/DosandDon_ts_for_Offline_Verification_Seeking_entities.pdf)). Masked Aadhaar shows only the last 4 digits ([UIDAI FAQ](https://www.uidai.gov.in/283-faqs/aadhaar-online-services/e-aadhaar/1887-what-is-masked-aadhaar.html)). **High.**
- Product impact:
  - Store the full Aadhaar number only where EPF or ESIC needs it (SS Code s.142), encrypted in a separate store.
  - Show only the last 4 digits everywhere.
  - Uploaded Aadhaar images: ask for masked Aadhaar, or redact.
  - Do not make Aadhaar mandatory for non-statutory purposes. Allow other ID.

### B.6 POSH Act 2013 ([Act and Rules, Delhi Police copy](https://delhipolice.gov.in/doc/POSH/POSH_ActRulesSO.pdf))
- **s.4:** an employer with **10 or more** employees must form an Internal Committee (IC) **at each office or unit**. Presiding officer: a senior woman. At least half the members women. One external member. Term: 3 years. **High.**
- **s.19:** employer duties: display the penalties and the IC order; awareness sessions. **High.**
- **s.21:** the IC prepares an **annual report** and gives it to the employer and the District Officer (Rule 14 sets the contents). It is expected even with zero complaints. A 31 January date is common practice but was not verified. **High (s.21) / Low (date).**
- **s.22:** the employer includes the number of cases in its annual report (for companies, the Board's report under Companies (Accounts) Rules r.8(5)(x)). **High / Medium.**
- **s.26:** fine of up to ₹50,000; doubled on repeat; licence may be cancelled. **High.**
- Product impact:
  - An IC register per location, with members, terms and an expiry alert.
  - Policy acknowledgement.
  - An annual-report generator from case counts.
  - A confidential complaint channel. Case details sit outside HR's general view; s.16 bars disclosure.

### B.7 Record retention (floors to design around)
| Record | Period | Source | Conf. |
|---|---|---|---|
| Wage registers, employee register (Form I), wages and overtime register (Form IV), muster roll | **5 years**, electronic allowed | Wages (Central) Rules 2026 ([JSA](https://www.jsalaw.com/wp-content/uploads/2026/05/JSA-Prism-Employment-May-2026-Central-Rules.Final_.pdf)) | Medium |
| Any personal data and its processing logs | **at least 1 year** after processing | DPDP Rule 8(3), Rule 6(1)(e) | High |
| OSH registers | Not found; check the OSH Central Rules 2026 | — | Low |
| Books of account (payroll vouchers) | 8 years | Companies Act 2013 s.128(5) (general knowledge; not opened) | Medium |
| Standing orders / service card | For the period of service, plus the service certificate on exit | MSO 2026 | Medium |

**Design rule:** keep a former employee's record for the **longest** applicable floor (in practice 8 years for payroll-linked data, 5 years for registers, at least 1 year for everything else). Then erase or anonymise automatically, with an override for a legal hold such as a pending dispute.

### B.8 Experience and relieving letters
- No central statute forces an "experience letter" as such. The legal hook is the **service certificate** in the Model Standing Orders, within 10 days (B.1). Some state Shops and Establishments Acts also require a service certificate on request (state-specific; not verified here). **Medium.**
- Courts and the labour ministry have repeatedly criticised **withholding relieving or experience letters** to force notice-period recovery. The safe default is to issue the service certificate on time and pursue recoveries separately. **Medium.** YukthiX's current "letters can be held" option (C5 in `compare-people-lifecycle.md`) should not apply to the statutory service certificate.

---

## Must-have for India (legal)
1. **Appointment letter for every employee** (OSH s.6(1)(f)): a tracked document for each hire, with an "issued / acknowledged" report.
2. **Service certificate within 10 days of exit** (MSO 2026): it cannot be held for clearance or F&F.
3. **Employment types mapped to the MSO classes**, with **fixed-term rules**: end date, parity warning, gratuity after 1 year, and expiry treated as not retrenchment (IR s.2(o), s.2(zh)).
4. **Retrenchment exit flow**:
   - 1 month's notice, or pay instead.
   - 15 days' pay per completed year.
   - Re-skilling fund of 15 days' wages.
   - A prior-permission gate for 300+ workers (IR ss.70, 79, 83).
5. **Headcount per establishment on a rolling 12 months**: alerts at 10 (POSH IC), 20 (grievance committee) and 300 (standing orders, Chapter X).
6. **Aadhaar handling**:
   - Collect only for EPF and ESIC; store encrypted and separately; show the last 4 digits only.
   - Ask for masked uploads; offer offline XML/QR verification.
   - Never make it mandatory for other purposes (Aadhaar ss.8, 8A, 29; SS s.142).
7. **DPDP readiness by May 2027**:
   - A consent notice for candidates and for optional data.
   - Audit and processing logs kept at least 1 year.
   - Breach templates: affected people without delay; Board report within 72 hours.
   - A DSAR flow with a 90-day timer; erasure that respects statutory retention.
   - No monitoring of under-18s.
8. **POSH**: IC register per location, policy acknowledgement, annual report, confidential case store.
9. **Retention engine**: floors of 5 years for registers, 8 years for payroll-linked data and 1 year for all logs, then automatic purge with legal hold.
10. **21-day notice of change** when a policy edit touches Third Schedule matters (IR s.40).

## Expected by buyers (from the four competitors)
- Configurable profile with custom fields, field permissions and "approval required" self-service edits (Keka, Zoho).
- Effective-dated job changes with a career-history view and an org-wide audit log (Keka, Zoho).
- Org chart and directory with admin-chosen visible fields (greytHR).
- Pre-boarding portal with a document checklist, a verification queue and offer acceptance (all four).
- Letter templates by entity or designation, acknowledgement, e-sign through a known provider (DocuSign or Zoho Sign) (all four).
- BGV vendor link that pre-fills candidate data (greytHR: SpringVerify, InstaVeritas).
- Probation and confirmation workflow that starts automatically near the end date (greytHR).
- Exit: checklist, clearance, exit interview, F&F hand-off with a chosen settlement month, relieving and experience letters, login cut-off (all four).
- Rehire detection against past employees (greytHR RehireCheck, Keka Rejoin).
- Bulk import and update with Excel templates; mobile ESS; reports.

## Standout ideas (none of the four documents these publicly)
1. **DigiLocker pull at pre-boarding.** The candidate shares PAN, degree certificates and driving licence through DigiLocker's consent flow ([DigiLocker blog](https://blog.digilocker.gov.in/employee-verification-made-easy-and-secure-using-digilocker/)). That means verified documents with no typed-in Aadhaar. No competitor documents it.
2. **Aadhaar offline (XML/QR) verification that never stores the number.** It does the KYC job and is legally clean under s.8A. Competitors make admins type Aadhaar in by hand.
3. **"DPDP pack" per tenant:**
   - auto-generated notices;
   - a register of data classes with a legal basis (s.7(i) or consent) for each;
   - a retention schedule tied to the exit date;
   - a breach playbook with a 72-hour timer;
   - a DSAR inbox with a 90-day timer.

   Zoho has only a GDPR page; nobody has DPDP.
4. **Compliance thresholds watch.** A live headcount per establishment that warns at 10, 20 and 300 and lists the duties each threshold triggers (IC, grievance committee, standing orders, Chapter X permission).
5. **Statutory-letter timers.** Appointment letter at joining; service certificate at exit + 10 days, shown on a dashboard with overdue alerts. It cannot be held, unlike competitors' generic letter tools.
6. **Fixed-term contract cockpit.** Contracts expiring in the next 30, 60 or 90 days, a renew-or-end decision, a pay parity check against permanent peers, and a gratuity-eligibility badge at 1 year.
7. **Alumni portal** (YukthiX already has T9-02). Promote it: former staff get the service certificate, payslips and Form 16, and data-rights requests, without HR tickets. None of the four documents one; Zoho has only an unreadable "Alumni" section.
8. **Retrenchment wizard.** Notice, compensation, re-skilling fund, government notice and the 300+ permission gate in one flow. Today it is a manual legal checklist in every competitor.

---
Skipped or not checked:
- Darwinbox help docs (login only).
- Keka org chart, positions and AI articles (403 or not found).
- Zoho People Alumni and audit-log contents.
- OSH register retention, state Shops and Establishments service-certificate rules.
- Final text of the OSH appointment-letter form and of MSO 2026.

Risk: the MSO 10-day service certificate and the 5-year wage register period come from law-firm summaries. Confirm both in the gazette before building timers on them.
