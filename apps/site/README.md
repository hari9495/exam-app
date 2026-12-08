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

These lines are on the site. Each is designed, and most are built, but please confirm each one before the site goes public:

- Assess: "Two reviewers before a result is cancelled", "Scheduled windows or slot booking", "Coding questions in 8 languages".
- HR: "Check-in on phone, kiosk or biometric device".
- Privacy cards: "Every look at evidence is logged" and "AI only with agreement" are true only once the proctoring privacy fixes (fix/yukthix-proctoring-privacy) are merged and deployed. The support-session, data-separation, consent-wording and retention lines match the built code.
- Home: professional tax is described as state slabs; confirm every state the site implies is in the PT table before launch.
- Contact: "reply within one working day" and "we will set it up while you watch" are service promises.
- Pricing: support hours, "billing starts from the day you go live", and the e-NACH / bank-transfer wording.

## Not in v1

- Logo: `components/Mark.tsx` (a simple smile mark) stands in until the commissioned logo arrives (LOGO-DESIGN-BRIEF.md).
- Blog, help centre, Hindi / Tamil / Telugu pages.
- Bundle pricing ("YukthiX One"): parked by the founder until the build is finished.
- Analytics and cookie banner: none yet; the site sets no cookies.
