# Homyz Puck Phase 1.5 — Implementation and verification report

**Date:** 2026-12-22  
**Status:** Partial implementation. The requested completion criteria are **not yet met**. No canonical page was switched to Puck or published.

## Architecture audit

The authoritative Information system uses `InformationDocument`, `InformationDocumentTranslation`, `InformationSection`, `InformationSectionTranslation`, `InformationCategory`, `InformationCategoryTranslation`, `InformationDocumentCategory`, `InformationDocumentRelation`, `InformationFaq`, `InformationFaqTranslation`, `InformationNavigationItem`, and `InformationNavigationItemTranslation`. Puck working JSON and immutable checkpoints live in `InformationPageLayout` and `InformationPageRevision`, attached to an Information document. Existing approval and public visibility rules come from `information-public.service.ts`; public document reads require published status, approved document, and a nonfuture publication time. Translation fallback uses English when a requested public translation is unapproved. Existing structured pages use the Information content block parser and renderers; Phase 1.5 did not change public routing. Media IDs and usage remain managed by the Phase 1.4 media service.

The previous Puck discovery blocks queried `/api/v1/information/discovery`, which returns a small public collection. `cmsReferenceField` stored titles and URLs copied from search results. The new opt-in source contract stores version, entity, mode, IDs, filters, order, and limit. Existing draft props remain readable and static mode remains available.

## Implemented

- Added versioned `CmsSource` contract and reusable custom source field with paginated admin search, delayed requests, cancellation, selection badges, remove, ordering, and error retry. The one control is used for documents, articles, policies, categories, FAQs, and navigation items.
- Added permission checked admin selector and batch resolution endpoint. Public resolution is a server service mode and excludes unapproved documents, drafts, future publications, and unavailable manual references. Admin mode exposes draft badges and missing reference objects.
- Added server validation of referenced ID existence, type, archived attachment, and preexisting missing references before layout writes. Duplication and revision restoration carry the references through the existing Puck JSON lifecycle.
- Connected the components shown in the matrix below to opt-in CMS sources. Policy content renders normalized source blocks; FAQs render source answers; category cards use live counts; navigation links resolve target slugs. Existing static props remain the fallback.
- Seeded only isolated `phase15-*` records and updated six existing local draft layouts idempotently. The 74 authoritative source documents and canonical pages were untouched.

## Complete 70-component inventory

| # | Component | Phase 1.5 data capability |
| ---: | --- | --- |
| 1 | `Header` | ID based CMS source and static mode |
| 2 | `Footer` | ID based CMS source and static mode |
| 3 | `Breadcrumb` | ID based CMS source and static mode |
| 4 | `Navigation Menu` | ID based CMS source and static mode |
| 5 | `Hero` | Static presentation or existing route |
| 6 | `Search Hero` | Existing public CMS search |
| 7 | `Page Header` | Static presentation or existing route |
| 8 | `Banner` | Static presentation or existing route |
| 9 | `Heading` | Static presentation or existing route |
| 10 | `Rich Text` | Static presentation or existing route |
| 11 | `Paragraph` | Static presentation or existing route |
| 12 | `List` | Static presentation or existing route |
| 13 | `Quote` | Static presentation or existing route |
| 14 | `Divider` | Static presentation or existing route |
| 15 | `Spacer` | Static presentation or existing route |
| 16 | `Container` | Static presentation or existing route |
| 17 | `Section` | Static presentation or existing route |
| 18 | `TwoColumn` | Static presentation or existing route |
| 19 | `ThreeColumn` | Static presentation or existing route |
| 20 | `Grid` | Static presentation or existing route |
| 21 | `Flex` | Static presentation or existing route |
| 22 | `Bento` | Static presentation or existing route |
| 23 | `ArticleCard` | ID based CMS source and static mode |
| 24 | `FeatureCards` | Static presentation or existing route |
| 25 | `CardGrid` | Static presentation or existing route |
| 26 | `ImageCard` | Static presentation or existing route |
| 27 | `CategoryCard` | ID based CMS source and static mode |
| 28 | `IconCard` | Static presentation or existing route |
| 29 | `ImageWithText` | Static presentation or existing route |
| 30 | `Image` | Static presentation or existing route |
| 31 | `Gallery` | Static presentation or existing route |
| 32 | `Video` | Static presentation or existing route |
| 33 | `Articles` | ID based CMS source and static mode |
| 34 | `FeaturedArticles` | ID based CMS source and static mode |
| 35 | `RelatedArticles` | ID based CMS source and static mode |
| 36 | `Categories` | ID based CMS source and static mode |
| 37 | `SearchResults` | Existing public CMS search |
| 38 | `FAQ` | ID based CMS source and static mode |
| 39 | `Accordion` | ID based CMS source and static mode |
| 40 | `Tabs` | Static presentation or existing route |
| 41 | `Button` | Static presentation or existing route |
| 42 | `ButtonGroup` | Static presentation or existing route |
| 43 | `CTA` | Static presentation or existing route |
| 44 | `Testimonials` | Static presentation or existing route |
| 45 | `Stats` | Static presentation or existing route |
| 46 | `Customers` | Static presentation or existing route |
| 47 | `LogoGrid` | Static presentation or existing route |
| 48 | `Pricing` | Static presentation or existing route |
| 49 | `ContactUs` | Static presentation or existing route |
| 50 | `ContactForm` | Static presentation or existing route |
| 51 | `Benefits` | Static presentation or existing route |
| 52 | `HowItWorks` | Static presentation or existing route |
| 53 | `HelpSearch` | Existing public CMS search |
| 54 | `HelpTopicGrid` | ID based CMS source and static mode |
| 55 | `PopularArticles` | ID based CMS source and static mode |
| 56 | `SupportOptions` | Static presentation or existing route |
| 57 | `ResourceHero` | Existing public CMS search |
| 58 | `ResourceTopics` | ID based CMS source and static mode |
| 59 | `FeaturedGuide` | ID based CMS source and static mode |
| 60 | `ResourceArticles` | ID based CMS source and static mode |
| 61 | `PolicyContent` | ID based CMS source and static mode |
| 62 | `TableOfContents` | ID based CMS source and static mode |
| 63 | `PolicyNotice` | Static presentation or existing route |
| 64 | `EffectiveDate` | ID based CMS source and static mode |
| 65 | `RelatedPolicies` | ID based CMS source and static mode |
| 66 | `Alert` | Static presentation or existing route |
| 67 | `InformationBox` | Static presentation or existing route |
| 68 | `SafetyNotice` | Static presentation or existing route |
| 69 | `ReportForm` | Static presentation or existing route |
| 70 | `ContactSupport` | Static presentation or existing route |

## Verification evidence

- Isolated fixture script: `DATABASE_URL=postgresql://...@127.0.0.1:5439/homyz_puck_phase12 npx tsx scripts/verify-puck-phase15-isolated.ts` passed. It checked paginated selection, article/category/FAQ/policy/navigation resolution, draft exclusion in public mode, and unpublished Arabic translation fallback. Six-source batch: **115.8 ms**, **3,752 response bytes** in one recorded run. Query counts were not instrumented.
- Registry and media unit suite: **13/13 passed** with the isolated `DATABASE_URL` set. First attempt without that environment variable failed during module import; the corrected rerun passed.
- ESLint for the changed Page Builder, service, API, and fixture files passed with no reported errors. `git diff --check` passed. Final standalone TypeScript (`npx tsc --noEmit --pretty false`) **passed**, exit code 0.
- Isolated production build (`HOMYZ_ISOLATED_PREVIEW=1 npx next build`, with `DATABASE_URL` set to local port 5439) **passed**, exit code 0. Next skipped type validation during build, so TypeScript remains a separate check.
- Actual Chrome protected previews displayed isolated Help Center, Hosting Resources, and policy source records. The recorded second capture reported **0 console errors**, **0 broken images**, and **0 horizontal overflow** in those previews. Three `ERR_ABORTED` requests were observed during navigation.
- Screenshots under `artifacts/puck-phase1-5/`: `help-center-preview.png`, `hosting-resources-preview.png`, `policy-page-preview.png`, `policy-tablet.png`, `policy-mobile.png`, `dynamic-editor-overview.png`. These are actual browser captures. The requested selector detail, RTL, missing reference, and update comparison screenshots have not been captured.
- Manual URLs: `http://127.0.0.1:3005/admin/information/editor/cmxycd5qt0004mgas5swp3sp3/preview` (Help), `.../cmxycd5s10008mgas4q77zpgp/preview` (Hosting), `.../cmxycd5uk000gmgas0h6evnix/preview` (Policy), `.../cmxycd5o10000mgasdm5nbwfb` (Showcase editor). Use only the isolated database on port 5439 and media server on port 4014.

## Remaining work and limitations

- The shared client hook currently calls the **admin** resolver. Public mode has server-side filtering but no client/public rendering integration. Do not render these components publicly until a public-safe transport or server materialization is implemented and tested.
- The requested end-to-end UI workflows A–G were not all completed. Source update reflection, direct selector interaction, slug update, full revision lifecycle, stale concurrent saves, public unauthorized requests, and RTL interaction need browser verification.
- Selector filtering is incomplete for some types. Internal link selection across arbitrary link-capable components, support destination selection, approval-aware document previews, search suggestions, published category counts for selector lists, and complete locale route support remain open.
- The current batch resolver is capped at 1,000 records and can select broad article collections. The requested 100/500/1,000 record performance runs, actual query counts, and cache invalidation measurements are not done.
- `InformationFaqTranslation` has no translation workflow metadata. Public FAQ locale fallback therefore cannot enforce an unpublished translation state the same way document translations do. This needs a deliberate schema/workflow decision.
- Missing and archived references are shown to admins by the resolver; full usage tracking and safe deletion protection for CMS records are not implemented.

## Modified Phase 1.5 files

`components/page-builder/types/cms-source.ts`, `types/schema.ts`, `config/shared-fields.tsx`, `config/page-builder-config.tsx`, `editor/cms-source-field.tsx`, `components/use-cms-source.ts`, `components/basic-components.tsx`, `components/dynamic-interactive-blocks.tsx`, `components/domain-blocks.tsx`, `components/layout-card-media-blocks.tsx`, `components/navigation-intro-blocks.tsx`, `components/block-helpers.tsx`, `page-builder.css`, `services/information-puck-data.service.ts`, `services/information-page-layout.service.ts`, `app/api/v1/admin/information/puck-data/route.ts`, `scripts/verify-puck-phase15-isolated.ts`, `scripts/capture-puck-phase15-screenshots.mjs`.
