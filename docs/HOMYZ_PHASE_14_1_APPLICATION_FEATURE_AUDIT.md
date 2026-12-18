# Homyz Phase 14.1 — Application Feature Audit

**Scope:** read-only audit of the Homyz application and the authorized development/staging information database. No application logic, database content, migration history, authoritative source document, or publication state was changed.

## Audit method

The inventory was built from the checked-in Next.js routes, server components, API route handlers, permission guards, Prisma models, and business services. Content counts and provenance were queried from staging with [`scripts/audit-phase14-1.ts`](../scripts/audit-phase14-1.ts). The authoritative DOCX manifest was validated with the existing importer in dry-run mode only.

Evidence commands:

```text
pnpm --silent exec tsx -r dotenv/config scripts/audit-phase14-1.ts
pnpm tsx scripts/import-information-docx.ts --manifest scripts/fixtures/information/client-documents.manifest.json
```

The dry-run validated 74/74 manifest documents with zero errors. The private folder contains 75 DOCX files: the extra file is the known suffixed duplicate `66_Homyz_Master_Sitemap_and_Policy_Index(1).docx`, which is excluded by the authoritative manifest.

## Verified application feature inventory

Status meanings: **Implemented** means a route and server/API path exist; **Partially implemented** means the workflow exists but has meaningful scope or approval limits; **Configuration-dependent** means the code path depends on account state, provider configuration, entitlement, or listing state; **Unsupported/planned** means no safe user-facing article should claim the feature is available.

| # | Feature / audience | Status | Verified route | Backend/API or service evidence | Conditions and limitations | Existing information | Content action |
|---:|---|---|---|---|---|---|---|
| 1 | Registration, login, OTP, email verification, password recovery — guest/host | Implemented | `/login` | `/api/v1/auth/register`, `/login`, `/otp/*`, `/verify-email`, `/forgot-password`; NextAuth credentials flow | Requires valid account and configured mail/OTP providers | Source #21, #53; no operational article | Create account and recovery guide |
| 2 | Profile, personal information, notifications — guest/host | Implemented | `/profile`, `/account-settings`, `/host/account-settings` | Profile loader; `/api/v1/notifications`; account settings APIs | Authenticated user; some settings are role-specific | Source #31, #35 | Create account settings guide |
| 3 | Listing search, map, dates, guests, property/amenity/accessibility filters — guest | Implemented | `/listings` | `listingService.searchPublicListings`; `/api/v1/listings`, search suggestions, recent searches | Public listings only; invalid date/map combinations are rejected | Source #47; no operational article | Create search and filters guide |
| 4 | Listing detail, photos, amenities, rules, availability and reviews — guest | Implemented | `/listings/[id]` | `listingService`, `reviewService`, booked-date and quote services | Listing must be public and available; quote depends on valid dates/guests | Sources #23, #47, #57; no operational article | Create listing-details guide |
| 5 | Save and manage listings — guest | Implemented | `/wishlists`, `/profile/tab/saved` | `/api/v1/favorites`, `favoriteService`, `WishlistProvider` | Requires signed-in user to persist saves | Draft `save-and-manage-listings` | Improve with exact UI labels and troubleshooting |
| 6 | Booking checkout and quote — guest | Implemented | `/book/[id]` | `bookingService.getBookingQuote`; `/api/v1/bookings/request`, quote/payment paths | Authenticated guest; listing availability, dates, guests and provider configuration required | Sources #05, #07, #46; no operational article | Create booking and payment guide |
| 7 | Reservations and reservation details — guest | Implemented | `/bookings`, `/bookings/[id]` | `/api/v1/bookings/[id]`, change, cancel, refund; `bookingService` | User must own the booking; host/co-host users are routed to host view | Draft `get-help-with-a-reservation`; sources #18, #48 | Add reservation-management article and FAQs |
| 8 | Cancellation, changes, rebooking and refunds — guest | Partially implemented | `/bookings/[id]` | Booking cancel/change/refund APIs; refund service | Outcome depends on booking status, policy, payment provider and approval; policy text requires business/legal review | Sources #05, #06, #08, #18, #42 | Operational guide must link to approved policies only |
| 9 | Payments, fees, coupons and invoices — guest | Configuration-dependent | `/book/[id]`, booking details | `/api/v1/bookings/coupon/validate`, payment webhooks, tax/invoice APIs | Provider configuration and payment state affect availability; no gift-card claim | Sources #07, #33, #40, #73; unsupported #69 | Create verified checkout/fees guide; legal review required |
| 10 | Guest/host messaging and attachments — guest/host | Implemented | `/messages`, `/host/messages` | `/api/v1/messages/conversations/*`, attachment and special-offer handlers | Authenticated participants only; off-platform contact remains policy-controlled | Source #22; no operational article | Create safe messaging guide |
| 11 | Notifications — guest/host | Implemented | `/profile/tab/notifications`, host notification settings | `/api/v1/notifications`, read/mark-all handlers | Delivery depends on notification provider and user settings | Source #35; no operational article | Create notification settings FAQ |
| 12 | Guest reviews and host responses — guest/host | Implemented | `/bookings/[id]/review`, `/host/reviews/[bookingId]` | `/api/v1/reviews/[id]`, response; `reviewService` | Review window and booking completion rules apply | Source #11; no operational article | Create review workflow guide |
| 13 | Support cases and resolution center — guest/host | Implemented | `/profile/tab/support`, `/host/support`, `/host/resolution-center` | `/api/v1/support/cases/*`, resolution offers and evidence | Authenticated user; case state and role determine actions | Draft `get-help-with-a-reservation`; source #13, #52 | Expand support and escalation guide |
| 14 | Guest guidebooks — guest | Implemented | `/guidebooks/[id]` | `/api/v1/guidebooks/[id]` | Only guidebooks shared with the viewer are available | No focused article | Create guidebook guide |
| 15 | Host application and verification — host | Implemented | `/host/onboarding`, `/host/application` | `/api/v1/host/application/*`; host registration/compliance services | Requires applicant data and verification documents; approval is manual/configured | Become-a-host landing; sources #10, #21 | Create onboarding and verification guide |
| 16 | Host dashboard/workspace — host | Implemented | `/host/dashboard`, `/host/today` | `/api/v1/host/dashboard`, `/workspace`; host role guard | Requires HOST or ADMIN role and active account | Draft `use-your-host-workspace` | Expand with exact sections and permissions |
| 17 | Create a listing — host | Implemented | `/host/listings/new?type=HOME` | Listing wizard; `/api/v1/host/listings`, `/api/v1/listings/*` | Role guard allows USER/HOST/ADMIN; EXPERIENCE and SERVICE wizard modes are not approved for publication | Draft `create-your-first-listing` | Expand steps, fields, readiness and submit states |
| 18 | Edit listing details and submit for review — host | Implemented | `/host/listings/[id]/[[...section]]` | Listing update/readiness/submit/resubmit APIs | Owner or authorized co-host; listing review gates publication | Sources #09, #23, #32; no operational article | Create listing-editing guide |
| 19 | Photos, photo tours and media — host | Implemented | Listing editor sections; `/listings/[id]/photos` | `/api/v1/upload/listing-photo`; `PhotoTourManager` | Upload/storage and listing permissions apply; media provenance required | Source #23; no operational article | Create photo and media guide |
| 20 | Amenities, house rules, arrival and check-in details — host | Implemented | Listing editor sections | `HouseRulesAndArrivalViews`, listing update APIs | Property-specific; smart-lock/access-code claims require configuration and policy review | Sources #30, #51, #70; no operational article | Create guest-preparation guide |
| 21 | Pricing, discounts and booking preferences — host | Implemented | Listing editor; `/host/calendar` | Listing service, price tips and discount fields | No earnings or occupancy guarantee; price tips are advisory where available | Sources #49, #62; draft `manage-calendar-and-pricing` | Expand guide and disclaimers |
| 22 | Availability and calendar — host | Implemented | `/host/calendar` | `getHostWorkspace`; booked dates, calendar and listing APIs | HOST/ADMIN role and listing access required; double-booking policy remains source-backed | Source #50; draft `manage-calendar-and-pricing` | Expand with calendar controls and errors |
| 23 | Reservation approvals and host booking management — host | Implemented | `/host/today`, `/host/bookings/[id]` | `/api/v1/host/bookings/*` accept/reject; host booking service | Host decision depends on reservation status and listing ownership | Sources #46, #48; no operational article | Create approval and reservation guide |
| 24 | Guest communication during a reservation — host | Implemented | `/host/messages`, booking details | Messaging APIs and booking context | Participants and booking state limit actions | Source #22; no operational article | Create host messaging guide |
| 25 | Host cancellation, disputes and resolution — host | Partially implemented | `/host/resolution-center`, `/host/support` | Host dispute, evidence, resolution and response APIs | Outcomes are case/policy dependent; damage protection is not an approved promise | Sources #13, #39, #52 | Create case-management guide after review |
| 26 | Earnings, paid/upcoming earnings and reports — host | Implemented | `/host/earnings`, `/host/earnings/reports` | `payoutService`; `/api/v1/host/earnings/*` | Data depends on completed bookings, currency and payout state; no income guarantee | Source #43; no operational article | Create earnings reporting guide |
| 27 | Payout methods and routing — host | Configuration-dependent | `/host/account-settings/payouts` | `/api/v1/host/payout-methods/*`, routing rules | Provider, country, verification and entitlement determine options | Source #43; no operational article | Create payout setup guide; financial review |
| 28 | Taxpayer profiles and tax documents — host | Configuration-dependent | `/host/account-settings/taxes` | `/api/v1/host/tax-documents/*`, taxpayer profile/VAT APIs | Jurisdiction and tax configuration determine documents; not tax advice | Sources #24, #43, #73 | Create factual tax-document guide; legal review |
| 29 | Host reviews, responses and insights — host | Implemented | `/host/reviews`, `/host/insights` | Host review/insights APIs and services | Metrics are account/listing-specific; Superhost outcomes are not guaranteed | Sources #11, #36; no operational article | Create reviews and insights guide |
| 30 | Promotions and campaign participation — host | Configuration-dependent | `/host/promotions` | Campaign invitation/participation APIs | Eligibility and campaign configuration required; no guaranteed bookings or discounts | Sources #18, #45, #62 | Create eligibility-only guide after approval |
| 31 | Co-host access and listing permissions — host | Implemented | `/host/co-host` | `listing-cohost` permissions; co-host APIs | Existing listing relationships only; not a co-host marketplace | Draft `work-with-cohosts`; source #16 | Expand permissions and invitation steps |
| 32 | Licensing and compliance — host | Configuration-dependent | `/host/licenses/[listingId]` | Host license status/registration/verify/publish APIs | Jurisdiction, listing type and compliance state determine controls | Source #10 | Create compliance guide; legal review |
| 33 | Cleaning and maintenance operations — host | Implemented | `/host/operations` | `/api/v1/host/operations/cleaning/*`, maintenance APIs | Operational records are account/listing-specific | Sources #24, #51; no operational article | Create operations guide |
| 34 | Referrals — host/guest | Partially implemented | `/host/refer` | `/api/v1/host/referrals/me`, admin approval/payment APIs | Financial terms and eligibility require approval; no automatic promise | Source #38; `referrals` landing | Keep draft; create factual status guide only after approval |
| 35 | Loyalty, StayElite and Superhost programs — guest/host | Configuration-dependent / requires confirmation | `/stayelite`, host insights Superhost routes | Loyalty and Superhost services/admin APIs exist, but public program claims are not approved | Source #36, #37; no publication | Keep policy/content draft; business approval required |
| 36 | Unsupported product/API claims — guest/host | Unsupported or planned | No verified public workflow | No supported gift-card, experiences/services, channel-manager, AI or payment-fallback publication path | Source #27, #44, #45, #58, #60, #69 | Do not create operational instructions; retain source drafts only |

## Application status conclusions

- **36 feature areas** were audited and tied to concrete routes and/or API/service code.
- **26** are implemented enough for operational help, subject to account/listing conditions.
- **9** are partial or configuration-dependent and require cautious wording.
- **5** of the partial/configuration-dependent areas also require business/legal confirmation before user-facing claims.
- **1** feature group is explicitly unsupported/planned and must remain draft-only.

These are audit classifications for the 36 inventory rows, not product-completion percentages.

## Information database audit

| Record | Count | Verified state |
|---|---:|---|
| Information documents | 92 | 91 `DRAFT/PENDING`, 1 `IN_REVIEW/APPROVED`, 0 published |
| Authoritative source documents | 74 | 74/74 manifest files and SHA-256 checksums match |
| Document kinds | 11 landing / 28 article / 53 policy | All have English titles and non-empty sections |
| Categories | 24 | 24 English translations; 24 Arabic category translations |
| Sections | 159 | 159 English translations; no empty English section bodies detected |
| FAQs | 52 | 52 English translations; no Arabic FAQ translations |
| Navigation | 67 | All 67 draft; 9 Help Center, 9 Hosting Resources, 18 Policy, 4 Support, 11 Footer, 6 Guest, 10 Host |
| English document translations | 92 | Complete |
| Arabic document translations | 4 | Only approved/available records; no generated translations |

Quality checks found 28 articles with sections, English titles, and category assignments. Five articles have no related-document relation; five do not have FAQ rows. These are editorial gaps, not database corruption.

## Accuracy, unsupported content, and conflicts

- Confirmed outdated operational articles: **0**. The audit does not silently label source policy text outdated; 53 source policies require owner/legal comparison before publication.
- Articles requiring expansion: **7 application-verified draft articles** exist (`create-your-first-listing`, `get-help-with-a-reservation`, `manage-calendar-and-pricing`, `prepare-for-guests`, `save-and-manage-listings`, `use-your-host-workspace`, `work-with-cohosts`). They are useful seeds but do not yet cover all verified workflows.
- Unsupported source records: **6** (#27 experiences/local tours, #44 channel manager/API partners, #45 sponsored placements, #58 gift cards/vouchers, #60 AI/automated translation, #69 payment-gateway fallback).
- Business/legal review queue includes the loyalty/rewards (#37), referral (#38), damage protection (#39), tax/earnings (#43), payment/security deposit (#40), Superhost (#36), and other policy records designated by the existing review service. They remain unapproved.
- Known conflict requiring owner decision: source #37 and #38 describe loyalty/referral benefits not currently approved for public claims; #39 and #69 also describe protection/payment behavior that cannot be inferred from the current user workflow.

## UI and navigation audit

Existing public information routes are published-only with legacy fallback where no approved landing exists. Protected previews cover Help, Hosting Resources, categories, articles, policies, and Phase 13 footer/Guest/Host navigation. Search, related cards, FAQ accordions, article table of contents, reading time for Hosting Resources, RTL direction, and footer/host menu integration are implemented.

Phase 14.3/14.4 improvements required:

1. Add explicit Guest Help and Host Help audience entry points backed by database category assignments.
2. Replace generic labels with locale-aware database labels and improve empty/loading/error states.
3. Add practical article metadata: prerequisites, verified route CTA, limitations, last-reviewed date, and source reference.
4. Add FAQ/related-resource coverage for the five operational articles lacking each relation.
5. Improve mobile table-of-contents and article navigation, and preserve RTL visual order.
6. Add admin audit/coverage views without exposing draft content publicly.
7. Capture fresh authenticated screenshots of the Phase 13 navigation preview; prior actual captures remain available in [`artifacts/phase10-screenshots/`](../artifacts/phase10-screenshots/) and [`artifacts/phase12-screenshots/`](../artifacts/phase12-screenshots/).

Fresh Phase 14.1 browser screenshots were not captured because an authenticated Chrome/CDP target was unavailable. This is explicitly a verification blocker, not an assertion that screenshots exist.

Authenticated route verification remains strong: the existing source-preview walk checked **74/74** authoritative document preview URLs and every route returned HTTP 200 with the protected preview marker. In the anonymous public app, `/help` and `/hosting-resources` currently return HTTP 200 through their legacy fallbacks because no information landing is published; `/hosting-resources/search?q=calendar` returns 404 until an approved information landing is published. The public navigation endpoint returns an empty list, and the Phase 13 navigation preview redirects anonymous visitors to login.

## Audit verdict

**Phase 14.1 audit is complete and evidence-backed.** The application has broad implemented guest/host workflows, but the current information system has only seven application-verified operational drafts and zero published information documents/navigation items. Missing content, unsupported claims, policy conflicts, and visual verification gaps are documented for Phase 14.2. No content should be published until business/legal approval and fresh authenticated visual verification are complete.
