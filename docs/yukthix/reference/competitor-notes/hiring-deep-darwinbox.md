# Darwinbox Recruitment: hiring / ATS, deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms or downloads were used.

## Method and sources
- **No public help centre.** The earlier Core HR research found that help.darwinbox.com and askdarwin.darwinbox.com refuse automated fetches, so they were not tried again (see people-deep-darwinbox.md). Every point here is a **product-page, blog, press or marketplace claim**, not checked against product documentation.
- **Labels.**
  - **(pp)** marks a Darwinbox product-page claim. It is used on every Darwinbox claim, as the brief asks.
  - **[marketing]** marks a darwinbox.com product page or a Darwinbox blog.
  - **[marketplace]** marks a Darwinbox Marketplace listing. Many listings are written by the partner, and the line says which.
  - **[3rd-party]** marks press or analyst text.
- **Pages read (15 fetches, plus 5 web searches):**
  - **Darwinbox product pages** [marketing]:
    - https://darwinbox.com/products/recruitment (main recruitment page, with FAQ)
    - https://explore.darwinbox.com/lp/recruitment-software (older, more detailed feature landing page)
    - https://darwinbox.com/products/employee-onboarding
    - https://darwinbox.com/innovations/artificial-intelligence-in-hr (Darwinbox Cortex agents)
    - https://darwinbox.com/innovations/mobile-hrms
  - **Darwinbox blogs** [marketing]:
    - https://darwinbox.com/blog/10-best-ai-recruiting-platforms-software
    - https://darwinbox.com/blog/best-applicant-tracking-systems-enterprise
    - https://darwinbox.com/blog/unveiling-the-darwinbox-marketplace
    - https://darwinbox.com/blog/hr-data-security-compliance-enterprise-hrms
  - **Darwinbox Marketplace** [marketplace]. The site is a JavaScript single-page app, so the listing pages return an empty shell. Its own public JSON feed, `https://marketplace.darwinbox.com/api/products/public` (the data the public site shows), returned **45 public listings**, and the recruitment-related ones were read. Listings that appear in web search but are **not** in that feed (the LinkedIn Job Posting Connector, the "Integrator - Assessments" listing that names HackerRank/Mettl, and iMocha) are cited from the search result only.
  - **Press and analysts** [3rd-party]: the HR Katha report on the Konverz.ai partnership (https://www.hrkatha.com/business-of-hr/konverz-ai-and-darwinbox-partner-to-transform-talent-acquisition/) and the diginomica write-up on Darwinbox agents and MCP (https://diginomica.com/evolution-action-darwinbox-rapidly-develops-agentic-ai-mass).
- **Not read:** Gartner, G2 and Capterra (they blocked fetches in the earlier research); PDFs and case-study downloads (not allowed); and the Zoom Marketplace listing for Darwinbox (seen only in a search snippet).
- **No navigation paths** are given in this file, because none are published.
- **Consistency note:** the pages contradict each other on analyst ratings and customer counts.
  - The recruitment page calls Darwinbox both a Gartner **Visionary** for Talent Acquisition Suites (2025) and a **Leader** (2026).
  - The landing page says "900+ enterprises / 2.5 Mn+ employees". The AI page says "1,400+ enterprises / 6M people".

## Quick map of Darwinbox Recruitment (as marketed)
- **Requisition and job management:** managers raise requisitions ("democratic hiring"); 1-click requisitions (from an exiting employee, an existing job or the org chart); approval flows; job- or position-based staffing; a JD and skill library; AI bias-free JDs.
- **Sourcing:** career portal and pages, an external recruiter (agency) portal, IJP, referrals, job boards (LinkedIn, Indeed, Naukri, Kalibrr, "4000+"), eQuest (5000+ boards), and career-page APIs.
- **Recruiter productivity:** a Productivity Hub; AI Candidate Recommendation; smart shortlisting (AI stack ranking, Boolean search, CV insights); Smart Insights on TAT.
- **Candidate experience:** a branded candidate portal, job recommendations, resume-parser autofill, a candidate helpdesk, a voicebot, and WhatsApp alerts.
- **Interviews:** Office 365 or G Suite calendar, round-specific feedback forms; Zoom and Google Meet connectors; video interviews on mobile.
- **Offers:** a pre-offer data workflow; an offer proposal stage; counteroffers; CTC range exceptions; salary benchmarking at approval; bulk offers; e-sign partners.
- **Insights:** benchmarking, DEI dashboards, storyboards, PDF digests, persona dashboards, and "slice and dice" reports.
- **AI:** Darwinbox Sense, plus the Cortex agents Screening, Shortlisting, Recruiter Interview, Assessment and Talent Search.
- **Hand-off:** Recruitment flows to Onboarding, then Core HR and Payroll, in one data model.

---

## 1. Requisitions and approvals
- **Who raises requisitions:** "Democratic Hiring" lets managers as well as recruiters raise requisitions. "1-Click Requisitions" can be raised "for a separating employee, existing job or requisition, or from organogram". (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Replacement hiring:** "Raise requisitions at the time of separating employees in the Core module to speed up replacement hiring." (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Approvals and staffing models:** "Configure necessary approval processes … Assign multiple roles or hiring groups." Position-based or job-based staffing models and hiring workflows. (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Link to planning:** the FAQ says recruitment "integrates directly with Core HR, Onboarding, and Workforce Planning", which "allows organizations to manage hiring demand". It also says the product automates "requisition approvals". **No detail** is given on how headcount budgets are enforced. (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Position control** (blocking a hire when there is no budgeted vacancy) is **not described**. The earlier Core HR notes found the same.

## 2. Jobs and job boards
- **Boards named on the landing page:** "Post jobs seamlessly from within the platform to your job boards such as **LinkedIn, Indeed, Naukri, Kalibrr and 4000+ others**." (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Multi-channel sourcing:** "career portals, social media, IJPs, referrals, and job boards". (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Naukri Job Posting Connector** (listed by Darwinbox): one-click sync of Darwinbox jobs to Naukri, applicant data back in real time, and posting duration managed from Darwinbox. (pp) [marketplace] Src: https://marketplace.darwinbox.com/en-US/apps/406007/naukri-job-posting-connector
- **IIMjobs Job Posting Connector** (Darwinbox): the same three features. (pp) [marketplace] Src: https://marketplace.darwinbox.com/en-US/apps/406079/iimjobs-job-posting-connector
- **eQuest Job Posting Connector** (Darwinbox): "5000+ commercial job boards" and "multiple job boards – single click". (pp) [marketplace] Src: https://marketplace.darwinbox.com/api/products/public (eQuest listing)
- **LinkedIn Job Posting Connector:** sources candidates from LinkedIn job postings. Seen in web search only; it is not in the public feed. (pp) [marketplace] Src: https://marketplace.darwinbox.com/en-US/apps/405633/linkedin-job-posting-connector
- **Job library:** "Centralized JD & skill library … define job specific application fields". (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Not found:** Foundit, Shine, Instahyre, Apna and Hirist connectors in the public feed; Google for Jobs; and whether the salary range shows on the job post.

## 3. Careers page
- **Candidate portal:** "Help candidates envision the dream of the brand … and explore job opportunities", with AI job recommendations to candidates. (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Branding and journey:** "Out-of-the-box career pages" and "career page APIs". Also "a custom branded and configurable candidate portal" covering application, offer and onboarding. (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Not stated:** custom domain, SEO or structured job data.

## 4. Application forms and screening
- **Applying:** "Autofill application process with resume parser, and collect information only when needed." (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Knockout questions:** "set-up **CTQ questions that auto-reject** irrelevant candidates". Job-specific application fields are also supported. (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Conversational pre-screening:** candidate-facing AI handles "status updates, scheduling, FAQ handling, and pre-screening", described as "mobile-first, multi-language". (pp) [marketing] Src: https://darwinbox.com/blog/10-best-ai-recruiting-platforms-software
- **Voicebot and WhatsApp** for engaging candidates. (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software

## 5. Candidates (pipeline, stages, resume parsing, duplicates, merge, bulk)
- **Shortlisting:** "AI-powered stack ranking, Boolean search, and CV insights". (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Job Match Score™:** stacks CVs "in order of relevance" based on skills, past experience and education. (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Configurable modules:** "Highly configurable requisitions, offer letters, job posting, candidate sub-modules and hiring workflows." (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Hiring modes:** "bulk, evergreen, campus, lateral, and high-volume hiring with no-code workflow configuration". (pp) [marketing] Src: https://darwinbox.com/blog/10-best-ai-recruiting-platforms-software
- **Not described:** duplicate detection, merge, kanban, tags, bulk resume import and stage rules.

## 6. Sourcing (referrals, agencies/vendors, internal jobs, talent pool)
- **Channels:** "exclusive **external recruiter portals**, out-of-the-box career pages, referrals, internal job posting or career page APIs". (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **On mobile:** "Share referrals through multiple channels" and "Search & apply for IJP". (pp) [marketing] Src: https://darwinbox.com/innovations/mobile-hrms
- **Talent pool:** "Build a strong talent pool". **Candidate Recommendation** finds top candidates "from the existing pool". (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Talent Search Agent:** "Finds talent across internal and external sources." (pp) [marketing] Src: https://darwinbox.com/innovations/artificial-intelligence-in-hr
- **Referral rewards:** a Darwinbox blog snippet (search result only, not read) says referrals can be shared via WhatsApp, with automatic source attribution to "track and reward". **No payroll payout** of referral bonuses is described.
- **Not described:** agency duplicate or ownership rules, nurture campaigns, and a sourcing extension.

## 7. Interviews (scheduling, calendar, video, panels, scorecards, feedback)
- **Calendars and feedback:** "integrations with calendar applications like **Office 365 / G Suite** to schedule and set up **round specific interview feedback forms**". (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Google Meet connector** (Darwinbox): "Create or Update meeting links between people. Cancel meeting link(s)." (pp) [marketplace] Src: https://marketplace.darwinbox.com/api/products/public (Google Meet listing)
- **Zoom:** the Zoom Marketplace lists a Darwinbox app. Recruiters connect Zoom and insert a meeting link into the interview invite. Seen in a search snippet only. [3rd-party] Src: https://marketplace.zoom.us/apps/NQrPrKPNQGextfwHNPZSLw
- **Mobile:** "Schedule and conduct video interviews". (pp) [marketing] Src: https://darwinbox.com/innovations/mobile-hrms
- **Scale claim:** "492K+ interviews scheduled". (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Recruiter Interview Agent:** "Enables recruiters to conduct pre-BGV assessments." (pp) [marketing] Src: https://darwinbox.com/innovations/artificial-intelligence-in-hr
- **AI interviews through partners:**
  - **Konverz.ai:** AI screening, and "AI Behaviour & Domain Interviews". (pp) [marketplace] Src: https://marketplace.darwinbox.com/api/products/public (Konverz.ai listing); https://www.hrkatha.com/business-of-hr/konverz-ai-and-darwinbox-partner-to-transform-talent-acquisition/
  - **Exterview** (partner listing): voice and avatar AI interviews with transcripts, a Copilot for human interviewers (live fraud detection, notes, auto scorecards), and fraud-proof assessments. These are partner claims. [marketplace] Src: https://marketplace.darwinbox.com/api/products/public (Exterview listing)
- **Not described:** candidate self-booking (beyond "AI scheduling"), blind feedback and reminders.

## 8. Assessments
- **Partners named:** "Integrate Assessment providers like **HackerRank and Mettl**." (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Assessments integrator:** a marketplace "Integrator - Assessments" listing names HackerRank and Mettl. **iMocha** has its own listing. Both seen in search only. (pp) [marketplace] Src: https://marketplace.darwinbox.com/en-US/apps/405729/integrator---assessments
- **Assessment Agent:** "Evaluates candidate skills and job readiness." It is not clear whether this is a test engine of its own. (pp) [marketing] Src: https://darwinbox.com/innovations/artificial-intelligence-in-hr
- **Proctoring:** only through partners (Exterview "fraud-proof assessments"). [marketplace]

## 9. Offers (approval, letters, salary breakup, e-sign, accept, revoke, hand-off to onboarding)
- **Offer stages:** an "Offer Proposal" stage for negotiation; "Counteroffer Handling" with edit or regenerate; "Offer Exceptions" with decision matrices; and "Bulk Offers". (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Approval data and checks:**
  - "Pre-offer workflows" gather extra candidate data before the offer.
  - "Offer approval flows & **exception flows for offer CTC range deviations**".
  - Approvers see "previous CTC, compa-ratios and role specific salary benchmarking data".
  - (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Letters and signing:** "Set up salary structures and offer letter templates. **Approve offer letters on-the-go through the mobile app** and enable digital signature integrations." (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Digital offer letters:** templated letters with "custom approval flows, **version tracking** and digital sign-off". (pp) [marketing] Src: https://darwinbox.com/products/employee-onboarding
- **E-sign partners on the marketplace:**
  - DocuSign.
  - **Leegality**: Aadhaar eSign, eStamping across 31 states and UTs, and bulk offer letters for campus hiring by Excel upload (partner claim).
  - emSigner: covers pre-joining and onboarding letters inside Darwinbox (partner claim).
  - AuthBridge SignDrive.
  - [marketplace] Src: https://marketplace.darwinbox.com/api/products/public
- **Scale claim:** "140K+ offer letters generated, 110K+ accepted". (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Hand-off:** "Once a candidate accepts an offer, their details … flow directly into the onboarding process". The candidate record becomes the employee record "without re-entry". (pp) [marketing] Src: https://darwinbox.com/products/employee-onboarding; https://darwinbox.com/blog/10-best-ai-recruiting-platforms-software
- **Onboarding claims:** "45% reduction in candidate drop-out rate in 1 year", AI document validation by OCR, statutory forms (PF transfer, ESI) generated automatically, and bulk onboarding. (pp) [marketing] Src: https://darwinbox.com/products/employee-onboarding
- **Not described:** offer expiry, revoke or withdraw.

## 10. Background checks
- **Automation claim:** "100% Automation of the BGV process". (pp) [marketing] Src: https://darwinbox.com/products/employee-onboarding
- **BGV partners on the marketplace:**
  - SpringVerify: claims DPDP compliance and instant BGV (PAN/Aadhaar, UAN).
  - AuthBridge iBRIDGE.
  - OnGrid: claims DPDP-aligned checks and moonlighting detection.
  - Helloverify: DigiLocker, UIDAI and CCTNS.
  - Equal ID verification.
  - These are partner claims. [marketplace] Src: https://marketplace.darwinbox.com/api/products/public
- **How the SpringVerify flow works:** a SpringVerify guide (search snippet) says the recruiter triggers BGV from Darwinbox Recruitment, and the report lands in the onboarding form's Verification Reports. [3rd-party] Src: https://support.springworks.in/portal/en/kb/articles/darwinbox-integration-flows-configuration-options
- **Not described:** BGV consent capture inside Darwinbox.

## 11. Candidate communication (email, SMS, WhatsApp, automation)
- **WhatsApp and voicebot:** "Mobile-first platform with features such as **voicebot and integrated WhatsApp alerts**". (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Candidate Helpdesk:** "resolve issues efficiently with a dedicated candidate helpdesk". (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Cheerio WhatsApp integration:** this partner listing is aimed at **employees** (notifications), not candidates. [marketplace] Src: https://marketplace.darwinbox.com/api/products/public
- **Not described:** email templates, placeholders, two-way mailbox sync, SMS, or rules for automatic emails per stage.

## 12. Candidate data privacy (consent, DPDP, retention, deletion)
- **Recruitment FAQ:** "Access controls, **audit trails**, and role-based permissions" and "regional compliance requirements related to data protection". There are **no specifics** on candidate consent, retention or deletion. (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **AI page:** Cortex "inherits your existing roles, access controls and approval chains", with **PII masking** and prompt-injection checks. It lists SOC 1, SOC 2, ISO 27701 and ISO/IEC 42001. (pp) [marketing] Src: https://darwinbox.com/innovations/artificial-intelligence-in-hr
- **Privacy policy** (search snippet only): Darwinbox calls itself a Data Fiduciary under the DPDP Act for its own processing, and a processor for employers. Src: https://darwinbox.com/privacy-policy
- **Generic DPDP guide:** a Darwinbox blog explains DPDP, retention and deletion in general. It is not a description of the product's candidate features. [marketing] Src: https://darwinbox.com/blog/hr-data-security-compliance-enterprise-hrms
- **Not described:** candidate consent screens, retention periods, auto-anonymisation, deletion on request, and minors.

## 13. Reports
- **Recruitment page claims:**
  - **Benchmarking** with embedded salary data.
  - **DEI Dashboards**.
  - **Recruitment Storyboards** (critical metrics).
  - **Periodic Digests**: PDF reports by email subscription.
  - **Smart Insights** "to help them meet their TAT".
  - (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Landing page claims:**
  - "Track source-wise distribution and trends in **conversion** of candidates".
  - **Persona dashboards**.
  - "Build, save and **schedule** role specific reports" covering requisition, posting, candidates and offers.
  - (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software
- **Not named:** time-to-hire, time-to-fill or cost-per-hire reports.

## 14. AI
- **Darwinbox Sense:**
  - Bias-free JD generation, Candidate Recommendation, Smart Shortlisting and job recommendations for candidates. (pp) [marketing] Src: https://darwinbox.com/products/recruitment
  - "AI-driven sourcing, screening, and fit scoring with **explainable reasoning** — fit scores include the why". (pp) [marketing] Src: https://darwinbox.com/blog/10-best-ai-recruiting-platforms-software
- **Cortex agent library:** Screening Agent, Shortlisting Agent, Recruiter Interview Agent, Assessment Agent and Talent Search Agent, plus an Onboarding Agent. Custom agents are built by Darwinbox forward-deployed engineers. Actions are described as "Every step gated, Reversible, Attributed, With a receipt". Agents surface in Teams, Copilot, Slack, Glean and mobile. **Cortex is "being shaped with design partners"**, which suggests it is early. (pp) [marketing] Src: https://darwinbox.com/innovations/artificial-intelligence-in-hr
- **Analyst view:** diginomica reports a dozen or more agents, including one that parses resumes, drafts screening questions and schedules calls; a "Super Agent" with an audit trail; and an **MCP server in beta**. [3rd-party] Src: https://diginomica.com/evolution-action-darwinbox-rapidly-develops-agentic-ai-mass
- **Partner AI:** Konverz.ai and Exterview (see section 7).

## 15. Mobile
- **Recruitment on mobile:** "Share referrals through multiple channels", "Search & apply for IJP", "Schedule and conduct video interviews". Onboarding on mobile: "Digital policy & offer letter sign-off". (pp) [marketing] Src: https://darwinbox.com/innovations/mobile-hrms
- **Approvals:** offer letters can be approved "on-the-go through the mobile app". (pp) [marketing] Src: https://explore.darwinbox.com/lp/recruitment-software

## 16. Roles / integrations / API
- **Extensibility:** "Vast ecosystem to extend to any extent with **APIs, Marketplace, and Native Integrations**." (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **ATS connector:** the SmartRecruiters connector (Darwinbox) pushes designations, departments and locations to SmartRecruiters, and adds pending employees into Darwinbox. This is for customers who keep an outside ATS. (pp) [marketplace] Src: https://marketplace.darwinbox.com/api/products/public
- **Identity:** Entra ID, Okta and G Suite Admin connectors. [marketplace]
- **Implementation:** a marketplace FAQ (search snippet) says each marketplace partner "owns the facilitation of the implementation". Src: https://explore.darwinbox.com/lp/marketplace-faqs
- **Pricing:** PEPM (per employee per month). Recruitment can be bought on its own. (pp) [marketing] Src: https://darwinbox.com/products/recruitment
- **Not published:** a role list or permission matrix for Recruitment.

## 17. Known limits
- **No public documentation.** Every capability here is a vendor or partner claim. There are no screens, paths, field lists or limits to check against.
- **Several key features rely on partners**, which are contracted and implemented separately: AI interviews, proctoring, e-sign and BGV. Naukri, IIMjobs and eQuest are Darwinbox-built connectors.
- **Cortex agents are being shaped with design partners**, and MCP was in beta (per diginomica). Agentic hiring may not be generally available yet.
- **Pages disagree with each other** on analyst ratings and customer counts (see Method).
- **Implementation:** the FAQ says it takes "a few weeks to a few months". The earlier Core HR research found reviewers saying complex setups take long and advanced customisation needs Darwinbox support.
- **Silent on:** candidate consent, retention, deletion on request, offer expiry or revoke, duplicate handling, and cost-per-hire.

## 18. Matrix inputs

| # | Feature | value | source tag/URL | one-line note |
|---|---|---|---|---|
| 1 | headcount plan linked to requisitions | Yes (pp) | darwinbox.com/products/recruitment | FAQ: integrates with Workforce Planning to manage hiring demand; no detail |
| 2 | requisition approval workflow (configurable) | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | "configure necessary approval processes" |
| 3 | replacement vs new-hire requisition | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | requisition raised at an employee's separation in Core |
| 4 | job templates/JD library | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | centralized JD & skill library |
| 5 | AI job description writer | Yes (pp) | darwinbox.com/products/recruitment | Sense bias-free JD generation |
| 6 | salary range shown on job post | ? | — | not stated |
| 7 | branded careers page (custom domain) | Partial (pp) | explore.darwinbox.com/lp/recruitment-software | custom-branded candidate portal; custom domain not stated |
| 8 | Google for Jobs / SEO on careers | ? | — | not stated |
| 9 | LinkedIn posting | Yes (pp) | explore.darwinbox.com/lp/recruitment-software; marketplace 405633 | named board; LinkedIn connector listing |
| 10 | Indeed posting | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | named in the job-board list |
| 11 | Naukri integration | Yes (pp) | marketplace 406007 | one-click posting + real-time applicants |
| 12 | other Indian boards | Partial (pp) | marketplace 406079; eQuest listing | IIMjobs connector; eQuest "5000+ boards"; Foundit/Shine/Hirist/Apna not named |
| 13 | one-click multi-board / free boards + social share | Yes (pp) | eQuest listing; darwinbox.com/products/recruitment | eQuest single click; "social media" channel |
| 14 | application form builder with screening/knockout | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | job-specific fields; CTQ questions auto-reject |
| 15 | apply with LinkedIn / easy apply | ? | — | only resume-parser autofill claimed |
| 16 | WhatsApp or chatbot apply | Partial (pp) | explore.darwinbox.com/lp/recruitment-software; AI recruiting blog | voicebot, WhatsApp alerts, conversational pre-screening; apply-by-WhatsApp not stated |
| 17 | internal job posting for employees | Yes (pp) | darwinbox.com/innovations/mobile-hrms | search & apply for IJP |
| 18 | employee referral portal | Yes (pp) | darwinbox.com/innovations/mobile-hrms | share referrals through multiple channels |
| 19 | referral bonus tracked and paid via payroll | ? | — | only a blog snippet on "track and reward"; no payroll link |
| 20 | agency/vendor portal with login | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | "exclusive external recruiter portals" |
| 21 | agency candidate ownership/duplicate protection | ? | — | not stated |
| 22 | sourcing browser extension | ? | — | not stated |
| 23 | talent pool/CRM | Partial (pp) | darwinbox.com/products/recruitment | talent pool + recommendations; no CRM detail |
| 24 | nurture email campaigns | ? | — | not stated |
| 25 | search/rediscover old candidates | Yes (pp) | darwinbox.com/products/recruitment | Candidate Recommendation from the existing pool; Boolean search |
| 26 | resume parsing | Yes (pp) | darwinbox.com/products/recruitment | resume-parser autofill |
| 27 | bulk resume upload | ? | — | not stated |
| 28 | duplicate candidate detection | ? | — | not stated |
| 29 | candidate merge | ? | — | not stated |
| 30 | custom pipeline stages per job | Partial (pp) | explore.darwinbox.com/lp/recruitment-software | "highly configurable … hiring workflows" |
| 31 | kanban board | ? | — | not stated |
| 32 | stage rules (e.g. feedback before moving) | ? | — | not stated |
| 33 | bulk actions | Partial (pp) | darwinbox.com/products/recruitment | bulk offers; bulk onboarding |
| 34 | candidate tags/custom fields | Partial (pp) | explore.darwinbox.com/lp/recruitment-software | job-specific application fields; tags not stated |
| 35 | rejection reasons + regret email | Partial (pp) | explore.darwinbox.com/lp/recruitment-software | CTQ auto-reject only; reasons/regret mail not stated |
| 36 | AI fit score/matching | Yes (pp) | explore.darwinbox.com/lp/recruitment-software; AI recruiting blog | Job Match Score, explainable fit score |
| 37 | candidate portal for status | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | portal from application to offer to onboarding; helpdesk |
| 38 | calendar integration (Google/Outlook) | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | Office 365 / G Suite |
| 39 | candidate self-booking slots | Partial (pp) | AI recruiting blog | conversational AI handles "scheduling"; slot picker not described |
| 40 | video links (Zoom/Teams/Meet) | Yes (pp) | Google Meet listing; mobile-hrms; Zoom marketplace | Meet connector, Zoom app; Teams not named |
| 41 | interview rounds/panels | Partial (pp) | explore.darwinbox.com/lp/recruitment-software | round-specific feedback forms |
| 42 | scorecard templates | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | round-specific interview feedback forms |
| 43 | blind feedback | ? | — | not stated |
| 44 | interview and feedback reminders | ? | — | not stated |
| 45 | AI/async video interview | Partial (pp) | AI page; Konverz/Exterview listings | Recruiter Interview Agent; AI interviews via partners |
| 46 | AI interview notes/transcript/summary | Partial | Exterview listing | partner claim only (Copilot notes, transcripts) |
| 47 | built-in assessments | Partial (pp) | darwinbox.com/innovations/artificial-intelligence-in-hr | "Assessment Agent"; nature unclear |
| 48 | proctored assessments | Partial | Exterview listing | partner "fraud-proof assessments" only |
| 49 | third-party assessment integrations | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | HackerRank, Mettl (+ iMocha listing) |
| 50 | offer approval workflow | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | offer approval + exception flows |
| 51 | offer letter templates with CTC breakup | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | salary structures + offer templates |
| 52 | pay-range check on offer | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | exception flow for CTC range deviations; compa-ratio shown |
| 53 | e-sign provider for offers | Yes (pp) | marketplace feed; recruitment landing page | DocuSign, Leegality (Aadhaar eSign), emSigner, SignDrive |
| 54 | candidate accepts/declines online | Partial (pp) | onboarding page; recruitment landing page | digital sign-off; "110K+ offers accepted" |
| 55 | offer revisions/versions | Yes (pp) | darwinbox.com/products/recruitment; onboarding page | counteroffer edit/regenerate; version tracking |
| 56 | offer expiry/revoke/withdraw | ? | — | not stated |
| 57 | offer to pre-boarding/employee hand-off | Yes (pp) | darwinbox.com/products/employee-onboarding | acceptance flows into onboarding, then Core |
| 58 | joining no-show/offer dropout tracking | Partial (pp) | darwinbox.com/products/employee-onboarding | "45% reduction in candidate drop-out" claim; tracking not described |
| 59 | BGV vendor integration | Yes (pp) | onboarding page; marketplace feed | SpringVerify, AuthBridge, OnGrid, Helloverify |
| 60 | BGV consent | ? | — | not stated for Darwinbox itself |
| 61 | email templates with placeholders | ? | — | not stated |
| 62 | two-way email sync | ? | — | not stated |
| 63 | SMS/WhatsApp messages | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | integrated WhatsApp alerts; voicebot |
| 64 | automated stage-based emails | Partial (pp) | explore.darwinbox.com/lp/recruitment-software | "workflows and AI powered automation"; no detail |
| 65 | candidate experience survey | ? | darwinbox.com/products/employee-onboarding | only onboarding surveys for new hires |
| 66 | candidate consent capture | ? | — | not stated |
| 67 | retention period and auto-delete/anonymise | ? | — | not stated for the product |
| 68 | candidate deletion on request | ? | — | not stated |
| 69 | minors handling | ? | — | not stated |
| 70 | inclusive/bias-free job-ad check | Yes (pp) | darwinbox.com/products/recruitment | "bias-free JDs generated by … Sense" |
| 71 | audit log of candidate actions | Partial (pp) | darwinbox.com/products/recruitment | FAQ mentions audit trails; scope not stated |
| 72 | time-to-hire/time-to-fill report | Partial (pp) | darwinbox.com/products/recruitment | "Smart Insights … meet their TAT"; storyboards |
| 73 | source effectiveness report | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | source-wise distribution and conversion |
| 74 | funnel/conversion report | Yes (pp) | explore.darwinbox.com/lp/recruitment-software | conversion trends |
| 75 | cost per hire | ? | — | not stated |
| 76 | recruiter/interviewer activity report | Partial (pp) | explore.darwinbox.com/lp/recruitment-software | persona dashboards; Productivity Hub |
| 77 | AI assistant/copilot for recruiters | Yes (pp) | darwinbox.com/innovations/artificial-intelligence-in-hr | Sense + Cortex screening/shortlisting/search agents (early) |
| 78 | mobile app for hiring managers/interviewers | Yes (pp) | mobile-hrms; recruitment landing page | video interviews, offer approval on mobile |
| 79 | public API/webhooks for hiring | Yes (pp) | darwinbox.com/products/recruitment | "APIs, Marketplace", career page APIs; MCP beta (3rd-party) |
| 80 | campus/bulk hiring drive | Yes (pp) | best-ATS blog; AI recruiting blog | bulk, campus, evergreen, lateral modes; bulk offers |
| 81 | staffing-agency desk (clients, placements, invoicing) | ? | — | not stated |
