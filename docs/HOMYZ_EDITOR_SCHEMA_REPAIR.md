# Homyz Puck Editor Schema Repair

## Cause

The editor API failed with Prisma `P2022` because the configured database had the base Puck tables and Page Settings but lacked the Phase 1.7 lifecycle columns expected by the generated Prisma client. The same database had physical Puck/Page Settings schemas whose migration records were absent from the local Prisma history.

## Repair

Read-only schema inspection confirmed the existing `InformationPageLayout`, `InformationPageRevision`, and `PageSettings` columns, keys, indexes, foreign keys, and enum definitions. Their matching base migrations were reconciled as already applied. The following additive migrations were then deployed:

- `20261222160000_puck_phase17_lifecycle`
- `20261222170000_puck_phase18_reusable`
- `20261228100000_add_cms_form_content_type`

No content migration was run. No Information document, translation, Puck layout/revision, or publication state was changed by this repair.

## Verification

- `prisma migrate status`: database schema up to date.
- `informationPageLayoutService.get`: passed for both existing Puck layouts, including `cmxyjxlpo0000viasbxiitcp6` from the supplied error log.
- Localization, migration conversion, route ownership, and path tests: 10 passed, 0 failed.
- TypeScript typecheck: passed.
- Production build: passed.
- `git diff --check`: passed.

The readiness check in `services/information-page-layout.service.ts` now checks required lifecycle columns before Prisma queries and returns a clear `SERVICE_UNAVAILABLE` response for a future out-of-sync database instead of leaking a Prisma `P2022` as an unhandled 500.
