# Homyz Phase 14.1 — Content Coverage Matrix

This matrix maps the verified application feature inventory to existing information records and the next content action. Counts come from staging read-only inspection and the Phase 14.1 audit script; no article was created or changed.

| Feature | Status | Existing article/policy | Accuracy | Missing content | Proposed action | Priority | Source/reference |
|---|---|---|---|---|---|---|---|
| Registration, OTP and recovery | Implemented | #21, #53 | Policy coverage only | Account setup steps, verification errors | Create operational guide | P0 | `/login`, `/api/v1/auth/*` |
| Profile and personal information | Implemented | #31 | Incomplete operationally | Field names, save flow, privacy boundaries | Create guide + FAQ | P1 | `/profile`, `/account-settings` |
| Search and filters | Implemented | #47 | Generic | Search fields, map bounds, dates, guests, filters | Create guide | P0 | `/listings`, `listingService` |
| Listing details and availability | Implemented | #23, #47, #57 | Policy/reference only | Photos, amenities, quote, unavailable dates | Create guide | P0 | `/listings/[id]` |
| Saved listings | Implemented | `save-and-manage-listings` | Accurate but short | Heart state, sign-in, empty state | Improve existing draft | P1 | `/wishlists`, `/profile/tab/saved` |
| Booking checkout | Implemented | #05, #07, #46 | Requires product verification | Checkout steps, required fields, failed payment | Create guide | P0 | `/book/[id]`, `/api/v1/bookings/request` |
| Reservation management | Implemented | `get-help-with-a-reservation`, #18, #48 | Incomplete | Open reservation, change/cancel/refund states | Improve + add FAQ | P0 | `/bookings`, `/bookings/[id]` |
| Cancellation and refunds | Partial | #05, #06, #08, #42 | Policy approval required | Which controls appear by status | Create factual guide after approval | P0 | Booking cancel/change/refund APIs |
| Payments, fees and invoices | Config-dependent | #07, #33, #40, #73 | Requires provider/legal review | Currency, fee breakdown, coupon, invoice steps | Create cautious guide | P0 | Booking quote, tax/invoice APIs |
| Messaging | Implemented | #22 | Policy only | Start conversation, attachments, off-platform safety | Create guide + FAQ | P1 | `/messages`, `/host/messages` |
| Notifications | Implemented | #35 | Incomplete | Read/mark-all, notification settings | Create FAQ | P1 | `/api/v1/notifications` |
| Reviews and responses | Implemented | #11 | Policy only | Review window, response path, edit limits | Create guide | P1 | `/bookings/[id]/review`, `/host/reviews` |
| Support and resolution | Implemented | `get-help-with-a-reservation`, #13, #52 | Incomplete | Case creation, evidence, escalation | Improve existing draft | P0 | `/profile/tab/support`, `/api/v1/support/cases/*` |
| Guest guidebooks | Implemented | None | Missing | Open shared guidebook, visibility | Create guide | P2 | `/guidebooks/[id]` |
| Host application | Implemented | Become-a-host landing, #10, #21 | Incomplete | Application stages and documents | Create guide | P0 | `/host/onboarding`, `/api/v1/host/application/*` |
| Host dashboard | Implemented | `use-your-host-workspace` | Short | Sections, role permissions, empty states | Improve existing draft | P1 | `/host/dashboard`, `/host/today` |
| Listing creation | Implemented | `create-your-first-listing` | Short but verified | Wizard steps, fields, readiness, submit | Expand existing draft | P0 | `/host/listings/new`, listing APIs |
| Listing editing | Implemented | #09, #23, #32 | Policy only | Sections, save/submit/resubmit | Create guide | P0 | `/host/listings/[id]` |
| Photos and media | Implemented | #23 | Policy only | Upload, ordering, alt text, media limits | Create guide | P1 | `/api/v1/upload/listing-photo` |
| Amenities, rules and arrival | Implemented | #30, #51, #70 | Mixed | Actual fields and configuration limits | Create guide | P1 | Listing editor components |
| Pricing and discounts | Implemented | #49, #62 | Advisory only | Field names, no-income-guarantee disclaimer | Improve calendar draft | P0 | Listing service, price tips |
| Calendar and availability | Implemented | `manage-calendar-and-pricing`, #50 | Short but verified | Date controls, blocked dates, errors | Expand existing draft | P0 | `/host/calendar` |
| Reservation approvals | Implemented | #46, #48 | Generic | Accept/reject flow and states | Create guide | P0 | `/host/today`, host booking APIs |
| Host messaging | Implemented | #22 | Policy only | Booking context and safe communication | Create guide | P1 | `/host/messages` |
| Host disputes/resolution | Partial | #13, #39, #52 | Approval-sensitive | Case actions and evidence | Create after legal review | P1 | Host resolution APIs |
| Earnings and reports | Implemented | #43 | Financial review required | Filters, report downloads, status meanings | Create factual guide | P1 | `/host/earnings`, `payoutService` |
| Payout methods | Config-dependent | #43 | Financial/provider-dependent | Add/verify/default/routing steps | Create after finance review | P1 | `/host/account-settings/payouts` |
| Tax documents | Config-dependent | #24, #43, #73 | Legal/jurisdiction-dependent | Download and taxpayer fields | Create factual guide | P1 | `/host/account-settings/taxes` |
| Reviews and insights | Implemented | #11, #36 | Program claims need review | Metrics and responses | Create guide | P1 | `/host/reviews`, `/host/insights` |
| Promotions/campaigns | Config-dependent | #18, #45, #62 | Eligibility-dependent | Participation states; no guarantees | Create after approval | P2 | `/host/promotions`, campaign APIs |
| Co-host permissions | Implemented | `work-with-cohosts`, #16 | Accurate but short | Invitation/permission states | Improve existing draft | P1 | `/host/co-host`, `listing-cohost` |
| Licensing/compliance | Config-dependent | #10 | Legal/jurisdiction-dependent | Status and verification flow | Create after legal review | P1 | `/host/licenses/*` |
| Cleaning/maintenance operations | Implemented | #24, #51 | Policy only | Operation records and statuses | Create guide | P2 | `/host/operations` |
| Referrals | Partial | #38, `referrals` landing | Not approved | Eligibility/terms | Keep draft; no claims | P1 | `/host/refer`, referral APIs |
| Loyalty/Superhost | Config-dependent | #36, #37, `stayelite` | Not approved | Actual eligibility/benefits | Keep draft; business decision | P1 | Loyalty/Superhost services |
| Unsupported product claims | Unsupported/planned | #27, #44, #45, #58, #60, #69 | Must remain draft | No operational article | Exclude from public IA | P0 | Existing review classification |

## Calculated coverage findings

- Audited feature rows: **36**.
- Existing information documents: **92** (28 articles, 53 policies, 11 landings).
- Application-verified operational drafts: **7**.
- Articles with complete English title, at least one section, and category: **28/28**.
- Article records without related-document links: **5**.
- Article records without FAQ rows: **5**.
- Confirmed outdated articles: **0**; unresolved accuracy review is not counted as outdated.
- Missing operational guides/FAQ expansions identified in this matrix: **18 priority content packages** (some packages can be implemented as an article plus FAQs, without duplicating policy text).
- Unsupported source records: **6**.
- Published information documents/navigation items: **0/0**.
- Current public fallback check: `/help` and `/hosting-resources` return 200 via legacy pages; `/hosting-resources/search?q=calendar` returns 404 until a published information landing exists. This is a publication/readiness gap, not a reason to expose drafts.

The 18 missing packages are not new database records yet. They are the prioritized Phase 14.2 authoring queue.
