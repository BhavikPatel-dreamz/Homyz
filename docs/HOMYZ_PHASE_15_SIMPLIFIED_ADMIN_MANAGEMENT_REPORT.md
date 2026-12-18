# Homyz Phase 15 — Simplified Admin Information Management Report

**Date:** 2026-12-18  
**Environment:** owner-authorized development/staging database `pgdb.dddemo.net/homyz`; local Next.js application  
**Scope:** draft-only admin usability and verification  
**Production changes:** none  
**Publication changes:** none

## Verdict

The existing Information Management system is now easier to operate from one database-driven workspace. The Phase 15 implementation is **READY for authenticated, draft-only administration and protected preview**. It is **NOT READY for public publication** until owner/business/legal approval, Arabic authoring/review, and the historical migration-source reconciliation are complete.

## Audit and changes

The audit found that the underlying editor, structured sections, category/FAQ/navigation managers, translation APIs, media picker, footer manager, protected previews, workflow transitions, and permission guards already existed. Rebuilding them would have created a duplicate CMS. The concrete usability gaps were a lack of a single overview, technical enum labels and media IDs, buried translation/review signals, no obvious page/article shortcuts, and no warning when closing an editor with unsaved local changes.

The following small, reusable improvements were made:

- Added a database-backed Overview workspace with counts for documents, pages/articles, policies, drafts, approvals, published records, Arabic coverage, navigation assignments, and unsupported scope.
- Added a persistent workspace navigation bar for Overview, Pages & articles, Categories, FAQs, Footer & menus, Review & approval, Translations, Footer settings, and Media library, plus quick views for Pages, Articles, Policies, Hosting resources, Footer, Guest menu, and Host menu.
- Added content quick filters and human-readable labels so administrators do not need database enum names or IDs.
- Kept the existing structured editor and added clearer media-library selection labels, locale direction indicators, saved-draft preview messaging, and before-unload/close confirmation for unsaved changes.
- Kept the actual protected iframe preview with desktop/tablet/mobile controls and locale selection; the preview explicitly states that it reflects the last saved draft.
- Added the Phase 15 browser capture harness with semantic waits, actual footer/media markers, Arabic RTL assertions, and visible-image checks.
- Extended the existing summary service with approval-status, document-kind, and unsupported-source counts. No new model, migration, CMS, or content store was introduced.

## Staging inventory (read-only verification)

The inventory remains intact after the verification run. The 25 application-verified operational articles are included in the 46 total articles.

| Record | Count | Verification |
|---|---:|---|
| Information documents | 110 | read-only Prisma count |
| Authoritative source documents | 74 | `sourceDocumentNumber` count; provenance preserved |
| Application-verified operational articles | 25 | Phase 14.1/14.2 application audit |
| Articles | 46 | read-only Prisma count |
| Categories | 24 | read-only Prisma count |
| Sections | 263 | read-only Prisma count |
| FAQs | 77 | read-only Prisma count |
| Related-document relationships | 231 | read-only Prisma count |
| Navigation items | 67 | read-only Prisma count |
| Document translations | 114 (110 EN, 4 AR) | read-only Prisma count |
| Section/FAQ/navigation translations | 263 / 77 / 67 EN | read-only Prisma count |
| Published documents | 0 | read-only Prisma count |
| Published navigation items | 0 | read-only audit; all remain draft-only |

Current document status is 109 `DRAFT` and one pre-existing `IN_REVIEW`; approval status is 109 `PENDING` and one pre-existing `APPROVED`. Navigation placement counts remain FOOTER 11, POLICY_CENTER 18, HOSTING_RESOURCES 9, GUEST_NAVIGATION 6, HOST_NAVIGATION 10, HELP_CENTER 9, and SUPPORT 4. Unsupported source records #27, #44, #45, #58, #60, and #69 remain blocked from publication.

The focused footer service test used a disposable `zz-test` locale and removed it in teardown. A read-only count after the run found zero `zz-test` rows. No authoritative record, navigation item, translation, or publication state was changed.

## Admin workflow verification

An authenticated staging admin session was used in Chrome through the actual application. The following surfaces loaded with real database content:

- `/admin/information` — Overview, Pages & articles, Categories, FAQs, Footer & menus, Review & approval, and Translations.
- `/admin/cms/footer` — existing Footer Management workspace and persistent real footer preview.
- `/admin/cms/media` — existing Media Library with actual asset cards and usage badges.
- `/admin/information-preview/navigation?locale=ar&viewport=mobile` — protected draft navigation preview with RTL direction.
- `/admin/information-preview/help?audience=guest&locale=ar` — protected Arabic Help Center preview with the real review banner and Arabic layout.
- A document editor modal — real policy content, source-provenance lock, locale selector, workflow controls, and saved-draft iframe preview.

The editor's save/review/publication controls and backend permission guards were audited, but mutation workflows for information records were not run against staging because no disposable PostgreSQL instance was available. The existing isolated integration suites remain opt-in (`INFORMATION_DB_TESTS=true`) for that reason. No restricted-role browser account was available for a separate negative UI walkthrough; anonymous backend/page checks were performed instead.

## Screenshot evidence

All 13 fresh captures are in [`artifacts/phase15-screenshots`](../artifacts/phase15-screenshots/). They were captured from the running application and visually inspected after the semantic-wait fix.

| Screen | Evidence |
|---|---|
| Overview desktop | [`admin-overview.png`](../artifacts/phase15-screenshots/admin-overview.png) |
| Pages & articles | [`admin-pages.png`](../artifacts/phase15-screenshots/admin-pages.png) |
| Categories | [`admin-categories.png`](../artifacts/phase15-screenshots/admin-categories.png) |
| FAQs | [`admin-faqs.png`](../artifacts/phase15-screenshots/admin-faqs.png) |
| Footer & menus | [`admin-footer-menus.png`](../artifacts/phase15-screenshots/admin-footer-menus.png) |
| Review & translations | [`admin-review-translations.png`](../artifacts/phase15-screenshots/admin-review-translations.png) |
| Actual document editor/preview | [`admin-editor-preview.png`](../artifacts/phase15-screenshots/admin-editor-preview.png) |
| Protected Arabic navigation, mobile | [`admin-navigation-preview.png`](../artifacts/phase15-screenshots/admin-navigation-preview.png) |
| Protected Arabic navigation, tablet | [`admin-navigation-preview-tablet.png`](../artifacts/phase15-screenshots/admin-navigation-preview-tablet.png) |
| Footer Management | [`admin-footer-management.png`](../artifacts/phase15-screenshots/admin-footer-management.png) |
| Media Library | [`admin-media-management.png`](../artifacts/phase15-screenshots/admin-media-management.png) |
| Overview, mobile | [`admin-overview-mobile.png`](../artifacts/phase15-screenshots/admin-overview-mobile.png) |
| Protected Help Center, Arabic RTL mobile | [`admin-help-rtl.png`](../artifacts/phase15-screenshots/admin-help-rtl.png) |

## Security and publication boundary

Unauthenticated checks returned `307` to `/login` for `/admin/information` and the navigation preview, `401` for `/api/v1/admin/information`, and `404` for representative unpublished Help and policy routes. Protected previews remain admin-only and carry an explicit non-public banner. Public information content remains filtered by publication state; no automatic publication or footer exposure was introduced.

## Migration and data safety

`prisma migrate status` reports 109 repository migrations and an up-to-date staging schema. The previously documented historical drift remains untouched: 12 checksum differences and three migration directories absent from this checkout (`20261016150000_cms_homepage_builder`, `20261019140000_add_travel_social_likes_and_stamps`, and `20261124120000_phase_044_campaign_offer_modes`). No migration was added, edited, resolved, reset, or deployed in Phase 15.

## Validation and regression results

| Check | Result |
|---|---|
| `pnpm prisma validate` | PASS |
| `pnpm prisma generate` | PASS |
| `pnpm prisma migrate status` | PASS; schema up to date |
| `pnpm typecheck` | PASS |
| Focused ESLint (Phase 15 files) | PASS |
| `git diff --check` | PASS |
| Information foundation unit tests | PASS; 3/3 |
| CMS footer management tests | PASS; 6/6, temporary test locale cleaned |
| Language/translation suite | PASS; 177,770 assertions |
| Information DB integration suites | SKIPPED by their safety gate; no disposable PostgreSQL was available |
| Anonymous admin/preview boundary checks | PASS |
| Phase 15 browser capture | PASS; 13/13 captures, visible broken-image count 0 |

## Modified files

- [`components/admin/information/information-management-client.tsx`](../components/admin/information/information-management-client.tsx) — centralized workspace, overview, filters, editor safety, humanized controls.
- [`services/information-admin.service.ts`](../services/information-admin.service.ts) — summary counts used by the overview.
- [`scripts/capture-phase15-screenshots.mjs`](../scripts/capture-phase15-screenshots.mjs) — authenticated capture and verification harness.
- The four Phase 15 documentation files listed below.

No Prisma schema or migration file was modified.

## Remaining blockers and readiness

1. Owner/business/legal approval is still required before publishing applicable documents or navigation.
2. Arabic authoring and review are missing for 106 documents, 263 sections, 77 FAQs, and 67 navigation labels.
3. Historical Prisma migration-source/checksum reconciliation is required before a future schema deployment.
4. A disposable PostgreSQL browser/integration pass is still needed for controlled create/edit/approve/archive fixtures.
5. Media licensing/provenance metadata and an automated axe accessibility pass remain release-hardening work.

**Phase 15 final verdict:** **READY for draft-only admin management and protected preview; NOT READY for public publication.**
