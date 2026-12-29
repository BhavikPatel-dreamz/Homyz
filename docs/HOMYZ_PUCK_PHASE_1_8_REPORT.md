# Homyz Puck Phase 1.8 — Reusable Templates, Global Sections & Shared Components

**Date:** 2026-12-22
**Isolated Database:** `postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12`
**Remote DB Safety:** Read-only verified: `132` total `InformationDocument` rows, **`74` authoritative source documents preserved**, and `remoteHasPhase18Table: false`. Zero production or remote DB writes were performed.
**Admin Entry Points:**
- Reusable Library: `/admin/information/reusable` (`?kind=PAGE_TEMPLATE | SAVED_SECTION | GLOBAL_SECTION`)
- Reusable Puck Editor: `/admin/information/reusable/[id]`
- Linked from Information Management header (`Templates & Globals`) and Visual Page Builder Drafts (`Templates & Global Sections`).

---

## 1. Architecture Decisions

Instead of creating three duplicated table hierarchies or a parallel CMS, Phase 1.8 introduces one unified, normalized reusable-content layer attached to the existing Puck architecture, `User`, `CmsMediaAsset`, `auditService`, and `/api/v1/cron/jobs`:

1. **Page Templates (`PAGE_TEMPLATE`):** Complete reusable page layouts. Instantiating a template creates a brand-new independent `InformationDocument` + `InformationPageLayout` draft with freshly cloned component IDs, stripping template slug, canonical URL, status, and internal identity fields.
2. **Saved Sections (`SAVED_SECTION`):** Reusable standalone sections. Inserting from the editor sidebar clones all nodes and nested slots with fresh unique component IDs — editing the inserted copy never mutates the source section or other pages.
3. **Global Sections (`GLOBAL_SECTION`):** Centrally managed synchronized sections referenced by stable `globalSectionId` via the new **`GlobalSection`** Puck component (`71` active registered components across `15` categories). Public pages resolve all referenced global sections in **one single batched database query** (`batchResolveGlobalSections(..., { mode: "public", locale })`) — draft edits never leak to public visitors, and publishing immediately synchronizes all linked pages and calls `revalidatePath`.

### Circular Reference & Revision Rollback Semantics
- `GlobalSection` and `SAVED_SECTION` payloads are strictly validated to reject nested `GlobalSection` references (zero circular loops).
- Restoring an older revision of a `GlobalSection` restores to **working draft only**; newer revisions are never deleted, and live referencing pages remain unchanged until explicitly republished with impact confirmation.
- Restoring an individual **page** revision never silently rolls back shared `GlobalSection` content across other pages.

---

## 2. Database Schema & Migration

- **Migration:** `prisma/migrations/20261222170000_puck_phase18_reusable/migration.sql` (applied strictly to `homyz_puck_phase12`).
- **New Enums:** `PuckReusableKind` (`PAGE_TEMPLATE`, `SAVED_SECTION`, `GLOBAL_SECTION`), `PuckReusableStatus` (`DRAFT`, `PUBLISHED`, `ARCHIVED`).
- **New Tables:**
  - `PuckReusableItem` — metadata, `workingData`, `publishedData`, `translations`, `version` (optimistic concurrency), `publishedRevisionId`, `hasUnpublishedChanges`, scheduling columns, cached `usageCount`, `isStarter`, `archivedAt`, `createdById`, `updatedById`.
  - `PuckReusableRevision` — immutable revision snapshots (`INIT`, `SAVE`, `PUBLISH`, `SCHEDULE`, `RESTORE`, `ROLLBACK_PUBLISH`).
  - `PuckReusableUsage` — transactional dependency tracking (`TEMPLATE_SOURCE` / `GLOBAL_REF`, `DRAFT` / `PUBLISHED`) indexed on `(reusableId, usageScope)`, `documentId`, and `sourceReusableId`.

---

## 3. API Endpoints

| Route | Methods | Permissions | Purpose |
|---|---|---|---|
| `/api/v1/admin/information/reusable` | `GET`, `POST` | `CMS_VIEW`, `CMS_CREATE` | Paginated search/filter/sort list + create |
| `/api/v1/admin/information/reusable/[id]` | `GET`, `PATCH`, `DELETE` | `CMS_VIEW`, `CMS_EDIT`, `CMS_MANAGE` | Fetch, optimistic-locked save, protected delete (`409` if referenced) |
| `/api/v1/admin/information/reusable/[id]/actions` | `POST` | Action-specific (`CMS_PUBLISH`, `CMS_SCHEDULE`, `CMS_CREATE`, `CMS_UNPUBLISH`, `CMS_EDIT`) | `publish`, `schedule`, `cancel_schedule`, `duplicate`, `archive`, `restore_revision`, `instantiate` |
| `/api/v1/admin/information/reusable/[id]/revisions` | `GET` | `CMS_VIEW` | Paginated revision history & `?from=&to=` structured diff |
| `/api/v1/admin/information/reusable/[id]/usage` | `GET` | `CMS_VIEW` | Exact draft/published page & template usage breakdown |
| `/api/v1/admin/information/reusable/from-page` | `POST` | `CMS_CREATE` / `CMS_EDIT` | Save existing page as template OR detach global section into local clone |
| `/api/v1/admin/information/reusable/resolve` | `POST` | `CMS_VIEW` | Batched admin-preview resolver for `GlobalSection` blocks |

---

## 4. Starter Library (Idempotent Seed)

`scripts/seed-puck-phase18-starters.ts` ran **twice** cleanly:
- Run 1: `{"totalSpecs":25,"created":25,"skipped":0}`
- Run 2: `{"totalSpecs":25,"created":0,"skipped":25}` (zero duplicates)

| Type | Count | Notes |
|---|---|---|
| `PAGE_TEMPLATE` | **10** | Blank, About, Help Center, Hosting Resources, Category, Help Article, Policy/Legal (**DRAFT**), Support, FAQ, Marketing |
| `SAVED_SECTION` | **12** | Page Hero, Search Hero, Category Cards, Featured Articles, FAQ, Contact CTA, Hosting CTA, Safety Banner (**DRAFT**), Rich Text, Related Articles, Image+Text, Feature Grid |
| `GLOBAL_SECTION` | **3** | Contact Support CTA (EN+AR, live), Hosting Resources CTA (EN+AR, live), Safety Banner (**DRAFT — unpublished**) |

---

## 5. Verification Matrix

| Acceptance Criterion | Status | Evidence |
|---|---|---|
| Prisma validate & client generation | PASS | `prisma validate` + `Generated Prisma Client (7.10.0)` |
| Isolated DB migration (`PuckReusable*`) | PASS | 3 tables created strictly on `homyz_puck_phase12` |
| Idempotent starter seed (10 + 12 + 3) | PASS | Run 2 skipped `25 / 25` |
| Template independence & slug/ID stripping | PASS | `verify-puck-phase18.ts` + `reusable-utils.test.ts` |
| Saved section independent copy & unique IDs | PASS | `verify-puck-phase18.ts` + `reusable-utils.test.ts` |
| Global section sync across 3 live pages | PASS | `verify-puck-phase18.ts` |
| Draft isolation (unpublished global edit never leaks) | PASS | `verify-puck-phase18.ts` |
| Admin preview shows unpublished draft edits | PASS | `verify-puck-phase18.ts` |
| Detach global section from 1 page; sync remaining 2 | PASS | `verify-puck-phase18.ts` |
| Usage count accuracy (draft + published) | PASS | Fixed `create()` sync gap discovered by test; now PASS |
| Referenced global section deletion protection (`409`) | PASS | `verify-puck-phase18.ts` |
| Circular/nested `GlobalSection` rejection | PASS | `verify-puck-phase18.ts` |
| Arabic localized overrides on shared layout | PASS | `verify-puck-phase18.ts` (`الدعم الإصدار 1`) |
| Revision history, compare, safe restore to draft | PASS | `verify-puck-phase18.ts` (`revisionsRecorded: 5`) |
| Unauthenticated API rejection | PASS | `GET` & `POST .../reusable` both returned **HTTP 401** |
| All unit & registry tests | PASS | **19 / 19 PASS** (71 components across 15 categories) |
| Phase 1.7 lifecycle regression suite | PASS | **12 / 12 scenarios PASS** |
| ESLint (all Phase 1.8 files) | PASS | **0 errors, 0 warnings** |
| Isolated production build | PASS | `next build` exit code 0 |
| Browser E2E visual verification (0 console errors) | PASS | `consoleErrors: []`, `failedRequests: []` |
| All 74 authoritative source documents preserved | PASS | Remote DB read-only verified: `74` source docs |
| Full repo `tsc --noEmit` | FAIL (pre-existing Phase 1.6 errors) | Pre-existing Phase 1.6 errors remain outside Phase 1.8; zero errors introduced by Phase 1.8 |
| Remote DB migration deployment | NOT VERIFIED (intentionally withheld) | Requires explicit user authorization |

---

## 6. Performance Observations

- `verify-puck-phase18.ts` full 3-page global sync + detach + revision lifecycle completed in **`2,661 ms`** total.
- Public page rendering performs **1 batched `IN (...)` query** for all `GlobalSection` references on the page (`ZERO` per-section client fetches and `ZERO` N+1 queries).
- `PuckReusableItem.usageCount` is maintained transactionally via `groupBy` on affected IDs only.
- Editor sidebar (`Blocks | Saved | Global`) uses debounced (`220ms`), `AbortController`-cancelled, server-side paginated (`limit=10`) fetches.

---

## 7. Screenshots (`artifacts/puck-phase1-8/`)

- `01-template-gallery.png` — Grid template gallery with Starter/Live/Draft badges, search, category/status/sort filters, Use Template/Edit/Usage/Duplicate/Archive/Delete.
- `02-saved-sections-library.png` — Saved Sections library (12 starter sections).
- `03-global-sections-management.png` — Global Sections management (3 starter sections).
- `04-global-section-editor.png` — Full-screen Puck editor for `Global Contact Support CTA` (re-captured after adding `app/admin/information/reusable/layout.tsx` stylesheet imports).
- `05-publish-impact-modal.png` — Publish impact confirmation dialog showing affected reference count.
- `06-page-editor-global-tab.png` — Page editor with `Blocks | Saved | Global` left sidebar tabs and `Save as template` toolbar button.
- `07-preview-mobile-rtl-fixed.png` — Mobile `390px` `AR · RTL` preview with clean stacked layout.

---

## 8. Key Files Created / Modified

- **Database:** `prisma/schema.prisma`, `prisma/migrations/20261222170000_puck_phase18_reusable/migration.sql`
- **Core utilities & tests:** `lib/page-builder/reusable-utils.ts`, `lib/page-builder/reusable-utils.test.ts`
- **Services:** `services/puck-reusable.service.ts`, `services/information-page-layout.service.ts`, `services/information-page-lifecycle.service.ts`, `services/information-puck-public.service.ts`
- **API routes:** `app/api/v1/admin/information/reusable/**`, `app/api/v1/cron/jobs/route.ts`
- **Components & Pages:** `components/page-builder/components/global-section-context.tsx`, `components/page-builder/components/global-section-block.tsx`, `components/page-builder/editor/reusable-sidebar-drawer.tsx`, `components/page-builder/editor/global-usage-modal.tsx`, `components/page-builder/editor/reusable-library-client.tsx`, `components/page-builder/editor/reusable-editor-client.tsx`, `app/admin/information/reusable/layout.tsx`, `app/admin/information/reusable/page.tsx`, `app/admin/information/reusable/[id]/page.tsx`
- **Integration updates:** `components/page-builder/types/schema.ts`, `components/page-builder/config/page-builder-registry.ts`, `components/page-builder/config/page-builder-config.tsx`, `components/page-builder/config/page-builder-registry.test.ts`, `components/page-builder/editor/puck-editor-workspace.tsx`, `components/page-builder/editor/puck-drafts-client.tsx`, `components/page-builder/renderer/puck-preview-client.tsx`, `components/page-builder/renderer/puck-public-client.tsx`, `app/puck-public-fixture/[id]/page.tsx`, `components/admin/information/information-management-client.tsx`, `components/page-builder/page-builder.css`
- **Scripts:** `scripts/seed-puck-phase18-starters.ts`, `scripts/verify-puck-phase18.ts`, `scripts/capture-puck-phase18-screenshots.mjs`

---

## 9. Remaining Limitations & Blockers

1. **Drag-and-drop insertion for Saved/Global sidebar cards:** Currently implemented as instant `+ Insert copy` / `+ Link global` button insertion via `usePuck().dispatch` (reliable across nested slots and avoids Puck internal drag-drop contract coupling).
2. **Pre-existing Phase 1.6 TypeScript errors:** Outside Phase 1.8 scope (`page-settings`, `verify-puck-phase15/16`, `revision-diff.test.ts`, 2 `root.props` narrowing lines in `puck-editor-workspace.tsx`).
3. **Remote DB migrations:** Neither Phase 1.7 nor Phase 1.8 migrations have been applied to `pgdb.dddemo.net:25432` — explicit approval required before production/staging rollout.
4. **Canonical Homyz page migration:** Not started; stopped cleanly at end of Phase 1.8 per instructions.

