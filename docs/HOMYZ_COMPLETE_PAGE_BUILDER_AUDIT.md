# Homyz Complete Page Builder Audit

- **Audit date:** 2026-12-22
- **Repository baseline:** detached `HEAD` at `8de161ad43e07ab1fc1d5c2a6a7a43d423ee477c` (`optimize homepage loading and add support footer phase 1 audit`)
- **Working tree:** clean at start; at completion, only this new report is untracked
- **Scope:** repository, read-only database inspection, existing local rendered-page artifacts, and safe read-only HTTP checks. This audit made no application, schema, content, or source-document edits. The only intended repository addition is this report.

## 1. Executive Summary

**Yes. Homyz can become a professional, reusable visual CMS page builder while retaining its current database architecture and URLs.** `InformationDocument`, translations, sections, categories, FAQs, relations, navigation, attachments, media assets, and the existing publication permissions already provide a strong content foundation. A new content system or Puck dependency is not required.

The current editor is a long modal form with a saved-draft iframe. It can change common article text, add and reorder rich-text sections, select images, assign categories and related documents, and manage separate FAQ/navigation/category tabs. It is not yet a general page builder: route templates and many visible page components are hardcoded, section configuration is not editable, and several current editor actions do not round-trip correctly.

The first implementation work should address publication isolation and data integrity before adding drag-and-drop. The most consequential findings are:

- Saving an edit to an already published Information document changes the live rows in place. The document remains published and approved, so edits can be public before review.
- Removing a section in the editor does not delete the persisted section. It reappears in public rendering after save/reopen.
- The UI presents imported English source documents as protected, but the document update endpoint accepts changes to their English title and sections. The 74 source files and stored checksums currently match; the application guard does not protect their content.
- Preview links for nine published landing-page slugs fall back to the Help Center preview, showing the wrong document. All existing previews show saved server state, not unsaved canvas edits.
- Media deletion and usage checks track legacy CMS references, but Information documents refer to media by plain IDs without a foreign key or usage record. Deleting a referenced asset can break an information page.
- Locale switching discards unsaved editor changes. Accordion editing is not functional, while list/table editing flattens their structure.

There are no verified orphaned current hero/section media IDs or self-relations in the inspected database. All 74 source-backed database documents have an existing local source file and matching SHA-256 checksum. The data is present and provenance is intact today; the editor and media workflows need stronger guards to keep it intact.

**Recommended direction:** retain the existing Information CMS tables and route contracts, add immutable revision/published-snapshot support, define a small typed component registry per template, and build a shared renderer used by public pages, previews, and an eventual full-screen editor canvas. Keep dynamic content as references to existing document/category/FAQ records. Defer Puck unless a short prototype later proves its canvas provides enough value to justify a JSON adapter and custom workflow integration.

## 2. Scope and Verification Method

The audit inspected the checked-out implementation rather than treating prior phase reports as authoritative. It reviewed the admin editor and APIs, services, public and preview renderers, schema/migrations, media and footer systems, imports, i18n, tests, and the source-document manifest. Database counts and source checksums were queried in a read-only transaction with a 5-second statement timeout. Public HTTP requests were GET-only.

Existing screenshots were visually inspected from `artifacts/phase14-3-screenshots/` and `artifacts/phase15-1-screenshots/`. Their file timestamps are 2026-12-22, but they were already in the workspace and were not recaptured for this audit. The local Next development server returned HTTP 200 for `/help` and `/policies`; these are development-server observations, not production performance measurements.

Status terms in this report:

- **Implemented and verified:** exercised by a safe check in this audit.
- **Partially implemented:** some paths work, but scope or lifecycle is incomplete.
- **Hardcoded:** rendered by application code rather than editable content records.
- **Broken:** the observed action does not produce the expected persisted or rendered result.
- **Not verified:** source code or an isolated write test did not establish runtime behavior.
- **Not applicable:** not part of the current model or route.

## 3. Current Architecture

Homyz has two separate content systems. The Information CMS is additive and does not replace generic `CmsContent`. The shared CMS media library is used by both, but its usage tracking is built around the legacy CMS version/reference model.

```mermaid
flowchart LR
  subgraph Legacy[Versioned general CMS]
    C[CmsContent identity / locale]
    V[CmsContentVersion JSON payload]
    P[CmsPublication]
    M[CmsMediaAsset]
    MR[CmsMediaReference]
    C --> V
    C --> P
    P --> V
    V --> MR
    MR --> M
  end

  subgraph Info[Information CMS]
    D[InformationDocument identity / route / status]
    DT[Document translations]
    S[InformationSection / kind / config]
    ST[Section translations / JSON blocks]
    DC[Document-category join]
    R[Related-document relations]
    F[FAQs and translations]
    A[Attachments]
    N[Navigation and translations]
    CAT[Categories and translations]
    D --> DT
    D --> S
    S --> ST
    D --> DC
    CAT --> DC
    D --> R
    D --> F
    CAT --> F
    D --> A
    D --> N
    CAT --> N
  end

  M -. "plain string media IDs; no Information FK/reference row" .- D
  M -. "plain string media IDs" .- S
```

The public Help, Hosting Resources, and Policy routes use the Information CMS. A subset of company/support pages also use Information documents. Generic static pages, including some footer destinations, continue to use `CmsContent`. The global footer itself remains a versioned `CmsContent` item. Information navigation items are a separate Information CMS feature.

There is no database-owned page-template table or component registry. `InformationDocument.kind` has only `LANDING`, `ARTICLE`, and `POLICY`; route-to-renderer selection lives in Next route files and React components. `InformationSection.kind` has five enum values, but public section rendering currently reads heading/content/image and does not branch on kind. Some landing-page appearance and action configuration is read from untyped `metadata` JSON by slug-specific components; the editor does not expose those settings.

## 4. Relevant File Inventory

### Admin, services, validation, and API

- Admin route and UI: `app/(protected)/admin/information/page.tsx`, `components/admin/information/information-management-client.tsx` (3,425 lines).
- Core admin/read services: `services/information-admin.service.ts`, `services/information-public.service.ts`.
- Structured block validation and URL safety: `lib/information/content.ts`.
- Admin API: `app/api/v1/admin/information/route.ts`, `[id]/route.ts`, `[id]/workflow/route.ts`, `[id]/duplicate/route.ts`, `reorder/route.ts`, `translations/route.ts`, `navigation-preview/route.ts`.
- Public API: `app/api/v1/information/categories/[slug]/route.ts`, `discovery/route.ts`, `documents/[slug]/route.ts`, `navigation/route.ts`, `search/route.ts`.
- Admin access uses `CMS_VIEW`, `CMS_CREATE`, `CMS_EDIT`, `CMS_PUBLISH`, `CMS_UNPUBLISH`, and `CMS_PREVIEW` checks in the admin route files.

### Public and preview rendering

- Shared Information views: `components/information/information-pages.tsx`, `support-pages.tsx`, `hosting-resource-pages.tsx`, `host-landing-page.tsx`, `company-program-pages.tsx`, `editorial-landing-page.tsx`, `information-navigation-bar.tsx`.
- Public route families: `app/help/**`, `app/hosting-resources/**`, `app/policies/**`; direct routes include `app/about/page.tsx`, `become-a-host/page.tsx`, `cancellation-policy/page.tsx`, `contact-support/page.tsx`, `giftcards/page.tsx`, `hosting/page.tsx`, `how-it-works/page.tsx`, `payments-and-fees/page.tsx`, `referrals/page.tsx`, `safety/page.tsx`, and `stayelite/page.tsx`.
- `app/[slug]/page.tsx` handles seven additional Information landings through a hardcoded `editorialSlugs` set, then uses legacy CMS content for other static slugs.
- Protected preview routes exist under `app/(protected)/admin/information-preview/` for Help, Hosting Resources, Policies, About, Become a Host, Cancellation and Refunds, Contact Support, How It Works, Payments and Fees, Referrals, StayElite, Trust and Safety, and navigation.

### Database, migrations, i18n, media, footer, and tests

- Schema: `prisma/schema.prisma` (`CmsContent` around line 2209; Information models around 2357–2579).
- Information migrations: `prisma/migrations/20261211120000_information_content_foundation/migration.sql` and `20261217120000_admin_information_management/migration.sql`.
- Legacy CMS foundation: `prisma/migrations/20261016120000_cms_foundation/migration.sql`.
- Content import/structure: `scripts/import-information-docx.ts`, `scripts/structure-imported-information.ts`, `scripts/fixtures/information/client-documents.manifest.json`, `private/client-documents/`.
- Media library: `services/cms-media.service.ts`, `app/api/v1/admin/cms/media/**`, `components/admin/cms/cms-media-picker-modal.tsx`.
- Footer and global CMS: `services/cms-footer.service.ts`, `lib/cms/footer-config.ts`, `components/admin/cms/footer-management-client.tsx`, `services/cms-public.service.ts`.
- Locale direction and supported UI locales: `lib/i18n/config.ts`, `components/information/use-localized-information.ts`.
- Relevant tests: `__tests__/information-foundation.test.ts`, `__tests__/information-foundation.integration.test.ts`, `__tests__/information-admin.integration.test.ts`, `__tests__/cms-footer-management.test.ts`.

## 5. Page and Route Inventory

All Information pages are edited in `/admin/information`. Documents open in a modal editor. The route-specific preview path is derived in `resolvePreviewPath()` in `components/admin/information/information-management-client.tsx`.

| Information content | Public URL / template | Admin preview | Data and current management |
|---|---|---|---|
| Help Center landing | `/help`; Information landing when published, otherwise legacy `HelpClient` | `/admin/information-preview/help` | Landing title/summary/hero/sections in document; categories, featured articles, FAQs and navigation are separate records; search and Contact Support CTA are partly fixed in renderer. |
| Guest Help and Host Help | `/help?audience=guest` / `?audience=host`; same landing and category templates filtered by audience | Help preview with `audience` query | Audience is a route/query filter. Many card labels and layout elements remain renderer-owned. |
| Help categories and subcategories | `/help/[category]` | `/admin/information-preview/help/[category]` | Category tree, category-document joins, category FAQs, translated labels. |
| Help articles | `/help/[category]/[article]` | `/admin/information-preview/help/[category]/[article]` | Published `ARTICLE` with GUEST/PUBLIC audience, first assigned category in route; title, excerpt, sections, FAQs, related docs and attachments. |
| Hosting Resources landing | `/hosting-resources` | `/admin/information-preview/hosting-resources` | Landing document plus hardcoded template whose hero/card configuration is partly read from `metadata`. |
| Hosting resource categories and articles | `/hosting-resources/[category]`, `/hosting-resources/[category]/[article]` | Matching preview route family | HOST/PUBLIC category and `ARTICLE` records; relationships and content are DB-driven, layout/configuration is partly fixed. |
| Help and resource search | `/help/search`, `/hosting-resources/search` | Matching preview search routes | Search API reads published documents/sections; query UI, labels and result layout are application components. |
| Policy Center | `/policies` | `/admin/information-preview/policies` | `POLICY` listing with 53 published policy documents. |
| Policy / terms documents | `/policies/[slug]` | `/admin/information-preview/policies/[slug]` | Published Information `POLICY`; generic legacy URLs such as `/terms`, `/privacy`, and `/cookies` are separately served as `STATIC_PAGE` CMS records where configured. |
| Company/support landing documents | 20 published landing documents; URL mappings listed below | Only 11 slugs have a matching preview route; the other nine incorrectly resolve to Help preview | Landing content is in `InformationDocument`; visual template, some actions, and metadata-configured layouts remain in slug-specific React components. |
| Legacy static pages | `/<slug>` through `app/[slug]/page.tsx`, e.g. `/hosting-responsibly`, `/contact`, `/privacy`, `/terms`, `/cookies` | Legacy CMS admin detail/preview, not Information preview | `CmsContent` / version snapshots; separate editor and publication lifecycle. |

The 20 published Information landing mappings are:

| Information slug | Public route | Current renderer family | Preview result |
|---|---|---|---|
| `help` | `/help` | `InformationLandingPage` | Correct |
| `hosting-resources` | `/hosting-resources` | Hosting resource landing | Correct |
| `become-a-host` | `/become-a-host` | Host landing | Correct |
| `hosting` | `/hosting` | Host landing | Falls back to Help |
| `host-experiences` | `/host-experiences` | `EditorialLandingPage` via catch-all | Falls back to Help |
| `host-services` | `/host-services` | `EditorialLandingPage` via catch-all | Falls back to Help |
| `find-a-co-host` | `/find-a-co-host` | `EditorialLandingPage` via catch-all | Falls back to Help |
| `neighborhood-support` | `/neighborhood-support` | `EditorialLandingPage` via catch-all | Falls back to Help |
| `accessibility-support` | `/accessibility-support` | `EditorialLandingPage` via catch-all | Falls back to Help |
| `giftcards` | `/giftcards` | Direct Information page | Falls back to Help |
| `newsroom` | `/newsroom` | `EditorialLandingPage` via catch-all | Falls back to Help |
| `careers` | `/careers` | `EditorialLandingPage` via catch-all | Falls back to Help |
| `cancellation-and-refunds` | `/cancellation-policy` | Support landing | Correct preview at `/admin/information-preview/cancellation-and-refunds` |
| `payments-and-fees` | `/payments-and-fees` | Support landing | Correct |
| `trust-and-safety` | `/safety` | Support landing | Correct preview at `/admin/information-preview/trust-and-safety` |
| `contact-support` | `/contact-support` | Support landing | Correct |
| `about` | `/about` | Company/editorial landing | Correct |
| `how-it-works` | `/how-it-works` | Company/support landing | Correct |
| `stayelite` | `/stayelite` | Program landing | Correct |
| `referrals` | `/referrals` | Program landing | Correct |

The public route map is hardcoded in `informationDocumentHref()` (`services/information-public.service.ts:108–145`), while `/[slug]` has a separate hardcoded editorial slug set (`app/[slug]/page.tsx:16`). Draft copies `about-working-f9d0f6c5` and `help-working-7838e79c` have no stable public route mapping.

### Footer destinations

The current versioned footer configuration has 25 enabled destinations. The Information-backed paths are `/help`, `/safety`, `/accessibility-support`, `/cancellation-policy`, `/payments-and-fees`, `/neighborhood-support`, `/contact-support`, `/become-a-host`, `/host-experiences`, `/host-services`, `/hosting`, `/hosting-resources`, `/find-a-co-host`, `/newsroom`, `/careers`, `/about`, `/how-it-works`, `/stayelite`, `/referrals`, and `/giftcards`. `/hosting-responsibly`, `/contact`, `/privacy`, `/terms`, and `/cookies` resolve through the generic static-page CMS/catch-all. No footer destination without a route or backing CMS record was identified in the inspected current data. The footer is a separate owner/editor from Information navigation.

There are overlapping records between the two CMS systems for some route names. Explicit Information route handlers take precedence over the generic `app/[slug]` route, so a legacy CMS page with the same slug may be shadowed. This needs an ownership map before any future cleanup; it is not a reason to delete either record during this phase.

## 6. Database Architecture and Read-Only Counts

The schema contains a normalized Information core with JSON for section blocks and flexible metadata/config. There is no Information revision table, although `InformationDocument.previousPublishedVersionId` is a self-reference. No write to that pointer was found in the Information service; it does not provide a revision history by itself.

Counts from the configured database (read-only transaction):

| Model | Rows |
|---|---:|
| `CmsContent` | 65 |
| `CmsContentVersion` | 176 |
| `CmsMediaAsset` | 34 |
| `CmsMediaReference` | 73 |
| `CmsMediaVariant` | 90 |
| `InformationCategory` / translations | 24 / 48 |
| `InformationDocument` / translations | 130 / 135 |
| Document-category joins / document relations | 140 / 431 |
| `InformationSection` / translations | 589 / 589 |
| `InformationFaq` / translations | 118 / 118 |
| `InformationNavigationItem` / translations | 76 / 76 |
| `InformationAttachment` | 0 |

Document states are 20 published LANDING, 2 draft LANDING, 46 published ARTICLE, 9 draft ARTICLE, and 53 published POLICY. All published document rows in the count are approved. The 24 categories are published; 98 FAQs are published and 20 are drafts; all 76 navigation items are published.

Translation coverage is uneven: document translations are 130 English and 5 Arabic; section translations are 589 English and no Arabic; category translations are 24 English and 24 Arabic; FAQ translations are 118 English only; navigation translations are 76 English only. The page layout is shared in the schema, but Arabic article/FAQ/navigation copy is mostly absent. The exact-translation fallback in `information-public.service.ts:88–96` uses English when an Arabic translation is absent or not approved/published.

The manifest has 74 unique authoritative source-document numbers. The database has 74 source-backed documents; all 74 `sourceStoragePath` files exist locally and all 74 SHA-256 checksums match. The document directory contains one extra `(1)`-suffixed physical duplicate in addition to the 74 manifest entries; it is not a 75th manifest source. No imported file was changed by this audit.

Integrity observations:

- No current document/section hero image reference pointed at a missing media row in the read-only inspection; there were no self-document relations.
- Information media IDs (`heroMediaAssetId`, `imageMediaAssetId`, block `mediaAssetId`, attachment `mediaAssetId`) are strings without `CmsMediaAsset` relations/FKs. Current cleanliness does not prevent future dangling IDs.
- Document/category/section and relation ordering uses `displayOrder`; some public lists order only by that value. There is no uniqueness constraint or consistent secondary key for equal order values.
- Hard deletion cascades document children and category joins/FAQs. The current UI uses archive/restore for Information records, which is safer than destructive deletion.
- `metadata` and section `config` are JSON without component-specific Zod schemas. Blocks are schema-validated, but arbitrary unknown component configs are not a typed editor contract.

## 7. Current Editor and Component Management

The Information workspace has Overview, Content, Categories, FAQs, Navigation, Translations, and Review tabs. A document opens in a very long modal with a left form and right approval/iframe column. It shows internal section keys and numeric order fields. Section cards are all expanded and cannot be collapsed or duplicated. Sections and blocks have Move Up/Move Down controls instead of drag-and-drop. Blocks cannot be duplicated. There is no undo/redo or autosave.

| Visible element | Current data source | Admin control | Rendering/control status |
|---|---|---|---|
| Header, brand shell, global footer | Application shell and separate versioned footer CMS | Separate footer/CMS admin | Shared application UI, outside the page editor; footer has its own version workflow. |
| Landing title, excerpt, hero title/description, hero image | Document translation and `heroMediaAssetId` | Basics, SEO/advanced, media picker | Editable; route-specific hero layout and labels remain code-owned. |
| Section heading, rich text, section image | `InformationSection` and locale translation | Add/remove/reorder, media picker, block editor | Partially editable; `kind`/`config` not meaningfully handled. Removal currently does not persist (F-02). |
| Paragraph and heading blocks | Section JSON | Text area and add buttons | Editable as plain text; no inline bold/italic/link editor. |
| List and table blocks | Section JSON | Single text area | Add and edit are lossy for nested lists, cell structure and formatting. |
| Accordion blocks | Section JSON | Text area is displayed | Broken: the editor changes an unused `content` property, not accordion `items`. |
| Images in rich text | Block `mediaAssetId` and shared media library | Image selector; alt and caption fields | Available, but media usage/deletion safeguards do not include Information references. |
| Dynamic category cards | Categories and document-category joins | Category tab, document assignment | Content-driven, while card layout/count/labels are template code. |
| Featured articles | Published article records and `featured` flag | Document editor/list | Selection is a flag and dynamic query, not a reusable, page-specific component selector. |
| Related articles/resources | `InformationDocumentRelation` | Existing-document checkbox list | Editable but selector is not searchable and can become a long list. |
| FAQs | FAQ and FAQ translation rows | FAQ tab; relation to document/category | CRUD and ordering exist; no separate FAQ translation publication state. |
| Search bar | Public search endpoint | None | Dynamic query, fixed placement and presentation. |
| Navigation chips/menus | `InformationNavigationItem` | Navigation tab and placement | DB-driven labels/targets/order; global footer remains a separate CMS. |
| Support CTA/actions and landing variants | Mostly React constants and some `document.metadata` | Not in document form | Partly hardcoded/uneditable; metadata JSON is not exposed as a validated form. |
| SEO title/description | Translation columns | Advanced settings | Stored by editor, but Information public metadata paths do not consume these values (F-07). |
| Attachments/downloads | `InformationAttachment` model | No Information attachment editor found | Model and public rendering exist; current database has 0 rows. |

Current safeguards include a close confirmation, a `beforeunload` warning, validation messages, explicit Save Draft, and a protected preview permission. The preview iframe clearly says it shows the last saved draft. Locale switching resets from the server detail object without asking to preserve dirty edits, so the unsaved warning does not cover that path.

### Functional status summary

| Functionality | Classification | Basis |
|---|---|---|
| Public draft filtering | Implemented and verified for one draft API path | Public API returned 404 for a known draft; code applies published/approved/time filters. |
| Preview permission | Implemented and verified for one route | Unauthenticated request redirected with 307; preview pages call `CMS_PREVIEW`. |
| Create draft and save common document fields | Partially implemented | Create/update code and validation exist; isolated write/reopen flow was not run. |
| Edit a published document safely | Broken | In-place writes leave the same row publicly published. |
| Add and reorder sections | Partially implemented | Local reorder and upsert paths exist; persistence was not browser-tested. |
| Remove a section | Broken | Omitted section is never deleted by update service. |
| Duplicate a document | Partially implemented | Draft-copy endpoint exists; write verification was not run. |
| Duplicate section/block, undo/redo, autosave | Missing | No controls or state/history implementation found. |
| Paragraph/heading editing | Partially implemented | Plain text editor works by schema shape; inline formatting controls absent. |
| List/table editing | Partially implemented / lossy | Single text area rebuilds simple structures and discards nested or cell formatting. |
| Accordion editing | Broken | Editor changes data the renderer does not read. |
| Categories, FAQs, navigation CRUD | Partially implemented | Separate admin tabs and service endpoints exist; full write/reopen and translation lifecycle were not verified. |
| Search and featured content | Partially implemented | Search and featured queries are dynamic; layout, selection model, and management are limited. |
| Media picker | Partially implemented | Existing library can select assets; Information references are not included in usage/delete safeguards. |
| Arabic and future locale workflow | Partially implemented | Locale selection/fallback exists; content coverage and FAQ/navigation publication are incomplete. |
| Information SEO fields | Broken | Fields save, but public metadata paths do not consume them. |
| Revision restore and concurrent editing | Missing | No immutable Information revision or optimistic-lock workflow found. |
| Hard delete | Not applicable in current Information UI | Archive/restore is the implemented lifecycle; database cascades would remove related rows. |
| Shared public/preview/editor component rendering | Partially implemented | Some shared React view components exist, but template/preview registries and unsaved canvas parity do not. |

Category assignment, FAQ/document attachment, related-resource assignment, and navigation targets are manually selected today. Featured articles are driven by a document `featured` flag and the public query; category/article listings otherwise come from published records and assigned category relations. This distinction is not consistently visible to authors in the current UI.

## 8. Data Flow and Publication Lifecycle

| Lifecycle step | Implementation | Audit assessment |
|---|---|---|
| Database → API | Prisma Information tables; public reads filter published records; admin GET endpoints use `CMS_VIEW`. | Read paths are clear and separate from legacy CMS. Public document filter requires `PUBLISHED`, `APPROVED`, and `publishedAt <= now` (`information-public.service.ts:56–62`). |
| API → editor state | `InformationManagementClient` fetches summary, documents, categories, FAQs, navigation, review, and optionally translation dashboard. | Correctly permission-gated but performs a large set of requests on each filter/tab change, including a full review audit. |
| Validation | Zod schemas validate slugs, content block JSON, IDs and some safe URLs. | Structured text is constrained and React-rendered; no arbitrary HTML editor was found. Metadata and component configs remain untyped. |
| Save draft | POST creates a `DRAFT`; PUT updates the existing document and translation/section rows in one transaction. | Draft creation/update is implemented. PUT does not create an immutable version, compare an editor revision, or isolate published content. Missing sections are not deleted. |
| Preview | Protected server pages call `informationReviewService`; editor uses an iframe with locale/device controls. | Saved DB state only; public/preview share some view components but route coverage and slug mapping are incomplete. Device iframe widths are constrained by the side panel, so tablet preview is not a full 768px canvas. |
| Review/approval | Workflow endpoint requires `CMS_EDIT` or `CMS_PUBLISH`; document approval checks unsupported source numbers. | State transitions and audit events exist. UI/API lifecycle is not a version lifecycle. |
| Publish/unpublish/archive | Publish requires review and approval for documents; archive removes content from public queries; restore returns it to draft. | Safe at transition time. Editing a published row bypasses this separation because the update endpoint leaves its publication status in place. |
| Cache/public render | Information pages are dynamic DB reads; public routes use the shared service and public API. | No Information-specific invalidation call was found. Current dynamic route reads avoid a stale static page cache, but there is no measured production cache strategy. |

Read-only runtime checks against the running local server: `/help` and `/policies` returned HTTP 200; the public document API returned HTTP 404 for existing draft `about-working-f9d0f6c5`; the protected Help preview returned HTTP 307 with no session. These checks verify only those specific paths in this local development instance.

## 9. Confirmed Findings

### F-01 — Editing a published document changes live content before review

- **Severity:** High
- **Affected files:** `services/information-admin.service.ts:457–500`; `app/api/v1/admin/information/[id]/route.ts:25–33`; public filter at `services/information-public.service.ts:56–62`.
- **Affected pages/components:** All published Information landings, articles, and policies.
- **Current behavior:** PUT writes translated fields and sections onto the same document. It does not move the document out of `PUBLISHED`, clear approval, or create a draft snapshot. Public readers load those same rows.
- **Expected behavior:** Published revision remains immutable and public until a separately reviewed revision is approved and published.
- **Root cause:** The Information model has no revision snapshots or published-revision pointer; `updateDocument()` mutates current tables in place. `updatedAt` is selected but not used for an optimistic-lock check.
- **Recommendation:** Add an append-only revision/snapshot model and a published revision pointer. Save edits as a separate working revision; atomically promote an approved revision. Add stale-editor detection and a regression test proving live output is unchanged before publish.
- **Dependencies:** Additive schema/service change; no URL or content migration required.
- **Evidence/status:** Confirmed by service code. The DB integration test that could write a safe isolated fixture was not run.

### F-02 — Removing a section in the editor does not remove it from the database

- **Severity:** High
- **Affected files:** Editor remove control `components/admin/information/information-management-client.tsx:1103–1112`; persistence `services/information-admin.service.ts:467–497`.
- **Affected pages/components:** Any Information document with sections.
- **Current behavior:** Remove filters the section out of local form state. `updateDocument()` only upserts sections in the submitted array and never deletes omitted rows. The old section remains public and returns when the document is reopened.
- **Expected behavior:** Explicitly removed sections disappear after save and remain absent after reopen/preview.
- **Root cause:** The service treats the submitted list as an upsert set, not a complete desired layout; it has no deletion/tombstone diff.
- **Recommendation:** Persist a transactional section diff with stable IDs and explicit delete semantics. Because section translations are shared across locales, show the impact on all languages before deleting a shared section. Add save/reopen coverage.
- **Dependencies:** Revision lifecycle and multilingual section behavior should be decided together.
- **Evidence/status:** Confirmed from editor and service paths; not written to the live database to reproduce.

### F-03 — Source-protected English content can be overwritten through the document update API

- **Severity:** High
- **Affected files:** Editor source warning and editable fields `components/admin/information/information-management-client.tsx:935–963`; update path `services/information-admin.service.ts:457–500`; translation import guard `services/information-admin.service.ts:760–765`.
- **Affected pages/components:** All 74 imported source-backed documents.
- **Current behavior:** The UI says source provenance is locked, but its English title/translation/sections remain editable and the API update path has no `sourceDocumentNumber` guard. The separate translation import path blocks replacing English source content, showing that this protection is incomplete rather than universal.
- **Expected behavior:** The authoritative English source stays immutable; editorial adaptations are stored as an explicit, attributable derived revision or override.
- **Root cause:** Protection currently describes provenance fields, not content writes. The update endpoint accepts the same mutation schema for source and non-source records.
- **Recommendation:** Enforce source-content policy server-side. Keep source snapshot/checksum immutable, and make any editorial adaptation a derived record/revision with its source ID and author. Add direct API tests for source-backed English updates.
- **Dependencies:** Revision and source-override design.
- **Evidence/status:** Confirmed by API/service code. All 74 stored source files and hashes match now; no source file was changed.

### F-04 — Several landing-page previews point to the Help Center instead of the selected page

- **Severity:** High
- **Affected files:** `components/admin/information/information-management-client.tsx:307–319,402–419`; preview files under `app/(protected)/admin/information-preview/`.
- **Affected pages/components:** `/hosting`, `/host-experiences`, `/host-services`, `/find-a-co-host`, `/neighborhood-support`, `/accessibility-support`, `/giftcards`, `/newsroom`, `/careers`.
- **Current behavior:** These published landing slugs are absent from `LANDING_PREVIEW_SLUGS`; `resolvePreviewPath()` silently returns `/admin/information-preview/help`. That page loads the document with slug `help`, not the selected landing. Existing draft working-copy slugs also use the Help fallback.
- **Expected behavior:** Every Information landing preview renders its own saved draft with the corresponding public template.
- **Root cause:** Preview slug whitelist and preview route files are incomplete and separate from the public route mapping.
- **Recommendation:** Make route/template resolution a shared registry used by public and preview paths; remove the Help fallback and show a clear unsupported-template state until a route exists. Cover every registered slug.
- **Dependencies:** Shared template registry and renderer.
- **Evidence/status:** Confirmed from route mapping and preview page list. Preview access itself was confirmed protected by an unauthenticated HTTP 307.

### F-05 — Editor block operations lose or fail to edit supported block data

- **Severity:** Medium
- **Affected files:** `components/admin/information/information-management-client.tsx:440–503,524–645`; `lib/information/content.ts:3–28`.
- **Affected pages/components:** Rich-text sections and FAQs using list, table, accordion, or formatted inline content.
- **Current behavior:** Accordion text is flattened for display, but edits write a `content` property while public rendering reads `items`; the change is ineffective and validation strips unknown shape. Lists are rebuilt as flat text lines, losing nested children and inline attributes. Tables are serialized through tab/newline text. Inline bold/italic is not represented by the block schema.
- **Expected behavior:** Every editor operation preserves the structured representation and the saved public output matches what the author saw.
- **Root cause:** A general text area is being used to edit several structurally different JSON types.
- **Recommendation:** Use typed per-block editors with explicit item/cell controls, safe inline marks/links, remove/duplicate/move commands, and a single schema shared by editor and renderer.
- **Dependencies:** Component/block schema and automated round-trip tests.
- **Evidence/status:** Confirmed from code paths; browser write/refresh behavior not tested.

### F-06 — Most page layouts and section kinds are not managed by the page builder

- **Severity:** High
- **Affected files:** `prisma/schema.prisma:2394–2463`; `services/information-public.service.ts:177–215`; `components/information/information-pages.tsx`, `support-pages.tsx`, `hosting-resource-pages.tsx`, `host-landing-page.tsx`, `editorial-landing-page.tsx`.
- **Affected pages/components:** Help, Hosting Resources, support/company landings, article and policy pages.
- **Current behavior:** `InformationSection.kind` and `config` are returned, but shared renderers render the same heading/image/rich-text shape rather than dispatching by kind. Landing templates select fixed React structures by route/slug. Some actions/config are stored in `metadata`, but the editor does not edit them. Search, guest/host tabs, dynamic cards, support CTAs and several labels are code-owned.
- **Expected behavior:** Administrators can add, configure, reorder, hide, and localize allowed on-brand components for the selected template.
- **Root cause:** The DB section enum and JSON config are not connected to a component registry or template-specific field editor.
- **Recommendation:** Create a typed registry of approved components and validated props/config. Define allowed component sets by template and render the same registry in the editor, protected preview, and public page.
- **Dependencies:** Template registry, shared renderer, and revision model.
- **Evidence/status:** Confirmed by schema/service/render code; a registry is not present.

### F-07 — Language switching can discard unsaved edits

- **Severity:** Medium
- **Affected files:** `components/admin/information/information-management-client.tsx:797–823`.
- **Affected pages/components:** Document editor in every locale.
- **Current behavior:** `switchLocale()` reconstructs the form from `detail` and replaces `savedSnapshot`. If the form is dirty, the current locale edits disappear without a confirmation; `beforeunload` does not run because no page navigation occurs.
- **Expected behavior:** Preserve a per-locale dirty draft or ask before discarding it.
- **Root cause:** Locale changes replace component state rather than maintaining draft state keyed by locale.
- **Recommendation:** Store form snapshots per locale and keep shared structural edits separate; add explicit discard confirmation and a locale-switch regression test.
- **Dependencies:** Translation editing model.
- **Evidence/status:** Confirmed by code; not manually reproduced with a database write.

### F-08 — FAQ and navigation translations cannot use the translation publication workflow

- **Severity:** Medium
- **Affected files:** `services/information-admin.service.ts:789–808`; schema `prisma/schema.prisma:2519–2579`; public fallback `services/information-public.service.ts:88–96`.
- **Affected pages/components:** FAQ accordions, information navigation labels, Arabic help/resource experience.
- **Current behavior:** `transitionTranslation()` explicitly rejects FAQ and navigation translations because their tables have no metadata/status. Public translation selection only accepts exact non-English translations with `APPROVED` or `PUBLISHED` metadata, so newly imported FAQ/navigation Arabic rows cannot pass the workflow and are not publicly selected. The inspected DB has no Arabic FAQ or navigation translation rows.
- **Expected behavior:** Every locale-managed entity has a clear draft/review/published state and consistent English fallback.
- **Root cause:** Translation lifecycle is stored in JSON metadata only for some entity types; FAQ/navigation models have no corresponding status field.
- **Recommendation:** Add a consistent translation-state record/column or use parent-level approval semantics explicitly for FAQ/navigation. Keep one layout and localize field content, not page structure.
- **Dependencies:** Additive migration and translation UI/API changes.
- **Evidence/status:** Confirmed from code and read-only locale counts.

### F-09 — Media usage/deletion safeguards omit Information CMS references

- **Severity:** Medium
- **Affected files:** `prisma/schema.prisma:2394–2459,2531–2547`; `services/cms-media.service.ts:294–429,630–711`; `services/information-public.service.ts:147–155`.
- **Affected pages/components:** Hero images, section images, rich-text images, and attachments in Information pages.
- **Current behavior:** Information content stores plain media IDs. Media usage and delete logic is based on legacy `CmsMediaReference`, CMS payloads, and app settings, not Information document fields. Deleting an asset used only by an Information page can therefore evade the active-reference check; public resolution then produces no image.
- **Expected behavior:** The media library shows and protects every Information reference before archive or permanent delete.
- **Root cause:** No Information media FK/reference table or scan exists in the legacy media service.
- **Recommendation:** Add a shared media-reference index or query all Information fields/blocks before delete; surface page/locale usages and block deletion while published or draft references exist.
- **Dependencies:** Media integration changes. Current inspected Information references have no missing asset targets.
- **Evidence/status:** Confirmed from model and media service; failure scenario not induced.

### F-10 — Information SEO fields are stored but not used in public metadata

- **Severity:** Medium
- **Affected files:** `prisma/schema.prisma:2433–2448`; `services/information-admin.service.ts:136–147,446–472`; `services/information-public.service.ts:15,177–215`; route metadata, including `app/[slug]/page.tsx:23–35` and `app/help/page.tsx:10–12`.
- **Affected pages/components:** Information articles, policies, and landings.
- **Current behavior:** The editor persists `metaTitle` and `metaDescription`, but `documentView()` does not return these fields. Information route metadata uses generic route SEO or title/excerpt instead.
- **Expected behavior:** Each public route uses the approved locale's SEO title/description, safely falling back to visible content.
- **Root cause:** Database fields, view type, and route `generateMetadata()` do not share a complete Information metadata contract.
- **Recommendation:** Include metadata in the public view and use one shared metadata resolver for public routes and preview. Test locale-specific fallback.
- **Dependencies:** Shared renderer/route metadata work.
- **Evidence/status:** Confirmed by field/service/route inspection.

### F-11 — Information page lists and review reloads have avoidable scaling costs

- **Severity:** Medium
- **Affected files:** `services/information-admin.service.ts:359–394,810–840`; `components/admin/information/information-management-client.tsx:1880–1916`; `services/information-public.service.ts:310–359`.
- **Affected pages/components:** Admin Content, filters, Review, and public search.
- **Current behavior:** Document listing is capped at 250 by default (max 500), with no cursor/page controls in the UI. Every filter change fetches summary, all categories, FAQs, navigation, a full `reviewAudit()` scan, and the document list. Public body search scans section JSON text using `ILIKE` without a dedicated search index.
- **Expected behavior:** Filtered lists are paginated; review audit is loaded on demand; search remains responsive as imported content grows.
- **Root cause:** One all-workspace reload path and full-table review/search patterns.
- **Recommendation:** Add cursor pagination and scoped selectors, load Review only when selected, instrument query timings, and add a search index only after measured need. Do not infer production latency from this development instance.
- **Dependencies:** Admin API/UI changes and representative-scale profiling.
- **Evidence/status:** Query structure confirmed. Local development GETs returned 2.22s for `/help` and 5.77s for `/policies` during this audit; compilation and dev overhead make these unsuitable as production baselines.

### F-12 — Legacy CMS and Information CMS can both own similarly named routes

- **Severity:** Medium
- **Affected files:** `app/[slug]/page.tsx:16–43`; `services/information-public.service.ts:108–145`; `services/cms-public.service.ts`; `services/cms-footer.service.ts`.
- **Affected pages/components:** Company/support landings and static pages.
- **Current behavior:** Static pages use generic `CmsContent`; selected slugs are explicitly routed to `InformationDocument`; route choice is maintained in separate hardcoded lists. Some similarly named records exist in both systems, and the explicit Information route can shadow the legacy CMS record.
- **Expected behavior:** Every stable URL has one documented content owner and one preview/public template mapping while retaining existing URLs.
- **Root cause:** The new Information CMS was added alongside existing CMS by design, but no shared route-ownership registry was introduced.
- **Recommendation:** Build a read-only route ownership inventory and use a shared registry for public/preview/admin destinations. Preserve duplicate rows until ownership and references are reviewed; do not bulk-delete or rewrite.
- **Dependencies:** Route registry and migration plan only if a later content consolidation is approved.
- **Evidence/status:** Confirmed from code and current route/data inspection; current footer targets all resolve.

## 10. UI/UX and Visual Review

Reviewed existing project artifacts:

- `artifacts/phase14-3-screenshots/help-landing-desktop.png` shows an admin review preview, not the public browser shell. The page has a large hero/search area, guest/host cards, an isolated “Browse all guidance” text link, and a large vertical gap before the next content. A broken image icon appears at the top-left of the captured header.
- `artifacts/phase14-3-screenshots/help-landing-rtl-mobile.png` shows right-aligned English fallback mixed with Arabic search content. The English heading punctuation/order is visually awkward (`How can we ?help`), and the layout has a noticeable gap between hero and cards. This is evidence of the current preview/locale state, not proof every live Arabic page has the same content.
- `artifacts/phase15-1-screenshots/admin-editor-preview.png` shows a large two-column modal. The summary includes “Last Updated” and “Jurisdiction”, and the same source metadata appears again below the article title in the preview. Section-level structure is below the initial view, so frequent edits require scrolling.

Recommended visual direction for the product: a Homyz-owned hospitality design system with a clear editorial hierarchy, a consistent content width and spacing scale, curated guest/host entry cards, a small set of navigable topic cards, and a high-contrast support CTA. Keep article legal/source metadata in one intentional location. Use RTL-aware spacing and punctuation handling, not just right alignment; validate every component at phone/tablet/desktop widths. Add keyboard-accessible reordering, visible focus, readable contrast, image alt text, and responsive table handling.

## 11. Security, Accessibility, and Performance

- **Authorization:** admin page and APIs use explicit CMS permissions. Information preview pages call `requirePagePermission(CMS_PREVIEW)`. Unauthenticated local GET returned 307.
- **Unpublished exposure:** public document reads filter status, approval, and publication time; relation, FAQ, and navigation reads also filter their targets. A known draft returned 404 from the public document API. This is verified for the checked draft/API path; the database integration suite was not run.
- **Rich content/XSS:** block types are a discriminated Zod schema and rendered as React elements; no arbitrary HTML renderer was found. Inline URLs are restricted by `isSafeInformationHref()` before rendering. Navigation mutation validation uses the same safe destination policy. This is a positive existing design.
- **Concurrency/audit:** actions write audit events, but page edits have no immutable before/after snapshot or optimistic conflict check. Two admins can overwrite each other through last-write-wins updates.
- **Accessibility:** some form labels and status announcements exist, and mobile editor tabs are present. There is no drag-and-drop yet. Focus return/trap and full keyboard behavior were not comprehensively tested. Screenshot evidence shows an RTL mixed-language issue and a broken logo image in one captured preview.
- **Performance:** database indexes exist for common status/audience/order and relationship paths, but not for Information media references or full-text body search. Admin review scans all documents/sections/FAQs/navigation. No production profiler or representative load environment was available.
- **Responsive preview:** desktop/tablet/mobile choices exist, but an iframe inside a side panel with `max-w-full` cannot always reach the nominal 768px tablet viewport. This preview is useful for rough responsive checks, not a faithful full-width device viewport.

## 12. Existing Editor vs Custom Canvas vs Puck

| Criterion | A. Improve structured editor | B. Custom visual editor on existing model | C. Puck integration |
|---|---|---|---|
| Current data compatibility | Highest; form edits existing fields | High; registry maps to sections/config/relationships | Medium; needs adapter between Puck JSON and Information records/revisions |
| Visual canvas | Limited unless a canvas is added | Full control over canvas and Homyz chrome | Strong drag/drop canvas and configurable React fields |
| Dynamic CMS relationships | Existing service-native selectors | Native custom selectors and reference components | Custom external fields/adapters still required |
| Review/publish workflow | Existing workflow remains; must be fixed | Existing workflow can remain behind new revision layer | Puck does not replace Homyz review, approval, permissions, or versioning |
| Localization and RTL | Existing data/i18n can be improved | Custom locale-aware editor and renderer | Editor UI dictionary can be localized; content locale model remains Homyz work |
| Migration risk | Lowest | Low-to-medium if built on current tables | Medium; persistent page JSON and component schema need a mapping/migration strategy |
| Development/maintenance | Lowest initial cost; moderate UX ceiling | Highest custom build effort and most control | Lower canvas effort but adds package, adapter, CSS and upgrade compatibility |
| Long-term scale | Strong for controlled templates | Strongest fit for dynamic content and custom workflow | Strong for compositional page building if component props/data are mostly page-local |

Puck is an open-source React editor. Its official docs describe component configs/fields, a JSON data payload, external data fields, viewport support, permissions, and localization through its dictionary. Those features make it a plausible canvas engine, but they do not supply Homyz's document revisions, authoritative source protections, relation semantics, route mapping, or approval workflow. A Puck rollout would still require those Homyz-specific layers and an adapter. See [Puck overview](https://puckeditor.com/docs/editor/overview), [component configuration](https://puckeditor.com/docs/editor/components-and-fields/component-configuration), [Puck API](https://puckeditor.com/docs/editor/api-reference/components/puck), and [localization](https://puckeditor.com/docs/integrating-puck/localization).

**Recommendation:** Option B as the eventual editing experience, delivered incrementally through Option A's existing services and records. Build a custom canvas/outline/settings workspace with a small registry that renders the same approved components as the public site. This meets the requested full-screen layout and dynamic CMS needs without a new editor dependency. Reconsider Puck only if an isolated prototype demonstrates a material authoring benefit and the adapter/revision plan is accepted.

## 13. Proposed Target Architecture

```text
┌───────────────────────────────────────────────────────────────────────────────┐
│ Homyz page editor                                                             │
│ [Back] [Page title] [locale] [Desktop | Tablet | Mobile] [Save] [Review] ... │
├────────────────────┬───────────────────────────────────┬──────────────────────┤
│ Structure          │ Canvas                            │ Settings             │
│                    │                                   │                      │
│ + Add component    │ Shared InformationPageRenderer    │ Selected component   │
│ Hero               │ using current unsaved editor data │ validated fields     │
│ Search             │ with live viewport + locale       │ media/relationship   │
│ Topic cards        │                                   │ appearance presets   │
│ Featured content   │                                   │                      │
│ FAQ                │                                   │                      │
│ Support CTA        │                                   │                      │
└────────────────────┴───────────────────────────────────┴──────────────────────┘
```

### Responsibilities

1. **Identity and routing:** keep stable `InformationDocument.id`, `slug`, `kind`, and existing URL mappings. A route registry maps template+slug to public and protected preview route.
2. **Template/layout:** introduce a typed template key and allowed-component list. Keep page type-specific constraints (Help, resource center, policy, company/support landing) in the registry rather than arbitrary CSS/HTML.
3. **Content:** keep localized title/excerpt/hero fields and structured block content. Keep translations per language, with shared page structure unless a deliberate template variation is configured.
4. **Component configuration:** use stable component/section IDs, typed props, per-component Zod validation, safe link/media handling, and simple appearance presets. Do not store executable markup or JavaScript.
5. **Dynamic relationships:** store IDs/references to existing documents, categories, FAQs, and navigation records. Use searchable selectors and explicit “manual selection” versus “automatic query” rules.
6. **Localization:** keep shared structure and use existing translation rows for locale-specific strings. Give documents, sections, categories, FAQs, and navigation a consistent locale workflow. Fall back to English intentionally and label incomplete translations in admin.
7. **Global navigation/footer:** retain their current owners and workflows; expose them as separate editor areas/links, not copied into every page snapshot.
8. **SEO and publication:** resolve locale-aware metadata in one route helper. Create immutable revisions, optimistic concurrency tokens, and a published revision pointer so preview and public rendering select explicit snapshots.

### Proposed revision lifecycle and data shape

```mermaid
flowchart LR
  Edit[Editor working state] --> Validate[Template and component schemas]
  Validate --> Save[Create immutable draft revision]
  Save --> Preview[Shared renderer / protected unsaved preview]
  Save --> Review[Submit revision for review]
  Review --> Approve[Approve exact revision]
  Approve --> Publish[Atomically point document at published revision]
  Publish --> Public[Public route resolves published snapshot]
  Public --> Cache[Invalidate route/data tags]
```

Add an `InformationDocumentRevision` (name provisional) with document ID, monotonic revision number, parent revision, revision state, validated snapshot JSON, checksum, actor, timestamps, and change summary. Add `publishedRevisionId` (and optionally `workingRevisionId`) to the existing document identity. Snapshot JSON should contain only the page composition, locale content, and stable IDs for dynamic relations; the existing normalized category, FAQ, relation, navigation, and media records remain authoritative. Backfill one baseline published revision for each current published document and a draft revision for each current draft. Keep the existing document slug and all public URLs. This is an additive migration; do not rewrite or discard the existing source documents.

The public renderer, preview renderer, and editor canvas should consume the same normalized view model and component registry. The editor canvas renders unsaved client state directly; a protected preview URL can render a saved revision. Public rendering resolves only the published revision. A compatibility adapter can read current Information rows during rollout and write new revisions before any route switches to revision reads.

## 14. Migration and Backward-Compatibility Requirements

No current-table replacement is needed. A future migration should be additive and phased:

1. Add revision table/pointers and typed template metadata while retaining all current fields and indexes.
2. Backfill snapshots from current Information rows in a dry-run report; compare source references, translation counts, media IDs, relations, and checksums.
3. Keep slugs, public route mappings, document/category IDs, footer links, source files, and media IDs stable.
4. Dual-read the existing row contract and revision snapshot behind a feature flag; compare rendered HTML/view data before switching each template family.
5. Switch public reads by route family only after parity checks; retain a rollback pointer to the previous published snapshot.
6. Do not consolidate legacy `CmsContent` or delete shadowed records as part of the page-builder rollout. Route ownership cleanup requires a separate approved inventory.

## 15. Prioritized Implementation Roadmap

### Phase 0 — Correctness and protection

- Add regression coverage for published edit isolation, section deletion, source-backed English mutation rejection, locale-switch dirty state, media-reference checks, and every landing preview route.
- Enforce source policy server-side before exposing more editing controls.
- Fix section removal as a transactional diff, block editor round-tripping, dirty locale handling, and wrong Help preview fallback.
- Add one stable route/template registry and ownership inventory; preserve all existing URLs.

### Phase 1 — Revision and publication foundation

- Add immutable revision records and a published-revision pointer with optimistic concurrency.
- Backfill 130 documents without changing source files or URL identities; validate the 74 source checksums again.
- Ensure approval is for a specific revision and public reads cannot observe a draft revision.
- Add robust rollback, audit before/after revision references, and route/tag invalidation.

### Phase 2 — Shared renderer and component registry

- Define approved components per template: Hero, Rich Text, Image/Text, Card Grid, Feature, Banner, CTA, Search, Category Grid, Featured Articles, FAQ, Related Resources, Navigation, Breadcrumbs, and Support Actions.
- Create typed config schemas and safe data selectors; decide which components are auto-generated vs manually selected.
- Use the same renderer and config definitions in public, preview, and editor canvas.

### Phase 3 — Full-screen editor workspace

- Build top toolbar, structure outline, canvas, and selected-component settings.
- Add keyboard-accessible reorder, duplicate, delete, undo/redo, and visible unsaved state. Add autosave only after revision and conflict handling work.
- Use real component renderers and responsive viewport sizes; support locale switching without losing state.
- Replace raw IDs/order values with friendly labels; place advanced route/provenance settings behind an advanced panel.

### Phase 4 — Relationships, media, and translations

- Add searchable category/article/FAQ/media selectors and show manual/automatic data source rules.
- Integrate Information media references into usage, archive/delete, and accessibility checks.
- Add per-locale status for FAQs/navigation and complete translation coverage reporting. Keep layout shared across locales.
- Wire metadata fields into public locale-aware route metadata.

### Phase 5 — Visual quality, QA, and gradual rollout

- Establish a Homyz component spacing/type/color system; fix RTL mixed-language punctuation and screenshot issues.
- Validate keyboard access, focus, contrast, mobile/tablet views, responsive images/tables, broken links, and route ownership.
- Use isolated database fixtures for save/reopen/reorder/duplicate/delete/translation/review/publish checks. Roll out by template family with revision rollback available.

## 16. Tests and Blockers

| Check | Result | Notes |
|---|---|---|
| `__tests__/information-foundation.test.ts` | **Pass: 3/3** | Structured block validation, safe URL checks, manifest parsing, and long source-heading preservation. Run directly with the existing local `tsx` binary. |
| ESLint on Information services, editor, renderers, and content schema | **Pass** | Direct local ESLint binary; no writes. |
| `prisma validate` | **Pass** | Direct local Prisma CLI; schema valid. |
| TypeScript check | **Blocked / not verified** | `tsc --noEmit --incremental false` reports syntax errors in generated `.next/dev/types/routes.d.ts` around line 823 and `.next/dev/types/validator.ts` around 6776. These are generated development artifacts; a clean source-only typecheck/build was not established. |
| Information DB integration suites | **Not run** | They require `INFORMATION_DB_TESTS=true`, create/delete fixture records, and the configured DB contains real CMS data. No isolated test database was established, so writes were avoided. |
| Save/edit/add/reorder/remove/duplicate/media/FAQ/translation/publication browser flow | **Not verified** | No write-based functional test was run against the current DB. Static findings above are not claims of successful end-to-end operation. |
| Public draft access | **Pass for one current draft** | GET `/api/v1/information/documents/about-working-f9d0f6c5` returned 404. |
| Preview authorization | **Pass for one route** | Unauthenticated GET `/admin/information-preview/help` returned 307. |
| Public route availability | **Pass for two local routes** | GET `/help` and `/policies` returned 200 on the running dev server. Response times include dev server behavior and are not production performance results. |

During the first check launch, `pnpm exec` unexpectedly started a package sync and Prisma `postinstall` in parallel. It logged `Packages: -3`; three Prisma client generations completed, and one concurrent generation hit an `EEXIST` directory-creation race. The checks were stopped and rerun through direct local binaries where possible. `git status` remained clean after this event. The generated client output is ignored by Git; no tracked application or schema files changed. This is recorded because the package runner did more than a read-only check.

## 17. Final Answer

**Can Homyz transform the existing structured editor into a complete, professional, reusable visual CMS page builder without replacing the current database architecture or adding unnecessary dependencies? Yes.** The current Information schema already has the core entities and stable routes needed. Keep them, add revision isolation and typed component definitions, and build a custom editor canvas against the existing public rendering system. Puck is optional and does not solve the current highest-risk workflow gaps.

Before broad visual editing begins, prioritize F-01 through F-04 and F-03's source guard, then establish revision snapshots and renderer/preview parity. Preserve the 74 source documents and all current URLs throughout. This report completes the audit phase; implementation should wait for review and approval.
