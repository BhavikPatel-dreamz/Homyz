# Homyz Puck Phase 1.5.1 — continuation report

**Status: Incomplete.** The isolated public render path has been added and tested at the service level. The complete Phase 1.5 acceptance matrix remains open. Phase 1.6 was not started.

## Original gaps and work completed

The Phase 1.5 report identified an admin API dependency in dynamic blocks. A `CmsResolutionProvider` now supplies server-resolved items to the same Puck registry in public mode. `useCmsSource` skips the admin request when this public context exists. `resolvePublishedPuckPage` reads only the pinned `InformationPageRevision` for a published, approved, nonfuture `InformationDocument`; it never reads `workingData`. It resolves references through `resolvePuckCmsSources(..., { mode: "public" })`. A public test route exists only when `HOMYZ_ISOLATED_PREVIEW=1` and the database name is `homyz_puck_phase12`.

The isolated fixture script now creates one published test page with a pinned revision, referencing a published and a draft article. Its service assertion verified that only the published article appears in the resolved public page data. Existing six isolated drafts, normalized Information models, and their record IDs remain in use. Existing public Information routes and 74 source documents were not changed.

## Data flow

Admin editor/preview → authenticated admin Puck API → Information tables → shared Puck components.

Isolated public fixture → published document and pinned revision → public filtered server resolver → `CmsResolutionProvider` → shared Puck components. The public client branch does not request the admin Puck API.

## Selector functionality matrix

| Type | Current control | Remaining gap |
| --- | --- | --- |
| Article, policy, document | Paginated search, manual selection, status badges, ordering, remove | Full filter controls, keyboard testing, and selected detail preview |
| Category, subcategory | Paginated category search and parent selection | Hierarchy browsing and empty category browser checks |
| FAQ | Paginated search, multi selection and order | Translation publication workflow and full browser checks |
| Navigation | Paginated record search and placement source | Group picker and complete link validation UI |
| Media | Existing Phase 1.4 picker | Phase 1.5.1 regression browser check |
| Related content | Existing relation source | Full relation selector and lifecycle browser check |

## Component functionality

The complete 70 component inventory is in `HOMYZ_PUCK_PHASE_1_5_REPORT.md`. The 21 source capable components use the same registry across editor, preview, and isolated public fixture. The remaining blocks retain their existing presentation or search behavior. Public rendering of all 70 blocks was not individually verified.

## Verification

- Isolated fixture script: **PASS**. Six draft IDs remained stable. Public fixture document: `cmxyhb8u5000jcnasrh890mt1`. Public resolution returned one published article and excluded the referenced draft article. Six source admin resolution measured **149.6 ms** and **3,752 bytes** in this run.
- TypeScript: **PASS** (`npx tsc --noEmit --pretty false`). Targeted ESLint: **PASS**.
- Prior Phase 1.5 registry/media suite: **13/13 PASS**; prior isolated production build: **PASS**. These have not yet been rerun after the Phase 1.5.1 changes.
- The new public route browser response, unauthenticated admin endpoint denial, responsive and RTL screenshots, query counts, API request counts, and 100/500/1,000 record performance benchmarks have not yet been verified.
- An unauthenticated POST to `/api/v1/admin/information/puck-data` returned **401**. The unauthenticated isolated public fixture request returned **500** because a concurrent Page Settings change queried a `PageSettings` table absent from the isolated database. Its new migration currently references enum types without creating them, so it was not applied. Public browser verification is therefore **failed/pending**, despite the service-level content filter passing.
- `git diff --check` passed after whitespace cleanup. A repeat full TypeScript check was started after the concurrent Page Settings edits; its final result was not yet available at the time of this report update.

## Database integrity and safety

The fixture script checks the database URL is localhost port 5439, database `homyz_puck_phase12`, before writes. It creates and publishes only its named isolated fixture. No canonical Information page or prior sample Puck draft was published. The public fixture route is disabled outside the isolated preview configuration.

## Modified Phase 1.5.1 files

`components/page-builder/components/cms-resolution-context.tsx`, `components/page-builder/components/use-cms-source.ts`, `components/page-builder/renderer/puck-public-client.tsx`, `services/information-puck-public.service.ts`, `app/puck-public-fixture/[id]/page.tsx`, `scripts/verify-puck-phase15-isolated.ts`, this report.

## Remaining limitations

The requested full selector UI, end-to-end browser workflow, public cache invalidation, N+1/query benchmark, source lifecycle checks, RTL and responsive public verification, and final regression build remain open. Phase 1.5 is **not complete**.
