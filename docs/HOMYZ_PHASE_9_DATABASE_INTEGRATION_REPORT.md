# Homyz Phase 9 — Database Integration and Preview Audit

## Status

**INCOMPLETE.** The owner explicitly identified the configured `pgdb.dddemo.net/homyz` database as non-production development/staging and authorized draft-only writes. Four missing Phase 8 pages were integrated safely. The running application's authenticated admin workflow on this target has not yet been exercised with a staging administrator, and the historical migration chain needs recovery before future `migrate deploy` operations. Nothing was published.

## Existing implementation audit

Phases 1–8 already provide one `Information*` Prisma model family, the 74-document DOCX importer, the review-preparation script, `/admin/information`, permission-checked admin APIs, published-only public service, protected previews and CMS footer integration. Phase 8 added four draft landing pages. No duplicate CMS, route architecture or document import was created for Phase 9.

The manifest contains 74 unique numbered source documents; all 74 referenced DOCX files exist. The database contains all 74 imported source records, and **74/74 stored SHA-256 checksums match** their manifest files. The disk folder contains one additional DOCX outside the authoritative manifest; it was not imported.

The older `scripts/prepare-information-review.ts --commit` is **not safe to rerun on this populated target**: it resets statuses and approval to draft, overwrites translations and categories, and deletes/recreates landing sections and FAQs. It was deliberately not run. The DOCX importer was also not rerun because all 74 sources are already present.

## Migration audit

Read-only inspection of `_prisma_migrations` found **112 applied rows**, **7 rolled-back historical rows**, and **0 unresolved failed rows**. The information foundation and admin information migrations are applied. However, **15 applied migration checksums differ from files in this checkout**, and **3 applied migration directories are absent locally** (`20261016150000_cms_homepage_builder`, `20261019140000_add_travel_social_likes_and_stamps`, `20261124120000_phase_044_campaign_offer_modes`). No migration was applied or resolved during Phase 9. Reconcile the migration history from the deployment source before any future `prisma migrate deploy`.

## Draft content integration

The four Phase 8 slugs were absent before integration. `scripts/seed-phase8-company-program-pages.ts` was run with `PHASE8_CONTENT_DATABASE_URL` equal to the explicitly confirmed staging `DATABASE_URL`. It validated the nine referenced source records, created only draft pages, English translations, sections, eight draft FAQs, nine source relations and media references, and did not modify existing records. A second run skipped all four slugs.

| Record | Before | After |
| --- | ---: | ---: |
| Information documents | 88 | 92 |
| Authoritative source documents | 74 | 74 |
| Categories | 24 | 24 |
| FAQs | 36 | 44 |
| New Phase 8 pages published | 0 | 0 |

All four new pages remain `DRAFT` / `PENDING`. The existing source workflow was preserved (the full database has 91 drafts and one record in review). A read of all 92 documents through `informationReviewService.getDocument` returned **92/92** titled document views. The 74 source documents map to **74 unique preview URLs**: 53 policy detail previews and 21 category/article previews; no article lacks a category. All four new pages returned `null` from the public publication service. The admin service returns **92/92** documents and **74/74** source records within its existing result limit, and searches find both the About landing and its canonical source. The database has 57 pre-existing navigation assignments.

## Main pages and working preview paths

Every route below uses the existing `cms.preview` protection. Add `?locale=ar` for an RTL layout preview; untranslated content falls back to English.

| Page | Admin-only preview |
| --- | --- |
| Help Center | `/admin/information-preview/help` |
| Guest Resources | `/admin/information-preview/help/guest-planning-and-booking` |
| Host Resources | `/admin/information-preview/help/host-getting-started` |
| Hosting Resources | `/admin/information-preview/hosting-resources` |
| Policy Center | `/admin/information-preview/policies` |
| Cancellation Policy | `/admin/information-preview/cancellation-and-refunds` |
| Payments and Fees | `/admin/information-preview/payments-and-fees` |
| Safety | `/admin/information-preview/trust-and-safety` |
| Contact Support | `/admin/information-preview/contact-support` |
| Hosting | `/admin/information-preview/become-a-host` |
| About | `/admin/information-preview/about` |
| How Homyz Works | `/admin/information-preview/how-it-works` |
| StayElite | `/admin/information-preview/stayelite` |
| Invite & Earn | `/admin/information-preview/referrals` |

Individual imported policies: `/admin/information-preview/policies/{slug}`. Imported guest articles: `/admin/information-preview/help/{category}/{slug}`. Imported host articles: `/admin/information-preview/hosting-resources/{category}/{slug}`. Category pages and search have corresponding protected preview routes. Admin management: `/admin/information`; footer assignment: `/admin/cms/footer`.

## Live application and security checks

Against the running development application connected to the confirmed staging database: the new draft routes `/how-it-works`, `/stayelite`, `/referrals`, and the public document API returned **404**; an anonymous Phase 8 preview returned **307** to sign-in; the admin information API returned **401** anonymously. The existing published CMS `/about` route remains available until its information replacement is approved and published. Existing information and footer admin code enforces CMS permissions server-side and exposes only published/approved document links publicly.

The local authenticated browser verification from Phases 7–8 captured actual admin, desktop, tablet, mobile and Arabic RTL layouts. See [Phase 7 admin screenshots](../artifacts/phase7-screenshots/) and [Phase 8 page screenshots](../artifacts/phase8-screenshots/). No authenticated browser capture was made against staging because no staging admin session was provided; screenshots must not be represented as staging captures.

## Validation

- Prisma validate: passed.
- Focused ESLint on the Phase 8 integration surfaces: passed.
- Information, referral and StayElite unit regressions: **11 passed, 0 failed**.
- Git diff check: passed.
- TypeScript (`pnpm run typecheck`): passed with zero errors.

## Remaining requirements

1. Use an authorized staging admin account to open `/admin/information`, verify all 92 records are searchable/editable, save a draft edit and confirm the protected preview changes, then restore the edit. Verify footer and navigation assignment in that session without publishing.
2. Recover missing migration files and checksum differences from the actual deployment history before future schema deployments. Do not reset or blindly resolve the database.
3. Business/legal approval of company, loyalty and referral claims; approved Arabic translations; and image provenance before any public publication. Source #37 and #38 conflict with current loyalty/referral operation and remain unpublished.
