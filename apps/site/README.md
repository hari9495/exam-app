# YukthiX website (apps/site)

The public marketing site: home, YukthiX HR / Hire / Assess, pricing with a calculator, security, about, and a "Book a demo" form.
It is a static Next.js export (plain HTML, CSS and a little JS), so it can be hosted on any static host or CDN.

## Run and build

```
npm run dev --workspace=apps/site      # http://localhost:3200
npm run build --workspace=apps/site    # writes apps/site/out/
npm run test --workspace=apps/site     # price maths
```

`--webpack` is pinned because Turbopack will not follow a node_modules junction outside a worktree.

## Settings (build time)

| Variable | What it is | Local default |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | This site's address, for links in the sitemap and share cards | `http://localhost:3200` |
| `NEXT_PUBLIC_APP_URL` | The app, for Sign in and the legal pages | `http://localhost:3000` |
| `NEXT_PUBLIC_API_BASE` | The API, for the demo form (`POST /leads`) | `http://localhost:3001/api/v1` |

The API must list this site in `SITE_ORIGIN` (see `.env.example`), or the demo form cannot reach it.
Demo requests are stored by the API and emailed to `LEADS_NOTIFICATION_EMAIL`.

## Where things come from

- Copy: `lib/content.ts`, written to BRAND-GUIDELINES §2 (plain words, sentence case, never "users", "tiers" or "free").
- Prices: `lib/price.ts` (₹96 / $1 per unit; minimums ₹499 / ₹999 / ₹999, spec D18 and YX-BILL-14).
- Look: `app/globals.css`. The marketing pages follow the Juice launch design (`docs/yukthix/marketing/launch/juice.html`, generation ids in that folder's README) with the brand font IBM Plex Sans and brand azure `#3b5fe3`; BRAND-GUIDELINES §3.11 allows this look on marketing pages only, never in the app.
- Illustrations: `public/art/*.jpg`, made by Juice (8 Dec 2026). New ones come from Juice with `reference_ids` set to the launch page, not drawn by hand.
- Privacy cards: `components/Privacy.tsx` with the text in `PRIVACY` (`lib/content.ts`), shown on the home and security pages.
- Screens: `public/screens/*.webp`, captured from the yx-ui Storybook design screens (Kaveri Foods demo company, made-up names) at 1440×900, 2× scale, resized to 1600 px wide. Stories: plt-02 HR home, pay-03 variance, hir-04 recruiter pipeline, prc-17 integrity review. Recapture them when those screens change, and swap in live-app shots once the live screens match the design.

## To confirm before launch

- Competitor prices in `lib/compare.ts` (greytHR, HROne), checked 4 Dec 2026 on their own pricing pages. Recheck each figure and update `CHECKED_ON` before launch and after any change on their side; comparison claims must be true and dated. `npm test` fails if YukthiX stops being cheaper in any row shown.

**Launch blocker (founder, 8 Dec 2026: "we will do it later"). The site must not go public until every item below is done.**

These lines are on the site and were checked against the code on 8 Dec 2026. Please confirm the service promises yourself:

- Assess: "Coding questions in 8 languages" and "Two reviewers before a result is cancelled" match the built code; slot booking is not claimed.
- Privacy cards: "Every look at evidence is logged" and "AI only with agreement" are true since the proctoring privacy merge (732f145fa); they must be deployed before launch.
- Contact: "reply within one working day" and "we will set it up with you on the call" are service promises.
- Left off the site until you give them: company legal name and city, founder name, year, a support and a security email, a phone number, a card fee, fair-use limits for AI, and payroll-day support hours.
- Ask YukthiX: the site says it answers from your own records only. Update the home section when Copilot part 2 (prepare and confirm actions) merges.
- Legal pages (privacy notice, terms, grievance officer, accessibility) are stubs; a grievance officer must be named before launch.

## Not in v1

- Logo: `components/Mark.tsx` (a simple smile mark) stands in until the commissioned logo arrives (LOGO-DESIGN-BRIEF.md).
- Blog, help centre, Hindi / Tamil / Telugu pages.
- Bundle pricing ("YukthiX One"): parked by the founder until the build is finished.
- Analytics and cookie banner: none yet; the site sets no cookies.
