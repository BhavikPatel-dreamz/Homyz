# Homyz Puck Lifecycle Regression Report — Task 1.2

**Status:** The code fixes and isolated database checks are complete. No connected production database writes, remote layout migrations, DNS changes, or deployment changes were made.

## Changes

- Reserved route validation now grants an exception only when an Information `LANDING` document owns the exact canonical slug and its page setting does not redirect ownership elsewhere. The exceptions are limited to `/help`, `/hosting-resources`, and `/about`; other reserved routes remain protected. The shared published Information renderer resolves the pinned Puck revision for each route.
- Rich text validation now treats the word “data” in normal prose as text. It continues to reject dangerous tags, event-handler attributes, script schemes, and `data:` values in URL-bearing attributes. A policy-like heading, list, link, and formatting fixture is covered by regression tests.
- CMS tests now set a test-only `NEXTAUTH_SECRET`, independent of deployment secrets. The template test checks the registry contract and uniqueness instead of a stale count of five. A second stale CMS footer-link count assertion was corrected to match current defaults.
- Published Puck metadata now uses the shared SEO title formatter and an absolute title, preventing the root layout from appending the site suffix twice.

## Isolated migration and lifecycle verification

All database mutations below used the disposable PostgreSQL test database at `127.0.0.1:5439/homyz_puck_task11`.

- The already prepared migration preview was replayed locally: 13 CMS-only documents imported, 4 overlapping slugs skipped, 143 Puck layouts converted, 2 existing layouts skipped, 0 failures, 0 unsupported blocks. Repeat runs created no duplicates.
- Conversion round-trip check passed across all 145 layouts: 143 imported conversions matched deterministic output; the 2 existing layouts remained intact. The test confirmed 250,594 source characters were represented and no duplicate Information slugs were introduced.
- The lifecycle service check passed for Help, Hosting Resources, Policies, About, Programs, migrated CMS-only `privacy`, and the `vfvfv` migrated draft fixture. For each, it opened the layout, saved a draft checkpoint, reloaded it, resolved preview JSON, published, and resolved the public pinned revision. Saved and public Puck JSON matched exactly. Previously published revisions remained previewable, localization and page settings stayed unchanged, and the unrelated `newsroom` page was unchanged.
- A real authenticated browser opened the About Puck editor, edited its title, saved via “Save and preview”, navigated to preview, and refreshed/reopened the editor with the draft title persisted. The test browser’s publish modal reported that its user lacked effective `cms.publish` permission, so the actual browser publish click was blocked by the local test authorization fixture. Service-level publish authorization and public revision resolution passed; a browser-driven publish was not counted as verified.
- HTTP checks for `/help`, `/hosting-resources`, `/policies/homyz-privacy-policy`, `/about`, `/stayelite`, and `/privacy` returned 200 and rendered Puck markup after publication. A fallback check with About’s Puck publish pointer temporarily unset returned 200 through the existing Information renderer; the pointer was restored afterward. SEO titles had one site-name suffix, localized settings remained intact, and existing route URLs did not change.

## Regression checks

- Combined CMS/Puck regression suite: **28/28 passed**, 0 failed, 0 skipped. This includes the formerly 65-case CMS foundation suite, media lifecycle, footer management, information tests, registry tests, policy conversion, and route ownership tests.
- CMS foundation suite: **65/65 passed**.
- CMS media lifecycle: **18/18 passed**.
- `pnpm typecheck`: passed.
- `pnpm build`: passed; Next generated all 265 static pages.
- Migration conversion, idempotency, existing-layout preservation, and seven-page lifecycle scripts: passed.
- `git diff --check`: passed before report creation; rerun after report creation is recorded below in the final response.

## Remote changes still awaiting explicit approval

There are **no applied remote changes**. The prepared plan from Task 1.1 remains:

1. Project 13 legacy CMS-only rows into 13 Information documents (11 published, 2 drafts), retaining source rows and carrying content, language, SEO, assets/links, and migration snapshots.
2. Add 143 Puck layouts and import revisions for the 130 Information documents currently missing layouts plus those 13 projections. Skip the 2 existing layouts. Preserve all four overlap pairs and their current public URLs without merging or overwriting either source.
3. The `CMS_FORM` enum value already exists in the connected database; the additive migration is expected to be a no-op there. The local schema and generated client now include it.
4. Do not import the unlisted extra DOCX #66.

## Rollback

Before an approved migration, take a database snapshot and retain the source audit and migration logs. If route rendering regresses, roll back the application release first. Keep the original CMS sources and pre-existing Information content. Identify imported records only by migration source metadata and migration revision IDs; restore prior publish pointers/settings from the snapshot. Archive or remove only untouched migration-created records after checking for post-migration edits or publication. Never remove the two pre-existing Puck layouts or reverse the enum value.

## Remaining limitation

The isolated service lifecycle passes for all seven page families, and browser edit/save/reopen/preview works for About. Browser-driven publish remains unverified because the local browser auth fixture did not receive effective `cms.publish` permission. This is an auth-fixture limitation rather than a route validation failure, but it leaves the strict “actual browser publish for every family” definition of done incomplete. Production migration approval should wait until a test admin with the intended publish permission completes that browser check. No remote operation is required or authorized by this report.
