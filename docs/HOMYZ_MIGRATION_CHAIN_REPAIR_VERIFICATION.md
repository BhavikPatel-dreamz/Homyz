# Homyz migration chain repair — verification

Verified on 2026-12-11 against disposable local PostgreSQL databases on `127.0.0.1:55432` (`phase22_fresh`, `phase22_upgrade`, `phase22_statec`). The configured remote database was never migrated, seeded, or written.

## Root causes

1. `20260928150000_guest_dashboard_indexes` indexed `TripPhoto`, but `TripPhoto` was created out-of-band before migration history began. A fresh `migrate deploy` failed at this migration.
2. `Conversation`, `Message`, `SpecialOffer`, and `MessageAttachment` (commit `ac037540`) were added to `prisma/schema.prisma` without a migration.
3. `20261102120000_property_local_reservation_schedule` required `Listing.country`, `checkInStart`, `checkInEnd`, and `checkOutTime`; none existed in migration history.
4. `20261201143000_property_classification_hierarchy` required `Listing.propertyType` and `listingType`; neither existed in migration history.
5. `20261123120000_phase_042_promotional_campaigns` was merged (`3bfc2b31`, 2026-12-03) from a parallel branch after its replacement `20261125090000_add_campaign_redemptions` (`e8e463ca`, 2026-11-25). Applying both produced conflicting `CampaignRedemption` shapes and duplicate `CampaignRedemptionStatus` enums on fresh and partially-upgraded databases.
6. Ten schema objects (host registration, admin invitations, permission overrides, `TravelProfileLike`, and related enums/columns) had never been represented in any migration.

## Corrections

New migrations (all idempotent and replay-safe):

- `20260928143000_trip_photo_foundation` — creates `TripPhoto` before the dashboard index migration.
- `20260929120000_add_messaging_foundation` — conversations, messages, special offers, attachments.
- `20261102113000_bridge_listing_country_column` — country and check-in/check-out columns.
- `20261125080000_bridge_legacy_campaign_redemption` — shape-guarded rename of legacy campaign tables/indexes/enum.
- `20261201140000_bridge_listing_classification_columns` — `propertyType` and `listingType`.
- `20261211120000_information_content_foundation` — Phase 2 information tables (index names corrected to Prisma-expected form; missing locale index added).
- `20261211130000_reconcile_historical_schema_drift` — remaining drifted enums, enum values, 38 `Listing` columns, `TravelStamp`/`User` columns, 10 tables, indexes, and FK actions, all guarded.

Adjusted:

- `20261123120000_phase_042_promotional_campaigns` — rewritten to be idempotent and shape-aware so it is safe on databases that already received the replacement campaign migration.

Supporting data-safety finding: Prisma 7.10 `migrate deploy` does not reject checksum mismatches for already-applied migrations (verified empirically by modifying an applied migration, deploying, and reverting), so existing environments are not blocked by the edited migration file.

## Verification matrix

| Scenario | Result |
| --- | --- |
| Fresh database, full `migrate deploy` (108 migrations) | Passed |
| Existing database, schema-complete history missing all 7 new migrations, new DDL also absent | Passed (all applied idempotently) |
| State C: information-campaign shape deployed Nov 25–Dec 3, `20261123120000` pending | Passed (previously failed with `42710`) |
| `prisma migrate status` on fresh and upgraded databases | Up to date |
| `prisma migrate diff` after fresh deploy | 87 lines, only intentional legacy extras |
| `prisma migrate diff` after upgrade deploy | 87 lines, only intentional legacy extras |
| `prisma validate` / `prisma generate` | Passed |
| `pnpm run typecheck` | Passed |
| Information foundation unit + integration tests | 3/3 passed |
| TravelTrip visibility enum migration test | 1/1 passed |
| Campaigns service database integration | Passed with `DATABASE_POOL_MAX=2` (default pool of 1 deadlocks an audit write made outside the transaction) |

Remaining diff objects are intentionally retained legacy schema only: the legacy campaign tables/enums (including `LegacyCampaignRedemption` where it existed), three legacy indexes, and two legacy foreign keys. No schema-defined object is missing.

## Verdict

**READY** — a clean environment can now apply the complete migration chain, existing environments upgrade safely from every tested history shape, and no data-destructive operation is required.
