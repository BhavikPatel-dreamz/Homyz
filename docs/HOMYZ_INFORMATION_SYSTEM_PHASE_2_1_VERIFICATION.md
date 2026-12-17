# Homyz information system — Phase 2.1 verification

Verified on 2026-12-11. All writes and migrations described here used the disposable local PostgreSQL database `homyz_information_phase21_base` on `127.0.0.1:55432`; the configured remote database was never migrated, seeded, or written.

## HTTP 500 resolution

`GET /help` initially returned 500 with `TypeError: Cannot read properties of undefined (reading 'findFirst')`. The running development process had retained a Prisma client generated before the new `InformationDocument` delegate existed. This was not a content or remote-database failure.

`services/information-public.service.ts` now fails closed to the established Help Center/CMS fallback when the generated delegate is absent or the information tables are not yet deployed (`P2021`). It does not hide other database errors. The existing dev server subsequently returned **HTTP 200** for `/help`.

The review also found that the implemented search form linked to an unimplemented route. Added narrowly scoped `/help/search` and `/hosting-resources/search` pages, category-aware public result links, and category-aware related-article links. No CMS architecture was replaced.

## Migration status

- Full `prisma migrate deploy` against a blank isolated database stopped at the pre-existing `20260928150000_guest_dashboard_indexes` migration: PostgreSQL reported that relation `TripPhoto` does not exist.
- Because the migration engine cannot pass that earlier failure, the exact SQL from the pending Phase 2 migration (`20261211120000_information_content_foundation`) was applied as a controlled isolated-baseline verification. All DDL succeeded and PostgreSQL confirmed the five new primary information tables; it was not recorded as a successful full `migrate deploy` run.
- No historical migration was edited, and nothing was executed against production.

This full-chain ordering failure remains a release blocker: a clean environment cannot reach the pending migration through `migrate deploy` until the prior migration history is corrected through the normal release process.

## Database lifecycle and access control

`__tests__/information-foundation.integration.test.ts` passed against the isolated database. It created categories, a draft, published Help and Hosting Resource landings, guest and host articles, a related article, FAQ, and a metadata-only non-legal policy fixture. It verified:

- published database reads, rendered article sections, FAQ, related article and policy listing;
- search returns the published article and its category-aware route;
- draft content is absent from public service reads;
- test fixtures were never linked from the public footer.

HTTP checks against the isolated-server fixtures:

| Surface | Result |
| --- | --- |
| `/help`, guest category/article, `/help/search` | 200 |
| `/hosting-resources`, host category/article, host search | 200 |
| `/policies`, policy detail | 200 |
| draft page and `/api/v1/information/documents/phase21-fixture-draft` | 404 |
| published category and search APIs | 200 |

Rendered HTML contained the published fixture landing, article, FAQ, related article, and search result. The importer-created draft was additionally confirmed as 404 through document/category/search APIs.

## DOCX importer

Representative DOCX fixture results:

- Headings, paragraphs, hyperlinks, nested ordered/bullet lists, table and embedded image were parsed into five blocks plus one image.
- Default dry run: `validated`; explicit `--commit`: `created-draft`; repeated explicit commit: `skipped-idempotent`.
- A same-number/version document with a changed checksum was rejected.
- Import writes only `DRAFT` records and preserved source/media paths; its draft was not public.

The importer parser was corrected only where the test exposed missing hyperlink and nested-list preservation. No client documents were imported.

## Browser evidence and RTL

Actual Chrome captures of the repaired running Help Center:

- [Desktop](/media/drive/shihab/Homyz/docs/verification/phase-2-1-help-desktop.png)
- [Tablet](/media/drive/shihab/Homyz/docs/verification/phase-2-1-help-tablet.png)
- [Mobile](/media/drive/shihab/Homyz/docs/verification/phase-2-1-help-mobile.png)
- [Arabic mobile](/media/drive/shihab/Homyz/docs/verification/phase-2-1-help-ar-mobile.png)

The Arabic capture shows the existing language selection continuing to render Arabic Help content with RTL-friendly alignment. The information shell independently sets `dir="rtl"` for Arabic. No Arabic fixture was invented merely for verification.

The isolated route harness temporarily disabled Tailwind's CSS import after its copied-workspace cold compile stalled; this affected only the disposable harness, never the repository or the running app. Route/render assertions above are therefore HTTP/content assertions, while the captures show the actual styled runtime.

## Airbnb reference review

The reusable layouts support the relevant public patterns without copying content or assets: a search-led Help entry, topic cards, audience-specific hosting resources, breadcrumbs, article metadata, table of contents, FAQs and related reading. Airbnb's public Help Center itself uses search, role/audience choices, topics and top articles; its hosting resources page organizes editorial topics plus article search; its policy article uses breadcrumb hierarchy and document metadata. The Homyz primitives are appropriately structured for that professional, editorial model rather than a generic CMS page. [Airbnb Help Center](https://www.airbnb.com/help), [Airbnb Resource Center](https://www.airbnb.com/resources/hosting-homes), [Airbnb policy article](https://www.airbnb.com/help/article/2908)

## Regression and validation results

- `pnpm run typecheck` — passed.
- `pnpm exec prisma validate` — passed.
- Focused information lifecycle test — passed.
- Focused ESLint — no errors; three existing `no-img-element` warnings in the information component.
- CMS footer regression suite — 6/6 passed on isolated DB.
- Booking checkout regression suite — 5/5 passed.
- Auth error-message and host dashboard route checks — 3/3 passed.
- Existing `/help` legacy fallback — HTTP 200 after the fix.

The broader existing guest dashboard audit reported four stale source-expectation failures (receipt formatting, cancellation wording, and two empty-state strings). Those files are outside this phase and were not changed. A first CMS test invocation also lacked an explicit `DATABASE_URL`; rerunning it against the isolated database passed 6/6.

## Remaining blocker and verdict

**NOT READY for Phase 3.** The Phase 2 information migration is valid and verified in isolation, but the pre-existing migration-chain failure must be resolved and re-verified through clean `prisma migrate deploy` before a production-safe rollout. No Phase 3 work was started.
