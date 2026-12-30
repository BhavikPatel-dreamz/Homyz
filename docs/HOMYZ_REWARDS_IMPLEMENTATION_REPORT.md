# Homyz Rewards — Complete Public & Admin Implementation Report

**Date:** 2026-12-29  
**Scope:** End-to-end Homyz Rewards system reusing existing Prisma models (`PointsAccount`, `PointsLedgerEntry`, `Booking`, `BookingPayment`, `User`, `AppSettings`, `AuditLog`) — **zero schema migrations, zero duplicate wallet tables, zero production database writes.**

---

## 1. Public Website (`guest-loyalty-and-rewards-program`)
- **Authoritative Puck layout:** [homyz-rewards.ts](file:///media/drive/shihab/Homyz/lib/page-builder/homyz-rewards.ts) renders:
  - Hero: `Homyz Rewards: Guest Loyalty & Membership Program` + supplied introduction + CTAs (`Explore stays` → `/listings`, `Membership tiers` → `#membership-tiers`).
  - Three visually distinct membership tier cards (`Explorer Tier 0–4 Nights`, `Voyager Tier 5–14 Nights`, `Ambassador Tier 15+ Nights`).
  - Accessible tier benefits comparison table.
  - Points earning (`48 hours after check-out`), redemption (`100 Points = SAR 1.00`), and expiration (`18 months from last qualifying booking activity`, `no cash redemption value`).
  - Closing CTA (`Explore stays` → `/listings`, `Help Center` → `/help`).
- **Removed from public experience:** StayElite, Referral Credit, `Last Updated: December 2026` / publication timestamps, social feed, likes, and comments.
- **Footer default updated:** [footer-config.ts](file:///media/drive/shihab/Homyz/lib/cms/footer-config.ts) points `Homyz Rewards` to `/policies/guest-loyalty-and-rewards-program`.
- **Guarded DB updater (dry-run verified, 0 writes):** [update-homyz-rewards-page.ts](file:///media/drive/shihab/Homyz/scripts/update-homyz-rewards-page.ts).

---

## 2. Centralized Rewards Configuration & Business Logic
- **Config & pure rules:** [rewards-config.ts](file:///media/drive/shihab/Homyz/lib/rewards/rewards-config.ts)
  - `Explorer` (`0–4` completed nights), `Voyager` (`5–14` nights, `1.5x`), `Ambassador` (`15+` nights, `2x`).
  - `100 Points = SAR 1.00`, `48` hours post-checkout credit delay, `18` months inactivity expiration, `cashRedemptionAllowed: false`.
  - No invented qualifying-spend thresholds.
- **Transactional service:** [homyz-rewards.service.ts](file:///media/drive/shihab/Homyz/services/homyz-rewards.service.ts)
  - `getConfig()` / `updateConfig()` persisted in `AppSettings` (`key: "homyz_rewards.config"`), audited via `auditService.record()`, never retroactively alters past ledger entries.
  - `getOverview()` computes real DB counts (enrolled guests, tier counts, outstanding points & SAR value, earned, redeemed, expiring within 30 days, recent transactions).
  - `listGuests()` & `getGuestProfile()` return searchable, tier-filterable guest rewards profiles, qualifying completed paid stays, tier progression, balance, expiration date, and immutable ledger.
  - `adjustPoints()` & `reverseTransaction()` require mandatory reasons (`>= 5` chars), prevent negative balances, enforce idempotency keys / `reversalOfEntryId @unique`, and create audit records.
  - `creditEligibleBookings()` credits `CONFIRMED` + paid stays after `48h` post-checkout with idempotency key `rewards:booking-earn:${bookingId}`.
  - `redeemPointsForBooking()` atomically debits `REDEEM_COMMIT` at `100 Points = SAR 1.00` with balance & enabled-flag guards.
  - `expireInactivePoints()` expires balances after `18` months without qualifying activity (queries all-time paid stays, not only current calendar year).

---

## 3. Admin API Routes & Permissions
All endpoints under `app/api/v1/admin/rewards/`:
| Route | Method | Permission | Purpose |
|---|---|---|---|
| `/api/v1/admin/rewards/overview` | `GET` | `LOYALTY_OVERVIEW_VIEW` | Dashboard metrics, tier rules, recent transactions |
| `/api/v1/admin/rewards/guests` | `GET` | `LOYALTY_POINTS_VIEW` | Searchable, filterable, paginated guest rewards list |
| `/api/v1/admin/rewards/guests/[userId]` | `GET` | `LOYALTY_POINTS_VIEW` | Individual guest wallet, bookings, and ledger |
| `/api/v1/admin/rewards/adjust` | `POST` | `LOYALTY_POINTS_ADJUST` | Audited manual point adjustment |
| `/api/v1/admin/rewards/reverse` | `POST` | `LOYALTY_POINTS_ADJUST` | Audited compensating transaction reversal |
| `/api/v1/admin/rewards/transactions` | `GET` | `LOYALTY_HISTORY_VIEW` | Filtered immutable ledger history |
| `/api/v1/admin/rewards/config` | `GET` / `PUT` | `LOYALTY_OVERVIEW_VIEW` / `LOYALTY_TIERS_MANAGE` | Read/update centralized Rewards config |
| `/api/v1/admin/rewards/process` | `POST` | `LOYALTY_POINTS_ADJUST` | Run idempotent eligible-credit or expiration batch |

---

## 4. Admin Dashboard UI (`/admin/rewards`)
- **Page & client:** [app/(protected)/admin/rewards/page.tsx](file:///media/drive/shihab/Homyz/app/(protected)/admin/rewards/page.tsx) + [rewards-admin-client.tsx](file:///media/drive/shihab/Homyz/components/admin/rewards/rewards-admin-client.tsx).
- **Sidebar:** Single **Homyz Rewards** link added in [admin-sidebar.tsx](file:///media/drive/shihab/Homyz/components/admin/admin-sidebar.tsx) (legacy `StayElite`, `Referral Credits`, and `Travel Stamps` remain removed).
- **Tabs:** Overview, Membership Tiers, Guests & Wallets (with wallet modal + Adjust modal), Transactions (with filters + Reverse modal), Configuration (with mandatory audit reason + confirmation).

---

## 5. Active vs. Informational Benefits (Honest Distinction)
| Tier | Benefit | Status |
|---|---|---|
| Explorer | Instant digital check-in access | **ACTIVE** |
| Explorer | Member-only seasonal rates | **INFORMATIONAL** (requires separate seasonal campaign activation) |
| Voyager | 1.5x Homyz Points per SAR spent | **ACTIVE** (batch processor & ledger) |
| Voyager | Priority customer support routing | **INFORMATIONAL** (ticket dispatch routing not automated) |
| Voyager | Complimentary late check-out requests (subject to Host availability) | **INFORMATIONAL** (handled manually via messaging) |
| Ambassador | 2x Homyz Points per SAR spent | **ACTIVE** (batch processor & ledger) |
| Ambassador | 24/7 dedicated VIP concierge support | **INFORMATIONAL** (requires staffed concierge ops) |
| Ambassador | One complimentary flexible cancellation upgrade per year | **INFORMATIONAL** (requires approved cancellation-override workflow) |

---

## 6. Verification & Remaining Notes
- **Unit tests:** Executed `lib/rewards/rewards.test.ts` + `lib/page-builder/homyz-rewards.test.ts` + all 8 existing suites (see final run summary).
- **ESLint & `git diff --check`:** Clean on all new/modified Rewards files.
- **Not run against production / live browser:** No writes were performed against the connected database (`pgdb.dddemo.net:25432`), and local web/DB servers are not running in this environment. Test batch jobs (`credit_eligible`, `expire_inactive`) and live checkout UI integration against an isolated database before enabling in production.
- **Booking checkout UI note:** `homyzRewardsService.redeemPointsForBooking()` is implemented and atomic on the server, ready to be wired into the live checkout quote/payment flow once commercial policy approval is signed off.

