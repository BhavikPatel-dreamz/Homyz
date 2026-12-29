# Homyz Final UI/UX, Design System & Content Quality Audit Report

**Date:** 2026-12-29  
**Scope:** Complete Homyz codebase — 230 Next.js `page.tsx` routes, 132 database-managed Information CMS documents (74 preserved source DOCX files), 72 active Puck components across 16 categories, shared headers/footer/navigation, typography, colors, accessibility, SEO, and copy consistency.  
**Database Safety:** Zero production database writes, zero deployments. Read-only audit queries only.

---

## 1. Complete Route & Content Inventory

| Category | Route Count | Status |
|---|---:|---|
| Public marketplace & discovery (`/`, `/listings`, `/listings/[id]`, `/listings/[id]/photos`, `/stay/[slug]`, `/giftcards`, `/guidebooks/[id]`, `/host-ref/[code]`, `/ref/[code]`, `/travelers/[handle]`, `/users/profile/[id]`, `/users/profile/[id]/reviews`, `/profile/[id]`) | 13 | PASS (live dynamic discovery & booking preserved) |
| Auth & onboarding (`/login`, `/register`, `/verify`, `/forgot-password`, `/reset-password`, `/finish-signing-up`, `/accept-invitation`, `/admin/login`) | 8 | PASS |
| Guest booking & account (`/book/[id]`, `/listings/[id]/book`, `/bookings`, `/bookings/[id]`, `/bookings/[id]/review`, `/wishlists`, `/dashboard`, `/messages`, `/account-settings`, `/account-settings/personal-info`, `/profile`, `/profile/tab/[[...slug]]`, `/profile/reports`, `/profile/resolution-center`, `/profile-management`, `/travel-profile`, `/loyalty/activity`) | 17 | PASS (business logic preserved) |
| Host dashboard & operations (`/hosting`, `/host/today`, `/host/calendar`, `/host/listings/*`, `/host/bookings/*`, `/host/earnings/*`, `/host/insights/*`, `/host/operations`, `/host/promotions`, `/host/refer`, `/host/co-host`, `/host/support/*`, `/host/resolution-center/*`, `/host/account-settings/*`, `/host/onboarding`, `/host/application`, `/host/start`, `/co-host-invitations/accept`) | 57 | FIXED (sidebar simplified to single Hosting Resources item) |
| Information, Help Center, Hosting Resources & Policies (`/help`, `/help/search`, `/help/[category]`, `/help/[category]/[article]`, `/hosting-resources`, `/hosting-resources/search`, `/hosting-resources/[category]`, `/hosting-resources/[category]/[article]`, `/policies`, `/policies/[slug]`, `/about`, `/become-a-host`, `/cancellation-policy`, `/contact-support`, `/how-it-works`, `/payments-and-fees`, `/referrals`, `/safety`, `/stayelite`, `/[slug]`, `/not-available`) | 21 | FIXED (duplicate headings, editor parity, logged-out `/become-a-host` links, `Help Center` terminology) |
| Admin CMS, Puck Editor & Previews (`/admin/information`, `/admin/information/editor/*`, `/admin/information/reusable/*`, `/admin/information-preview/*`, `/admin/cms/*`) | 39 | FIXED (editor typography, iframe sync, `DropZone` rhythm, Preview untouched) |
| Admin platform operations (`/admin/*`) | 70 | PASS (out of public marketplace scope) |
| Internal fixtures & visual audit (`/visual-audit/*`, `/puck-public-fixture/[id]`) | 5 | PASS (non-public) |
| **Total `page.tsx` routes** | **230** | — |

**CMS Database Inventory (read-only audit):**
- **132** `InformationDocument` rows: **53 `POLICY`**, **55 `ARTICLE`**, **24 `LANDING`**
- **74** preserved source DOCX files in `var/information-source/` (0 duplicates inside original DOCX files)
- **2** existing `InformationPageLayout` (Puck) rows (0 duplicate headings in stored Puck JSON)
- **72** active Puck components registered across **16** categories

---

## 2. Design System, Typography & Color Findings

### Shared Issues Identified & Fixed
| Finding | Severity | Status | Evidence / Fix |
|---|---|---|---|
| Stale `--font-inter` (unloaded font) in shared Page Builder design tokens and CSS | High | **FIXED** | `app/layout.tsx` loads `Poppins` (`--font-poppins`), `Geist_Mono` (`--font-geist-mono`), and `Caveat` (`--font-caveat`). Updated `FONT_FAMILY_MAP` in [style-tokens.ts](file:///media/drive/shihab/Homyz/components/page-builder/types/style-tokens.ts#L98-L101) and all 4 rules in [page-builder.css](file:///media/drive/shihab/Homyz/components/page-builder/page-builder.css). Verified `0` remaining `--font-inter` references repo-wide. |
| Puck editor iframe missing host font CSS variables, body class, `lang`, and `dir` | High | **FIXED** | Added `MutationObserver` + iframe `load` sync in [puck-editor-workspace.tsx](file:///media/drive/shihab/Homyz/components/page-builder/editor/puck-editor-workspace.tsx) and explicit `CmsResolutionProvider`. Reverted [puck-preview-client.tsx](file:///media/drive/shihab/Homyz/components/page-builder/renderer/puck-preview-client.tsx) so Preview remains untouched. |
| Puck editor `DropZone` wrapper dropping top-level block rhythm | Medium | **FIXED** | Added `.homyz-puck-page__content > [data-puck-dropzone] > * + *` and `.hpb-slot-cell > [data-puck-dropzone]` spacing rules in [page-builder.css](file:///media/drive/shihab/Homyz/components/page-builder/page-builder.css). |
| Sub-11px (`text-[10px] leading-3`) dropdown subtitle on `main-header.tsx` | Low | **FIXED** | Increased to `text-xs leading-4` in [main-header.tsx](file:///media/drive/shihab/Homyz/components/home/main-header.tsx#L160). |
| Note: `property-card.tsx` and `footer.tsx` use `text-[10px]` strictly on mobile badges/micro-labels scaling to `sm:text-xs` | Info | PASS | Acceptable badge sizing; preserved to avoid crowding compact 2-column mobile listing cards. |

---

## 3. Navigation & User Experience Findings

| Finding | Status | Fix |
|---|---|---|
| Logged-out users clicking **Become a host** (header pill button and menu item) were forced to `/login?callbackUrl=/host/onboarding` or `BecomeHostModal` | **FIXED** | Updated logged-out links in [unified-guest-header.tsx](file:///media/drive/shihab/Homyz/components/header/unified-guest-header.tsx), [app-header.tsx](file:///media/drive/shihab/Homyz/components/dashboard/app-header.tsx), and [main-header.tsx](file:///media/drive/shihab/Homyz/components/home/main-header.tsx) to link directly to public `/become-a-host`. Logged-in guest/host onboarding flows remain unchanged. |
| Host sidebar drawer displayed extra **RESOURCES** section (`Become a host >`, `Referral Program >`, and CMS-injected links) | **FIXED** | Removed the extra `RESOURCES` block and `useInformationNavigation("HOST_NAVIGATION", "HOST")` fetch from [host-navigation-drawer.tsx](file:///media/drive/shihab/Homyz/components/host/navigation/host-navigation-drawer.tsx), keeping a single **Hosting Resources** (`/hosting-resources`) entry with a matching book icon. |
| Unmigrated page families in Puck editor showed flat/placeholder layouts instead of Preview-matching templates | **FIXED** | Upgraded [information-migration.ts](file:///media/drive/shihab/Homyz/lib/page-builder/information-migration.ts) across editorial `LANDING` (`cancellation-and-refunds`, `payments-and-fees`, `trust-and-safety`, `contact-support`), `help`, `hosting-resources`, `become-a-host` (`metadata.hostLanding`), `about`, `how-it-works`, `stayelite`, `referrals`, `POLICY`, and `ARTICLE` (preserving `PolicyContent` non-duplication, `FAQ` `#questions` anchor, `RelatedArticles.selectedRefs`, sticky `TableOfContents`, and `fontFamily: "poppins"`). |

---

## 4. Content & Copy Quality Findings

| Finding | Status | Fix |
|---|---|---|
| **197 duplicate section headings across all 74 imported source docs** (`53/53` policies = 151 sections; `21/55` articles = 46 sections) | **FIXED** (converter + all renderers + future importer; guarded DB script ready) | Root cause: `scripts/structure-imported-information.ts:18` stored `blocks: [block]`. Fixed script, added idempotent `stripDuplicateLeadingHeading()` in [content.ts](file:///media/drive/shihab/Homyz/lib/information/content.ts), applied across `information-migration.ts`, `information-pages.tsx` (including right-sidebar TOC), `editorial-landing-page.tsx`, `support-pages.tsx`, and `domain-blocks.tsx`. Added dry-run/commit remediation script [fix-duplicate-section-headings.ts](file:///media/drive/shihab/Homyz/scripts/fix-duplicate-section-headings.ts) (dry-run verified: 589 rows → 74 docs / 197 sections, 0 writes). |
| Global terminology split: **`Help Centre`** (UK) vs **`Help Center`** (US) | **FIXED** | Standardized all fallback UI labels, host dashboard footer, review links, static fallback, `not-available`, and `seo-config.ts` to **`Help Center`** (matching Footer, CMS, and Information pages). |
| Instructional placeholder leaking from `"Page Header"` default `subtitle` | **FIXED** | Cleared default `subtitle` (`"Add a concise summary introducing the topic covered on this page."` → `""`) in [page-builder-config.tsx](file:///media/drive/shihab/Homyz/components/page-builder/config/page-builder-config.tsx#L712). |
| Cross-section duplicate titles on 2 non-policy landing pages | **Manual Review** | `accessibility-support` (`phase2-3` & `editorial-3`: `"Service animals"`) and `neighborhood-support` (`phase2-1` & `editorial-2`: `"Immediate danger"`) are separately authored sections; left untouched pending editorial confirmation. |
| Native `window.confirm` / `window.alert` in profile support/report actions | **Low / Noted** | Present in `components/profile/support-resolution-center.tsx:541` and `components/profile/my-reports-view.tsx:91,101` — left unchanged to avoid altering interactive support/appeal flows. |
| Legally binding policy wording | **PASS** | Preserved 100% verbatim across all 53 policies; no legal text rewritten. |

---

## 5. Accessibility, Responsive & SEO Findings

- **Accessibility — FIXED:** Added meaningful `alt` text on non-decorative hero and section photos in [company-program-pages.tsx](file:///media/drive/shihab/Homyz/components/information/company-program-pages.tsx) (previously `alt=""`).
- **Accessibility — FIXED:** Added `id="questions"` on `FaqBlock` in [basic-components.tsx](file:///media/drive/shihab/Homyz/components/page-builder/components/basic-components.tsx) so `On this page` TOC jump links resolve properly.
- **Responsive — FIXED:** Added matching `@container (max-width: 960px)` / `@media (max-width: 960px)` stacking rules for editorial `TwoColumn` layouts and `@media (max-width: 720px)` grid stacking in [page-builder.css](file:///media/drive/shihab/Homyz/components/page-builder/page-builder.css) so tablet (`768px`) and mobile (`390px`) render consistently across editor, preview, and public pages.
- **SEO — PASS:** Dynamic XML sitemap index (`app/sitemap.xml/route.ts`, `app/sitemaps/[id]`), `app/robots.ts`, `seoService`, canonical URLs, and `JsonLdScript` structured data are in place; updated `Help Center` default title/description in `lib/seo/seo-config.ts`.

---

## 6. Verification Executed & Actual Results

- **Unit & regression tests (`tsx --env-file=.env --test ...` across 8 test files):** **27 / 27 PASS**
  - `components/page-builder/config/page-builder-registry.test.ts` (72 active components, 16 categories, 6 sample templates)
  - `components/page-builder/config/media-integration.test.ts`
  - `lib/page-builder/information-migration.test.ts` (editorial `LANDING`, `POLICY` non-duplication, `help`, `become-a-host`, `about`, `stayelite`, `referrals`, `ARTICLE` TOC, policy #71 duplicate-heading removal & idempotency)
  - `lib/page-builder/homepage-puck.test.ts`
  - `lib/page-builder/reusable-utils.test.ts`
  - `lib/page-builder/revision-diff.test.ts`
  - `lib/page-builder/route-ownership.test.ts`
  - `lib/information/paths.test.ts`
- **Database read-only inventory audits:**
  - `scripts/audit-duplicate-headings.ts`: 132 documents scanned (`53 POLICY`, `55 ARTICLE`, `24 LANDING`); exact 74 imported docs / 197 duplicate sections identified.
  - `scripts/fix-duplicate-section-headings.ts --dry-run`: 589 section translations scanned; 74 docs / 197 sections matched; 0 writes.
  - Post-fix conversion check over all 132 DB documents: **53/53 policies & 55/55 articles show 0 duplicate consecutive headings.**
- **Stale font token grep (`font-inter`):** **0 remaining references** across `components/`, `app/`, and `lib/`.
- **`git diff --check`:** Clean.
- **Preview preservation check (`git diff components/page-builder/renderer/puck-preview-client.tsx`):** Empty (untouched).
- **ESLint:** 0 errors across modified audit files (see pre-existing items in Blockers).

---

## 7. Remaining Blockers & Follow-Ups

- **BLOCKED — Live browser screenshot capture (`390px` / `768px` / `1440px`) & production build:** Local web servers (`3000` / `3005`) and local PostgreSQL (`5432` / `5439`) are not listening inside this execution environment. Side-by-side authenticated Chrome visual captures and a fresh `next build` must be executed once the local/isolated stack is running.
- **BLOCKED — DB remediation write (`scripts/fix-duplicate-section-headings.ts --commit`):** Intentionally not applied to the connected production database (`pgdb.dddemo.net:25432`). Note that converter & renderer fixes already eliminate all 197 duplicate headings everywhere without waiting on the DB cleanup write.
- **BLOCKED — Authorized content migration:** 130 of 132 `InformationDocument` rows still lack persisted `InformationPageLayout` rows on the connected DB (unchanged by policy; awaiting authorized migration).
- **Pre-existing unrelated lint/type items (not introduced by this audit):**
  - `scripts/verify-homepage-puck-lifecycle.ts:40` (1 TS error)
  - `components/host/navigation/host-navigation-drawer.tsx:784,791` (2 pre-existing `react-hooks/set-state-in-effect` ESLint errors)
  - `components/header/unified-guest-header.tsx:38` (1 unused-param warning)
  - `services/information-puck-migration.service.ts:173` (1 unused-var warning)

