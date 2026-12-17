# Homyz Phase 5 — Become a Host

## Verdict

**COMPLETE for internal review.** The new landing is database-driven and draft-only. No production database, footer destination, existing onboarding route, or existing host workflow was modified.

## Route and publication status

| Surface | Route | Status |
| --- | --- | --- |
| Public-compatible landing | `/hosting` | Renders only after the `become-a-host` information landing is approved and published; currently 404 by design. |
| Internal review | `/admin/information-preview/become-a-host` | Requires `cms.preview`; anonymous access redirects to `/login`. |
| Existing conversion flow | `/become-a-host` | Unchanged: requires authentication, then sends an approved Host/Admin to `/host/listings/new?type=HOME` and everyone else to `/host/onboarding`. |

The additive `/hosting` route avoids replacing the established `/become-a-host` auth gate or its current footer destination before approval. Every start CTA uses the existing `/become-a-host` flow.

## Implemented database page

The idempotent `information:prepare-review --commit` seed creates the draft `become-a-host` landing with:

- 2 rich-text database sections;
- 6 database FAQ records;
- 13 related imported source-document records;
- structured metadata for the hero, original local image, benefits, six hosting steps, active property-category explanation, requirements, pricing boundary, tools, trust/safety, resource cards, and CTAs.

The isolated review database contains 83 information documents, all `DRAFT`. The landing has no `publishedAt`, and the public information service returns `null` for it after restoration.

## Existing onboarding integration

Verified code paths:

- `/become-a-host` preserves referral attribution and role-based redirects.
- `/host/onboarding` creates/resumes the existing host application and exposes `DRAFT`, submitted, in-review, action-required, approved and rejected states.
- The existing listing wizard provides property information, photos, amenities, descriptions, booking settings, base/weekend prices, discounts, safety, registration details, and publication review.
- Active listing categories include flat, house, secondary unit, unique space, bed and breakfast, and boutique hotel. The landing makes no Experiences or Services claim.
- No earnings calculator, live-payout promise, insurance/protection promise, approval-time estimate, or co-host marketplace claim was introduced.

## Client-document reuse

The landing relates to documents 09, 10, 15, 16, 23, 36, 43, 47, 49, 50, 51 and 70, plus the existing Trust & Safety guidelines. Their source records were not copied or rewritten. Documents with program, tax, payout, or approval implications remain draft-only and are not made into public claims.

## Airbnb reference findings

The implementation uses the editorial hero, task-oriented hosting journey, resource discovery, and FAQ disclosure patterns from [Airbnb’s host homes page](https://www.airbnb.com/host/homes) and [hosting resource center](https://www.airbnb.com/resources/hosting-homes). Airbnb-specific calculators, fee/payout wording, AirCover claims, co-host marketplace, experiences/services, and imagery were excluded. The hero is an original local Homyz image at `public/images/information/host-landing-hero.png`; no Airbnb asset is hotlinked.

## Actual captures

Captures were made while only the landing and its related source documents were temporarily published in the isolated local database. The idempotent seed then restored all records to `DRAFT`.

| View | Capture |
| --- | --- |
| Desktop | [desktop](../artifacts/phase5-screenshots/become-a-host-desktop.png) |
| Tablet | [tablet](../artifacts/phase5-screenshots/become-a-host-tablet.png) |
| Mobile | [mobile](../artifacts/phase5-screenshots/become-a-host-mobile.png) |
| Arabic RTL fallback | [full-page mobile RTL](../artifacts/phase5-screenshots/become-a-host-arabic-rtl-mobile.png) |

The RTL capture verifies the `dir="rtl"` shell with intentional English fallback because approved Arabic landing content has not been supplied.

## Verification

- `prisma validate` — passed.
- `prisma generate` — passed.
- TypeScript validation — passed.
- Focused information lifecycle, CMS/footer, and host-onboarding tests — 15 passed, 0 failed.
- Temporary isolated rendering: `/hosting` returned 200; after draft restoration it returned 404.
- Anonymous route behavior: `/become-a-host` and `/admin/information-preview/become-a-host` each returned 307 to login.
- `git diff --check` — passed.

## Known limitations / approval blockers

1. Content-owner, product, and legal approval is required before the landing or source policies can publish.
2. Approved Arabic translations are required before English fallback can be replaced.
3. Public footer/navigation promotion is intentionally deferred; the present footer link continues to use the existing authenticated conversion flow.
