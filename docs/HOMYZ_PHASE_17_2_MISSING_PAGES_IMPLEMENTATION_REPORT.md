# Phase 17.2 information pages — implementation status

**Date:** 2026-12-18  
**Status:** Editorial pages and footer published to the authorized development/staging database. Further product features and role-based QA remain open.

## Routes and work completed

| Public route | Work in this change | Content source |
|---|---|---|
| `/become-a-host` | Public landing route for existing `become-a-host` Information record; onboarding moved to `/host/start` | Existing verified host landing, host application and listing tools |
| `/hosting` | Separate host ecosystem landing | Host dashboard, listings, calendar, bookings, earnings, support and existing host articles |
| `/host-experiences` | New informational landing; booking unavailable | Experiences & Local Tours source and current absence of experience marketplace |
| `/host-services` | New informational landing; booking unavailable | Current absence of service onboarding or checkout |
| `/find-a-co-host` | New informational landing; discovery unavailable | Co-host & Property Manager Policy and existing co-host workspace |
| `/neighborhood-support` | New guidance landing | Trust & Safety, complaints and responsible hosting material |
| `/accessibility-support` | New guidance landing | Accessibility & Accessible Stays and Pets & Service Animals |
| `/safety` | Expanded editorial content seed and renderer | Trust & Safety, Identity Verification, Account Integrity, Fraud and Messaging |
| `/cancellation-policy` | Expanded editorial content seed and renderer | Guest Cancellation, Extenuating Circumstances, Rebooking & Refund, Reservation Modifications |
| `/payments-and-fees` | Expanded editorial content seed and renderer | Payments Terms, booking checkout and host earnings records |
| `/contact-support` | Expanded editorial content seed and renderer | Help Center, profile Support and Host Support |
| `/giftcards` | Removed nonfunctional amount selector and unsupported expiry claim; added availability landing | Gift Cards & Travel Vouchers source and current absence of purchase/redemption flow |

`/newsroom` and `/careers` now use Information landing records with honest empty states. News article detail pages, job listings and applications remain outside this change. Existing public `/hosting-resources` and authenticated host Resource navigation were not changed. The source document split script can restructure existing imported records at headings without changing source wording, database document IDs or checksums.

## Database content and publication

`seed-phase17-2-landings.ts` contains 13 editorial landing records with English titles, summaries, SEO fields, 3–5 substantive sections, FAQs, related document links and actions. It also updates the existing `become-a-host` landing CTA to `/host/start`. The seed upserts by slug and section key. It publishes only these editorial landings and their FAQs; related source records must already be approved and published to be shown. It does not approve draft policies or translations.

`seed-phase17-2-footer.ts` configures Support (7 links), Hosting (7 links), Homyz (8 links), and the existing Privacy/Terms/Cookies legal links. It preserves the CMS footer's appearance and other settings. A new CMS version is written only if the resulting payload differs. The separate automatically appended Information column had already been removed in the preexisting workspace edit; the admin footer preview was aligned with that change.

`structure-imported-information.ts` split 74 eligible single-section imported articles and policies at existing heading blocks. It did not alter original source files, checksums, document identifiers or source text.

**Published database counts after seeding:** 119 Information documents, 24 categories, 96 FAQs and 67 navigation items. There are 0 Information documents in DRAFT status. The user identified `pgdb.dddemo.net/homyz` as the authorized development/staging database. All new write scripts still require `--commit` and an exact `INFORMATION_STAGING_DATABASE_URL` match. Existing untracked `scripts/publish-all.ts` and other broad publication scripts were not run because they approve draft legal material indiscriminately.

## Translation coverage

English editorial content is prepared. The app supports English, Spanish, French, German, Hindi and Arabic and uses English fallback for untranslated Information records. New reviewed translations for the other five languages have not been authored or approved. RTL presentation uses the resolved document locale in the shared renderer. Full language and RTL browser QA remains pending.

## Functional status

Accommodation host onboarding, listing management, reservation tools, guest messaging, host earnings views, authenticated support requests and Help Center search are existing application flows. Experience bookings, service bookings, public co-host discovery and gift card purchasing/redemption are explicitly described as unavailable. Neighborhood concerns use Contact Support guidance; a dedicated anonymous concern form was not implemented. No support response time, insurance, refund percentage, fee rate, gift card expiry or financial return is claimed.

## Verification and blockers

- `pnpm run typecheck` passed after all route, renderer and footer cache changes.
- `pnpm exec eslint` passed for the principal edited files.
- All 16 inspected information routes returned HTTP 200 with an H1 and page content.
- All 25 visible footer destinations returned HTTP 200 with an H1. The footer API lists 7 Support, 7 Hosting, 8 Homyz and 3 legal links.
- The editorial seed, footer seed and imported document restructuring scripts were applied to the database confirmed by the user as development/staging.
- Guest route screenshots are available below. Authenticated customer, host and administrator browser journeys and form submission remain unverified.
- News article detail pages, career vacancy/application workflows, host Resource taxonomy, locale translations and the dedicated neighborhood form require further implementation and QA.

The public hosting and co-host information hierarchy was reviewed against [Airbnb hosting](https://www.airbnb.com/host/homes/) and [Airbnb co-host information](https://www.airbnb.com/host/co-hosts). Page text, claims and UI assets are Homyz-specific.

## Files changed

- Public routes: `app/become-a-host/page.tsx`, `app/hosting/page.tsx`, `app/[slug]/page.tsx`, `app/giftcards/page.tsx` (replaces deleted `app/giftcards/gift-cards-client.tsx`), `app/safety/page.tsx`, `app/cancellation-policy/page.tsx`, `app/payments-and-fees/page.tsx`, `app/contact-support/page.tsx`.
- Onboarding entry: `app/(protected)/host/start/page.tsx` (moved from the protected `/become-a-host` route).
- Shared UI and CMS: `components/information/editorial-landing-page.tsx`, `components/admin/cms/footer/persistent-preview-panel.tsx`, `lib/cms/footer-config.ts`, `services/information-public.service.ts`, `services/cms-footer.service.ts`, `app/api/v1/cms/footer/route.ts`.
- Content preparation: `scripts/seed-phase17-2-landings.ts`, `scripts/seed-phase17-2-footer.ts`, `scripts/structure-imported-information.ts`, `scripts/prepare-information-review.ts`.
- The preexisting user change in `components/dashboard/footer.tsx` removes the duplicate Information column and was left in place.

## Screenshots

- [Become a Host desktop](phase17-2-screenshots/become-a-host-desktop.png)
- [Host Experiences mobile](phase17-2-screenshots/host-experiences-mobile.png)
- [Neighborhood Support desktop](phase17-2-screenshots/neighborhood-support-desktop.png)
- [Newsroom desktop](phase17-2-screenshots/newsroom-desktop.png)
- [Careers desktop](phase17-2-screenshots/careers-desktop.png)

## Manual QA URLs (running development server)

- [Become a Host](http://localhost:3000/become-a-host)
- [Homyz for Hosts](http://localhost:3000/hosting)
- [Host an Experience](http://localhost:3000/host-experiences)
- [Provide a Service](http://localhost:3000/host-services)
- [Find a Co-host](http://localhost:3000/find-a-co-host)
- [Neighborhood Support](http://localhost:3000/neighborhood-support)
- [Accessibility Support](http://localhost:3000/accessibility-support)
- [Safety](http://localhost:3000/safety)
- [Cancellation and Refunds](http://localhost:3000/cancellation-policy)
- [Payments and Fees](http://localhost:3000/payments-and-fees)
- [Contact Support](http://localhost:3000/contact-support)
- [Gift Cards](http://localhost:3000/giftcards)
- [Newsroom](http://localhost:3000/newsroom)
- [Careers](http://localhost:3000/careers)
- [Hosting Resources](http://localhost:3000/hosting-resources)
- [Help Center](http://localhost:3000/help)
