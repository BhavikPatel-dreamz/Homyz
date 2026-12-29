# Homyz CMS and Puck Migration Report — Task 1.1

**Status:** Prepared and verified against a disposable local PostgreSQL test database. No writes or migrations were run against the connected production database. Remote source inspection was read-only.

## Migration preview

- Source inventory: 17 legacy CMS static page rows across 17 slugs; 132 Information documents; 4 shared slugs; 13 CMS-only slugs.
- Proposed CMS-only projection: 13 new Information documents (11 published, 2 draft), with source slug/title, locale, status, SEO, full content payload, media references, and source version snapshots retained.
- Proposed Puck layout conversion: 143 new layouts (130 Information documents currently missing layouts plus the 13 CMS-only projections). The 2 existing layouts are skipped.
- Shared-slug conflicts: skip all 4 legacy CMS rows during projection. Keep both records and recommend the currently served Information document as canonical.
- Extra DOCX #66: do not import the unlisted copy.
- Enum migration: additive `CMS_FORM` enum value for clean databases. The connected database already has this value, so the migration would be a no-op there.

Complete source payloads, full metadata, translation records, content hashes, media references, and DOCX extracted text are preserved in [the read-only source audit artifact](../artifacts/homyz-puck-migration-source-audit.json). The artifact is the full comparison record; the tables below summarize its findings.

## Four overlapping slugs

All four public paths currently resolve to the Information document first. Both sides are published; Information records are also approved and were updated later. Keep the CMS records and their published version snapshots intact. The proposed migration does not merge or modify either side.

| Slug / public URL | Legacy CMS source | Information source | Comparison and recommendation |
| --- | --- | --- | --- |
| `about` · `/about` | `cmvaxtsui00004basqwnsnwc5`, PUBLISHED, updated 2026-10-16; English; 934 extracted content characters; SEO title “About Homyz — Transforming Regional Hospitality” | `cmxre3z2d0004pfasnmsyjlwf`, PUBLISHED / APPROVED, updated 2026-12-18; English and Arabic; 12 sections and 2 FAQs; English SEO title “About Homyz \| Homyz” | Keep Information as canonical. It is the current route winner and has later structured content and an additional locale. Retain the CMS version as a recoverable snapshot. |
| `careers` · `/careers` | `cmvaxud7y000x4bas90mkp906`, PUBLISHED, updated 2026-10-16; English; 433 characters; SEO title “Careers at Homyz — Build the Future of Hospitality” | `cmxswp18b003lj3ast6vward7`, PUBLISHED / APPROVED, updated 2026-12-18; English; 4 sections and 2 FAQs; SEO title “Careers at Homyz \| Homyz” | Keep Information as canonical. It is the current route winner and is later and more structured. Retain the CMS version snapshot. |
| `hosting-resources` · `/hosting-resources` | `cmvaxu7qz000o4basg1cor6n2`, PUBLISHED, updated 2026-10-16; English; 975 characters; SEO title “Hosting Resources & Guidebook — Homyz” | `cmxrc3e7h0033auasme9l5sgz`, PUBLISHED / APPROVED, updated 2026-12-18; English; 2 sections and 4 FAQs; no explicit SEO title or description | Keep Information as canonical. It is the current route winner and later structured content. Retain the CMS version snapshot and its distinct SEO fields. |
| `newsroom` · `/newsroom` | `cmvaxuf0u00104basjddcx2m3`, PUBLISHED, updated 2026-10-16; English; 369 characters; SEO title “Newsroom & Press Announcements — Homyz” | `cmxswp0ua0039j3asrc10iema`, PUBLISHED / APPROVED, updated 2026-12-18; English; 3 sections and 2 FAQs; SEO title “Homyz Newsroom \| Homyz” | Keep Information as canonical. It is the current route winner and later structured content. Retain the CMS version snapshot. |

Character counts above are from recursive extracted CMS payload text and do not represent a normalized prose-only comparison. Full text and per-source SHA-256 values are in the audit artifact. The proposed migration does not publish the CMS alternatives as duplicate slugs; their original records and snapshots remain recoverable.

## DOCX #66

The manifest-listed file is `66_Homyz_Master_Sitemap_and_Policy_Index.docx` (40,303 bytes, SHA-256 `068b7b7f8bd5de4f97b1800ee44e5b10d7823b5f4efd2e2ffd2c42274679e4a9`). It contains 60 paragraphs, one table, and 2,735 extracted characters. Its text identifies an index of all 74 documents, files 01–74.

The unlisted `66_Homyz_Master_Sitemap_and_Policy_Index(1).docx` is 40,111 bytes, SHA-256 `cdcd245ab756e1f3a6180263baa7c55ec4935f99b92a4147c968101e979dfa18`; it has 54 paragraphs, one table, and 2,459 extracted characters. It identifies an index of 66 documents, files 01–66. The files are not binary or text duplicates (unique-word Jaccard similarity is about 0.899). Their embedded creator and timestamps match, so those properties do not establish which file is newer. The manifest-listed file aligns with the 74-entry import set; the unlisted file appears to be a different, shorter index revision. Do not import it without source-owner confirmation.

## CMS-only page mapping

The audit found 13 unique CMS-only slugs: 11 published records plus 2 drafts. The mapping carries each source's title, slug, complete section content and source payload snapshot, locale and publication status, SEO values, and any media or link references into an Information document. The records become part of the existing Information/Puck admin Pages listing. Original CMS records remain untouched. Current audit rows contain no CMS media-reference rows for these slugs; inline asset URLs and links present in payloads remain in the preserved source payload and converted content.

| Slug | Source title | Source status → proposed status | Locale |
| --- | --- | --- | --- |
| `accessibility` | Accessibility & Disability Support | PUBLISHED → PUBLISHED | en |
| `anti-discrimination` | Nondiscrimination Policy | PUBLISHED → PUBLISHED | en |
| `cancellation-policy` | Cancellation Policy | PUBLISHED → PUBLISHED | en |
| `carrer` | carrer | DRAFT → DRAFT | en |
| `contact` | Contact Us | PUBLISHED → PUBLISHED | en |
| `cookies` | Cookie Policy | PUBLISHED → PUBLISHED | en |
| `hosting-responsibly` | Hosting Responsibly | PUBLISHED → PUBLISHED | en |
| `privacy` | Privacy Policy | PUBLISHED → PUBLISHED | en |
| `safety` | Safety Information | PUBLISHED → PUBLISHED | en |
| `terms` | Terms of Service | PUBLISHED → PUBLISHED | en |
| `test-cms-page` | Test CMS Page | PUBLISHED → PUBLISHED | en |
| `vdvdvdv` | vdvdvdv | PUBLISHED → PUBLISHED | en |
| `vfvfv` | vfvfv | DRAFT → DRAFT | en |

The two published test-looking slugs are preserved as published because that is their current source status; the typo-like `carrer` and `vfvfv` remain drafts. No content is silently omitted based on title or slug.

## Prisma enum

The database enum `CmsContentTypeEnum` contains `CMS_FORM`, with two existing CMS form records. The local Prisma schema and generated client did not include it, which caused enum decoding and `CmsContent.groupBy({ by: ["type"] })` to fail. `CMS_FORM` is now present in the schema and regenerated client, and the registry validates the form payload type. A single additive `ALTER TYPE ... ADD VALUE IF NOT EXISTS 'CMS_FORM'` migration aligns fresh databases; it is not applied to production. The read-only production `groupBy()` succeeded after client regeneration and returned both `CMS_FORM` records with the other type counts.

## Local conversion and end-to-end results

The source records were cloned into an isolated PostgreSQL 16 container bound to loopback port 5439. The clone script enforces the exact test database target and reads its source in read-only transaction mode.

- Local Prisma migrations: 114 applied successfully to the disposable test database.
- CMS static projection: 13 imported, 4 overlapping slugs skipped, 0 failures. A second run imported 0 and recognized all 13 as already imported.
- Puck conversion: 143 layouts converted; 2 pre-existing layouts skipped; 0 failed and 0 unsupported blocks. All 143 migration revision JSON payloads exactly matched deterministic source conversion. Duplicate Information slugs: 0.
- Existing Puck preservation: both pre-existing layouts and both revisions matched their source snapshots, including hashes, after local conversion.
- Repeat Puck migration: 0 new layouts; all 145 existing layouts skipped, with no duplicates.
- Lifecycle: the isolated test ran open, edit, save, refresh/reopen, and preview on Help (`help`) and Hosting Resources (`hosting-resources`); publish was correctly rejected because both slugs are reserved routes. The full open/edit/save/reopen/preview/publish/resolve cycle passed for Programs (`stayelite`), CMS-only `privacy`, and the `vfvfv` fixture; published output exactly matched saved Puck JSON. Company (`about`) saved and previewed, but publish was rejected as a reserved route. The Policies page (`homyz-privacy-policy`) was rejected at save by the existing unsafe-rich-text validator. A separate published page remained unchanged.
- Local HTTP route checks returned 200 and Puck-rendered markup for Help, Hosting Resources, Policies, Company, Programs, and a CMS-only page. `/privacy` rendered its imported source body and migrated SEO title. The fixture route rendered the published Puck revision.
- `pnpm typecheck` initially found three errors in the new verification scripts; those were fixed, then the lifecycle test was expanded. A final typecheck is running before sign-off.
- The combined CMS/Puck test command reported 62/65 CMS foundation checks passing. Three failures are: two preview-token cases missing `NEXTAUTH_SECRET`, and a test assertion expecting 5 section templates while the current registry exposes 46. The CMS_FORM payload check and all Puck registry tests passed. The final TypeScript typecheck passed after correcting the verification scripts. The broader lifecycle blockers above are recorded rather than hidden.

The connected remote database has not been changed. The local test container is disposable and should be stopped after final checks.

## Expected production changes after explicit approval

If the plan is approved, the expected database delta is:

1. The enum migration runs as a no-op on the connected DB because `CMS_FORM` already exists.
2. Create 13 Information documents for the listed CMS-only slugs, with 11 published and 2 draft, plus their translations, sections, page settings, and any applicable attachment references. Existing CMS source records are retained.
3. Create Puck layouts and import revisions for the 130 Information documents presently missing layouts and the 13 new CMS-only documents (143 total). The two existing layouts are skipped and must remain byte-for-byte unchanged.
4. Do not alter the four overlapping CMS rows or their Information counterparts; do not import the extra DOCX; preserve all existing public paths.
5. Route code uses the Puck published revisions for migrated Information pages after release. No direct Information content overwrite is part of this proposal.

These are expected changes, not a production execution record. No remote migration or import command was run.

## Rollback plan

1. Take a production database snapshot before any approved run and record the source audit JSON plus migration logs.
2. If public rendering regresses, first roll back the application release so the previous route implementation serves the existing public content and URLs.
3. Keep all original CMS records and the pre-existing Information content. For CMS-only projections, use the recorded `metadata.migrationSource = CMS_STATIC_PAGE` and source CMS IDs to identify only migration-created records. If no edits happened after import, mark these projections archived; do not delete their source records. If editors have changed them, preserve the changes and require an explicit content decision before any rollback of the projections.
4. For Puck data, use the migration action and revision IDs from the migration log to identify only import-created layouts/revisions. Restore prior publish pointers/settings from the pre-run snapshot and remove or archive only untouched migration-created state after confirming no edits or publication occurred after migration. Never roll back the two pre-existing layouts.
5. Do not reverse the `CMS_FORM` enum value; PostgreSQL enum-value removal is not part of the rollback. The additive value is harmless and needed by existing rows.

## Remaining blockers before production approval

- Resolve or formally accept the three CMS test-suite failures: provide a test `NEXTAUTH_SECRET` and update the section-template count expectation to the current registry contract.
- Resolve the existing Policies unsafe-rich-text validation failure and reserved-route publish constraints for Help, Hosting Resources, and About before claiming full edit/publish coverage on those specific routes. Route rendering checks passed, but those lifecycle cases did not.
- Review the source audit and confirm the four canonical recommendations and the retention decision for test-looking CMS slugs.
- Obtain source-owner confirmation if the unlisted DOCX #66 should ever be imported.
- Approve a production window and backup/rollback operator. This report stops before all remote database changes.
