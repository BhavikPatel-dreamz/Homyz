# Homyz information system foundation

## Scope and safety

Phase 2 adds a database-owned, published-only information layer for Help Center content, hosting resources, policy pages, footer destinations, and future marketing/informational landing pages. It does not replace or mutate the existing `CmsContent` system, its media records, footer configuration, static-page payloads, or publication workflow.

The Phase 1 audit (`docs/HOMYZ_STATIC_PAGES_AUDIT.md`) established that the original 74 client documents are not in this repository. Consequently, this change contains no invented legal, policy, help, or marketing copy. No fixture is public, and no footer links were changed.

## Research input

The layout primitives were informed by public Airbnb patterns: a topic-oriented [Help Center](https://www.airbnb.com/help), a searchable and editorially grouped [hosting resources page](https://www.airbnb.com/resources/hosting-homes), and article-level breadcrumbs, timestamps, and navigation shown on a [public help article](https://www.airbnb.com/help/article/2908). Homyz uses its existing header, footer, branding, spacing, and controls rather than copying Airbnb assets or text.

## Data model and migration

`prisma/migrations/20261211120000_information_content_foundation/migration.sql` is additive and has **not** been applied. It introduces:

- `InformationCategory` plus translated category records for ordered top-level and nested topics.
- `InformationDocument`, translated document records, structured sections, category assignments, related-document edges, navigation items, and FAQ records.
- Policy provenance and governance: source document number/filename/checksum/version, original storage path, effective/updated dates, approval state, jurisdiction, and prior-version relationship.
- Download/source/embedded-image attachments. Media IDs intentionally use the established `CmsMediaAsset` contract without adding a reciprocal CMS relation or changing media upload behavior.
- Draft, review, published, and archived visibility states with publication timestamps. Database constraints require FAQ ownership and attachment storage/media location.

The public service always requires `PUBLISHED` plus `publishedAt <= now`; draft records cannot be reached through routes or APIs. Categories and documents use globally unique slugs, while nested routes verify category membership before serving an article, preserving unambiguous URLs.

## Public surfaces

The shared information components provide responsive hero/search, cards, breadcrumbs, rich text (headings, paragraphs, lists, tables, accordions), FAQs, related cards, TOC, downloads, and empty states. Their content is taken from database records; no new page-specific content is hardcoded. They use `AppHeader`, `Footer`, `FooterProvider` through the application shell, `Container`, and the existing language provider. Arabic selections render the information shell RTL even though the legacy global provider continues to keep old screens LTR.

| Route/API | Behaviour |
| --- | --- |
| `/help` | Uses a published `help` landing when available; otherwise preserves the existing Help screen. |
| `/help/[category]`, `/help/[category]/[article]` | Published category/article only; otherwise 404. |
| `/hosting-resources` | Uses its published information landing, or safely falls back to an existing published CMS static page at the same URL. |
| `/hosting-resources/[category]/[article]` | Published host/public resource articles only. |
| `/policies`, `/policies/[slug]` | Published policies only; an empty policy center is not exposed. |
| `/api/v1/information/search` | Published, capped title/excerpt search. |
| `/api/v1/information/categories/[slug]`, `/documents/[slug]` | Published-only public JSON. |

React request caching is used for public repository reads. A future publishing/admin mutation must invalidate the associated route/tag; no write API was introduced in this phase so that the current CMS publishing flow remains untouched.

## DOCX preparation/import

Run a dry run (the default):

```bash
pnpm run information:import --manifest path/to/manifest.json
```

Add `--commit` only after review. The importer parses DOCX headings, paragraphs, lists, tables and extracts embedded images; calculates SHA-256 checksums; validates manifest category/audience/version metadata; preserves source DOCX/media under `var/information-source`; and creates **DRAFT** records only. An unchanged checksum is skipped, while a changed source with the same declared number/version is rejected. `--report path.json` writes an import report. The empty example manifest at `scripts/fixtures/information/manifest.example.json` deliberately contains no substitute documents.

The importer does not upload assets to public CMS media or publish documents. Reviewers can later attach approved media through the existing media workflow and move content through an explicit publishing workflow.

## Validation performed

- `pnpm exec prisma format && pnpm exec prisma validate` — passed.
- `pnpm exec prisma generate` — passed; generated client updated locally.
- `pnpm exec tsc --noEmit --pretty false` — passed.
- `pnpm exec tsx --test __tests__/information-foundation.test.ts` — 2 passing tests.
- `pnpm run information:import --manifest scripts/fixtures/information/manifest.example.json` — clean dry run, zero documents/errors.
- `git diff --check` — passed.

No migration, seed, fixture write, import commit, publication, footer update, or production database command was run. An existing local Next development process returned HTTP 500 for `/help` before page rendering, so no truthful browser screenshot could be captured. The schema/type/test checks above are the available verification; visual capture should be rerun once the local runtime dependency is healthy and approved test content exists in an isolated database.

## Changed files

- `prisma/schema.prisma`
- `prisma/migrations/20261211120000_information_content_foundation/migration.sql`
- `services/information-public.service.ts`
- `lib/information/content.ts`
- `components/information/information-pages.tsx`
- `app/help/page.tsx`, `app/help/[category]/**`
- `app/hosting-resources/**`, `app/policies/**`
- `app/api/v1/information/**`
- `scripts/import-information-docx.ts`, `scripts/fixtures/information/manifest.example.json`
- `__tests__/information-foundation.test.ts`, `package.json`

Existing worktree deletions and the Phase 1 audit file were not altered by this phase.
