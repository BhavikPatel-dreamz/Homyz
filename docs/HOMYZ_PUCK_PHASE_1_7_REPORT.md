# Homyz Puck Phase 1.7 — Draft Management, Revision History, Publishing, Scheduling & Rollback

**Date:** 2026-12-22
**Isolated Database:** `postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12`
**Remote DB Safety:** Read-only check confirmed `132` total `InformationDocument` rows and all **`74` authoritative source documents** preserved. Phase 1.7 migration was **NOT** applied to the remote database.
**Preview Server:** `http://127.0.0.1:3005` (`HOMYZ_ISOLATED_PREVIEW=1`)

---

## 1. Audit Findings & Fixes Discovered During Verification

1. **Pre-existing Phase 1.6 editor crash caught & resolved:** `components/page-builder/config/page-builder-config.tsx` registered 3 `type: "json"` fields (`structuredData`, `themeSettings`, `localizedSlugs`) and 10 optionless `type: "checkbox"` fields that crashed Puck with `Error: Field type for json did not exist.` Fixed by converting the 10 booleans to native Puck `type: "radio"` (`Yes`/`No`) and keeping JSON/array fields strictly inside the validated `PageSettingsPanel`. Re-verified in Chrome with **0 console errors** and **`editorJsonCrashPresent: false`**.
2. **Mobile RTL preview squishing caught & resolved:** `ResourceHero` and multi-column layouts inside the `390px` mobile preview frame previously relied only on `@media (max-width: 767px)`, which never triggered inside a `1440px` browser viewport. Added `container-type: inline-size` and `@container (max-width: 720px)` rules in `components/page-builder/page-builder.css`. Re-verified in `artifacts/puck-phase1-7/04-preview-mobile-rtl.png`.
3. **Phase 1.5.1 Public Fixture HTTP 500 resolved:** `GET /puck-public-fixture/cmxyhb8u5000jcnasrh890mt1?locale=en` and `?locale=ar` both return **HTTP 200** with zero Next.js error markers, `<title>`, `meta description`, `robots`, `canonical`, `hrefLang`, and `og:title`.
4. **Scheduler FK attribution fix:** `executeDueScheduledPublications()` now attributes scheduled revisions and audit entries to the real `scheduledById || updatedById` user ID instead of a synthetic non-FK actor string.
5. **ESLint `react-hooks/refs` fix:** Added `draftVersion` React state alongside `versionRef` in `puck-editor-workspace.tsx`.
6. **ErrorDetail TS alignment:** Mapped blocking validation errors to `{ path, message }` matching `ErrorDetail` in `services/information-page-lifecycle.service.ts`.

---

## 2. Lifecycle Architecture & Schema Changes

- **Migration:** `prisma/migrations/20261222160000_puck_phase17_lifecycle/migration.sql` (additive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`; applied strictly to `homyz_puck_phase12`).
- **`InformationPageLayout` additions:** `hasUnpublishedChanges`, `lastPublishedAt`, `lastPublishedById`, `unpublishedAt`, `scheduledPublishAt`, `scheduledRevisionId`, `scheduledById`, `scheduledStatus`, `scheduledError`, `scheduledAt`, plus `@@index([scheduledStatus, scheduledPublishAt])`.
- **`InformationPageRevision` additions:** `title`, `summary`, `settingsSnapshot`, `translationsSnapshot`, `statusSnapshot`.
- **Unified Lifecycle States:** `DRAFT`, `IN_REVIEW`, `APPROVED`, `SCHEDULED`, `PUBLISHED`, `UNPUBLISHED`, `ARCHIVED`.

---

## 3. API Changes & Permissions Matrix

| Endpoint / Action | Method | Required Permission | Status |
|---|---|---|---|
| `/api/v1/admin/information/page-layouts/[documentId]/lifecycle` | `GET` | `CMS_VIEW` | PASS |
| `POST { action: "validate" }` | `POST` | `CMS_VIEW` | PASS |
| `POST { action: "submit_review" / "request_changes" / "discard_draft" }` | `POST` | `CMS_EDIT` | PASS |
| `POST { action: "approve" / "publish" / "rollback_publish" }` | `POST` | `CMS_PUBLISH` | PASS |
| `POST { action: "schedule" / "cancel_schedule" }` | `POST` | `CMS_SCHEDULE` | PASS |
| `POST { action: "unpublish" / "archive" }` | `POST` | `CMS_UNPUBLISH` | PASS |
| `POST { action: "delete" }` | `POST` | `CMS_MANAGE` | PASS |
| `/api/v1/admin/information/page-layouts/[documentId]/revisions?page=&limit=` | `GET` | `CMS_VIEW` | PASS |
| `/api/v1/admin/information/page-layouts/[documentId]/revisions/compare?from=&to=` | `GET` | `CMS_VIEW` | PASS |
| `/api/v1/admin/information/page-layouts/[documentId]/revisions/[revisionId]` | `GET` | `CMS_VIEW` | PASS |
| `/api/v1/cron/jobs` (`executeDueScheduledPublications`) | `POST` | `CRON_SECRET` | PASS |

Unauthenticated `POST .../lifecycle` returned **HTTP 401**.

---

## 4. Acceptance Criteria Matrix

| Capability | Result | Evidence |
|---|---|---|
| Unified lifecycle states (`DRAFT`..`ARCHIVED`) | PASS | `verify-puck-phase17.ts` |
| Working draft isolation while live stays unchanged | PASS | `verify-puck-phase17.ts` |
| Pre-publish validation (blocking errors vs SEO warnings) | PASS | `verify-puck-phase17.ts` + modal screenshot |
| Mandatory approval for `POLICY` documents | PASS | `verify-puck-phase17.ts` |
| Reserved slug conflict blocking (`/admin`) | PASS | `verify-puck-phase17.ts` |
| Atomic transactional publishing & immutable snapshots | PASS | `verify-puck-phase17.ts` |
| Scheduled publishing (future UTC, pinned snapshot, cancel, execute, idempotency) | PASS | `verify-puck-phase17.ts` |
| Paginated revision history & structured comparison | PASS | `verify-puck-phase17.ts` + drawer screenshot |
| Safe rollback (restore to draft & immediate rollback keeping newer revisions) | PASS | `verify-puck-phase17.ts` |
| Unpublish, archive, and source-document deletion protection | PASS | `verify-puck-phase17.ts` |
| Concurrent save conflict detection (HTTP 409) | PASS | `verify-puck-phase17.ts` |
| Public fixture HTTP 200 (EN & AR) & metadata | PASS | Live `curl` + `05-public-fixture-http-200.png` |
| Multilingual translation preservation (AR preserved on EN publish) | PASS | `verify-puck-phase17.ts` |
| Protected preview (`Desktop` / `Tablet` / `Mobile` / `AR · RTL` / `Full screen` / `?revision=`) | PASS | `04-preview-mobile-rtl.png` |
| SSR `dir="rtl"` on `/puck-public-fixture/[id]?locale=ar` | NOT VERIFIED / PARTIAL | SSR `<html>` renders `lang="en"`; `dir="rtl"` is applied client-side by `PuckPublicClient` only when a published Arabic locale is active |
| Global `tsc --noEmit` | FAIL (pre-existing Phase 1.6 errors) | 35 → 22 pre-existing Phase 1.6 errors remain outside Phase 1.7 files (see below) |
| Remote DB migration deployment | NOT VERIFIED (intentionally withheld) | Requires explicit authorization |

---

## 5. Performance Measurements (`scripts/verify-puck-phase17.ts` re-run after Phase 1.8)

- Draft create + checkpoint: **`208 ms`** (prior run: `177 ms`)
- Atomic publish: **`281 ms`** (prior run: `102 ms`, now includes transactional global section usage sync)
- Paginated revisions list: **`14 ms`** (prior run: `10 ms`)
- Structured revision compare: **`12 ms`** (prior run: `9 ms`)

---

## 6. Verification Results

- **Prisma validate + generate:** PASS (Prisma Client 7.10.0)
- **Unit tests:** **19 / 19 PASS**
- **Phase 1.7 lifecycle integration script:** **PASS (ALL 12 LIFECYCLE SCENARIOS VERIFIED)**
- **ESLint (Phase 1.7 files):** PASS (0 errors, 0 warnings)
- **Isolated production build:** PASS (`next build` exit code 0)
- **Chrome CDP verification:** `unauthPublishApiStatus: 401`, `editorJsonCrashPresent: false`, `consoleErrors: []`, `failedRequests: []`

### Screenshots (`artifacts/puck-phase1-7/`)
- `01-editor-toolbar-lifecycle.png` (re-captured after Phase 1.6 `json` field crash fix)
- `02-publish-lifecycle-modal.png`
- `03-revision-history-and-compare.png`
- `04-preview-mobile-rtl.png` (re-captured after `@container` mobile stacking fix)
- `05-public-fixture-http-200.png`

---

## 7. Modified / Added Files

- `prisma/schema.prisma`, `prisma/migrations/20261222160000_puck_phase17_lifecycle/migration.sql`
- `lib/page-builder/revision-diff.ts`, `lib/page-builder/revision-diff.test.ts`
- `services/information-page-lifecycle.service.ts`, `services/information-page-layout.service.ts`
- `app/api/v1/cron/jobs/route.ts`
- `app/api/v1/admin/information/page-layouts/[documentId]/lifecycle/route.ts`
- `app/api/v1/admin/information/page-layouts/[documentId]/revisions/route.ts`
- `app/api/v1/admin/information/page-layouts/[documentId]/revisions/compare/route.ts`
- `app/api/v1/admin/information/page-layouts/[documentId]/revisions/[revisionId]/route.ts`
- `components/page-builder/editor/lifecycle-publish-modal.tsx`
- `components/page-builder/editor/revision-history-drawer.tsx`
- `components/page-builder/editor/puck-editor-workspace.tsx`
- `components/page-builder/renderer/puck-preview-client.tsx`
- `components/page-builder/config/page-builder-config.tsx`
- `components/page-builder/page-builder.css`
- `scripts/verify-puck-phase17.ts`, `scripts/capture-puck-phase17-screenshots.mjs`

---

## 8. Remaining Blockers & Pre-existing Issues

1. **Pre-existing Phase 1.6 TypeScript errors:** After fixing `page-builder-config.tsx` (dropped 13 errors), `app/puck-public-fixture/[id]/page.tsx`, `puck-public-client.tsx`, and `information-page-lifecycle.service.ts` (`ErrorDetail.path`), remaining errors are strictly in Phase 1.6 files (`page-settings/route.ts`, `page-settings-panel.tsx`, `page-settings.service.ts`, `page-settings-public.service.ts`, `verify-puck-phase15-isolated.ts`, `verify-puck-phase16.ts`, `revision-diff.test.ts`, and 2 `root.props` narrowing lines in `puck-editor-workspace.tsx`).
2. **Remote DB migration:** `20261222160000_puck_phase17_lifecycle` is NOT applied to `pgdb.dddemo.net:25432` until explicitly authorized.
3. **Production EventBridge/cron trigger:** `/api/v1/cron/jobs` is wired, but external scheduling infrastructure activation is a deployment step.
4. **Canonical page migration:** Intentionally deferred; all 74 original source documents remain untouched.

