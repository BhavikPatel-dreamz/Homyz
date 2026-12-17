# Homyz static pages and informational-content audit

**Audit date:** 2026-12-11
**Scope:** Read-only source review plus a local runtime check of `/help` and `/terms`. No application source, schema, data, migrations, or seed data was changed.

## A. Executive summary

Homyz has a reusable public static-page renderer, a versioned CMS-content store, and a configurable database-backed footer. The codebase contains a **seed script for 13 public CMS pages** and the local runtime currently renders `/terms`; however, the supplied 74 client policy/guideline documents are not in the repository and were not reviewed. The seed copy is therefore existing implementation data, **not validated client-document coverage**.

The public Help Center is a polished, responsive four-card directory, not an article/FAQ system: it does not query `FAQ_ITEM` or `FAQ_CATEGORY`, has no search, category detail, breadcrumbs, related articles, or public support flow. The host product has substantial authenticated operational functionality, but its “resources” are seed-based public pages or short in-product guidance, not a complete host knowledge base.

The existing CMS is capable of creating/versioning/publishing static pages, FAQs, footer configuration, media, translations and scheduled publication. It should remain untouched, but Phase 2 should not make the requested policy system depend on its generic page-builder/editor. A narrow document repository and reader can reuse the current database, media and rendering primitives while remaining usable without any CMS UI.

### Counting rules and headline totals

Counts are deliberately conservative. “Public informational page” means a route/surface intended to inform rather than an authenticated dashboard. The 13 CMS routes are source-defined in `scripts/seed-phase11-footer.ts`; their presence in any deployment other than the locally served one was not queried.

| Measure | Result | Basis |
|---|---:|---|
| Existing public informational surfaces | 15 | `/help`, `/giftcards`, and 13 CMS static slugs |
| Technically runtime-verified page instances | 2 | Local `/help` and `/terms` returned and were visually inspected |
| Fully working for the requested information-system intent | 1 | Reusable CMS static-page renderer; content authority remains unverified |
| Partially implemented informational surfaces | 14 | Help, Gift Cards, and 12 other seeded static-page instances lack the requested document/knowledge-base completeness |
| Missing requested public page families | 9 | See “Missing functionality and content” |
| Footer links | 23 | 20 text/legal links + 3 social links in `DEFAULT_FOOTER_CONFIG` |
| Footer links observed as 404 | 0 | No 404 observed in sampled local pages; full live link crawl was intentionally not run |
| Footer links incomplete/duplicative | 5 | 3 marketing links require authentication; 2 duplicate destinations |
| Hardcoded public page UIs | 2 | `/help` and `/giftcards`; 13 CMS records also have hardcoded **seed** payloads |
| Database-driven public page routes | 13 | `STATIC_PAGE` publication resolved by `app/[slug]/page.tsx` |
| Original supplied client documents present | 0 / 74 | No client policy/guideline DOCX files or import set found |

## B. Existing page audit

| Page | Route | Source file | Data source | UI / functionality status | Recommendation |
|---|---|---|---|---|---|
| Help Center | `/help` | `app/help/page.tsx`, `app/help/help-client.tsx` | Hardcoded category array plus i18n strings | **Partial.** Runtime verified; four responsive category cards and authenticated Support CTA render. No FAQ/article query, search, article pages, related articles or public contact path. Cards lead to profile/host routes. | Retain shell/header/footer and cards; replace category data/links with published knowledge-base indexes in Phase 2. |
| Guest Help | none | — | — | **Missing** public guide/index. The nearest path is authenticated `/profile/tab/support`. | Add a public guest-help category/article route later; do not expose account-specific support cases. |
| Host Help | none | — | — | **Missing** public guide/index. Authenticated `/host/support` is a case-management workspace. | Separate host knowledge articles from `/host/support` cases. |
| Payments & fees | none | — | — | **Missing** public explanatory page. Help card points to `/profile-management`, which redirects to profile management. | Publish only after fee/payment policy is approved; link to real article. |
| Cancellation & refunds | `/cancellation-policy` | `app/[slug]/page.tsx`; seed payload in `scripts/seed-phase11-footer.ts` | `CmsContent`/publication at runtime; seed code supplies initial copy | **Partial.** Static renderer is reusable; seed states policy cutoffs/refunds, while booking service currently has `DEFERRED`/mock payment modes. Not document-validated. | Replace seed text with approved versioned content and reconcile it with executable refund rules. |
| Trust & safety | `/safety` | Same dynamic route; seed payload | CMS static content | **Partial.** Seeded safety page and footer link; no dedicated Trust Center or policy lineage. | Retain route/template; establish approved source and emergency/jurisdiction review. |
| Accessibility | `/accessibility` | Same dynamic route; seed payload | CMS static content | **Partial.** Seed promises WCAG 2.1 AA, but runtime audit found Arabic layout is deliberately kept LTR. | Validate claims and make RTL/accessibility remediation part of content publication. |
| Terms of Service | `/terms` | Same dynamic route, `app/[slug]/static-page-client.tsx` | CMS publication; seed payload | **Partial (technical route verified).** Local runtime renders hero, breadcrumb, TOC, body and footer. Legal copy comes from seed script, not supplied documents. | Do not treat as approved terms; replace only from client/legal source with version/effective-date controls. |
| Privacy Policy | `/privacy` | Same dynamic route; seed payload | CMS static content | **Partial.** Versioned rendering exists, but copy and operational claims are unvalidated. | Publish reviewed policy and connect privacy-request process before relying on it. |
| Cookie Policy | `/cookies` | Same dynamic route; seed payload | CMS static content | **Partial.** Cookie-preferences footer action only opens a client modal; no consent persistence/audit was found in this scope. | Establish actual consent categories/storage before publishing claims. |
| Policy Center | none | — | — | **Missing.** Individual generic slugs have no index, taxonomy or version history view. | Add a database-reader policy center in Phase 2. |
| About Us | `/about` | Same dynamic route; seed payload | CMS static content | **Partial.** Generic rendered page; content is seed copy. | Reuse template after approved company copy is supplied. |
| Careers / Newsroom / Contact | `/careers`, `/newsroom`, `/contact` | Same dynamic route; seed payload | CMS static content | **Partial.** Route/template and footer targets exist; no evidence of jobs, news feed or contact submission integration. | Keep only editorial pages initially; build transactional functionality separately if requested. |
| Hosting Resources | `/hosting-resources` | Same dynamic route; seed payload | CMS static content | **Partial.** Three seed sections; footer duplicates its destination under two labels. | Convert to host article index and link only verified host functionality. |
| Responsible Hosting | `/hosting-responsibly` | Same dynamic route; seed payload | CMS static content | **Partial.** Seed outline only; no jurisdiction-specific resource hierarchy. | Build an approved regional compliance corpus later. |
| Hosting standards | none | — | — | **Missing** as a public knowledge page. Some listing and compliance fields exist in host/admin product flows. | Add only when standards/approval rules are approved. |
| Find / manage co-host | `/host/co-host` | `app/(protected)/host/co-host/page.tsx`, `co-host-client.tsx` | UI is static; listing-level co-host models/services exist | **Partial.** Authenticated explainer directs to listings; host drawer’s co-host entry is commented out. It is not a co-host marketplace. | Keep as management entry; do not label it “Find” until marketplace/search exists. |
| Become a Host | `/become-a-host` | `app/(protected)/become-a-host/page.tsx` | Auth + host referral/onboarding services | **Functional redirect, not landing page.** Requires a user, then redirects to onboarding or a new listing. | Footer label is valid only for authenticated conversion; add public explanatory landing page later if desired. |
| Host referral | `/host/refer` | `app/(protected)/host/refer/*` | `/api/v1/host/referrals/me`, `HostReferral` | **Functional, authenticated.** Fetches program/link/history; clearly handles no configured reward. | Reuse as evidence for host-referral articles. |
| StayElite / rewards explainer | none public | Authenticated `/loyalty/activity`, services and models | Loyalty database/services | **Missing public informational page.** Product support is broader than public explanation. | Add only from approved program terms. |
| Invite & Earn explainer | none public | Guest profile tab in `lib/profile/tab-utils.ts` | Referral service/API | **Partial product feature; missing public page.** | Create policy-backed referral explanation and eligibility content later. |
| Gift Cards | `/giftcards` | `app/giftcards/gift-cards-client.tsx` | Fully hardcoded denominations/UI | **UI only.** Amount buttons have no selected state, purchase/redeem flow, data model or API; CTA only goes to listings. | Do not promote as purchasable until commerce workflow exists. |

### Dynamic static-page renderer and reusable layout

`app/[slug]/page.tsx` looks up only a **published** `STATIC_PAGE` in English through `cmsPublicService`, supports an unauthenticated draft preview query, builds SEO metadata/JSON-LD, and sends `StaticPagePayload` to `StaticPageClient`. The client provides a responsive hero, breadcrumb, optional TOC, callouts, accordions, two-column image blocks and footer. It renders body strings as text (`whitespace-pre-line`), not rich HTML/Markdown.

This catch-all route can serve only one path segment; it cannot by itself serve article/category hierarchies such as `/help/guest/booking/cancel`. There is no collision with known literal routes because App Router prefers them, but reserved-slug governance should be explicit before adding policy documents.

## C. Footer link audit

The shared `Footer` is rendered by public pages and takes configuration from `FooterProvider`. Root layout resolves `cmsFooterService.getPublishedFooter("en")`; the client then refreshes locale configuration from `/api/v1/cms/footer`. If no valid published footer exists it falls back to `DEFAULT_FOOTER_CONFIG` in `lib/cms/footer-config.ts`. Admin management is at `/admin/cms/footer` with `/api/v1/admin/cms/footer`.

The footer is one reusable component, not duplicate public/host footer implementations. `Footer` uses a responsive 1/2/3/4-column grid, filters columns/links by surface, authentication and route settings, and supports local/external/email/phone/action links. The host dashboard also has a separate `HostDashboardFooter`, so host chrome should be checked separately before future global-footer changes.

| Section | Link | Destination | Status | Required action |
|---|---|---|---|---|
| Support | Help Center | `/help` | Partial, runtime verified | Replace directory-only content with article index/search. |
| Support | Get help with a safety issue | `/safety` | Conditional CMS page | Validate/publish approved safety content. |
| Support | Disability support | `/accessibility` | Conditional CMS page | Validate accessibility claims and RTL. |
| Support | Cancellation options | `/cancellation-policy` | Conditional CMS page | Align with executable policy engine/payment state. |
| Support | Report neighborhood concern | `/anti-discrimination` | Conditional CMS page | Seed route exists; label does not precisely match Nondiscrimination Policy. |
| Hosting | Homyz your home | `/become-a-host` | Incomplete marketing link | Requires login and redirects; a public landing page is absent. |
| Hosting | Homyz your experience | `/hosting-resources` | Duplicate CMS destination | Rename/remove or give it a distinct approved page. |
| Hosting | Homyz your service | `/hosting-responsibly` | Duplicate CMS destination | Rename/remove or give it a distinct approved page. |
| Hosting | Homyz for Hosts | `/host/onboarding` | Incomplete marketing link | Authenticated onboarding, not public documentation. |
| Hosting | Hosting resources | `/hosting-resources` | Conditional CMS page | Make it a real resource index later. |
| Hosting | Hosting responsibly | `/hosting-responsibly` | Conditional CMS page | Publish jurisdiction-approved content. |
| Hosting | Find a co-host | `/host/co-host` | Incomplete marketing link | Authenticated co-host management, no marketplace. |
| Homyz | Newsroom | `/newsroom` | Conditional CMS page | Seeded static content only; no news workflow. |
| Homyz | Careers | `/careers` | Conditional CMS page | Seeded static content only; no jobs integration. |
| Homyz | About Us | `/about` | Conditional CMS page | Replace seed copy with approved company text. |
| Homyz | Gift cards | `/giftcards` | UI only | Hide/label appropriately until purchase/redeem exists. |
| Homyz | Contact Us | `/contact` | Conditional CMS page | No verified contact-form/ticket action. |
| Legal | Privacy | `/privacy` | Conditional CMS page | Publish approved version. |
| Legal | Terms | `/terms` | Rendered locally | Legal source/version approval still pending. |
| Legal | Cookies | `/cookies` | Conditional CMS page | Back claims with consent implementation. |
| Social | Facebook / X / Instagram | External placeholders | Configurable, destinations unverified | Replace generic platform URLs with approved brand profiles. |

Footer metadata supports six locales and per-label translations, social links, legal/licensing strings, appearance, desktop/tablet/mobile preview, and client/host/auth/path visibility. Current runtime inspection of Help showed the desktop three-column and mobile stacked layouts. It showed **no language or currency selector inside the footer**; those controls live in application headers/drawers. Arabic translations exist in the language provider, but `language-context.tsx` explicitly forces `document.dir = "ltr"`, so RTL is not complete.

## D. Host resources audit

| Resource | Existing route | Content status | Functionality | Required action |
|---|---|---|---|---|
| Host resources | `/hosting-resources` | Seeded public static copy | Static only | Replace with categorized, approved host articles. |
| Responsible hosting | `/hosting-responsibly` | Seeded public static copy | Static only | Add jurisdiction/version source model. |
| Help & Resolution Center | `/host/support` | Product case UI, not articles | Authenticated support cases, messages, evidence and direct-resolution UI use APIs | Keep separate from knowledge base; link relevant articles contextually. |
| Co-host management | `/host/co-host`, listing Co-hosts section | Short static explainer | Listing-specific invitations/models (`ListingCoHost`, audit) exist | Restore/clarify host navigation; no marketplace claim. |
| Refer a host | `/host/refer` | In-product instructions and live status | Authenticated referral API; copy/share/history | Reuse product facts; policy terms still required. |
| Superhost | `/host/insights?tab=superhost`, `/host/insights/superhost/history` | In-product status/explanations | Service evaluates/persists assessments; host/admin views | Eligible for facts-only help after business criteria approval. |
| Listing management | `/host/listings`, `/host/listings/[id]/[[...section]]` | Product UI | Server-loaded listing editor/workspace | Create task guides, not duplicate the product UI. |
| Calendar / pricing | `/host/calendar`, listing pricing sections | Product UI | Host workspace and pricing endpoints exist; no dedicated guide | Document only verified controls; distinguish smart pricing from AI. |
| Earnings / payouts | `/host/earnings`, account payout routes | Product UI | Server services/models; actual payment gateway is deferred/mock | Do not promise live payouts/payment processing in public content. |
| Guest communication | `/host/messages` | Product UI | Conversation/message APIs and realtime client exist | Article content can explain workflows after tested end-to-end. |
| Host approval / verification | `/host/onboarding`, admin registration routes | Onboarding UI | Application, documents, review and compliance services exist | Publish requirements only from supplied documents/rules. |

Host drawer navigation includes dashboard, earnings, insights, promotions, support, account settings, new listing and referral. Its Today, calendar, listings, messages, profile, notifications and co-host drawer items are commented out, although some of those routes remain reachable by other navigation. `HostResourcesCard` is promotional UI and its CTA says “Switch to traveling”; it does not link to resources despite its resource-oriented copy.

## E. Database and API audit

| Model/API | Existing status | Current usage | Reusable | Required changes later |
|---|---|---|---|---|
| `CmsContent`, `CmsContentVersion`, `CmsPublication` | Implemented | Generic typed content, immutable revisions, published pointer and scheduling | Yes for migration/legacy interoperability | Do not make policy delivery depend on CMS editor; add explicit document identity, source document, effective date and policy relations. |
| `CmsContentTypeEnum` | Implemented | Includes `STATIC_PAGE`, `FAQ_ITEM`, `FAQ_CATEGORY`, `NAVIGATION_CONFIG`, `FOOTER_CONFIG` | Partly | FAQ/category have no public consumer. Add reader routes or a dedicated knowledge model. |
| `CmsMediaAsset`, variants, references | Implemented | Admin media library and version references | Yes | Add document-attachment/import provenance if source DOCX assets are retained. |
| Footer config/API | Implemented | `cmsFooterService`, `/api/v1/cms/footer`, admin API/UI | Yes | Establish route validation and approved-brand social URLs. |
| Public content API | Implemented | `/api/v1/cms/content/[type]` and `[type]/[slug]`; published-only + locale fallback | Yes | Add a typed public document API/search only if access policy permits. |
| Static-page payload | Implemented | Metadata, hero and flat sections/layout variants | Visual shell only | No rich text: add a safe structured block format for headings, lists, tables, links and media. |
| FAQ payload | Implemented | Schema/admin preview only | Data contract | Build public listing, category, search, ordering and related-article consumption. |
| Navigation config | Implemented as content type | No verified header consumer in this audit | Low | Avoid adopting until a real consumer is required. |
| `AppSettings` global settings | Implemented | Branding, locale/social/SEO settings seeded by Phase 11 script | Yes | Keep company/global defaults separate from legal document truth. |
| Policy-specific models | Absent | No policy center, versions by jurisdiction/effective date, acknowledgements or supersession graph | No | Add in Phase 2 only after requirements/content ingestion are supplied. |
| Articles / related content / search | Absent | No dedicated `Article`, relation, full-text search or public help API | No | Add explicit model/indexes or a queryable document repository. |

The CMS supports statuses (`DRAFT`, `SCHEDULED`, `PUBLISHED`, `UNPUBLISHED`, `ARCHIVED`), immutable revisions, publish/unpublish/rollback/scheduling APIs, audit logging and translations. It does **not** establish legal-policy version history: generic version numbers are not effective dates, jurisdictions, acceptance records or canonical/source-document identifiers.

## F. Existing feature coverage

Status is source-verified unless marked **Unable to verify**. No authenticated end-to-end transaction was performed, and no production service was contacted.

| Module | Feature | Actual status | Evidence | Public content eligibility |
|---|---|---|---|---|
| Authentication | Email/password, phone OTP | Fully implemented | `lib/auth/options.ts`, `services/auth.service.ts`, auth API routes | Explain only approved account/security rules. |
| Authentication | Google/Facebook/Apple social login | Partially implemented | Providers are conditionally registered only when environment credentials exist | Mark provider availability conditional. |
| Guest | Account/profile management | Fully implemented | Protected profile loader/client and personal-info services/routes | How-to content is eligible. |
| Guest | Search/filter listings | Fully implemented | `app/listings`, `listingService.searchPublicListings`, listing APIs | Eligible. |
| Guest | Wishlist | Fully implemented | `favoriteService`, `/api/v1/favorites`, `/wishlists` | Eligible. |
| Guest | Listing details | Fully implemented | `/listings/[id]`, public detail client and APIs | Eligible. |
| Booking | Instant Book / Request to Book | Partially implemented | Checkout branches and booking/request APIs exist | Explain flow; do not claim settled payments. |
| Booking | Payment processing | Backend/UI partial | `lib/booking/payment-policy.ts` declares `DEFERRED`/mock and no provider | Not eligible for “secure live payment” claims. |
| Booking | Cancellation/refunds | Partially implemented | Booking refund/cancel endpoints, `BookingRefund`, refund service; processing blocks in deferred mode | Publish only approved terms that match current executable behavior. |
| Guest | Dashboard / travel profile | Fully implemented | Protected profile/dashboard/travel-profile pages and services | Eligible for basic help. |
| Reviews | Reviews and ratings | Fully implemented | Booking review pages, review service/models | Eligible. |
| Quality | Guest Favorite | Fully implemented | `guest-favorite.service.ts`, scheduled evaluation, listing fields | Eligible after criteria approval. |
| Quality | Superhost | Fully implemented | `superhost.service.ts`, host history/admin controls | Eligible after criteria approval. |
| Loyalty | StayElite, stamps, achievements | Partially implemented | Extensive models/services/routes; public programme explanation absent | Do not publish benefits/terms without supplied rules. |
| Referrals | Guest referrals | Fully implemented | `referral.service.ts`, `/api/v1/referrals/me`, admin review | Explain only approved reward terms. |
| Referrals | Host referrals | Fully implemented | `host-referral.service.ts`, host UI/API/admin review | Same restriction. |
| Communication | Notifications | Fully implemented | notification/outbox models/services and user/admin routes | Eligible for basic help. |
| Communication | Messaging | Fully implemented | conversation/message models, APIs and realtime client | Eligible for how-to, not data promises. |
| Hosting | Registration / approval | Fully implemented | host application, documents, admin registration and compliance workflows | Eligibility/process text requires approved requirements. |
| Hosting | Listing management / calendar | Fully implemented | host listings workspace/calendar/workspace services | Eligible. |
| Hosting | Earnings/payouts | Partially implemented | payout methods/routes/services; provider/payment mode remains deferred | Do not describe as live settlement. |
| Hosting | AI pricing / insights | Partially implemented | Price-tip/analytics/insights code exists; no verified ML/AI service and analytics storage warns unavailable in some deployments | Avoid AI capability promises. |
| Hosting | Co-host management | Partially implemented | Listing co-host models/audit/invitations, but hub is explanatory and navigation disabled | Document current invite model only. |
| Support | Support/disputes | Fully implemented | SupportCase and dispute models/services; guest/host/admin routes | Eligible for process guidance, not policy outcomes. |

## G. Reusable components and services

- **Public shell:** `AppHeader`, `Footer`, `Container`, `useLanguage`, `CurrencyProvider`, SEO service and `JsonLdScript`.
- **Static document presentation:** `StaticPageClient` provides responsive hero, breadcrumb, TOC, standard/callout/accordion/two-column blocks, metadata and footer. It needs a structured-rich-text enhancement before legal documents with tables/lists/links can be faithfully imported.
- **Footer:** `FooterProvider`, `cmsFooterService`, footer config schemas, admin footer manager, locale fallback and secure link normalization.
- **Content persistence:** Prisma CMS content/version/publication/media models, `cmsPublicService`, caching and publishing/scheduling/audit paths.
- **Support/product facts:** support, booking/refund, referral, superhost, guest-favorite, host application, listing, payout and messaging services can furnish factual article references in a later read-only integration.

## H. Missing functionality and content

### Missing pages/content

1. Guest Help and Host Help category/article indexes.
2. FAQ category/list/search/detail experience, despite existing generic FAQ content types.
3. Policy Center with categories, effective version, jurisdiction, related documents and change history.
4. Public Payments & Fees page and a truthful Refunds/Cancellations knowledge hierarchy.
5. How Homyz Works, public StayElite Rewards and public Invite & Earn explainers.
6. Separate Hosting Standards and public Co-host/Responsible Hosting guidance appropriate to the actual product.
7. Original content from all 74 client documents; document-level coverage is **pending**.

### Missing infrastructure

- No document ingest/parser, source-file registry, deduplication hash, extraction review workflow or DOCX import capability.
- No rich-text blocks/renderer for headings, tables, nested lists, links, inline media or accessible tables; `sections[].body` is plain text.
- No first-class policy lifecycle (canonical document, jurisdiction, effective-from/to, supersedes/superseded-by, owner/approval, acknowledgement, content-source provenance).
- No public article search, related-article mapping, redirects/slug aliases, analytics or content-coverage status.
- No complete RTL implementation; Arabic text selection exists but page direction is forced LTR.
- No verified cookie-consent persistence despite a footer preference action.

### Incomplete product facts that block publication claims

- The payment policy says no real gateway is configured; avoid claims of captured/settled payments.
- Gift cards are display-only, so do not publish purchase/redemption promises.
- Co-host page is management guidance, not a marketplace.
- Generic legal/safety/cancellation seed copy must not be passed off as supplied or approved policy content.

## I. CMS-independence strategy

Keep the CMS intact for existing homepage/footer/admin workflows, but make the future informational system a small application-owned document subsystem:

1. Define a typed `InformationDocument` domain (or an equivalent explicit extension) with stable document code, audience, category, locale, jurisdiction, status, effective dates, source-file checksum, review/approval metadata and immutable revisions. Do not use generic page-builder payloads as the source of legal truth.
2. Store only structured portable blocks (paragraph, heading, list, table, link, image/callout) and render them through a deterministic server component. This permits DOCX conversion/review without executing HTML.
3. Expose public readers/repositories directly from the application; keep an optional internal administration workflow separate. A deployment must be able to seed/import/publish approved documents with scripts and run without a CMS UI or page builder.
4. Reuse `CmsMediaAsset` only where useful for managed media, and reuse `Footer`/`StaticPageClient` visual primitives rather than its generic content contract. Link the footer to stable public document routes, not to mutable ad-hoc CMS slugs.
5. Build a manifest-driven import pipeline for future DOCX files: archive original file, extract to blocks, calculate SHA-256, require a human mapping/review, reject duplicate document/version combinations, then publish an immutable revision. Preserve source filename, received date and approval/version identifiers.

## J. Recommended Phase 2 scope

Phase 2 should begin **only after the 74 original files and their ownership/approval metadata are supplied**. Exact implementation scope:

1. Create the information-document schema/repository, structured-block renderer and safe DOCX ingestion/review command; do not ingest invented/seed legal text as client source.
2. Create public route hierarchy for Policy Center, Guest Help, Host Help, FAQ/article category/detail/search and the missing public explainers. Keep authenticated support cases separate.
3. Import and map supplied documents to canonical codes, audience, locale/jurisdiction, effective dates and supersession chains; report import coverage and duplicates.
4. Rewire the 20 text footer links only after their target routes/content are published; eliminate the two duplicate hosting destinations and make public marketing destinations deliberate.
5. Replace the Help card array with database/repository-driven categories, real article links, search, related articles, loading/empty/error states and breadcrumbs.
6. Add translated content/RTL rendering tests, accessibility tests for structured blocks/tables, and route/link integration tests. Validate all legal/policy claims against product behavior, especially deferred payments, refunds, gift cards and co-hosting.
7. Preserve all current CMS models/routes and existing footer administration. Do not require them for the new content system’s runtime or publishing path.

## UI/UX runtime observations

Local read-only captures were made during this audit (not committed):

- `/help` desktop and 390px mobile: responsive two-column/one-column cards and a stacked footer render cleanly. The page has no search, article cards, breadcrumbs, loading state or error state because it has no content fetch.
- `/terms` desktop: generic CMS static page renders hero, breadcrumb, sidebar TOC, standard/callout sections and footer. This verifies the template, not the legal authority of the displayed text.
- The inspected footer contains three columns, social icons and legal links. On mobile the columns stack. It has no footer language/currency controls.

No authenticated visual flow, tablet capture, Arabic/RTL capture or production deployment was tested. The current local runtime uses existing local configuration; no direct database write/query or production service contact was performed for this audit.

## Client-document readiness

The repository contains one unrelated manual-QA DOCX (`docs/qa/Homyz – Complete Frontend Manual QA Testing Guide.docx`) and no supplied 74-policy/guideline document set. `package.json` has no DOCX parser/importer dependency and source search found no document-import pipeline. Existing CMS media supports uploads/assets but not DOCX extraction. Headings, paragraphs and limited accordions/images are supported by the current static payload; tables, semantic lists, safe inline links and rich-text documents are not.

**Final audit status: COMPLETE** — implementation/state findings are complete within the repository and sampled local runtime. Client document coverage and any unqueried deployment database state remain explicitly pending.
