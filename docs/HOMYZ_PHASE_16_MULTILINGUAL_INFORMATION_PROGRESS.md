# Phase 16 — Multilingual information progress

Date: 2026-12-18. Status: **partially implemented; Phase 16 is not complete**.

## Completed

- Audited the existing language registry (`lib/i18n/config.ts`), JSON message resources (`messages/*.json`), `LanguageProvider`, information translation models and public translation guards.
- Removed Arabic-only counts, gap lists, readiness warnings and filters from Information Management and its summary/review APIs. The overview now shows content, drafts, submitted review, approved, published, categories, FAQs and navigation. The Translations workspace retains the dynamic configured-language coverage table.
- Removed four unnecessary translation-table reads from the summary query and the duplicate coverage query from review audit. The coverage query runs only while the Translations tab is selected.
- Information documents, policy pages, support pages and hosting resource articles now request the published document in the selected global language through the existing public API after language changes. Category pages and Help search use their existing localized APIs. Landing category and featured cards use a published discovery endpoint. Public reads retain the English fallback when a translation is absent or unapproved. Protected preview continues using its existing admin-only source.
- Public search now ignores draft document, section and category translation text as a match source. FAQ search currently uses approved English fallback because FAQ translations have no separate review metadata.
- Text direction for resolved rich text, cards, FAQs, headings and navigation labels now uses the centralized locale direction configuration.
- New Help search control labels were authored in all six existing JSON language resources. Admin language previews use the chosen preview locale for these controls. No API provider or runtime translation service was added.

## Verification

- `pnpm typecheck`: passed.
- Focused ESLint on changed source and integration-test files: passed.
- `git diff --check`: passed.
- Information foundation tests: 3/3 passed.
- Isolated PostgreSQL 16 database schema push and Information Management lifecycle tests: 2/2 passed. The lifecycle covered draft privacy, English fallback for an unapproved Arabic translation, no draft Arabic search hit, translation approval, approved Arabic read/search, navigation, and cleanup. Counts after the test were zero documents, zero categories, and zero FAQs. The disposable container was stopped and removed. `prisma db push` was run only against that container; no migration was applied to staging.
- Authenticated screenshots: [overview](../artifacts/phase16-screenshots/admin-overview.png), [mobile overview](../artifacts/phase16-screenshots/admin-overview-mobile.png), [Translations](../artifacts/phase16-screenshots/admin-translations.png), [Review](../artifacts/phase16-screenshots/admin-review.png), [Arabic Help preview](../artifacts/phase16-screenshots/admin-help-rtl.png). Five captures passed without a nested admin shell or visible broken images. The Arabic Help preview currently displays the English source body because no Arabic translation of that landing page is approved.
- No staging information records, existing translations or migration files were modified. No real content was published.

## Remaining requirements

The JSON message files provide interface labels, **not translations of database document bodies**. Staging has 110 information documents but only four Arabic document translations; the other enabled languages do not have complete document, section, category, FAQ, footer or navigation translations. No new translations were generated or imported in this pass. Legal and policy language needs qualified review before approval.

The requested “Translate all missing,” “Translate selected,” and “Update outdated” controls require an offline development workflow that can create trustworthy, reviewable translations of structured database content. The existing app has a validated JSON import and draft translation workflow, but no translation generator. I did not present a button that would silently copy English into another locale. Future English edits also need source-version tracking before safe automatic update detection. The current coverage table reports stored records, not full editorial correctness.

Hosting Resources configuration labels and support-page configuration labels still use their English metadata; the database translation model does not currently cover those nested configuration strings. Server-rendered first loads begin in English until the browser restores its localStorage language preference and fetches approved translated data. Footer CMS locale overlays already exist, but full footer legal text for every enabled locale has not been authored or verified. With zero published information documents in staging, public translated document rendering and localized search could not be exercised end to end; screenshots verify the protected admin workspace and fallback preview.

**Provider verification:** no real or mock translation provider was used. The application has no provider configuration, and the user directed an offline, existing-i18n approach. A future administrator-created English document will require manually authored or offline-generated draft translations plus review before other languages can display translated text.

Adding a new centrally enabled locale also requires a corresponding `messages/<locale>.json` resource during development; the current message bundle imports six locale files explicitly. The admin locale selector and information content APIs use the central registry, but the interface message bundle does not yet load a newly added locale automatically.
