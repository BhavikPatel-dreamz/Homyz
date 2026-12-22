# Homyz Phase 1.4.1 — Media Accuracy, Optimization & Final Verification Report

**Date:** 2026-12-22  
**Status:** Complete and verified on isolated local stack (`homyz_puck_phase12` + `http://127.0.0.1:4014`). **Remote DB & production media storage untouched. Phase 1.5 NOT started.**

## 1. Accurate Batched Media Usage Counts (No N+1, No Schema Migration)

- **Why `CmsMediaReference` could not store Puck IDs directly:** `CmsMediaReference.versionId` has a hard foreign key to `CmsContentVersion.id`, so storing Puck IDs inside it would require a database migration.
- **Solution implemented in [cms-media.service.ts](file:///media/drive/shihab/Homyz/services/cms-media.service.ts):** Added `computeBatchedUsageCounts()` called once per `listMedia()` page (at most **5 batched queries total**, regardless of page size `24`/`50`/`100` — zero N+1 queries!). It aggregates consistent reference sets across:
  1. `CmsMediaReference` (live published, current draft, scheduled, historical `CmsContentVersion`s)
  2. `AppSettings` (`GLOBAL_WEBSITE_SETTINGS` branding references)
  3. `InformationDocument.heroMediaAssetId` (active live/draft)
  4. `InformationPageLayout.workingData` (table-existence guarded via `to_regclass`; distinguishes draft vs future published layout)
  5. `InformationPageRevision.data` (table-existence guarded; historical revision protection)
- **Updated UI badge in [media-library-client.tsx](file:///media/drive/shihab/Homyz/components/admin/cms/media-library-client.tsx):**
  - Active references: sky-blue pill **`N active`** (or **`N active · M rev`** when historical revisions also exist)
  - Historical-only references: amber pill **`M rev`** (signals deletion protection while hidden from new picks)
  - Zero references: green pill **`Unused`**
- **Parity & lifecycle verification (`verify-puck-phase141.ts`):**
  - **`listMedia()` vs `getMediaUsage()`:** **100% exact match** across all 5 assets (`homyz-mark.svg`: `1 active · 1 rev`, `listing-workspace.png` / `listing-bedroom.png` / `listing-living-room.png`: `2 active · 2 rev`, `host-landing-hero.png`: `3 active · 3 rev`; all `canDelete: false`).
  - **Complete lifecycle:** `upload (0)` → `save w/ checkpoint (1 active, 1 rev)` → `replace (old: 0 active, 1 rev still protected; new: 1 active)` → `duplicate (new: 2 active)` → `restore rev #1 (old: 1 active)` → **PASS**.

## 2. Thumbnail Rendering (SVG, Logos, Wide/Portrait/Landscape)

- Created browser-safe [image-display.ts](file:///media/drive/shihab/Homyz/lib/media/image-display.ts) (`shouldContainThumbnail` & `getPreferredVariantUrl`), strictly separated from server-only `sharp` code so Turbopack never bundles native `sharp` into the browser.
- **`shouldContainThumbnail()`** selects `object-fit: contain` + comfortable padding + subtle neutral checkerboard background for:
  - `image/svg+xml` assets
  - Filenames/titles matching `logo`, `wordmark`, `mark`, `icon`, `badge`, `brand`, or `seal`
  - Extreme aspect ratios (`width/height > 2.4` or `< 0.42`)
- Standard photographic thumbnails preserve crisp `object-fit: cover`.
- Applied consistently across:
  - Centralized Media Library ([media-library-client.tsx](file:///media/drive/shihab/Homyz/components/admin/cms/media-library-client.tsx))
  - Universal Puck Media Picker Modal ([puck-media-picker-modal.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/puck-media-picker-modal.tsx))
  - Inline Puck sidebar preview ([media-picker-field.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/media-picker-field.tsx))

## 3. Genuine Resized WebP Variants (Using Existing `sharp@0.35.4`)

- Discovered **`sharp@0.35.4` is already installed** in `node_modules/sharp` — **zero new dependencies added**. Added `"sharp"` to `serverExternalPackages` in [next.config.ts](file:///media/drive/shihab/Homyz/next.config.ts).
- Created server-only [image-variants.ts](file:///media/drive/shihab/Homyz/lib/media/image-variants.ts) generating **real WebP files** (`thumbnail` max `360px` q78, `medium` max `960px` q82):
  - **Preserves original files** intact
  - **Never upscales** smaller originals
  - **Skips SVGs** (already vector)
  - **Removes legacy fake placeholder variant rows** that previously pointed to the original URL
  - **Deletes real stored variant objects** safely on `replaceMedia()`, `deleteMedia()`, and `bulkDeleteMedia()`
  - Falls back cleanly to the original URL if transcoding is ever unavailable at runtime

### Measured Compression Results (`verify-puck-phase141.ts`)

| Asset | Original PNG / SVG | Real WebP Thumbnail (`360px`) | Reduction | Real WebP Medium (`960px`) |
| --- | ---: | ---: | ---: | ---: |
| `host-landing-hero.png` | 1,992.2 KB | **8.1 KB** (`360×203`) | **99.6%** | **47.9 KB** (`960×540`) |
| `listing-workspace.png` | 3,527.2 KB | **14.8 KB** (`360×450`) | **99.6%** | **96.4 KB** (`960×1200`) |
| `listing-living-room.png` | 889.2 KB | **19.6 KB** (`360×541`) | **97.8%** | *Skipped (orig 749px wide)* |
| `listing-bedroom.png` | 660.9 KB | **16.7 KB** (`360×524`) | **97.5%** | *Skipped (orig 704px wide)* |
| `homyz-mark.svg` | 0.3 KB | — | *0 fake variant rows* | — |
| **Total (4 raster thumbs)** | **7,069.5 KB** | **59.2 KB** | **99.2% smaller** | — |

## 4. Performance & Larger Dataset Benchmark

- **31 active assets across 2 pages (`limit=24`):**
  - Page 1 (`24` items): **34 ms**
  - Page 2 (`7` items): **31 ms**
  - Search (`"bench-asset-05"` → `1` match): **32 ms**
- **Measured browser network transfer (`capture-puck-phase141-screenshots.mjs`):**
  - `/admin/cms/media` downloaded **`59.5 KB` total** across all media requests (all 4 raster cards served `*_thumbnail.webp` + 1 vector SVG).
  - Universal Media Picker modal loaded **`*_thumbnail.webp`** for cards and **`*_medium.webp`** for the right inspector preview.
  - **0** broken images, **0** console errors.
- Debounced search, `AbortController` cancellation, lazy image loading (`loading="lazy" decoding="async"`), and server-side pagination verified.

## 5. Checks & Build Results

- **Unit, Registry, Media & Variant tests (`tsx --test`):** **13 / 13 PASS** (incl. 3 new tests in [image-variants.test.ts](file:///media/drive/shihab/Homyz/lib/media/image-variants.test.ts)).
- **TypeScript (`tsc --noEmit`):** PASS after fixing the `sharp` callable type in [image-variants.ts](file:///media/drive/shihab/Homyz/lib/media/image-variants.ts) (0 errors).
- **ESLint:** PASS (**0 errors, 0 warnings**) across all modified files.
- **Isolated production build (`HOMYZ_ISOLATED_PREVIEW=1 next build`):** **PASS** (exit code **0**, Next.js 16.3.3 Turbopack; `tsconfig.json` restored cleanly).

## 6. Screenshots (`artifacts/puck-phase1-4-1/`)

- [01-cms-media-library-accurate-badges.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4-1/01-cms-media-library-accurate-badges.png) — Accurate `1 active · 1 rev`, `2 active · 2 rev`, `3 active · 3 rev` badges, uncropped SVG wordmark on checkerboard, and real WebP thumbnails.
- [02-media-picker-modal-contain-and-webp.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-4-1/02-media-picker-modal-contain-and-webp.png) — Uncropped SVG card + WebP thumbnails + `medium` WebP inspector preview inside the portaled Puck Media Picker modal.

## 7. Remaining Limitations

1. **Remote DB & production media storage:** `InformationPageLayout` / `InformationPageRevision` tables remain isolated to `homyz_puck_phase12`. Existing staging media recovery (from Phase 15.1 audit) and remote DB migration require explicit authorization.
2. **Existing staging assets backfill:** Once authorized in staging/production, run `cmsMediaService.regenerateVariantsForAsset(id)` on legacy raster uploads so they receive real WebP variants (legacy fake placeholder rows are already filtered out of `listMedia()` responses).
3. **Full concurrent-save stress load:** Reference consistency holds deterministically under optimistic concurrency (`version` check); high-concurrency multi-user stress testing was not run locally.

