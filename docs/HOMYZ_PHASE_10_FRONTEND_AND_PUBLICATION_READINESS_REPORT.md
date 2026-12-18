# Homyz Phase 10 — Frontend and Publication Readiness

**Environment:** Owner-confirmed development/staging database at `pgdb.dddemo.net/homyz`; running local Next.js app connected to it. **Status: NOT READY for public publication.** No client information was published, no production database was used, and no migrations or financial settings were changed.

## Implementation and verified admin workflow

- Reused the existing `Information*` models, admin APIs, permissions, media picker, footer manager, and protected previews. No new CMS or content records were introduced.
- Fixed shared article cards so category pages do not repeat the category slug in article URLs and policy search cards use policy routes. Search now has an actionable empty state, preserves the preview locale, supports Arabic search controls, matches document FAQ questions, and returns article/policy results with valid detail routes. Improved keyboard focus, image text, and lazy image loading in information layouts. The existing media picker now supports hero images, section images, and inline content images; the protected/public view resolves only ready media assets from the database and renders section and inline images in the shared layouts.
- The review dashboard now shows publication readiness and Arabic gaps across documents, sections, FAQs, and navigation. Fixed the rich-text anchor limit that previously hid the entire body of source **#40**, the security-deposit policy. Its original database content now renders as 10 blocks; all 159 section translations and 52 FAQ translations validate. Future imported heading anchors are capped. The policy remains unpublished.
- Authenticated with the configured staging administrator. The actual `/admin/information` and `/admin/cms/footer` screens loaded. The admin content table displayed 92 records, including 74 numbered originals with source provenance and individual Preview/Edit controls. A disposable draft was created and edited through the authenticated API in English and Arabic; a FAQ and draft footer navigation item were created. The saved English and Arabic article previews returned **200** with the edited text. The public article returned **404**. All disposable records were deleted and the original counts restored.
- Anonymous admin API access returned **401**. Earlier Phase 9 checks confirmed an anonymous preview redirects to sign-in. Public information navigation returned zero footer links while all 67 information navigation records remain draft. Existing CMS footer management loaded; no footer publication was performed.

## Staging database integrity

| Record | Verified count / state |
| --- | --- |
| Information documents | 92: 91 `DRAFT/PENDING`, 1 `IN_REVIEW/APPROVED`, 0 published |
| Numbered authoritative sources | 74 unique; 74 original DOCX files present, 74 stored copies present, 74 SHA-256 matches |
| Categories / sections / FAQs / navigation | 24 / 159 / 52 / 67 |
| English translations | 92 documents, 159 sections, 52 FAQs, 67 navigation labels |
| Arabic translations | 4 documents, 24 categories, 0 sections, 0 FAQs, 0 navigation labels |
| Review queue | 92 records; 6 unsupported sources; 0 invalid body records after the anchor fix; 0 broken/unsafe links; 0 provenance issues |

The controlled transaction test wrote and read a temporary document, then rolled back. Counts before and after were identical: 92 documents, 74 sources, 24 categories, 159 sections, 52 FAQs, 67 navigation items. The authenticated workflow's temporary records were also removed; no `phase10-admin-fixture-*` records remain.

## Migration and financial configuration audit

Read-only inspection found **112 applied migration rows**, **7 rolled-back historical rows**, and **0 unresolved failed rows**. Against this checkout, **12** applied SQL checksums differ and three applied migration directories are absent: `20261016150000_cms_homepage_builder`, `20261019140000_add_travel_social_likes_and_stamps`, and `20261124120000_phase_044_campaign_offer_modes`. The Phase 9 report recorded 15 checksum differences; the direct Phase 10 comparison finds 12, so the deployment source history and checkout revisions must be reconciled before a future `prisma migrate deploy`. No migration files or database migration rows were changed.

Current checksum mismatches: `20260914120000_app_settings`, `20260922000001_add_review_model`, `20260928130000_user_personal_info`, `20260928120000_user_notifications`, `20261007000000_add_host_guest_reviews`, `20261014170000_two_directional_reviews_and_reciprocal_publishing`, `20261016120000_cms_foundation`, `20261026150000_add_travel_profile_foundation`, `20261026160000_add_travel_photos_and_trips`, `20261026170000_add_travel_destinations_stamps_achievements`, `20261027100000_align_travel_stamp_category_enum`, and `20261123120000_phase_042_promotional_campaigns`.

The staging referral settings are already enabled: guest referral wallet credit **SAR 100** and host referral reward **SAR 500**. The three StayElite tiers are also enabled. These values were read only. Their business approval and public claims require owner review; no rewards, tiers, or financial settings were activated or modified here.

## Page and browser verification

All 14 main protected previews were opened in Chrome with the staging administrator at desktop (1440 px), tablet (768 px), mobile (390 px), and Arabic RTL mobile (390 px). Representative guest and host articles, a policy document, and Help search were captured in the same four variants. The main paths are:

| Page | Protected preview path |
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

Individual policy previews use `/admin/information-preview/policies/{slug}`. Guest and host article previews use `/admin/information-preview/help/{category}/{article}` and `/admin/information-preview/hosting-resources/{category}/{article}`. Admin management is `/admin/information`; footer management is `/admin/cms/footer`. Add `?locale=ar` to preview URLs for RTL. Arabic body text falls back to English where a translation has not been approved or entered.

An authenticated route walk checked **74/74 authoritative source document preview URLs** in the running app: all returned HTTP 200 with the protected preview marker. The 24 category previews were also opened in Chrome and captured individually at desktop width.

Actual screenshots are in [`artifacts/phase10-screenshots/`](../artifacts/phase10-screenshots/): [Help desktop](../artifacts/phase10-screenshots/help-desktop.png), [Help mobile RTL](../artifacts/phase10-screenshots/help-rtl-mobile.png), [guest article](../artifacts/phase10-screenshots/guest-article-desktop.png), [all 24 categories](../artifacts/phase10-screenshots/), [source #40 with its restored body](../artifacts/phase10-screenshots/policy-security-deposit-desktop.png), [admin content](../artifacts/phase10-screenshots/admin-content-desktop.png), [source editor](../artifacts/phase10-screenshots/admin-source-document-editor-desktop.png), [admin review](../artifacts/phase10-screenshots/admin-review-desktop.png), and [footer management](../artifacts/phase10-screenshots/admin-footer-desktop.png). The **104** screenshot files are actual authenticated browser captures, not mockups. Several early captures show a logo image before its fallback loads; the later admin captures show the bundled logo correctly.

## Validation

- Prisma schema validation: passed.
- Focused information, host navigation, and StayElite regression tests: **18 passed, 0 failed**. Booking checkout, payment, and host listing regression tests: **14 passed, 0 failed**.
- Authenticated staging create/edit/translation/FAQ/footer draft/preview/public-404 workflow: passed; fixtures removed. A follow-up media fixture verified saved section and inline images resolve from an existing ready staging media asset.
- Staging preview search returned the matching draft document; public search returned zero unpublished results. Published information footer navigation returned zero draft links.
- The information link validator now rejects protocol-relative `//` links; its regression test passes.
- Focused ESLint: passed with no errors. TypeScript (`pnpm run typecheck`): passed. Category-by-category browser captures completed for all 24 categories, and the authenticated source-route walk passed for all 74 sources.

## Remaining publication blockers

1. Obtain business, legal, and policy approval for applicable source content. Six unsupported documents must stay draft; source #37/#38 and live loyalty/referral settings require explicit business review. Do not publish on the basis of a preview alone.
2. Complete and approve Arabic body, FAQ, and navigation translations. The current Arabic view is RTL but falls back to English for most content.
3. Reconcile the historical migration files and checksum differences from the actual deployment source before any future schema deployment.
4. Verify final copy, media provenance, and public routing after specific pages are approved. The information system currently has **zero published documents**, so public rendering of the new pages cannot be fully tested without a separate publication decision.
5. A separate staging user with restricted CMS permissions was not provided, so role-by-role browser authorization testing remains outstanding. Backend permission guards and anonymous denial were verified.
