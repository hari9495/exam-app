# Functional review 05: Hiring and Careers (14 Dec 2026)

Sources:
- **Code inventory:** read-only, 14 Dec, branch `test/yukthix-main` at 27ee097c3. Main files:
  - apps/api/src/hiring (plans, requisitions, careers admin, pay-range law, bias audit, rediscovery), pipeline, interviewing, interviews, offers, talent, talent-crm, referrals, agencies, agency-portal, internal-applications, job-boards, easy-apply, public-applications, candidate-fit, candidate-search, drives, staffing
  - apps/api/src/lifecycle (offer hand-off, joining, BGV) and documents (letters, e-sign seam)
  - apps/web/app/yx/(app)/hiring (23 pages), apps/web/app/yx/careers
- **Matrix:** `hiring-feature-matrix.md` (this folder). It has 80 rows, each with code evidence and competitor sources.
- **Research:** in docs/yukthix/reference/competitor-notes: `hiring-deep-keka.md` (285 help articles read through the public Zendesk API), `hiring-deep-zoho.md` (24 pages read in full plus search excerpts of about 150 Zoho pages), `hiring-deep-greythr.md` (40 help pages), `hiring-deep-darwinbox.md` (product pages, blogs and the marketplace feed only).
- **Earlier decisions read, not asked again:** M10-ats.md §11 (Q1-Q8, D3, D4, E16-E18, B8, C7, T8-T12, J9, J10, J13, J18, S9, R13-R15), M10-BUILD-DESIGN.md §20 (D1-D14), hiring-design-map.md (founder decisions of 9 Nov 2026, 1-11) and compare-summary.md (2420-2438, 2510-2524, 2541-2543, 2698-2699, 2761, 2839-2841, 3022, 3118).

## Verdict
Hiring is a full ATS and deeper than most Indian HR suites. It has:
- **Plans and requisitions:** a headcount plan (off, advisory or required), requisitions on the approval engine with an extra step outside the plan, replacement hires tied to the leaver, and seats when positions are on.
- **Careers and boards:** a careers site with entity pages, a page builder, Google for Jobs data and a sitemap. LinkedIn and Indeed posting and Easy Apply, a generic board link, XML feeds, and a careers AI assistant.
- **Candidates:** AI résumé parsing, duplicates across all jobs (phone, name and phone, résumé likeness), merge, pools, consent-first campaigns, rediscovery when a requisition opens, sourced profiles that wait for consent, and referrals paid through payroll.
- **Pipeline and interviews:** a pipeline per job with stage rules (feedback, a passed test, a checklist), bulk moves, reject with reason and undo. Google and Microsoft calendar sync with Meet and Teams links, candidate self-booking within company hours, panels, weighted scorecards, blind feedback (D7), reminders, interview days for campus drives, and a consented notetaker with an AI draft scorecard.
- **Assessments:** YukthiX's own proctored tests are linked to a job and sent at a stage. No competitor owns this; they all rely on HackerRank, HackerEarth or Mettl.
- **Offers:** CTC lines from Pay, a pay-range check with an extra step above the band, versions with re-approval, conditions, expiry, withdraw, bulk offers, one-time-code e-accept, and the hand-off to joining with did-not-join and reneged handling.
- **Privacy and fairness:** versioned consent notices, a 12-month retention sweep with renewal and anonymising, erasure, legal hold, data-request lookup, under-18 guardian consent, support masking (D14), a pay-transparency law table and a bias-audit gate for automated tools.
- **Also built:** a staffing-agency desk (clients, rate cards, placements, invoices). Keka documents that it cannot do this.

What is missing:
- **One legal gap:** candidates added by staff (a referral, a recruiter's manual add, a CSV import) get no notice and no consent request. Their résumé is still parsed by AI (A1).
- **Buyer basics we lack:** screening and knockout questions, job templates, Naukri, bulk résumé upload, Zoom, agency sign-in, and email replies landing on the candidate.
- **Partner links:** the e-sign provider and the BGV vendor are dev fakes only. This is the same gap as People B1 and B2.
- **AI and reach:** no AI video interview yet, no Ask YukthiX tools for recruiters, no store app, and a thin hiring API (it reads candidates only).

## A. Must fix (law)
| # | Gap | Today | Law | Fix |
|---|---|---|---|---|
| A1 | Notice and consent for candidates added by staff | Careers applicants accept a versioned notice (API/hiring/careers-admin.service.ts:7-9; SCH `CandidateConsent`). Sourced profiles wait for consent (API/talent-crm/crm.controller.ts:115-133). A **referral** creates the candidate and queues AI résumé parsing with no notice to the person (API/referrals/referrals.service.ts:180-215). No consent request was found for manual add or the CSV import (API/candidates/candidates.controller.ts:89) | DPDP Act **s.5** (a notice with the consent request), **s.6** (consent for a stated purpose), **s.7** (legitimate uses). Whether s.7(i) "purposes of employment" covers people who are not yet employees is not settled (Medium). Duties apply from about **13 May 2027** (DPDP Rules 2025, phased start; Medium) | Treat a staff-added candidate like a sourced profile. Send the notice and a consent link, and hold AI parsing, campaigns and pools until they agree. Contact details and the one referral entry stay. Erase after the existing `hiring.sourced.keep_days` window (REG:361) if there is no answer (see E4) |
| A2 | Notice language | `ConsentNotice` holds one text per purpose and version, with no language (SCH `ConsentNotice`) | DPDP **s.5(3)**: the person must be able to read the notice in English or any **Eighth Schedule** language (High: Act text). DPDP Rules 2025 **Rule 3**: the notice lists the data and the purpose, and links to withdrawal and to a complaint to the Board (Medium) | Add a language to each notice version. The careers page offers the versions that exist, and English is always there. Check the starter notice against Rule 3 (see E5) |
| A3 | No sex discrimination in recruitment | Job ads are free text. No check stops "male candidates only" or a gender filter in an ad | **Code on Wages 2019 s.3(2)** (in force 21 Nov 2025): no discrimination on the ground of sex (including transgender) when recruiting for the same or similar work, except where the law restricts women's work (High: Act text). Also **Transgender Persons Act 2019 s.9** and **RPwD Act 2016 s.20** (no discrimination in recruitment; High) | A wording check before a job is published. It warns on gendered or exclusionary words and on age limits, and the company can add words. It warns and does not block (see E3). The apply form already asks nothing about gender or Aadhaar (checked: no such field in API/public-applications) |
| A4 | Vacancy reporting | Nothing reports vacancies to a career centre | **Code on Social Security 2020 s.139** (it replaces the Employment Exchanges Act 1959 from 21 Nov 2025): the government may require employers to report vacancies to notified career centres. Hiring through them is not required (s.139(3)). The form and the threshold (reported as 20+ for non-government employers) are in the rules (Medium: legal databases, not the gazette) | Once the rules are checked, a vacancy return export from open requisitions. This fits a thresholds card like People A6 (see E6) |
| A5 | Apprentices | "Apprentice" exists only as an employment type in the org masters (API/org-structure/dto.ts). There is no check of the band | **Apprentices Act 1961** with the Apprenticeship (Amendment) Rules 2019: establishments with **30+ workers** engage apprentices at **2.5%-15%** of total strength (contract staff included). At least 5% of that is for freshers and skill-certificate holders (Medium: law-firm and news summaries) | Show the apprentice count against the band on the same thresholds card. Remind HR about contract registration on the apprenticeship portal (E6) |

Checked and in order:
- **Minors (DPDP s.9; Child and Adolescent Labour Act 1986):** a sealed date of birth, guardian consent, and no move past screening or offer without it (API/talent-crm/minor.ts:5-7).
- **Retention (DPDP s.8(7)):** 12 months by default, 6-36 by company setting (REG:341), with a renewal email and then anonymising (API/talent/retention.service.ts:15-19).
- **Erasure on request (s.12):** API/candidates/candidates.controller.ts:128.
- **Withdrawing consent (s.6(4)):** API/talent/talent.controller.ts:56.
- **State local-hiring quotas:** Haryana's 2020 Act was struck down by the Punjab and Haryana High Court in Nov 2023, with an appeal pending, and the Andhra Pradesh and Jharkhand laws are challenged (Medium). Nothing to build. If a law survives, add a company field, not code.

## B. Should add (buyers expect it)
| # | Item | Why |
|---|---|---|
| B1 | **Screening questions with knockouts** on the apply form (matrix 14) | Keka, Zoho and Darwinbox have them. Ours takes only custom fields (API/public-applications/dto/quick-apply.dto.ts:5). See E1 |
| B2 | **Job templates** by designation: description, skills, scorecard, pipeline, tests (4) | All four have them. Every job starts blank today. See E2 |
| B3 | **Naukri connector** (11) | All four connect through the customer's own Naukri key (Zwayam Amplify, `hiring-deep-keka.md` §2, `hiring-deep-zoho.md` NK). This is the route D12 waits for. Build the provider now on the generic board seam (API/job-boards/providers/http-provider.ts), so it is ready when a customer brings a key. Foundit, Shine and Hirist follow the same path |
| B4 | **Agency sign-in by one-time code** (20) | Decided in D8, not built. Agencies still use a private link (API/agency-portal/agency-portal.controller.ts:14-19). Keka, greytHR and Zoho give agencies a login |
| B5 | **Bulk résumé upload** (27) | Keka and Zoho take many résumés at once and parse each one. We take CSV rows only (API/candidates/candidates.controller.ts:89). Reuse the parse queue (API/jobs/processors/resume-parse.processor.ts) and the A1 consent hold |
| B6 | **Zoom links** (39) | All four list Zoom. We have Meet and Teams through calendar sync |
| B7 | **Email replies on the candidate** (61) | Keka cannot do it; Zoho does it through IMAP. See E7 |
| B8 | **E-sign provider and BGV vendor** (52, 58) | The same decision as People E3. Hiring uses the same adapters (API/documents/addon-adapters.ts) |
| B9 | **WhatsApp apply** (16) | Decided in T8 (YX-ATS-36), not built. The opt-in and templates exist (API/candidates/whatsapp-opt-in.ts) |
| B10 | **Ask YukthiX for recruiters** (76) | Zoho (Zia) and Darwinbox have a copilot; Keka and greytHR have partial ones. Ours has no hiring tools. See E8 |
| B11 | **Hiring API** for jobs and applications, plus events (78) | Zoho and Darwinbox have full APIs. We read candidates only (API/public-api/public-candidates.controller.ts:27). This goes with People E5 |
| B12 | **Recruiter and interviewer activity report** (75) | Keka has one. Overdue scorecards are already counted (REG:563); add a per-person table to the hiring reports |
| B13 | Phone views for interviewers: scorecard and approvals (77) | Keka, Zoho and Darwinbox have store apps. `ScorecardPhone` waits for T2-H; the store app is the same gap as People B11 |

## C. Ideas, later
- **Careers on the company's own domain** (E9).
- **AI video interview (HIR-08):** the order and the rules are decided (founder decision 2 of 9 Nov; answer 3022). Only the vendor and the recording choice are left. Zoho has it today.
- **HackerRank or Mettl link** for companies that already pay for one. Our own tests stay the default.
- **Social share** of a job to the company's LinkedIn page and to employees for referrals.
- **Candidate identity check** (HIR-22, T9-15) once a provider is picked.
- **Offer-dropout risk** signals from time to the joining date and from silence.

## D. Known open items
- **Manual tests:** docs/yukthix/tracker/manual-tests.json has 215 hiring tests written. None has a recorded result yet, so the founder's page-by-page pass has not started for Hiring.
- **Design wiring:** 19 of the 24 page folders under WEB/hiring import a screen from the hiring kit (`@yukthix/ui/hiring`), and `careers` uses the general kit's page builder. `dashboard`, `duplicates`, `schedules` and `scorecards` import nothing from the hiring kit. `job-boards` imports `JobBoardsScreen` but passes no `live` prop. Check these with the design-live guard. The 13 Nov count in hiring-design-map.md (201 of 306 stories live) is out of date and should be recounted by its script.
- **Dev fakes that cannot go live:** e-sign and BGV partners (API/documents/addon-adapters.ts:59).
- **Off by default (by decision):** fit score (D6), the notetaker and its AI draft (REG:353-354), rediscovery AI (REG:458), the reject email (REG:461) and the NYC bias-audit tool (REG:350).
- **Correction to the design map:** it says the staffing desk, interview days and bulk offers are "not built". They are built now: API/staffing (Nov 10-25), API/interviewing/interview-days.service.ts (9 Nov) and API/offers/offer-batch.service.ts (9 Nov).

## Where we are behind and where we are ahead
**Behind** (a competitor has it and we do not, or only in part):
- **Everyday recruiter tools:** job templates, screening questions, bulk résumé upload, Zoom, email replies (Zoho), and free tags (all four).
- **Indian job boards:** Naukri is in all four, and Foundit, Shine and Hirist are in Zoho and greytHR.
- **Partners:** an e-sign provider (DocuSign or Zoho Sign; Darwinbox uses eMudhra) and BGV vendors (SpringVerify and OnGrid in Keka, Zoho and greytHR).
- **Reach:** store apps (Keka, Zoho, Darwinbox), a full API (Zoho, Darwinbox) and a recruiter copilot (Zoho Zia, Darwinbox).
- **AI video interview:** Zoho has it; Keka and Darwinbox have it in part through partners.

**Ahead** (we have it; competitors' public material is silent or says they cannot):
- **Privacy:**
  - consent notices with versions, retention with renewal and anonymising, erasure and legal hold;
  - under-18 guardian consent (no competitor documents it);
  - Keka cannot delete candidates at all (39946753229457), and no competitor mentions DPDP for candidates.
- **Fairness:** blind feedback until you submit your own, a pay-range law table, a bias-audit gate and support masking.
- **Duplicates:** duplicates found across all jobs, with merge. Keka checks within the same job only and cannot merge (39946569954577).
- **Plans and pay:**
  - the plan, requisition and seat chain, with replacement hires;
  - offer pay from real CTC lines with a band check and versions;
  - referral bonuses paid through payroll.
- **Our own proctored assessments,** where all four use partners.
- **Volume and staffing:** interview days, bulk offers and walk-in drives for campus hiring, and a staffing desk. Keka says a staffing company's needs "cannot be achieved" (49970904381713).
- **Communication:** WhatsApp and SMS with per-candidate opt-in and opt-out (greytHR and Keka are thin here).

## E. Decisions for the founder

**E1. Screening questions and knockouts (B1)**
- Option 1: questions per job (yes/no, choice, number, text) from a company question bank. A knockout answer puts the application in a "Did not meet a must-have" list that a recruiter reviews and can reject in bulk. Automatic rejection is a company setting, off by default.
- Option 2: knockouts reject at once, as some ATSs do.
- Option 3: no questions; keep custom fields only.
- **Recommendation: Option 1.** It keeps our rule that no automatic step rejects anyone without a person (YX-ATS-05, R13-R15), and the company still decides. Questions on pay history stay blocked where the HIR-24 law table bans them.

**E2. Job templates (B2)**
- Option 1: a template per designation (and optionally grade) with the description, skills, scorecard, pipeline, tests and pay range. A new requisition for that designation starts from it, and HR can edit everything.
- Option 2: "Copy an old job" only.
- Option 3: no templates.
- **Recommendation: Option 1,** with "copy a job" as a shortcut. It reuses the designation master and the existing AI description writer (API/ai/ai-drafting.service.ts:21).

**E3. Job-ad wording check (law A3)**
- Option 1: before publishing, warn on gendered or exclusionary words, age limits and "only men/women". There is a starter word list in English and Hindi, and the company can add words. HR can publish anyway with a reason, and the reason is kept.
- Option 2: block publishing until the words are removed.
- Option 3: no check; leave it to HR.
- **Recommendation: Option 1.** Code on Wages s.3 binds the employer, and a warning with a recorded reason is enough evidence without stopping roles the law allows (for example, where women's work is restricted). Darwinbox claims a similar check.

**E4. Candidates added by staff (law A1)**
- Option 1: a referral, a manual add or an import sends the person our notice and a consent link. Until they agree, only the contact details and the one application exist: no AI parsing, pools or campaigns. If there is no answer, they are erased after the sourced-profile window (REG:361, default 30 days).
- Option 2: process on "legitimate use" and send a notice only, with no consent step.
- Option 3: no change.
- **Recommendation: Option 1.** It is the pattern already built for sourced profiles, and s.7(i) is not settled for people who are not yet employees. Agency submissions keep the agency's consent attestation (C7).

**E5. Consent notice languages (law A2)**
- Option 1: each notice version can have translations. The careers page shows the person's browser language when a translation exists, else English, and a language picker. The consent record stores which language was shown.
- Option 2: English only, with a line that a translation is available on request.
- **Recommendation: Option 1,** starting with Hindi plus any language a company adds. The record of what was shown is the proof the Board would ask for.

**E6. A statutory watch card for hiring (law A4, A5)**
- Option 1: one card per establishment, next to People's thresholds card (People A6). It shows the apprentice count against the 2.5%-15% band once the company has 30+ workers, and a vacancy-return export from open requisitions once the CoSS rules are confirmed. Both are switched on per company.
- Option 2: only the vacancy export.
- Option 3: nothing until a customer asks.
- **Recommendation: Option 1,** but confirm s.139, the Social Security rules and the apprenticeship band in the gazette first (Medium today). Figures go into the statutory rule tables, never code.

**E7. Candidate email replies (B7)**
- Option 1: a reply-to address per company. Candidate replies land on the candidate's record and notify the recruiter. This reuses the service desk's inbound email channel (API/service-desk/channels.controller.ts).
- Option 2: sync each recruiter's Gmail or Outlook mailbox through the calendar OAuth already in place.
- Option 3: outbound only, as today.
- **Recommendation: Option 1.** It works for every company without reading personal mailboxes, and the data stays under our retention and erasure rules. Option 2 could be a later add-on.

**E8. Ask YukthiX for recruiters (B10)**
- Option 1: read tools first. These cover my open requisitions, a candidate's stage and next step, today's interviews, overdue scorecards and offers waiting. Then confirmed actions (schedule, move, remind) through the same governed-action pattern as leave and attendance.
- Option 2: also "summarise this candidate" and "rank applicants".
- Option 3: none for hiring.
- **Recommendation: Option 1.** Ranking is fit-score territory (D6, off by default) and falls under the bias-audit rule, so keep it out of chat. The masking rules (D14) and field access apply as they do everywhere else.

**E9. Careers on the company's own domain (C)**
- Option 1: a careers widget (script or iframe) that the company puts on its own site, with jobs and apply from our pages.
- Option 2: a full custom domain (careers.company.com) with managed certificates.
- Option 3: keep the YukthiX address only.
- **Recommendation: Option 1 now and Option 2 later.** The widget is small and keeps the Google for Jobs data on our pages. A custom domain needs certificate and DNS work per company; Zoho is the only one of the four that documents it.

---
Not checked:
- I did not run the app, open the screens or run tests, so "built" means the API and the page exist.
- Zoho's Naukri, Indeed and Google for Jobs facts come from search excerpts.
- Darwinbox cells are product-page claims.
- The CoSS s.139 threshold, the apprenticeship band and the DPDP start date are Medium. Confirm them in the gazette before code uses them.
