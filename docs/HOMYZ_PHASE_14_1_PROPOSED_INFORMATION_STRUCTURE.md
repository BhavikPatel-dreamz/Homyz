# Homyz Phase 14.1 — Proposed Information Structure

This is a content architecture proposal grounded in the verified application feature inventory. It does not create, move, publish, or edit database records. Existing authoritative policies remain their own source-backed records; operational articles should link to them rather than paraphrase legal terms.

## Public Help Center entry points

### Help Center landing

- Search Homyz guidance.
- Guest Help tab.
- Host Help tab.
- Popular/featured questions selected by `featured` and administrator ordering only; no invented popularity counts.
- Contact Support CTA linking to the existing support flow.
- Safety and account-security entry points.

### Guest Help hierarchy

1. **Getting started and your account**
   - Create an account and verify email/OTP — *create; `/login`; P0*.
   - Manage profile and personal information — *create; `/profile`, `/account-settings`; P1*.
   - Notifications and communication preferences — *create FAQ; `/profile/tab/notifications`; P1*.
   - Save and manage listings — *improve existing draft; `/wishlists`, `/profile/tab/saved`; P1*.
2. **Search and choose a stay**
   - Search and filter homes — *create; `/listings`; P0*.
   - Understand listing details, amenities, rules and availability — *create; `/listings/[id]`; P0*.
   - Shared spaces, accessibility and property types — *reuse #26/#47/#57; review required*.
3. **Booking and payments**
   - Book a stay and review the quote — *create; `/book/[id]`; P0*.
   - Fees, currencies, coupons and invoices — *create after provider/legal review; P0*.
   - Instant Book and booking requests — *reuse #46; verify current controls*.
   - Group, family and multi-room stays — *reuse #55; business review*.
4. **Trips and reservations**
   - Find and manage a reservation — *improve `get-help-with-a-reservation`; `/bookings`; P0*.
   - Change, cancel, rebook or request a refund — *create after policy approval; #05/#06/#08/#18/#42; P0*.
   - Check-in, checkout, access details and lost items — *reuse #30/#41/#70; verify property configuration*.
5. **Stay support and safety**
   - Message a host safely — *create; `/messages`; P1*.
   - Contact Support and submit evidence — *improve existing draft; `/profile/tab/support`; P0*.
   - Account security, phishing and identity checks — *reuse #21/#25/#53*.
   - Reviews and ratings — *create; `/bookings/[id]/review`; P1*.
   - Trust, accessibility, pets and safety policies — *reuse approved source records only*.
6. **Shared reference policies**
   - Privacy, terms, payments, cancellation, reviews, safety and approved local rules.

### Host Help hierarchy

1. **Become a host**
   - Host application and eligibility — *create; `/host/onboarding`; P0*.
   - Verification documents and application status — *create; `/host/application`; P0*.
   - Licensing and compliance — *create only after legal review; `/host/licenses`; P1*.
2. **Create and publish a listing**
   - Create your first home listing — *expand existing draft; `/host/listings/new?type=HOME`; P0*.
   - Edit listing details and submit for review — *create; `/host/listings/[id]`; P0*.
   - Photos, photo tours and media — *create; listing editor/upload API; P1*.
   - Amenities, house rules and arrival details — *create; listing editor; P1*.
   - Property type, privacy and accuracy standards — *reuse #23/#47 and approved policy*.
3. **Calendar, pricing and availability**
   - Manage dates and blocked nights — *expand existing draft; `/host/calendar`; P0*.
   - Pricing, discounts and booking preferences — *expand cautiously; no income guarantees; P0*.
   - Prevent double bookings — *reuse #50; verify current controls*.
4. **Reservations and guests**
   - Review and respond to booking requests — *create; `/host/today`; P0*.
   - Manage reservation details and cancellations — *create after policy review; `/host/bookings/[id]`; P0*.
   - Message guests and share arrival information — *create; `/host/messages`; P1*.
   - Prepare and turn over the home — *expand existing `prepare-for-guests`; P1*.
5. **Earnings, payouts and tax records**
   - Read earnings and reports — *create; `/host/earnings`; P1*.
   - Add/verify payout methods — *create after finance review; `/host/account-settings/payouts`; P1*.
   - Taxpayer profile and tax documents — *create after legal review; `/host/account-settings/taxes`; P1*.
6. **Performance and account management**
   - Reviews and host responses — *create; `/host/reviews`; P1*.
   - Insights and listing performance — *create; `/host/insights`; P1*.
   - Co-host access and permissions — *expand existing `work-with-cohosts`; `/host/co-host`; P1*.
   - Cleaning/maintenance operations — *create; `/host/operations`; P2*.
   - Notifications, preferences and support — *create; host settings/support; P1*.
7. **Programs and campaigns**
   - Promotions and campaign eligibility — *configuration-dependent; P2*.
   - Superhost, referrals and loyalty — *draft-only until business approval*.

### Hosting Resources hierarchy

Hosting Resources should be editorial and practical, not a duplicate policy index:

1. **Start hosting on Homyz** — onboarding, workspace, eligibility and first listing.
2. **Make a clear, accurate listing** — details, photos, amenities, house rules and accessibility.
3. **Manage availability and pricing** — calendar, blocked dates, pricing fields and booking preferences.
4. **Handle reservations well** — approvals, changes, cancellations, arrival and guest messaging.
5. **Prepare the guest experience** — cleaning, turnover, check-in details and property instructions.
6. **Understand performance records** — reviews, insights, earnings statements and reports; no promises of income or occupancy.
7. **Operate responsibly** — licensing, safety, nondiscrimination, local rules and approved standards.
8. **Get help** — support cases, evidence, disputes and account-specific links.

Each Hosting Resources guide should carry:

- audience (`HOST`), actual route CTA, prerequisites, step labels copied from the application, limitations, troubleshooting, last-reviewed date, source references, and related Help Center articles;
- a calculated reading-time label from body content;
- an administrator-selected featured flag, never fabricated popularity;
- draft/review/approved status and locale-specific translations.

## Duplication rules

- Help Center answers “how do I use Homyz?” and links into the authenticated product.
- Hosting Resources explains hosting practice and product context; it links to Help Center operational steps where appropriate.
- Authoritative policies retain original source content and provenance. They are linked, not rewritten into operational claims.
- Unsupported features (#27, #44, #45, #58, #60, #69) are excluded from public navigation and remain draft-only.

## Phase 14.2 authoring order

1. Booking, payment/fees, reservation management, cancellation/refund and support.
2. Host onboarding, listing creation/editing, photos, calendar, pricing and booking approvals.
3. Messaging, reviews, account/notification settings, payouts and tax-document navigation.
4. Guest search/listing details, guidebooks, host operations, insights and co-host permissions.
5. Business/legal review of loyalty, referral, protection, tax, promotions and unsupported policy records.
6. Approved Arabic and other locale translations after English source content is reviewed.

## Phase 14.1 decision

The proposed structure is supported by actual routes, APIs, services, permissions, and the current 92-record information inventory. It is ready for Phase 14.2 controlled authoring, but **not ready for publication**: zero information documents are published, six source records are unsupported, policy/business approvals are outstanding, and fresh authenticated screenshots of the Phase 13 navigation previews remain unavailable.
