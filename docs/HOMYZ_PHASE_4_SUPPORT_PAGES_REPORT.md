# Homyz Phase 4 — Support Pages Report

## Result

**COMPLETE for internal review.** No support content was published and no production database was accessed.

## Implemented routes

| Support page | Public route | Internal, `cms.preview`-gated review route | Database landing |
| --- | --- | --- | --- |
| Cancellation & refunds | `/cancellation-policy` | `/admin/information-preview/cancellation-and-refunds` | `cancellation-and-refunds` |
| Payments & fees | `/payments-and-fees` | `/admin/information-preview/payments-and-fees` | `payments-and-fees` |
| Trust & safety | `/safety` | `/admin/information-preview/trust-and-safety` | `trust-and-safety` |
| Contact Support | `/contact-support` | `/admin/information-preview/contact-support` | `contact-support` |

The public routes render only a `PUBLISHED` landing. The internal routes query the same structured database records after the server-side `cms.preview` check. Anonymous requests to all four preview paths redirect to `/login`.

## Database content and source coverage

The idempotent `information:prepare-review --commit` command now creates four review-only landing records, 8 landing FAQs, and 33 source-document relations. The isolated review database contains 82 information documents in total: 74 imported sources, 2 Phase 3 review landings, 2 verified application guides, and these 4 support landings. All remain `DRAFT`; published-information count is **0**.

| Page | Imported documents reused |
| --- | --- |
| Cancellation & refunds | 05 Guest Cancellation Policies; 06 Major Disruptive Events & Extenuating Circumstances; 08 Guest Rebooking and Refund; 18 Reservation Modifications, Travel Credits & Promotions; 42 Individual Emergencies & Flexible Exceptions |
| Payments & fees | 07 Payments Terms of Service; 24 Cleaning Fees, Extra Services & Local Taxes; 33 Currency Conversion & Exchange Rate; 40 Security Deposits & Card Pre-Authorization; 69 Service Outage & Payment Gateway Fallback; 73 Billing Disputes & Invoice Corrections |
| Trust & safety | 04 Nondiscrimination & Inclusion; 12 Trust & Safety Guidelines; 21 Identity Verification & Risk Screening; 25 Account Integrity, Fraud & Platform Abuse; 34 Anti-Trafficking & Community Safety; 53 Phishing, Account Takeover & Security Alerts; 56 Family, Child & Infant Safety; 57 Shared Amenities, Pools & Facilities; 63 Staff & Domestic Workers; 65 Vulnerability Disclosure; 68 Permitted Gatherings; 72 Cultural, Prayer & Local Hospitality Etiquette; 74 Parking, Vehicle Safety & EV Charging |
| Contact Support | 13 Resolution Center & Damage Protection; 32 Listing Deactivation, Appeals & Account Suspension; 52 Complaint Handling & Escalation; 59 Technical Troubleshooting & Platform Status; 69 Service Outage & Payment Gateway Fallback, plus selected related help materials |

Documents 07, 08, 13, 18, 24, 33, 40, 69 and 73 remain review-only because their claims need payment, protection, program, or product approval. #69 remains unsupported and draft. No percentages, timelines, payout promises, protection coverage, emergency guarantee, or live payment claim was introduced.

## Product integrations

- **Reservation help:** links to the existing authenticated `/bookings` and `/profile/tab/support` flows; it does not recalculate or replace booking policy logic.
- **Support:** the Contact Support role/topic selector matches database-linked articles, then directs Guests to `/profile/tab/support` and Hosts to `/host/support`. It does not create a ticket or chat system.
- **Payment boundary:** code review confirmed the default booking payment policy remains `DEFERRED` with mock-mode support; the page explicitly remains review-only rather than advertising payment capture, settlement, refunds, deposits, or payout capability.
- **Footer/navigation:** no footer configuration or public navigation link was changed. Existing footer destinations remain intact pending Phase 10.

## Airbnb reference mapping

The layouts take the following structural—not textual or commercial—ideas from Airbnb:

| Homyz page | Reference pattern used |
| --- | --- |
| Cancellation & refunds | Breadcrumb, reservation-oriented hero, policy/article cards, FAQ disclosure and account-specific next step from Airbnb cancellation guidance. |
| Payments & fees | Topic-family grouping and clearly separated payment/help paths from Airbnb’s payment topic index. |
| Trust & safety | Safety-topic grouping, concise explanatory hero and action-oriented guidance cards from Airbnb’s safety index. |
| Contact Support | Role-first Help Center discovery and progressive “find the right help” flow, without AI chat, phone-support, or protection claims. |

Reviewed references: [Airbnb Help Center](https://www.airbnb.com/help), [guest cancellation article](https://www.airbnb.com/help/article/169), [cancellation-policy locator](https://www.airbnb.com/help/article/149), [payments topic](https://www.airbnb.com/help/topic/1354), [safety topic](https://www.airbnb.com/help/topic/1395), and [Contact Support article](https://www.airbnb.com/help/article/1542).

## Actual screenshots

Screenshots were captured from a temporary published state in the isolated local database, then the seed command restored every record to `DRAFT`.

| Page | Desktop | Tablet | Mobile |
| --- | --- | --- | --- |
| Cancellation & refunds | [desktop](../artifacts/phase4-screenshots/cancellation-and-refunds-desktop.png) | [tablet](../artifacts/phase4-screenshots/cancellation-and-refunds-tablet.png) | [mobile](../artifacts/phase4-screenshots/cancellation-and-refunds-mobile.png) |
| Payments & fees | [desktop](../artifacts/phase4-screenshots/payments-and-fees-desktop.png) | [tablet](../artifacts/phase4-screenshots/payments-and-fees-tablet.png) | [mobile](../artifacts/phase4-screenshots/payments-and-fees-mobile.png) |
| Trust & safety | [desktop](../artifacts/phase4-screenshots/trust-and-safety-desktop.png) | [tablet](../artifacts/phase4-screenshots/trust-and-safety-tablet.png) | [mobile](../artifacts/phase4-screenshots/trust-and-safety-mobile.png) |
| Contact Support | [desktop](../artifacts/phase4-screenshots/contact-support-desktop.png) | [tablet](../artifacts/phase4-screenshots/contact-support-tablet.png) | [mobile](../artifacts/phase4-screenshots/contact-support-mobile.png) |

[Arabic RTL fallback capture](../artifacts/phase4-screenshots/contact-support-arabic-rtl-mobile.png) verifies right-to-left shell/layout behavior while the approved Arabic content set is absent, so English database content intentionally remains the fallback.

## Verification

- Isolated PostgreSQL: fresh Phase 3 import database and separate re-import database; seed re-run was idempotent.
- Preview access: unauthenticated requests to each new preview route returned `307` to `/login`.
- Draft privacy: public service reads and public search returned no support landing records after restoration; final isolated database published count was 0.
- Responsive render: all four routes returned HTTP 200 only during the temporary isolated publication used for screenshot capture; desktop (1440px), tablet (834px), and mobile (390px) were captured.
- Passed: `prisma validate`, `prisma generate`, TypeScript typecheck, information foundation unit/integration tests, and CMS/footer regression tests.
- Known unrelated regression baseline: the existing support-resolution static contract test has one stale assertion for an older `assignedAdminId` implementation. It does not involve the Phase 4 files or support-route behavior. The seven legacy regression failures recorded in the Phase 3 verification remain baseline items and were not changed.

## Remaining approval blockers

1. Legal/product/content-owner approval and explicit publication for every source document and support landing.
2. Payment, protection, deposit, payout and invoice claims require verified product capability before publication.
3. Approved Arabic translations are still required before localized support content can replace English fallback.
4. Footer integration remains deferred to Phase 10.
