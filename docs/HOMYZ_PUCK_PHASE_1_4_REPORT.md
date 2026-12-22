# Homyz Puck Phase 1.4 — Complete Media Library Integration Report

**Date:** 2026-12-22  
**Status:** Complete on isolated local environment (`homyz_puck_phase12` + local media server `http://127.0.0.1:4014`). **Remote DB & production media storage untouched. Phase 1.5 / Phase 2 NOT started.**

## 1. Existing Media Architecture Audit

Homyz already had a centralized CMS media architecture; Phase 1.4 **reused** it completely without creating duplicate storage providers, upload APIs, or media tables:

| Existing Piece | Path | Reused / Extended |
| --- | --- | --- |
| Database models | `CmsMediaAsset`, `CmsMediaVariant`, `CmsMediaReference` in [schema.prisma](file:///media/drive/shihab/Homyz/prisma/schema.prisma) | Reused as-is (**no migration needed**) |
| Storage backend | [lib/storage/media.ts](file:///media/drive/shihab/Homyz/lib/storage/media.ts) (`S3_BUCKET` or `MEDIA_SERVER_URL`) | Reused via isolated local [media-server/server.mjs](file:///media/drive/shihab/Homyz/media-server/server.mjs) on `127.0.0.1:4014` |
| Image validation | [public-image-validation.ts](file:///media/drive/shihab/Homyz/lib/media/public-image-validation.ts) (MIME, extension, 10 MB cap, magic bytes, SVG sanitization) | Reused + tested |
| Media service | [cms-media.service.ts](file:///media/drive/shihab/Homyz/services/cms-media.service.ts) | **Extended** (dimension extraction, SHA-256 duplicate hint, caption & status update, `ARCHIVED`/`ALL` listing, `InformationDocument` + `InformationPageLayout` + `InformationPageRevision` usage protection) |
| Admin media API | [route.ts](file:///media/drive/shihab/Homyz/app/api/v1/admin/cms/media/route.ts), [[id]/route.ts](file:///media/drive/shihab/Homyz/app/api/v1/admin/cms/media/[id]/route.ts) | **Extended** (rate limit `40/60s` via `checkRateLimitAsync`, bounded pagination, `status` filter, `caption`, archive/restore in `PATCH`) |
| Information Management Media tab | `/admin/cms/media` ([media-library-client.tsx](file:///media/drive/shihab/Homyz/components/admin/cms/media-library-client.tsx)) | **Extended** (`SVG` format filter & upload accept, `Active`/`Archived`/`All` status toggle, `← Information` and `Visual Page Builder` links) |
| Rate limiter | [rate-limit.ts](file:///media/drive/shihab/Homyz/lib/services/rate-limit.ts) | Reused |

### Bugs Found & Fixed During Phase 1.4
1. **Next.js Server/Client boundary error on `/admin/information/editor/new`:** Initially `mediaUrlField()` and `multiGalleryAddField()` were exported from `"use client"` `media-picker-field.tsx`, triggering `Attempted to call mediaUrlField() from the server`. Moved both factory functions into server-safe [shared-fields.tsx](file:///media/drive/shihab/Homyz/components/page-builder/config/shared-fields.tsx), keeping interactive components (`MediaUrlFieldControl`, `MultiGalleryButtonControl`) in [media-picker-field.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/media-picker-field.tsx).
2. **Modal stacking context inside Puck sidebar:** Portaled [puck-media-picker-modal.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/puck-media-picker-modal.tsx) to `document.body` via `createPortal` so the dialog cleanly overlays the entire Puck editor.
3. **Duplicate brand text with SVG logo:** Updated `HeaderBlock` and `FooterBlock` in [navigation-intro-blocks.tsx](file:///media/drive/shihab/Homyz/components/page-builder/components/navigation-intro-blocks.tsx) so `brandLabel` renders only when no `logoUrl` image is set.
4. **ResourceHero mobile placeholder clipping:** Shortened default & template placeholder to `"Search guides…"` (verified zero clipping at 390px mobile in `05-preview-hosting-mobile.png`).
5. **Legacy alias grouping in Puck sidebar:** Renamed Puck's auto `"OTHER"` category containing `Text`, `Columns`, and `Card` to `"Legacy (Phase 1.1/1.2)"` (collapsed by default).

## 2. Newly Created Modules

- [lib/media/image-dimensions.ts](file:///media/drive/shihab/Homyz/lib/media/image-dimensions.ts) — Zero-dependency PNG/JPEG/WebP/SVG dimension extractor & SHA-256 buffer hash helper.
- [components/page-builder/types/media.ts](file:///media/drive/shihab/Homyz/components/page-builder/types/media.ts) — Typed `MediaReference`, `MediaAssetSummary`, `ImagePositionToken`, `ImageDisplaySettings`, `formatMediaBytes`, `resolveObjectPosition`, and recursive `collectMediaAssetIds`.
- [components/page-builder/editor/puck-media-picker-modal.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/puck-media-picker-modal.tsx) — Reusable portal modal with browse grid, loading skeletons, debounced + abortable search, format filter, pagination (`limit=24`), drag-and-drop & multi-file XHR upload progress, duplicate SHA-256 notice, selected asset highlight, inspector (preview, filename, MIME/size, dimensions, asset ID, editable alt text & caption saved via `PATCH`), Escape close, error & retry states.
- [components/page-builder/editor/media-picker-field.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/media-picker-field.tsx) — Inline Puck right-sidebar thumbnail control (`Library asset` vs `Legacy / URL` badge, Choose/Replace, Remove without deleting library asset, collapsible validated URL input rejecting `data:` base64), plus `MultiGalleryButtonControl` for bulk multi-select Gallery inserts. Syncs sibling `*AssetId`, `alt`, and `caption` props via `usePuck()`.
- [components/page-builder/config/media-integration.test.ts](file:///media/drive/shihab/Homyz/components/page-builder/config/media-integration.test.ts) — Automated unit/contract tests.
- [scripts/verify-puck-phase14-media.ts](file:///media/drive/shihab/Homyz/scripts/verify-puck-phase14-media.ts) — Isolated media server seeding, security negative tests, deletion protection, draft duplication, and sample draft asset linking.
- [scripts/capture-puck-phase14-screenshots.mjs](file:///media/drive/shihab/Homyz/scripts/capture-puck-phase14-screenshots.mjs) — Chrome CDP verification & screenshot capture.

## 3. Media-Capable Component Integration Inventory (24 Connected)

Every media-capable field across the Puck config + global page settings now uses `mediaUrlField()` (or `multiGalleryAddField()` for bulk Gallery additions):

| Scope / Component | Media Prop(s) | Companion Asset ID | Extra Image Controls Added | Verification |
| --- | --- | --- | --- | --- |
| Global `root` | `backgroundImage` | `backgroundAssetId` | `backgroundOverlayOpacity` | Config test + DB validation |
| `Header` | `logoUrl` | `logoAssetId` | Hide duplicate `brandLabel` when logo set | **Rendered w/ SVG logo** (`06-preview-showcase-logo.png`) |
| `Footer` | `logoUrl` | `logoAssetId` | Hide duplicate `brandLabel` when logo set | **Rendered w/ SVG logo** (`06-preview-showcase-logo.png`) |
| `Hero` | `imageUrl`, `backgroundImage` | `imageAssetId`, `backgroundAssetId` | `imageObjectFit`, `imageObjectPosition`, `decorativeImage`, `overlayOpacity` | Config test + showcase/about render |
| `Search Hero` | `backgroundImage` | `backgroundAssetId` | `overlayOpacity` | Config test + showcase render |
| `Page Header` | `backgroundImage` | `backgroundAssetId` | Dark scrim + light text when set | Config test + showcase render |
| `Banner` | `backgroundImage` | `backgroundAssetId` | Dark scrim + light text when set | Config test + showcase render |
| `ArticleCard` | `imageUrl` | `imageAssetId` | Alt-text sync | Config test + showcase render |
| `FeatureCards` | `items[].imageUrl` | `items[].assetId` | Optional thumbnail above card | Config test + showcase render |
| `CardGrid` | `items[].imageUrl` | `items[].assetId` | Optional thumbnail above card | Config test + showcase render |
| `ImageCard` | `imageUrl` | `imageAssetId` | `aspectRatio`, `objectFit`, `objectPosition`, `decorative`, `lazyLoad` | Config test + showcase render |
| `CategoryCard` | `imageUrl` | `imageAssetId` | Optional thumbnail above card | Config test + showcase render |
| `ImageWithText` | `imageUrl` | `imageAssetId` | `aspectRatio`, `objectFit`, `objectPosition`, `decorative`, `lazyLoad` | Config test + showcase render |
| `Image` | `src` | `assetId` | `aspectRatio`, `objectFit`, `objectPosition`, `align`, `width`, `height`, `decorative`, `lazyLoad`, `caption` | Config test + showcase render |
| `Gallery` | `images[].src`, `bulkAdd` | `images[].assetId` | **Multi-select bulk add** from Media Library | Config test + showcase render |
| `Video` | `posterUrl` | `posterAssetId` | Existing safe YouTube/Vimeo/MP4 allowlist | Config test + showcase render |
| `Testimonials` | `items[].avatarUrl` | `items[].avatarAssetId` | Circular avatar (`40×40`) | Config test + showcase render |
| `Customers` | `items[].logoUrl` | `items[].logoAssetId` | Customer logo (`max-width: 120px`) | Config test + showcase render |
| `LogoGrid` | `items[].src` | `items[].assetId` | Grayscale toggle | Config test + showcase render |
| `ResourceHero` | `imageUrl` | `imageAssetId` | `"Search guides…"` mobile fix | **Live Chrome pick + replace + modal verified** |
| `ResourceTopics` | `fallbackTopics[].imageUrl` | `fallbackTopics[].assetId` | — | **Rendered w/ `127.0.0.1:4014` assets** |
| `FeaturedGuide` | `imageUrl` | `imageAssetId` | Alt-text sync | **Rendered w/ `127.0.0.1:4014` assets** |
| `ResourceArticles` | `fallbackArticles[].imageUrl` | `fallbackArticles[].assetId` | — | **Rendered w/ `127.0.0.1:4014` assets** |
| `InformationBox` | `imageUrl` | `imageAssetId` | Optional inline diagram preview | Config test + showcase render |

*All 6 sample drafts (`showcase`, `help-center`, `hosting-resources`, `about`, `policy`, `contact-support`) were updated to `version: 2` using the 5 real isolated `CmsMediaAsset` records served from `http://127.0.0.1:4014`.*

## 4. Database, Storage & Security Verification (`verify-puck-phase14-media.ts`)

| Check | Result |
| --- | --- |
| Seeded isolated assets on `http://127.0.0.1:4014` | **5 assets** (`host-landing-hero.png` 1672×941, `listing-living-room.png` 749×1125, `listing-bedroom.png` 704×1024, `listing-workspace.png` 1600×2000, sanitized `homyz-mark.svg`) |
| HTTP HEAD delivery on isolated media server | **5 / 5 HTTP 200** |
| Spoofed PNG (`<html>` bytes) | **REJECTED** (400/415) |
| Oversized upload (>10 MB) | **REJECTED** (400/413) |
| Malicious SVG (`<script>`) | **REJECTED** |
| Duplicate SHA-256 upload detection | **DETECTED** (`duplicateOf.id` returned) |
| Delete unused asset | **DELETED** (removed from DB + isolated disk) |
| Inline base64 `data:image/...` in Puck JSON | **REJECTED** by server validator |
| Non-existent `*AssetId` in Puck JSON | **REJECTED** by server validator |
| Newly attached `ARCHIVED` asset in Puck JSON | **REJECTED** by server validator (existing archived refs preserved for rollback/duplication) |
| Delete asset referenced by Puck draft/revision | **BLOCKED (`409 Conflict`)** — `heroUsage`: `totalReferences: 6` (`3` current drafts, `3` historical revisions), `canPermanentlyDelete: false` |
| Draft duplication preserves `*AssetId` refs | **PASS** |
| Remote DB safety check (read-only) | **PASS** — `InformationPageLayout = null`, `InformationPageRevision = null`, `130` `InformationDocument` rows, **`74` authoritative source documents preserved untouched** |

## 5. Checks, Build & Browser Verification

- **TypeScript (`tsc --noEmit`):** PASS (**0 errors**).
- **ESLint** (all 14 Phase 1.4 files): PASS (**0 errors, 0 warnings**).
- **Unit, Registry & Media Integration tests (`tsx --test`):** **10 / 10 PASS**.
- **Isolated production build (`HOMYZ_ISOLATED_PREVIEW=1 next build`):** **PASS** (exit code 0, Next.js 16.3.3 Turbopack; `tsconfig.json` restored afterward).
- **Chrome CDP verification:** **0** console errors, **0** failed requests (`>=500`), **0** broken images across Media Library (5/5), Media Picker modal (5/5), Hosting Resources desktop & 390px mobile, Showcase (18/18 incl. SVG logo), and About Homyz; **0** horizontal overflow; `livePickTest` verified immediate canvas image swap upon clicking **Use selected image** (no page reload).

## 6. Screenshots (`artifacts/puck-phase1-4/`)

- [01-cms-media-library.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4/01-cms-media-library.png) — Centralized CMS Media Library with 5 isolated assets, `SVG` filter, `Active`/`Archived`/`All` pills, `← Information`, and `Visual Page Builder` links.
- [02-editor-media-field.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4/02-editor-media-field.png) — Inline Puck right-sidebar Media Picker field on `Resource Hero` (`Library asset` badge, `Replace`, `Remove`, `URL`).
- [03-editor-media-picker-modal.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4/03-editor-media-picker-modal.png) — Portaled Universal Media Picker modal (`BODY` portal) showing thumbnail grid, search, format filter, `Upload image`, dimensions (`1672 × 941 px`), asset ID, alt text & caption editor.
- [04-preview-hosting-resources.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4/04-preview-hosting-resources.png) — Updated Hosting Resources preview using `http://127.0.0.1:4014`.
- [05-preview-hosting-mobile.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4/05-preview-hosting-mobile.png) — 390px mobile preview confirming `"Search guides..."` fits with no clipping.
- [06-preview-showcase-logo.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4/06-preview-showcase-logo.png) — Showcase preview showing sanitized SVG logo in `Header` & `Footer` without duplicate text.
- [07-preview-about.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4/07-preview-about.png) — About Homyz preview using isolated Media Library assets.

## 7. Manual Testing Instructions

- **Isolated preview stack (already running):**
  - App server: `http://127.0.0.1:3005` (`homyz_puck_phase12` on `127.0.0.1:5439`)
  - Isolated media server: `http://127.0.0.1:4014` (`MEDIA_DATA_DIR=/tmp/homyz-puck-phase14-media`)
- **Do NOT** use port `3001` for Puck testing (connected to remote DB without Puck tables).
- **Try it:**
  1. Open `http://127.0.0.1:3005/admin/cms/media` → confirm all 5 assets, try `SVG` and `Active`/`Archived`/`All` filters.
  2. Click **Visual Page Builder** → open **Hosting Resources (Test Draft)** (`/admin/information/editor/cmxycd5s10008mgas4q77zpgp`).
  3. Click **Resource Hero** → click **Replace** in the right sidebar → browse/search/upload an image, edit alt text/caption, click **Save metadata to library**, then **Use selected image** → confirm the canvas updates immediately.
  4. Save, refresh, reopen, duplicate draft, and open **Preview**.

## 8. Remaining Limitations (Honest Assessment)

1. **Grid usage badge on `/admin/cms/media` shows `Unused` for Puck-only references:** `getMediaUsage(id)` and `deleteMedia(id)` accurately block deletion of assets referenced by Puck drafts/revisions (`409 Conflict`), but `listMedia()` currently uses `_count.references` (`CmsMediaReference` table only). Adding a lightweight Puck-usage count to `listMedia()` is recommended as a quick follow-up.
2. **SVG thumbnail crop in square picker cards:** `Homyz Logo Mark` SVG wordmark renders with `object-fit: cover` inside the square card; switching SVG thumbnails to `object-fit: contain` will prevent edge cropping.
3. **True resized thumbnail files:** Existing `cmsMediaService.uploadMedia()` stores `CmsMediaVariant` metadata pointing to the uploaded URL (no `sharp` transcoding installed in `package.json`). Adding real server-side thumbnail generation / `next/image` optimization is a future performance enhancement.
4. **Remote DB & production storage migration:** Both the Phase 1.2 Puck tables (`InformationPageLayout` / `InformationPageRevision`) and real production media recovery (documented in Phase 15.1 audit) still require explicit authorization.
5. **Drag-and-drop & concurrent upload stress tests:** Modal UI supports drag-and-drop and sequential multi-file XHR upload progress; full multi-user concurrency stress testing and interrupted-upload resume were not run in this environment.

