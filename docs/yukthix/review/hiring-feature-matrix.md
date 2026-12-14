# Hiring and Careers feature matrix: YukthiX vs Keka, greytHR, Zoho Recruit, Darwinbox (14 Dec 2026)

Inputs: `functional-review-05-hiring.md` (this folder) and, in `../reference/competitor-notes/`: `hiring-deep-keka.md`, `hiring-deep-greythr.md`, `hiring-deep-zoho.md`, `hiring-deep-darwinbox.md`.

**How this was built**
- **YukthiX column:** each row checked in the code, read-only, on branch `test/yukthix-main` at commit 27ee097c3 (14 Dec). Paths are relative to the repo root `C:\D-drive\exam-app-org`:
  - `API` = `apps/api/src`
  - `REG` = `apps/api/src/org-structure/settings-registry.ts` (line numbers)
  - `SCH` = `apps/api/prisma/schema.prisma`
  - `WEB` = `apps/web/app/yx/(app)`
- **Competitor columns:** taken only from section 18 ("Matrix inputs") of the four research notes, which use public help centres and product pages, with no sign-ups or logins. Each cell carries its source in brackets:
  - **Keka:** a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`.
  - **greytHR:** an article slug under `https://www.greythr.com/help-admin/recruit/` (or `help-admin/` for the few outside Recruit).
  - **Zoho Recruit:** a short tag (APR, JT, NK ...). The tag list with full URLs is in the "Method and sources" table of `hiring-deep-zoho.md`.
  - **Darwinbox:** the page the claim comes from.
  - The note behind each cell is in the same-numbered row of that file's section 18 (row 31 there, "kanban board", is folded into row 30 here, so rows 31-80 here are rows 32-81 there).
- **Values:** Yes / Partial / No / ?.
  - "?" means the public material says nothing either way. It is not a "No".
  - **(pp)** marks a Darwinbox product-page or partner claim. Darwinbox has no public help centre, so read these as claims. They count as Yes or Partial in the totals.

## Matrix

| # | Feature | YukthiX (evidence) | Keka | greytHR | Zoho Recruit | Darwinbox |
|---|---|---|---|---|---|---|
| **Requisitions and jobs** | | | | | | |
| 1 | Headcount plan linked to requisitions | Yes: API/hiring/hiring.controller.ts:53-79 (plans, submit); REG:337 off / advisory / required, default advisory | Yes [39946779468945] | Partial [new-releases/manpower-planning] | ? [JREQ] | Yes (pp) [darwinbox.com/products/recruitment] |
| 2 | Requisition approval workflow (configurable) | Yes: P03 type `ats.requisition`, submit at API/pipeline/pipeline.controller.ts:100; rules editor WEB/hiring/approval-routes; extra step outside the plan API/hiring/requisition-rules.ts:24 | Yes [39946751824145] | Yes [automate-job-approvals-greythr] | Yes [APR] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 3 | Replacement vs new-hire requisition | Yes: SCH `Job.requisitionReason`, `replacementOfEmployeeId`; API/hiring/requisitions.service.ts:281 | Yes [39946764952849] | ? [add-job-greythr-recruit] | ? [JREQ] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 4 | Job templates / JD library | **No**: no job template in SCH `Job` and no template code in API | Yes [39946620025361] | Yes [add-job-greythr-recruit] | Yes [JT] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 5 | AI job description writer | Yes: API/ai/ai-drafting.service.ts:21 (`job_description`); used on WEB/hiring/jobs | Yes [39946764952849] | Yes [navos-ai-recruitment] | Yes [AI] | Yes (pp) [darwinbox.com/products/recruitment] |
| 6 | Salary range shown on job post | Yes: SCH `Job.showSalary`, `salaryMin/Max`; REG:455 (company, entity or location; default off); law table API/hiring/pay-law.ts:4-7 | ? [39946764952849] | Partial [add-job-greythr-recruit] | Partial [JSF] | ? |
| **Careers page and job boards** | | | | | | |
| 7 | Branded careers page (custom domain) | Partial: page builder and entity pages API/hiring/hiring.controller.ts:133-145, WEB/hiring/careers, site apps/web/app/yx/careers/[orgSlug]; no custom domain | Partial [39946611528081] | Partial [add-job-greythr-recruit] | Yes [DOM] | Partial (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 8 | Google for Jobs / SEO on careers | Yes: JobPosting data apps/web/app/yx/careers/[orgSlug]/jobs/[slug]/job-posting.ts:3; sitemap API/public-applications/public-applications.controller.ts:43; closed jobs drop out (public-applications.service.ts:1089) | Partial [39946611528081] | Partial [add-job-greythr-recruit] | Yes [CS] | ? |
| 9 | LinkedIn posting | Yes: API/job-boards/providers/linkedin-provider.ts | Yes [39946772037649] | Yes [linkedin-job-posting-greythr] | Yes [LI] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 10 | Indeed posting | Yes: API/job-boards/providers/indeed-provider.ts | Yes [39946792320401] | ? | Yes [JB] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 11 | Naukri integration | **No**: no Naukri provider; decided D12 (add with a customer account) | Yes [39946760934417] | Yes [post-jobs-naukri-hirist-iim] | Yes [NK] | Yes (pp) [marketplace 406007] |
| 12 | Other Indian boards (Foundit, Shine, Instahyre, Apna, Hirist) | Partial: generic HTTP board API/job-boards/providers/http-provider.ts and XML feeds (public-applications.controller.ts:25, 56); no named Indian board | ? [39946815635857] | Partial [post-jobs-naukri-hirist-iim] | Partial [FI] | Partial (pp) [marketplace 406079] |
| 13 | One-click multi-board / free boards + social share | Partial: one poster for all linked boards API/job-boards/job-board-poster.service.ts:12; no social share found | Partial [39946792320401] | Partial [add-job-greythr-recruit] | Yes [HOME] | Yes (pp) [eQuest listing] |
| **Applying** | | | | | | |
| 14 | Application form builder with screening/knockout questions | Partial: consent and apply-visible custom fields API/public-applications/dto/quick-apply.dto.ts:5; no screening or knockout questions | Yes [39946749566737] | Partial [add-job-greythr-recruit] | Yes [ASM] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 15 | Apply with LinkedIn / easy apply | Yes: Easy Apply API/easy-apply/providers/linkedin-provider.ts, indeed-provider.ts | Partial [39946825817617] | ? [linkedin-job-posting-greythr] | Yes [QA] | ? |
| 16 | WhatsApp or chatbot apply | Partial: careers AI assistant API/public-applications/public-applications.service.ts:1091; WhatsApp only for updates (API/candidates/whatsapp-opt-in.ts:7-12); WhatsApp apply decided (T8) but not built | ? | Partial [add-candidates-to-job] | Partial [SB] | Partial (pp) [explore.darwinbox.com/lp/recruitment-software] |
| **Sourcing** | | | | | | |
| 17 | Internal job posting for employees | Yes: API/internal-applications/internal-applications.controller.ts:21-38; REG:364-369; WEB/hiring/internal-jobs | Yes [39946725299729] | Yes [manage-ijp-referrals] | Yes [WN] | Yes (pp) [darwinbox.com/innovations/mobile-hrms] |
| 18 | Employee referral portal | Yes: API/referrals/referrals.controller.ts:22-53; WEB/hiring/referrals | Yes [39946666835857] | Yes [manage-ijp-referrals] | Yes [REF] | Yes (pp) [darwinbox.com/innovations/mobile-hrms] |
| 19 | Referral bonus tracked and paid via payroll | Yes: REG:344-347 (amount, 90 qualifying days, self-apply window); paid via payroll intake API/referrals/referrals.service.ts:72 | ? [39946666835857] | ? [request-hub-use-cases/employee-referral-workflow] | ? [REF] | ? |
| 20 | Agency/vendor portal with login | Partial: private link only API/agency-portal/agency-portal.controller.ts:14-19; one-time-code sign-in (D8) not built | Yes [41022106693905] | Yes [add-manage-agency-greythr] | Yes [VP] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 21 | Agency candidate ownership/duplicate protection | Yes: ownership date, holder never shown API/agency-portal/agency-portal.service.ts:51-52, 75 | Yes [40997932426513] | Yes [add-manage-agency-greythr] | Partial [VP] | ? |
| 22 | Sourcing browser extension | Partial: sourced profiles wait for consent, erased after REG:361 (30 days) API/talent-crm/crm.controller.ts:115-133; no browser extension in the repo | Yes [39946792929169] | ? | Yes [RX] | ? |
| 23 | Talent pool / CRM | Yes: API/talent/talent.controller.ts:72-106; WEB/hiring/pools | Yes [39946619565329] | Partial [add-candidates-to-job] | Yes [TE] | Partial (pp) [darwinbox.com/products/recruitment] |
| 24 | Nurture email campaigns | Yes: consent-first campaigns API/talent-crm/crm.controller.ts:67-110; send window and cap REG:357-358 | ? [39946619565329] | ? [customize-email-templates-greythr-recruit] | Yes [CAMP] | ? |
| 25 | Search / rediscover old candidates | Yes: rediscovery API/hiring/hiring.controller.ts:89, API/hiring/rediscovery-rules.ts:1-3; similar search API/candidate-search/candidate-search.controller.ts:16-22 | Yes [39946809391761] | Yes [ai-candidate-scoring] | Yes [ZIA] | Yes (pp) [darwinbox.com/products/recruitment] |
| **Candidates and pipeline** | | | | | | |
| 26 | Resume parsing | Yes: AI parse API/jobs/processors/resume-parse.processor.ts (title, skills, summary); apply prefill public-applications.service.ts:195 | Yes [39946611638801] | Partial [add-candidates-to-job] | Yes [IMP] | Yes (pp) [darwinbox.com/products/recruitment] |
| 27 | Bulk resume upload | Partial: bulk candidate CSV API/candidates/candidates.controller.ts:89; no bulk résumé upload | Yes [39946658294545] | ? [add-candidates-to-job] | Yes [IMP] | ? |
| 28 | Duplicate candidate detection | Yes: across jobs by phone, name+phone, résumé API/talent/merge.service.ts:55, talent.controller.ts:29; near-duplicates candidate-search.controller.ts:34 | Partial [39946569954577] | Yes [add-candidates-to-job] | Yes [DUP] | ? |
| 29 | Candidate merge | Yes: API/talent/talent.controller.ts:35; recorded, no undo (D10) | ? | Partial [add-candidates-to-job] | Yes [DUP] | ? |
| 30 | Custom pipeline stages per job (on a board) | Yes: pipeline per job (SCH `Job.pipelineId`), stages and statuses API/pipeline/pipelines-config.controller.ts:38-104; board WEB/hiring/jobs/[id]/pipeline | Yes [39946575632017] | Yes [add-job-greythr-recruit] | Yes [HP] | Partial (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 31 | Stage rules (e.g. feedback required before moving) | Yes: feedback, exam passed, checklist API/pipeline/blueprint-rules.ts:3-6 | ? [39946816785425] | ? [schedule-manage-interviews] | Yes [BP] | ? |
| 32 | Bulk actions | Yes: API/interviewing/interviewing.controller.ts:196; bulk email API/bulk-candidate-email | Yes [39946611947793] | Yes [add-candidates-to-job] | Yes [WN] | Partial (pp) [darwinbox.com/products/recruitment] |
| 33 | Candidate tags / custom fields | Partial: custom fields on candidate and job API/custom-fields/dto/create-custom-field.dto.ts:3; pools as hotlists; no free tags | Yes [39946524404753] | Yes [recruit-custom-fields] | Yes [APIT] | Partial (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 34 | Rejection reasons + regret email | Yes: reason and message API/interviewing/interviewing-dto.ts:105-118; undo controller :188; email setting REG:461 (default off) | Yes [39946702098065] | Yes [customize-rejection-reasons-greythr] | Yes [REJ] | Partial (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 35 | AI fit score / matching | Yes: API/candidate-fit/candidate-fit.controller.ts:15-34; off by default, advisory (D6) | Yes [39837915962897] | Yes [ai-candidate-scoring] | Yes [ZIA] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 36 | Candidate portal for status | Yes: status page and portal API/public-applications/public-applications.controller.ts:81-147 | Partial [39946749669777] | ? | Partial [CP] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| **Interviews** | | | | | | |
| 37 | Calendar integration (Google/Outlook) | Yes: two-way sync API/calendar-sync/providers/google-provider.ts, microsoft-provider.ts | Yes [39946781122577] | Yes [integrate-video-conferencing-greythr] | Yes [MEET] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 38 | Candidate self-booking slots | Yes: API/interviews/booking-slots.ts, public-interviews.controller.ts:18-23; hours REG:485-487 | Yes [39838128169489] | ? [greythr-recruit-overview-guide] | Yes [CB] | Partial (pp) [AI recruiting blog] |
| 39 | Video links (Zoom/Teams/Meet) | Partial: Meet and Teams links through calendar sync; no Zoom | Yes [39946716214033] | Yes [integrate-video-conferencing-greythr] | Yes [MEET] | Yes (pp) [Google Meet listing] |
| 40 | Interview rounds / panels | Yes: SCH `InterviewPanelist`; interview days with panels API/interviewing/interviewing.controller.ts:49-108 | Yes [39946552350353] | Yes [schedule-manage-interviews] | Yes [INT] | Partial (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 41 | Scorecard templates | Yes: templates API/interviewing/interviewing.controller.ts:204-230; weighted score scorecard-rules.ts:6 | Yes [39946594910097] | Yes [add-job-greythr-recruit] | Yes [IE] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 42 | Blind feedback | Yes: D7 rule API/interviewing/scorecard-rules.ts:32-34 | Yes [39946692510993] | ? | Partial [COLL] | ? |
| 43 | Interview and feedback reminders | Yes: scorecard overdue REG:563; WhatsApp slot reminders REG:572, API/interviewing/interview-reminders.jobs.ts:7 | Partial [39946781122577] | Yes [setup-auto-reminders-recruit] | Partial [REV] | ? |
| 44 | AI / async video interview | **No**: HIR-08 AI interview review not built (answer 3022) | Partial [[marketing]] | ? | Yes [VI] | Partial (pp) [AI page] |
| 45 | AI interview notes/transcript/summary | Partial: consent, transcript upload, AI draft API/interviewing/interviewing.controller.ts:296-327; REG:353-354 off; no recording provider | Yes [39946854938257] | ? | Yes [WN] | Partial [Exterview listing] |
| **Assessments** | | | | | | |
| 46 | Built-in assessments | Yes: YukthiX tests on a job SCH `JobExam`, API/pipeline/pipeline.controller.ts:163; sent on a stage interviewing.controller.ts:138 | ? [[marketing]] | ? [hackerrank-assessment-integration-greythr] | Yes [ASM] | Partial (pp) [darwinbox.com/innovations/artificial-intelligenc] |
| 47 | Proctored assessments | Yes: own proctored exam runtime (apps/exam-runtime; API/proctoring-retention, API/face-enrolment) | Partial [39946777806737] | ? | Partial [HE] | Partial [Exterview listing] |
| 48 | Third-party assessment integrations | **No**: no HackerRank, Mettl or HackerEarth link | Yes [39946660933905] | Yes [hackerrank-assessment-integration-greythr] | Yes [FAQ] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| **Offers and joining** | | | | | | |
| 49 | Offer approval workflow | Yes: P03 `ats.offer` API/offers/offers.controller.ts:103; band step REG:468 | Yes [39946807085969] | Yes [manage-documents-forms-greythr] | Yes [APR] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 50 | Offer letter templates with CTC breakup | Yes: CTC lines from Pay API/offers/offer-rules.ts:6; Letters offer templates | Yes [39946726416529] | Yes [automate-salary-structure-offer-letters] | Partial [OM] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 51 | Pay-range check on offer | Yes: API/offers/offer-rules.ts:2-3 | ? | ? | Partial [OM] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 52 | E-sign provider for offers | Partial: one-time-code e-accept API/offers/public-offers.controller.ts:33; no outside e-sign provider | Yes [39946820072209] | Yes [send-offer-letters-digital-signature] | Yes [OM] | Yes (pp) [marketplace feed] |
| 53 | Candidate accepts/declines online | Yes: API/offers/public-offers.controller.ts:19-39 | Yes [39946749669777] | Yes [send-offer-letters-digital-signature] | Partial [OM] | Partial (pp) [onboarding page] |
| 54 | Offer revisions/versions | Yes: API/offers/offer-builder.controller.ts:55; re-approval rule offer-rules.ts:4-5 | Partial [39946720098705] | Partial [manage-documents-forms-greythr] | Yes [WN] | Yes (pp) [darwinbox.com/products/recruitment] |
| 55 | Offer expiry/revoke/withdraw | Yes: expiry REG:570 (7 days); withdraw offers.controller.ts:96; conditions offer-builder.controller.ts:80-95 | Partial [39946720098705] | Partial [manage-documents-forms-greythr] | Yes [WN] | ? |
| 56 | Offer to pre-boarding/employee hand-off | Yes: API/lifecycle/lifecycle.controller.ts:221-227 (ready to onboard) | Yes [39946709510033] | Yes [manage-hired-employees-recruit] | Yes [ZP] | Yes (pp) [darwinbox.com/products/employee-onboarding] |
| 57 | Joining no-show/offer dropout tracking | Yes: did not join, reneged API/lifecycle/joining.service.ts:26 | Yes [39946709510033] | ? [manage-hired-employees-recruit] | ? | Partial (pp) [darwinbox.com/products/employee-onboarding] |
| **Background checks** | | | | | | |
| 58 | BGV vendor integration | Partial: dev fake only API/documents/addon-adapters.ts:59; manual checks WEB/hiring/bgv | Yes [39946751240849] | Yes [manage-hired-employees-recruit] | Yes [CHK] | Yes (pp) [onboarding page] |
| 59 | BGV consent | Yes: consent in the joiner portal, withdrawable API/lifecycle/portal.service.ts:36 | ? [39946806527121] | Partial [greythr-integrations/background-verification-uni] | Partial [CHK] | ? |
| **Candidate communication** | | | | | | |
| 60 | Email templates with placeholders | Yes: SCH `CandidateEmailTemplate`; API/interviews/interview-email-templates.controller.ts | Yes [39837956607889] | Yes [customize-email-templates-greythr-recruit] | Yes [ET] | ? |
| 61 | Two-way email sync | **No**: outbound only; no reply capture found | No [39946716214033] | ? [recruitment-software-greythr] | Partial [IMAP] | ? |
| 62 | SMS/WhatsApp messages | Yes: API/candidate-sms, API/candidate-whatsapp; opt-outs candidates.controller.ts:69, 139 | ? | Partial [add-candidates-to-job] | Yes [WA] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 63 | Automated stage-based emails | Yes: stage message on move API/interviewing/hiring-board.service.ts:19; skip interviewing.controller.ts:154 | Yes [39946619658897] | Partial [customize-email-templates-greythr-recruit] | Yes [REJ] | Partial (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 64 | Candidate experience survey | Yes: candidate survey invite API/surveys/surveys.service.ts:14 | Yes [39946692468113] | Partial [schedule-manage-interviews] | Yes [SURV] | ? [darwinbox.com/products/employee-onboarding] |
| **Candidate privacy and fairness** | | | | | | |
| 65 | Candidate consent capture | Yes: versioned notices API/hiring/careers-admin.service.ts:7-9, hiring.controller.ts:121-127; hashed IP careers-rules.ts:25 | Partial [39946790022033] | ? | Yes [GDPR] | ? |
| 66 | Retention period and auto-delete/anonymise | Yes: REG:341 (12 months, 6-36); sweep API/talent/retention.service.ts:15-19 | ? [39946790022033] | ? | Partial [GDPR] | ? |
| 67 | Candidate deletion on request | Yes: erase API/candidates/candidates.controller.ts:128; data-request lookup, withdraw, legal hold talent.controller.ts:49-65 | No [39946753229457] | Partial [add-candidates-to-job] | Yes [DSR] | ? |
| 68 | Minors handling | Yes: API/talent-crm/minor.ts:5-7; guardian consent crm.controller.ts:139-177 | ? | ? | ? | ? |
| 69 | Inclusive/bias-free job-ad check | **No**: no wording check on job ads | ? | ? | ? [AI] | Yes (pp) [darwinbox.com/products/recruitment] |
| 70 | Audit log of candidate actions | Yes: AuditService on each action (e.g. public-applications.service.ts:529); support masking API/hiring/support-mask.interceptor.ts (D14) | Yes [39946819414161] | Partial [manage-user-roles-permissions] | Yes [AUD] | Partial (pp) [darwinbox.com/products/recruitment] |
| **Reports** | | | | | | |
| 71 | Time-to-hire / time-to-fill report | Yes: API/analytics/pipeline-analytics.ts:12 | Yes [39946628226577] | ? | Yes [KPI] | Partial (pp) [darwinbox.com/products/recruitment] |
| 72 | Source effectiveness report | Yes: API/analytics/pipeline-analytics.ts:10 | Yes [39946592363665] | Yes [manage-ijp-referrals] | Yes [SSUM] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 73 | Funnel/conversion report | Yes: API/analytics/pipeline-analytics.ts:12 | Yes [39946785838865] | Partial [recruit-custom-fields] | Partial [ANA] | Yes (pp) [explore.darwinbox.com/lp/recruitment-software] |
| 74 | Cost per hire | Yes: SCH `RecruitingCost`; overview API/hiring/hiring.controller.ts:158 | ? | ? | Partial [KPI] | ? |
| 75 | Recruiter/interviewer activity report | **No**: no recruiter or interviewer activity report found | Yes [39946828109585] | ? | Partial [CORP] | Partial (pp) [explore.darwinbox.com/lp/recruitment-software] |
| **AI, mobile, API** | | | | | | |
| 76 | AI assistant/copilot for recruiters | **No**: Ask YukthiX has no hiring tools (API/copilot/copilot-tools.ts) | Partial [39946815997457] | Partial [navos-ai-recruitment] | Yes [AI] | Yes (pp) [darwinbox.com/innovations/artificial-intelligenc] |
| 77 | Mobile app for hiring managers/interviewers | Partial: no store app; phone views on WEB/hiring/internal-jobs and referrals | Yes [39946777776273] | ? | Yes [MOB] | Yes (pp) [mobile-hrms] |
| 78 | Public API/webhooks for hiring | Partial: reads candidates API/public-api/public-candidates.controller.ts:27; webhook deliveries API/jobs/webhook-deliveries.queue.ts; no job or application API | Partial [39946815565841] | ? [new-releases/connect-greythr-to-claude-chatgpt-m] | Yes [API] | Yes (pp) [darwinbox.com/products/recruitment] |
| **Volume and staffing** | | | | | | |
| 79 | Campus/bulk hiring drive | Yes: interview days (HIR-27), bulk offers API/offers/offer-batch.controller.ts, walk-in drives API/drives | Partial [49701893253137] | Partial [add-job-greythr-recruit] | Partial [MI] | Yes (pp) [best-ATS blog] |
| 80 | Staffing-agency desk (clients, placements, invoicing) | Yes: staffing desk API/staffing (clients, rate cards, placements, invoices) | No [49970904381713] | ? | Yes [STAFF] | ? |

### Totals (80 rows)

| Product | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 57 | 15 | 8 | 0 |
| Keka | 47 | 15 | 3 | 15 |
| greytHR | 30 | 22 | 0 | 28 |
| Zoho Recruit | 56 | 18 | 0 | 6 |
| Darwinbox | 36 | 20 | 0 | 24 |

Read the totals with care:
- A competitor "?" means only that the public help says nothing. greytHR's Recruit help is short and Darwinbox has no help centre, so they have the most "?" cells.
- Several rows test things YukthiX chose to build for Indian law or for fairness (for example 6, 19, 21, 42, 51, 57, 59, 65-68). Competitors rarely document these, which lifts the YukthiX Yes count.
- A fairer view is the 39 **buyer-basics rows** every buyer compares: 2, 4, 7, 9, 10, 11, 14, 18, 20, 23, 26, 27, 28, 30, 32, 34, 36, 37, 38, 39, 40, 41, 43, 49, 50, 52, 53, 55, 56, 58, 60, 61, 62, 63, 71, 72, 73, 77, 78. On those rows:

| Product | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 27 | 9 | 3 | 0 |
| Keka | 31 | 6 | 1 | 1 |
| greytHR | 23 | 8 | 0 | 8 |
| Zoho Recruit | 33 | 6 | 0 | 0 |
| Darwinbox | 23 | 10 | 0 | 6 |

On the basics, YukthiX is behind Zoho Recruit and Keka and level with greytHR and Darwinbox. The three YukthiX "No" basics are job templates (4), Naukri (11) and email reply sync (61). The Partials that cost us most in a demo are the screening questions (14), agency sign-in (20), bulk résumé upload (27), Zoom (39), the e-sign provider (52), the BGV vendor (58), the store mobile app (77) and the hiring API (78).
