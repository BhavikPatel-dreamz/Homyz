# Task 2.1 — Help Center and Hosting Resources

Production database writes: none. No source projection or bulk Puck migration was executed. All fixture writes and publication tests use disposable loopback PostgreSQL.

## Existing foundation

The application already had published Information documents, relationships and categories, server-side search, audience filtering, localized public reads, resource presentation configuration, a central Pages list, and shared Puck draft/preview/publication services. The existing Help and Hosting Resources routes already preferred published Puck revisions and retained legacy rendering when no Puck revision existed.

## Implemented

- Public body search now searches the pinned Puck revision after publication, using source sections only when no published Puck revision exists. Working draft JSON is excluded. Matching remains server-side, parameterized, case insensitive, partial, and limited to 20 results; only card metadata reaches the browser.
- Canonical discovery links now distinguish categories, articles, landing pages and policies, including links crossing from Help into host resources. Category article cards retain the category slug.
- Search forms preserve entered queries, provide accessible labels and keyboard focus, and constrain query length. Puck Help search carries its audience selection; resource search retains the locale flow. Search result pages discourage indexing.
- Older Puck landing layouts without an article grid receive a server-derived guidance grid from published records. An editor-authored article grid takes precedence. Stored Puck revision JSON is untouched.
- Hosting landing, category, search and article views now render useful database-backed content even without optional presentation metadata. Resource details preserve FAQs and downloads as well as their existing complete sections, images and related content.
- Older flat article links in published Puck cards now redirect to their existing canonical category/article URLs. Real category routes take priority.
- Help and Hosting Puck pages receive the shared Homyz header/footer when their layout does not already contain them; header/footer visibility settings remain respected.
- Breadcrumbs have accessible labels; category views have an empty state. Both route families have loading and retry/error states. Existing responsive card layouts and shared Homyz typography, header and footer are reused.
- Host navigation has a direct Hosting Resources entry to `/hosting-resources`. Matching detailed CMS navigation entries are filtered from that main navigation area; no expandable resource submenu was added.
- Category and fallback article metadata include canonical routes. Published Puck metadata preserves the category/article prefix when settings contain only a leaf slug.

## Changed areas

| Area | Files |
| --- | --- |
| Public routes | `app/help/page.tsx`, `app/help/search/page.tsx`, `app/help/[category]/page.tsx`, `app/help/[category]/[article]/page.tsx`, corresponding Hosting Resources routes, both families' loading/error files |
| Discovery and content | `services/information-public.service.ts`, `lib/information/paths.ts`, `components/information/information-pages.tsx`, `hosting-resource-pages.tsx`, `discovery-loading.tsx` |
| Puck rendering | `components/page-builder/components/domain-blocks.tsx`, `renderer/published-information-page.tsx`, `renderer/puck-metadata.ts` |
| Host navigation | `components/host/navigation/host-navigation-drawer.tsx` |
| Verification | `lib/information/paths.test.ts`, `scripts/verify-help-resources-task21.ts`, `scripts/verify-help-resources-fallbacks-task21.ts`, `artifacts/task21/` |

## Verification

The combined CMS/Puck suite passed **29/29** tests. The host navigation suite passed **13/13** after its stale listings test path was updated to the existing `(overview)` route group. `pnpm typecheck`, the production build (265 generated static pages), and `git diff --check` passed. The first long typecheck found a TypeScript error in the new browser verification script; that script was corrected and the final typecheck passed.

The production build served four complete browser workflows: the Help and Hosting Resources landings, Help article `access-shared-guidebooks`, and host article `apply-to-become-a-host`. An authorized administrator opened each in Puck, edited it, saved and previewed it, reopened and refreshed the saved draft, published it, and received its pinned revision at the existing public URL. Prior published revisions remained recoverable. The source article text remained present. Search checks covered empty and no-result queries, partial and case-insensitive published revision content, and exclusion of a fresh unpublished draft marker. Category links and legacy flat article links reached the canonical routes. Browser checks found no horizontal overflow at 390px and 1440px; screenshots and JSON results are in `artifacts/task21/`.

Fallback checks returned 200 for all four representative URLs with their Puck publish pointers temporarily unset. Hosting metadata was temporarily removed to check the metadata-free landing, search, category and article paths. Publish pointers and metadata were restored and rechecked in the isolated database. No connected production records were changed.

## Production boundary

No new content model, database schema migration, editor, deployment change or DNS change is introduced by Task 2.1. The earlier 13-document/143-layout migration remains pending its existing explicit approval. Pages awaiting that migration continue to use their existing public renderer and show their existing migration status in the central admin workflow. Four representative layouts were prepared only in the disposable clone to test the approved architecture; no bulk migration ran.
