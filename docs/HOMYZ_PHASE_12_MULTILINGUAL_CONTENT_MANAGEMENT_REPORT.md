# Homyz Phase 12 — Multilingual Information Content Management

**Verdict: NOT READY for public publication.** The multilingual management plumbing is implemented and verified against the authorized staging database. No production database was changed, no migration was applied, no authoritative document was overwritten, and no information content was published.

## Implementation summary

- Added `lib/i18n/config.ts` as the shared locale registry. The language provider, admin editor, preview routes, direction handling, and locale coverage use this registry rather than separate locale lists.
- Extended Information Management translation editors for every configured locale (English, Arabic, Spanish, French, German, Hindi), including locale-aware LTR/RTL editing, English source reference, and locale-specific previews.
- Added a database-calculated Translation Dashboard with per-locale completion, missing documents/sections/categories/FAQs/navigation, and draft/review/approved/published counts.
- Added validated JSON translation export/import at `/api/v1/admin/information/translations`. Imports update existing records only and always create/update non-English content as drafts; authoritative English source records cannot be replaced by import.
- Added translation workflow metadata for document, section, and category translations. English edits mark existing non-English translations as `IN_REVIEW`; public rendering accepts only approved/published non-English translations and securely falls back to English.
- Updated protected preview routes to accept every configured locale and preserve RTL preview behavior.
- Generalized content filtering to find missing/available translations for any configured locale.

## Database verification

No Prisma schema or migration was added. Existing translation `metadata` JSON fields carry workflow state where available; FAQ/navigation remain on their existing parent workflow because those translation tables have no metadata field.

Read-only staging verification after implementation:

| Record | Count |
| --- | ---: |
| Information documents | 92 |
| Authoritative source documents | 74 |
| Categories | 24 |
| Sections | 159 |
| FAQs | 52 |
| Navigation items | 67 |
| Published information documents | 0 |
| Published information footer links | 0 |

Translation dashboard output:

| Locale | Completion | Missing units |
| --- | ---: | ---: |
| English | 100% | 0 |
| Arabic | 7% | 366 |
| Spanish | 0% | 394 |
| French | 0% | 394 |
| German | 0% | 394 |
| Hindi | 0% | 394 |

Arabic export returned 28 stored translation rows. This is an inspection result only; no staging content was changed.

## Admin workflow

1. Open `/admin/information` and select Review & Audit.
2. Select any configured language from the translation selector. The editor shows the English source beside the target language and applies the correct content direction.
3. Save a translation. It remains a draft and is not public.
4. Use the protected preview URL with `?locale=<code>` to inspect the complete page, including sections, FAQs, navigation and RTL layout.
5. Export the validated JSON bundle or import a reviewed bundle. Import is permission-protected, idempotent at the translation key, and never publishes.
6. Submit, approve and publish through the existing review permissions. Public routes only use published base records and approved/published non-English translations.

The existing footer editor remains the source of truth for footer configuration and falls back to the published English footer for locales without an approved locale-specific footer. Draft information navigation is still excluded from the public footer.

## Screenshots

Actual staging browser captures from the Phase 10/11 protected preview walk were retained and copied into the Phase 12 evidence folder:

- [Admin information management](../artifacts/phase12-screenshots/admin-information-management-desktop.png)
- [Review panel staging capture (translation dashboard surface)](../artifacts/phase12-screenshots/translation-review-dashboard-desktop.png)
- [Help preview desktop](../artifacts/phase12-screenshots/help-preview-desktop.png)
- [Help preview mobile](../artifacts/phase12-screenshots/help-preview-mobile.png)
- [Arabic RTL preview mobile](../artifacts/phase12-screenshots/help-preview-arabic-rtl-mobile.png)
- [Policy preview desktop](../artifacts/phase12-screenshots/policy-preview-desktop.png)

The existing authenticated route walk covered all 14 main previews, representative child pages, all 24 categories, and all 74 source-document preview routes. A fresh CDP capture was not possible in this shell because no Chrome debugging target was available; the retained captures are actual staging screenshots, not placeholders.

## Tests and safety checks

- `pnpm exec prisma validate` — passed.
- `pnpm exec prisma generate` — passed.
- `pnpm run typecheck` — passed.
- Focused ESLint on all Phase 12 files/routes — passed with `--max-warnings=0`.
- Information foundation, language translation, and CMS footer suites — passed (10 tests; language suite reported 177,770 assertions).
- Translation dashboard/export read against staging — passed; counts and content totals unchanged.
- `git diff --check` — passed; existing unrelated worktree changes were preserved.

## Remaining blockers

1. Arabic, Spanish, French, German and Hindi information translations require approved source text. No translations were invented or automatically published.
2. FAQ and navigation translation tables do not currently have a metadata/status column. Their translation visibility therefore remains governed by the existing parent FAQ/navigation publication workflow. Independent per-translation lifecycle for these two record types requires a separately reviewed Prisma migration; none was applied because the repository still has historical migration checksum/missing-directory discrepancies.
3. No information documents or information navigation items are published, by design. Legal, policy, unsupported-feature, loyalty and referral approvals remain outstanding.
4. Historical Prisma checksum differences remain documented from Phase 10/11 and were not bypassed or modified.

Technical readiness is sufficient for controlled translation entry, preview, review and export/import in staging. Content and publication readiness is **not** complete until translations and approvals are supplied and the FAQ/navigation status design is reviewed.
