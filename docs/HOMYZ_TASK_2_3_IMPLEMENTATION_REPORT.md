# Homyz Task 2.3 — Multilingual Puck Rendering Audit

Status: locale data isolation, translation-gated rendering, and service regression checks are implemented. Full cross-locale public route and browser verification is limited by the source translation coverage described below; production remains untouched.

## Supported locales and source coverage

The shared locale registry is `en`, `es`, `fr`, `de`, `hi`, and `ar`; English is the default. RTL direction applies to Arabic. In the disposable source clone, there were 145 Information documents with English translations and 5 with Arabic translations. Page Settings exposed English for 14 pages, Spanish for 1, Arabic for 1, and French/German/Hindi for none. The remaining Information pages do not have translations for those locales. Translation presence does not imply approval.

The editor and public rendering use this fallback order: use the selected locale’s valid Puck data when it exists and has translation status `APPROVED` or `PUBLISHED`; otherwise use English. The editor may open an existing unapproved locale draft for editing and shows a fallback notice when no locale Puck draft exists. Saving a locale writes only its `InformationDocumentTranslation.metadata.puckDraft`, preserving other metadata and translations. English continues to use the existing layout `workingData`. No automatic translation occurs.

## Architecture findings

Information titles, sections, FAQs, navigation, categories, and translations already use locale-keyed records. Puck content used one shared layout JSON for all locales. The editor language selector changed only layout direction; save, reopen, preview, and published reads all returned English static block JSON. Dynamic CMS-backed Puck sources already resolve data with a locale, but public route components usually omitted it, and the browser language preference was only stored in local storage, which the server could not read.

Locale-specific Puck drafts now live in the existing document translation metadata. Publishing snapshots those values in the existing revision `translationsSnapshot`. Public Puck rendering selects the pinned snapshot only after the current translation record is approved/published; the English page remains the normal `revision.data`. The site language preference now also writes the `homyz_locale` cookie, which lets server-rendered Puck pages resolve the selected locale. This does not add a locale-prefixed route system.

The migration converter accepts a locale and selects that locale’s existing document, section, and FAQ translations. During a future approved migration, the migration service prepares locale Puck drafts only when source section translations exist and only when a Puck draft is not already present. It retains translation workflow status and never auto-approves. Existing Puck layouts remain skipped by the existing idempotency rule.

## Puck block audit

Every registered Puck block was reviewed by the text it stores or renders. Stored user content must come from the locale-specific Puck JSON. Shared controls and interface labels use the existing six-locale message dictionaries. Dynamic content must use its `CmsSource` locale. Images, asset IDs, layout dimensions, colors, dates/numbers, component IDs, and other structural values are language independent; image alt text and labels are user content and must be localized when supplied.

| Block family | Registered blocks | Localization handling |
| --- | --- | --- |
| Site chrome and identity | Header, Footer, Breadcrumb, Page Header, Hero, Banner | Puck text uses localized page JSON; shared nav/interface copy uses message dictionaries; CMS-linked labels resolve by locale. |
| Basic text and layout | Heading, Paragraph, Text, List, Quote, Divider, Spacer, Container, Section, TwoColumn, ThreeColumn, Grid, Flex, Bento, Columns | User text is stored per locale; layout and visual tokens are shared. |
| Cards and imagery | ArticleCard, Card, FeatureCards, CardGrid, ImageCard, CategoryCard, IconCard, ImageWithText, Image, Gallery, Video, LogoGrid, Customers | Titles, descriptions, captions, alt text, and links are locale content; image/video assets and identifiers are shared. |
| Discovery and search | Articles, FeaturedArticles, RelatedArticles, Categories, SearchResults, PopularArticles, ResourceArticles, ResourceTopics, FeaturedGuide, HelpTopicGrid, HelpSearch | Dynamic rows resolve using request locale; headings and empty/search labels are shared interface messages or locale Puck content. |
| Questions and navigation | FAQ, Accordion, Tabs | Item labels, questions, answers, and tab labels are locale Puck content; dynamic FAQ sources resolve by locale. |
| Actions and conversion | Button, ButtonGroup, CTA, ContactUs, ContactForm, SupportOptions, ReportForm, ContactSupport | Labels and descriptions are locale Puck content; hrefs and submitted form values are structural/user data. |
| Commercial and informational | Testimonials, Stats, Pricing, Benefits, HowItWorks, ResourceHero, PolicyContent, TableOfContents, PolicyNotice, EffectiveDate, RelatedPolicies, Alert, InformationBox, SafetyNotice | Editorial fields and legal copy are locale Puck content; live CMS records resolve by locale. Dates, amounts, and severity values stay semantic and shareable. Policy translations require their existing approval workflow. |
| Reusable content | GlobalSection | Locale is included when resolving dynamic CMS sources; text is shared unless the reusable payload itself is authored per locale. This remains a limitation for static reusable content. |

## Before and after

Before: switching the editor to Arabic kept the English Puck JSON and changed only `dir` to RTL. Preview did the same, and public resolution defaulted to English.

After: selecting a locale loads its saved Puck draft (or explicitly reports English fallback); save/reopen writes and reads only that locale’s translation metadata; preview requests that locale; publish snapshots it with the revision; public resolution serves it only after translation approval. Editing Arabic leaves English `workingData` unchanged.

## Verification

- Localization unit tests: locale normalization, all six configured locales, approved translation selection, and fallback for draft/missing translation passed.
- Migration conversion regression: selecting existing Arabic source text yields Arabic Puck data while English conversion remains English.
- Disposable database lifecycle: Arabic Puck draft saved and reopened; English `workingData` remained unchanged; approved Arabic data was published in a revision snapshot; Arabic and English published reads returned their respective data.
- Task 2.2 migration rehearsal was repeated locally: 13 CMS projections and 143 layouts created, 2 existing layouts preserved, no unsupported blocks. The locale migration hook only prepares existing translated sections and preserves their current approval state.
- Broader CMS/Puck/navigation suite: 32 tests passed, 0 failed.
- Typecheck passed after the localization service and migration edits.
- Production build passed after the localization changes; TypeScript typecheck and `git diff --check` passed.
- Browser verification passed across all 6 locale preferences for 9 routes: Help Center, Hosting Resources, Privacy Policy, Terms, Cancellation Policy, About, Hosting, Programs, and the CMS-only Accessibility page (54 locale/route checks). Arabic `/about` rendered the approved Arabic Puck title. English fallback was observed for `es`, `fr`, `de`, and `hi`, which have no translated About Puck data. Responsive About checks passed at 390, 768, and 1440 pixels for all six locales, with 18 screenshots saved under `artifacts/task23/screenshots/`.
- Browser results are in [`artifacts/task23-public-browser.json`](../artifacts/task23-public-browser.json).

The disposable database lifecycle result is [`artifacts/task23-localized-lifecycle.json`](../artifacts/task23-localized-lifecycle.json). Automated selection tests are in [`services/information-puck-localization.test.ts`](../services/information-puck-localization.test.ts), and the locale browser harness is [`scripts/verify-task23-locale-browser.mjs`](../scripts/verify-task23-locale-browser.mjs).

## SEO, canonical URLs, and limitations

Existing `localizedSlugs` settings continue to provide language alternate metadata where configured, and localized Puck root SEO text is available when an approved translated Puck revision exists. Public routing still uses the existing canonical route plus the `homyz_locale` preference cookie; localized-slug URL dispatch and per-locale canonical verification are not implemented. The source clone has only 5 Arabic document translations and no French/German/Hindi translations, so content cannot be verified in languages that have no source text. Only one page advertises Arabic in Page Settings. Existing static GlobalSection text is shared and does not yet have an isolated per-locale draft. These are remaining blockers to claiming complete multilingual parity for every page and block.

## Production migration implications

No production writes, DNS changes, production deployment changes, or policy translations were made. The existing English Puck layout and normal Puck publish behavior remain in place. An approved future migration may add locale Puck drafts to translation metadata for locales with existing translated section content; it will leave translation approval unchanged. Editors must review/approve each translation through the existing workflow before public locale content is served. Missing or unapproved translations remain on the English fallback. The migration stays approval-gated.

## Subsequent editor schema repair

After this report, the supplied editor log showed that the configured database had the Puck base tables and Page Settings objects, but its Prisma migration history did not record those existing schemas and the Puck lifecycle columns were missing. The operator request was to make the editor complete and workable. The existing base and Page Settings schemas were checked read-only, then their matching migrations were reconciled as already applied. The additive Phase 1.7 lifecycle, Phase 1.8 reusable content, and CMS_FORM enum migrations were deployed. No information content or Puck page data was imported, changed, or published by this schema repair. `prisma migrate status` reports the database up to date. Both existing Puck layouts now load through `informationPageLayoutService.get`, including the document ID from the supplied error. Regression tests passed 10/10; production build and `git diff --check` passed. The detailed repair summary is in [HOMYZ_EDITOR_SCHEMA_REPAIR.md](HOMYZ_EDITOR_SCHEMA_REPAIR.md).
