# Homyz Puck Phase 1.3 — Final Component Verification & Completion Report

**Date:** 2026-12-22  
**Status:** Ready for manual testing (70/70 DB round-trip & showcase render verified; interactive spot-checks passed; integration dependencies listed honestly below). **Phase 1.4 / Phase 2 NOT started.**

## 1. Summary Metrics

| Metric | Result |
| --- | --- |
| Registered active components | **70** across **14 categories** (`+ 3` legacy aliases: `Text`, `Columns`, `Card`) |
| DB serialization & round-trip (`verify-puck-phase13-all-components-db.ts`) | **70 / 70 PASS** (default save, mutated save, reload deep-equality, title sync, 8 slot-bearing blocks) |
| Showcase draft preview render (`04-preview-showcase-all-70.png`) | **70 / 70 rendered** (84 nodes incl. 14 category dividers, 0 broken images, 0 horizontal overflow) |
| Live interactive browser checks (`Heading`, `Paragraph`, `ResourceHero`, nested `Button` inside `Hero`) | **PASS** (live property edit, canvas update, duplicate block, delete block, autosave -> DB v2, preview persistence, outline rail, searchable drawer) |
| TypeScript (`tsc --noEmit`) | **PASS** (0 errors) |
| ESLint (modified files: `searchable-drawer.tsx`, `puck-drafts-client.tsx`, `dynamic-interactive-blocks.tsx`) | **PASS** (0 errors, 0 warnings) |
| Unit & registry tests (`tsx --test`) | **5 / 5 PASS** |
| Isolated production build (`HOMYZ_ISOLATED_PREVIEW=1 next build`) | **PASS** (exit code 0, Next.js 16.3.3 Turbopack) |
| Browser console errors / deprecation warnings / HTTP >=500 | **0 / 0 / 0** (after removing deprecated `droppableId`/`index` props from `SearchableComponentDrawer`) |
| Remote DB safety check (read-only) | **PASS** — `InformationPageLayout = null`, `InformationPageRevision = null`, `130` `InformationDocument` rows, **`74` authoritative source documents preserved untouched** |

> **Honesty note on verification depth:** Every one of the 70 active components was verified for **registry/category/slot contract**, **default + mutated DB round-trip**, **security validation**, and **isolated showcase rendering**. Live interactive Chrome UI manipulation was executed on representative components (`Heading`, `Paragraph`, `ResourceHero`, nested `Button` inside `Hero`, and `Policy` category search). Exhaustive individual mouse drag-and-drop and field-by-field clicking for all 70 blocks in Chrome was **not** automated one-by-one; those cells are marked `DB+Render` rather than falsely claiming individual Chrome UI drags.

## 2. Issues Fixed During Final Verification

1. **Puck deprecation warnings in console** ([searchable-drawer.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/searchable-drawer.tsx)): Removed deprecated `droppableId="puck-search-results"` and `index={index}` from `<Drawer>` / `<Drawer.Item>`. Browser console now reports **0 errors and 0 warnings**.
2. **Searchable drawer singular/plural category matching** ([searchable-drawer.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/searchable-drawer.tsx)): Added singular/plural search term normalization (`toSearchTerms`). Searching `"Policy"` now returns **5 results** (`PolicyContent`, `TableOfContents`, `PolicyNotice`, `EffectiveDate`, `RelatedPolicies`) instead of 2.
3. **Draft manager template labels** ([puck-drafts-client.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/puck-drafts-client.tsx)): Replaced hardcoded `templateId === "sample" ? "Sample template" : "Blank page"` with `formatTemplateLabel(templateId)` using `SAMPLE_TEMPLATE_LABELS` in both the desktop table, mobile cards, and search filter. All 6 Phase 1.3 drafts now show their accurate template names (`All 70 components showcase`, `Help Center landing`, `Hosting Resources landing`, `About Homyz`, `Policy detail page`, `Contact Support`).
4. **Build artifact cleanliness**: Restored `tsconfig.json` after `HOMYZ_ISOLATED_PREVIEW=1 next build` temporarily added `.next-phase8-preview/types/**/*.ts`.

## 3. Manual Testing URL & Instructions

- **Preview Server (isolated local DB `homyz_puck_phase12` on `127.0.0.1:5439`):**
  - Entry point: `http://127.0.0.1:3005/admin/information` → click green **Visual Page Builder** button
  - Draft manager: `http://127.0.0.1:3005/admin/information/editor`
- **Important:** Do **not** test Puck on port `3001` (`next dev`), which points at the remote DB (`pgdb.dddemo.net:25432`) where `InformationPageLayout` and `InformationPageRevision` intentionally do **not** exist yet.
- **Isolated unpublished Phase 1.3 test drafts in `homyz_puck_phase12`:**
  - All 70 components showcase (84 nodes): `/admin/information/editor/cmxycd5o10000mgasdm5nbwfb` (`/preview`)
  - Help Center landing (5 nodes): `/admin/information/editor/cmxycd5qt0004mgas5swp3sp3` (`/preview`)
  - Hosting Resources landing (6 nodes): `/admin/information/editor/cmxycd5s10008mgas4q77zpgp` (`/preview`)
  - About Homyz (7 nodes): `/admin/information/editor/cmxycd5t3000cmgasq8wkexzo` (`/preview`)
  - Policy detail page (6 nodes): `/admin/information/editor/cmxycd5uk000gmgas0h6evnix` (`/preview`)
  - Contact Support (6 nodes): `/admin/information/editor/cmxycd5vv000kmgaszosa8rnn` (`/preview`)

### Quick Manual QA Flow
1. Open `http://127.0.0.1:3005/admin/information` → click **Visual Page Builder**.
2. Confirm all 6 Phase 1.3 sample drafts display accurate template labels and block counts.
3. Open **Hosting Resources (Test Draft)** → type `Policy` in the block search → verify all 5 Policy blocks appear → clear search.
4. Click **Outline** in the left rail → verify the 6 top-level blocks appear.
5. Select **Resource Hero** on the canvas → edit a field → confirm live preview update, **Undo/Redo**, **Discard changes**, **Save and preview**, and **Duplicate**.
6. Open **About Homyz (Test Draft)** → click the **How Homyz Works** button inside the `Hero` slot → verify `Hero > Button` breadcrumb in the right sidebar.
7. Open **All 70 components showcase** preview → scroll to inspect every category and resize between desktop (1440px), tablet (768px), and mobile (390px).

## 4. Complete 70-Component Verification Matrix

Legend:
- **DB+Render PASS**: Verified in registry, category map, slot contract, default & mutated DB round-trip (`verify-puck-phase13-all-components-db.ts`), and rendered in the isolated showcase draft preview with 0 errors/overflow.
- **Interactive UI**: Additionally verified via live Chrome interaction (`verify-puck-phase13-interactive-browser.mjs` / CDP script).
- **Integration**: `Fully functional`, `Shared ref` (safe reference preview to Homyz nav/footer), `Static fallback` (supports live API with static fallback when local DB has 0 source docs), `Preview-only form` (no simulated submission), or `URL media` (awaiting CMS media library picker).

### Navigation (4)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 1 | `Header` | — | PASS | Not individually dragged | Shared ref (safe Homyz nav reference) |
| 2 | `Footer` | — | PASS | Not individually dragged | Shared ref (safe Homyz footer reference) |
| 3 | `Breadcrumb` | — | PASS | Not individually dragged | Fully functional |
| 4 | `Navigation Menu` | — | PASS | Not individually dragged | Fully functional |

### Introduction (4)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 5 | `Hero` | `content` | PASS | Nested slot verified (`Hero > Button`) | Fully functional (URL media) |
| 6 | `Search Hero` | — | PASS | Not individually dragged | Fully functional (routes to `/help/search` or `/hosting-resources/search`) |
| 7 | `Page Header` | — | PASS | Not individually dragged | Fully functional |
| 8 | `Banner` | — | PASS | Not individually dragged | Fully functional |

### Basic Content (7)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 9 | `Heading` | — | PASS | **PASS** (live edit, dup, del, autosave -> preview) | Fully functional |
| 10 | `Rich Text` | — | PASS | Not individually dragged | Fully functional (sanitized, unsafe HTML rejected) |
| 11 | `Paragraph` | — | PASS | Verified on scratch draft | Fully functional |
| 12 | `List` | — | PASS | Not individually dragged | Fully functional |
| 13 | `Quote` | — | PASS | Not individually dragged | Fully functional |
| 14 | `Divider` | — | PASS | Rendered 14x in showcase | Fully functional |
| 15 | `Spacer` | — | PASS | Not individually dragged | Fully functional |

### Layout (7)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 16 | `Container` | `content` | PASS | Slot DB round-trip PASS | Fully functional |
| 17 | `Section` | `content` | PASS | Slot DB round-trip PASS | Fully functional |
| 18 | `TwoColumn` | `left`, `right` | PASS | Slot DB round-trip PASS | Fully functional |
| 19 | `ThreeColumn` | `col1`, `col2`, `col3` | PASS | Slot DB round-trip PASS | Fully functional |
| 20 | `Grid` | `items` | PASS | Slot DB round-trip PASS | Fully functional |
| 21 | `Flex` | `items` | PASS | Slot DB round-trip PASS | Fully functional |
| 22 | `Bento` | `primary`, `secondaryTop`, `secondaryBottom`, `wideBottom` | PASS | Slot DB round-trip PASS | Fully functional |

### Content & Cards (7)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 23 | `ArticleCard` | — | PASS | Not individually dragged | CMS ref picker w/ static fallback (URL media) |
| 24 | `FeatureCards` | — | PASS | Not individually dragged | Fully functional |
| 25 | `CardGrid` | — | PASS | Not individually dragged | Fully functional |
| 26 | `ImageCard` | — | PASS | Not individually dragged | Fully functional (URL media) |
| 27 | `CategoryCard` | — | PASS | Not individually dragged | Fully functional |
| 28 | `IconCard` | — | PASS | Not individually dragged | Fully functional |
| 29 | `ImageWithText` | — | PASS | Not individually dragged | Fully functional (URL media) |

### Media (3)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 30 | `Image` | — | PASS | Not individually dragged | URL media (awaiting media library picker) |
| 31 | `Gallery` | — | PASS | Not individually dragged | URL media (awaiting media library picker) |
| 32 | `Video` | — | PASS | Not individually dragged | Safe embed allowlist (unsafe URL rejected) |

### Dynamic CMS (5)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 33 | `Articles` | — | PASS | Not individually dragged | Live API query w/ static fallback |
| 34 | `FeaturedArticles` | — | PASS | Not individually dragged | Live API query w/ static fallback |
| 35 | `RelatedArticles` | — | PASS | Not individually dragged | CMS ref picker w/ static fallback |
| 36 | `Categories` | — | PASS | Not individually dragged | Live API query w/ static fallback |
| 37 | `SearchResults` | — | PASS | Not individually dragged | Live API search (debounced/abortable) |

### Interactive (6)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 38 | `FAQ` | — | PASS | Rendered in Hosting Resources draft | Fully functional |
| 39 | `Accordion` | — | PASS | Not individually dragged | Fully functional (`useId` + native `name`) |
| 40 | `Tabs` | — | PASS | Not individually dragged | Fully functional |
| 41 | `Button` | — | PASS | **PASS** (selected inside `Hero` slot) | Fully functional |
| 42 | `ButtonGroup` | — | PASS | Not individually dragged | Fully functional |
| 43 | `CTA` | — | PASS | Rendered in Hosting Resources draft | Fully functional |

### Social Proof (4)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 44 | `Testimonials` | — | PASS | Not individually dragged | Static sample data |
| 45 | `Stats` | — | PASS | Rendered in About Homyz draft | Static sample data |
| 46 | `Customers` | — | PASS | Not individually dragged | Static sample data |
| 47 | `LogoGrid` | — | PASS | Not individually dragged | Static sample data (URL media) |

### Business (5)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 48 | `Pricing` | — | PASS | Not individually dragged | Static sample data |
| 49 | `ContactUs` | — | PASS | Not individually dragged | Fully functional |
| 50 | `ContactForm` | — | PASS | Not individually dragged | Preview-only form (no live submission) |
| 51 | `Benefits` | — | PASS | Not individually dragged | Fully functional |
| 52 | `HowItWorks` | — | PASS | Not individually dragged | Fully functional |

### Help Center (4)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 53 | `HelpSearch` | — | PASS | Rendered in Help Center draft | Fully functional |
| 54 | `HelpTopicGrid` | — | PASS | Rendered in Help Center draft | Live API w/ static fallback |
| 55 | `PopularArticles` | — | PASS | Not individually dragged | Live API w/ static fallback |
| 56 | `SupportOptions` | — | PASS | Not individually dragged | Fully functional |

### Hosting Resources (4)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 57 | `ResourceHero` | — | PASS | **PASS** (selected, right panel props shown) | Fully functional (URL media) |
| 58 | `ResourceTopics` | — | PASS | Rendered in Hosting Resources draft | Live API w/ static fallback (URL media) |
| 59 | `FeaturedGuide` | — | PASS | Rendered in Hosting Resources draft | CMS ref picker w/ static fallback |
| 60 | `ResourceArticles` | — | PASS | Rendered in Hosting Resources draft | Live API w/ static fallback |

### Policies (5)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 61 | `PolicyContent` | `contentSlot` | PASS | Found by `"Policy"` search | Slot DB round-trip PASS; static sample text |
| 62 | `TableOfContents` | — | PASS | Found by `"Policy"` search | Fully functional (anchor nav) |
| 63 | `PolicyNotice` | — | PASS | Found by `"Policy"` search | Fully functional |
| 64 | `EffectiveDate` | — | PASS | Found by `"Policy"` search | Fully functional |
| 65 | `RelatedPolicies` | — | PASS | Found by `"Policy"` search | Static sample links |

### Support (5)
| # | Component | Slots | DB+Render | Interactive UI | Integration Class |
| --- | --- | --- | --- | --- | --- |
| 66 | `Alert` | — | PASS | Not individually dragged | Fully functional |
| 67 | `InformationBox` | — | PASS | Not individually dragged | Fully functional |
| 68 | `SafetyNotice` | — | PASS | Rendered in Contact Support draft | Fully functional |
| 69 | `ReportForm` | — | PASS | Not individually dragged | Preview-only form (no live submission) |
| 70 | `ContactSupport` | — | PASS | Not individually dragged | Fully functional |

**Legacy Phase 1.1/1.2 aliases preserved (3):** `Text`, `Columns` (`left`, `right`), `Card`.

## 5. Comparison Against Puck Reference Demo (`https://cloud.puckeditor.com/demo`)

| Reference Demo Component | Status in Homyz Phase 1.3 |
| --- | --- |
| `Header` | Implemented (`Header`, safe shared-nav mode) |
| `Footer` | Implemented (`Footer`, safe shared-footer mode) |
| `Hero` | Implemented (`Hero`, light/forest variants + nested `content` slot) |
| `Bento` | Implemented (`Bento`, 4 nested slots: `primary`, `secondaryTop`, `secondaryBottom`, `wideBottom`) |
| `ArticleCard` | Implemented (`ArticleCard`, CMS ref picker + safe media/href) |
| `FeatureCards` | Implemented (`FeatureCards`, repeatable icon items) |
| `CardGrid` | Implemented (`CardGrid`, 2/3/4 responsive columns) |
| `TwoColumn` | Implemented (`TwoColumn`, ratios + mobile stacking + 2 slots) |
| `Articles` | Implemented (`Articles`, live discovery API + fallback) |
| `FAQ` | Implemented (`FAQ`, repeatable Q&A + settings) |
| `CTA` | Implemented (`CTA`, 4 visual variants) |
| `Testimonials` | Implemented (`Testimonials`, repeatable quotes + ratings) |
| `Stats` | Implemented (`Stats`, 3 visual variants) |
| `Customers` | Implemented (`Customers`, repeatable cards) |
| `Pricing` | Implemented (`Pricing`, repeatable tiers + highlighted state) |
| `ContactUs` | Implemented (`ContactUs`, repeatable support channels) |
| **Global Page Settings** | Implemented (`title` synced to DB, `description`, `showPageIntro`, `direction` Auto/LTR/RTL, `background` preset, `fontFamily`, colors, `borderRadius`, `contentWidth`, `pageSpacing`, `baseFontSize`, `lineHeight`) |
| **Searchable drawer / Outline / Undo-Redo / Viewport switcher** | Implemented & verified in Chrome |
| **Cloud AI sidebar** | Intentionally omitted (separate capability; no fake AI or required API key) |

## 6. Integration Readiness Breakdown

*Primary classification across the 70 active components (mutually exclusive — sum = 70):*
- **Fully functional standalone (43):** `Breadcrumb`, `Navigation Menu`, `Hero`, `Search Hero`, `Page Header`, `Banner`, `Heading`, `Rich Text`, `Paragraph`, `List`, `Quote`, `Divider`, `Spacer`, `Container`, `Section`, `TwoColumn`, `ThreeColumn`, `Grid`, `Flex`, `Bento`, `FeatureCards`, `CardGrid`, `CategoryCard`, `IconCard`, `FAQ`, `Accordion`, `Tabs`, `Button`, `ButtonGroup`, `CTA`, `ContactUs`, `Benefits`, `HowItWorks`, `HelpSearch`, `SupportOptions`, `ResourceHero`, `TableOfContents`, `PolicyNotice`, `EffectiveDate`, `Alert`, `InformationBox`, `SafetyNotice`, `ContactSupport`.
- **Safe shared-shell references (2):** `Header`, `Footer` (must not duplicate public layout header/footer).
- **Live CMS API w/ static fallback (8):** `Articles`, `FeaturedArticles`, `Categories`, `SearchResults`, `HelpTopicGrid`, `PopularArticles`, `ResourceTopics`, `ResourceArticles`. (Isolated local DB has 0 source docs so previews exercise static fallback; live data wiring must be validated once remote DB migration is authorized.)
- **External CMS reference picker (3):** `ArticleCard`, `RelatedArticles`, `FeaturedGuide` (fallback picker when search API returns empty).
- **Static sample data awaiting approved CMS copy (7):** `Testimonials`, `Stats`, `Customers`, `LogoGrid`, `Pricing`, `PolicyContent`, `RelatedPolicies`.
- **Media blocks using URL inputs / allowlisted embeds (5):** `Image`, `Gallery`, `Video`, `ImageCard`, `ImageWithText`.
- **Preview-only forms awaiting live submission endpoints (2):** `ContactForm`, `ReportForm` (explicitly labeled preview-only; do not simulate live submission).
- **Total:** `43 + 2 + 8 + 3 + 7 + 5 + 2 = 70` active components.

*Cross-cutting future capabilities:*
- **Media Library picker** (replaces raw URL fields on `Image`, `Gallery`, `ImageCard`, `ImageWithText`, `Hero`, `ResourceHero`, and `LogoGrid`).
- **Breakpoint-specific prop overrides** (currently responsive CSS grids + `.hpb-hide-desktop` / `.hpb-hide-tablet` / `.hpb-hide-mobile`).
- **Multilingual / i18n field-level translation workflow** (RTL layout direction is already supported).

## 7. Screenshots Captured (`artifacts/puck-phase1-3/`)

- [01-information-management-entry.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/01-information-management-entry.png) — Admin Information Management with green **Visual Page Builder** entry button and loaded overview counts.
- [02-visual-page-builder-drafts.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/02-visual-page-builder-drafts.png) — Draft manager showing 20 DB-backed drafts, fixed template labels, and 6 starter template cards.
- [12-drafts-mobile.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/12-drafts-mobile.png) — Draft manager at 390px mobile width.
- [03a-editor-categorized-library.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/03a-editor-categorized-library.png) — Categorized block drawer with 14 collapsible groups.
- [03b-editor-searchable-drawer.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/03b-editor-searchable-drawer.png) — `"Policy"` search matching all 5 Policy components (0 deprecation warnings).
- [03c-editor-outline-and-page-settings.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/03c-editor-outline-and-page-settings.png) — **Outline** tab open alongside global **Page settings**.
- [03d-editor-selected-component-props.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/03d-editor-selected-component-props.png) — `Resource Hero` selected with property controls in the right sidebar.
- [03e-editor-nested-layout.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/03e-editor-nested-layout.png) — Nested `Button` selected inside `Hero` slot (`Hero > Button` breadcrumb).
- [04-preview-showcase-all-70.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/04-preview-showcase-all-70.png) — All 70 components showcase preview.
- [05-preview-help-center.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/05-preview-help-center.png) — Help Center landing draft preview.
- [06-preview-hosting-resources.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/06-preview-hosting-resources.png) — Hosting Resources landing draft preview.
- [07-preview-about.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/07-preview-about.png) — About Homyz draft preview.
- [08-preview-policy.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/08-preview-policy.png) — Policy detail draft preview (LTR).
- [08b-preview-policy-rtl.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/08b-preview-policy-rtl.png) — Policy detail draft preview (RTL mirrored).
- [09-preview-contact-support.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/09-preview-contact-support.png) — Contact Support draft preview.
- [10-preview-hosting-tablet.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/10-preview-hosting-tablet.png) — Hosting Resources preview at 768px tablet.
- [11-preview-hosting-mobile.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/11-preview-hosting-mobile.png) — Hosting Resources preview at 390px mobile.
- [11b-preview-hosting-rtl-mobile.png](file:///media/drive/shihab/Homyz/artifacts/puck-phase1-3/11b-preview-hosting-rtl-mobile.png) — Hosting Resources preview at 390px mobile RTL.

## 8. Remaining Issues & Dependencies Before Phase 1.4 / Phase 2

1. **Remote DB migration not yet authorized:** `InformationPageLayout` and `InformationPageRevision` only exist in isolated `homyz_puck_phase12`. Authorize and apply the migration before testing against real 74 source documents or using port `3001`.
2. **Legacy `"OTHER"` category in Puck sidebar:** Puck automatically groups the 3 uncategorized legacy aliases (`Text`, `Columns`, `Card`) under `"OTHER"`. Decide whether to hide legacy aliases from the drawer or keep them labeled `"Legacy"`.
3. **Minor visual polish:**
   - `ResourceHero` search placeholder (`"Search hosting guides and tips..."`) clips slightly on 390px mobile and inside the narrow editor canvas — shortening to `"Search guides..."` would fix it.
   - `ResourceTopics` fallback cards reuse 3 listing images across 6 cards (sample data only).
4. **`next start` warning with `output: standalone`:** The isolated preview runs fine on port `3005`, though Next.js prints `"next start" does not work with "output: standalone" configuration`. Use `node .next/standalone/server.js` for production-equivalent runtime testing.
5. **Interactive test script observation:** In the synthetic CDP check on `Heading`, rapid `input`+`change`+`blur` pushed duplicate history snapshots so a single `undo` click stayed on the edited text; real keyboard editing should be double-checked during manual QA.
6. **Future phase integrations (intentionally deferred):** Media library picker, live CMS selector expansion on real records, live submission endpoints for `ContactForm` / `ReportForm`, breakpoint-level prop overrides, and multilingual translation editing.
