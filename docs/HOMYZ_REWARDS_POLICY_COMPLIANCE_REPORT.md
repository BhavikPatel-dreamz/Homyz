# Homyz Rewards — December 2026 Policy Compliance Audit Report

**Date:** 2026-12-29  
**Source of Truth:** `var/information-source/0b536ae99cedbfc7010ec57580a5d0697d327c18938e78a5b5450516d4329f41/37_Homyz_Guest_Loyalty_and_Rewards_Program.docx` (`sourceDocumentVersion: "December 2026"`, Jurisdiction: Kingdom of Saudi Arabia, Information Document `#37`, ID `cmxrc1lgg004g24as7lsqc3gk`).  
**Database Safety:** Read-only audit against `pgdb.dddemo.net:25432`. **Zero** production/remote data writes, **zero** schema migrations, **zero** commercial rule changes.  
**Stored `AppSettings` Config Row (`homyz_rewards.config`):** `[]` (none stored — runtime uses `DEFAULT_HOMYZ_REWARDS_CONFIG`).

---

## 1. Authoritative Policy Text (Verbatim from DOCX #37)

> **Homyz Rewards: Guest Loyalty & Membership Program**  
> Membership tiers, point accumulation rules, redemption options, and expiration terms for returning Guests. Last Updated: December 2026 | Jurisdiction: Kingdom of Saudi Arabia
>
> **1. Membership Tiers & Progression**  
> Every registered Homyz Guest is automatically enrolled in Homyz Rewards at no cost. Guests progress through three membership tiers based on completed nights or total qualifying spend within a calendar year:
> - **Explorer Tier (0–4 Nights):** Member-only seasonal rates and instant digital check-in access.
> - **Voyager Tier (5–14 Nights):** Earn 1.5x Homyz Points per SAR spent, priority customer support routing, and complimentary late check-out requests (subject to Host availability).
> - **Ambassador Tier (15+ Nights):** Earn 2x Homyz Points per SAR spent, 24/7 dedicated VIP concierge support, and one complimentary flexible cancellation upgrade per year.
>
> **2. Earning & Redeeming Homyz Points**  
> Points are credited to your Homyz Wallet 48 hours after check-out from a completed, paid stay. Points may be redeemed directly at checkout toward future accommodation bookings on Homyz (100 Points = SAR 1.00). Points remain valid for 18 months from the date of last qualifying booking activity and have no cash redemption value.

---

## 2. Executive Compliance Summary (All 10 Requirements)

| # | Requirement | Status | Summary of Code / DB / Test Evidence |
|---|---|---|---|
| 1 | Explorer `0–4`, Voyager `5–14`, Ambassador `15+` qualifying nights | **PASS** | `resolveRewardsTier()` and `DEFAULT_HOMYZ_REWARDS_CONFIG.tiers` enforce `0–4`, `5–14`, `15+` (`lib/rewards/rewards-config.ts:75-79, 244-248`). Unit tests cover `0, 4, 5, 14, 15, 40`. DB: 5 wallets match tier boundaries (`13, 7, 6, 12` → Voyager; `26` → Ambassador). |
| 2 | Annual tier progression by completed nights **OR** qualifying spend | **FAIL** *(Missing Policy)* | Night-based calendar-year progression works (`computeNightsByUser`, `calendarYearBounds`), **but OR-spend progression is NOT implemented** because DOCX #37 does **not** define any SAR spend thresholds (`annualQualifyingSpendSar: null`). |
| 3 | Voyager `1.5×` & Ambassador `2×` multipliers; identify actual base earning rate & whether formally defined | **FAIL** *(Missing Policy + Defect)* | Multipliers `1.5` (Voyager) and `2` (Ambassador) are configured and verified in DB (`impliedMult` ≈ `1.50` / `2.00` on all 18 entries). **However:** (a) DOCX #37 does **not** formally define an Explorer base earning rate or whether `1.5x`/`2x` multiplies a base `1 pt/SAR` rate vs. `100 pts/SAR`, nor whether spend includes VAT/cleaning/tourism fees (`netPaidSar` currently uses full captured gross total including taxes & cleaning); (b) **retrospective tiering** applied `2x` to the Ambassador's earliest stays (nights 1–13); (c) **4 of 18 DB entries credited non-SAR bookings (AED/EUR/INR) 1:1 as SAR** (code defect fixed for future runs). |
| 4 | Credit points exactly 48h after checkout, only for completed and fully paid stays | **FAIL** *(Partial — No Scheduler & Historical Non-SAR)* | `creditDelayHours = 48`, `resolveCheckoutTimestamp()` uses `scheduledCheckOutAt ?? endDate` (`Asia/Riyadh` etc.), and `isCreditEligible()` enforces exact millisecond cutoff (unit-tested `07:59:59Z` false vs `08:00:00Z` true). All 18 DB entries were credited `1,627–2,350` hours post-checkout with `status=CONFIRMED` & `CAPTURED` (`capturedAmount === amount === totalPrice`). **Defects:** (a) **no scheduled cron/worker** exists — only manual `POST /api/v1/admin/rewards/process`; (b) prior `isBookingPaid()` did not enforce `capturedAmount >= amount` / `totalPrice` (**fixed**); (c) prior `creditEligibleBookings()` did not exclude non-SAR stays (**fixed** for future runs). |
| 5 | Redeem `100` points for `SAR 1` at checkout | **FAIL** *(Unwired / Policy-Gated)* | Conversion math is exact (`pointsPerSarUnit = 100`, `pointsToSar(100) === 1`, unit-tested). Two-phase atomic service methods (`reservePointsForCheckout`, `commitReservedPoints`, `releaseReservedPoints`) exist in `services/homyz-rewards.service.ts:696-845`. **However:** `redemptionEnabled` defaults to `false`, and **zero checkout/booking UI or API routes** call these methods. `RewardRedemption` count in DB = `0`. |
| 6 | Expire points 18 months from last qualifying booking activity | **FAIL** *(Partial — No Scheduler)* | `expirationMonths = 18` and `computeAllTimeLastActivityMap()` tracks all-time paid completed stays using `scheduledCheckOutAt ?? endDate`. **Defects fixed:** (a) `getExpirationDate()` used `setUTCMonth()` which overflowed month-end dates (`2025-08-31 + 18mo → 2027-03-03` instead of `2027-02-28` — **fixed** with day clamping + unit tests); (b) `expireInactivePoints()` incremented counters inside `$transaction()` (**fixed**). **Remaining gap:** no automated cron trigger; exact definition of "qualifying booking activity" (stay checkout vs. redemption) is not formally defined. |
| 7 | Prevent cash redemption | **PASS** | `cashRedemptionAllowed: false` is typed literal `false`, hardcoded in `parseStoredConfig()` and `updateConfig()`, and no payout/withdrawal endpoint touches `PointsAccount` or `PointsLedgerEntry`. |
| 8 | Validate wallet balances against transaction ledger (incl. Ambassador `18,959` pts / `9` earn entries) | **PASS** *(Ledger Integrity)* / **FIXED** *(Overview Visibility)* | All **5 `PointsAccount` rows** (`65,620` pts total) match `SUM(PointsLedgerEntry.*Delta)` with **0 discrepancies**, including **Ambassador `xamaxogi@mailinator.com` = `18,959` pts across `9` `EARN` entries**. **Defect fixed:** `getOverview()` and `listGuests()` previously filtered `role: Role.USER`, hiding 3 multi-role wallets (`41,422 / 65,620` pts = **63.1%**) while still summing them in `totalOutstandingPoints`. Changed to `roles: { has: Role.USER }`, reconciling `visibleSum: 65,620 === totalOutstandingPoints: 65,620`. |
| 9 | Verify booking IDs, payment status, checkout timestamps, eligibility, duplicate prevention, expiration | **PASS** *(No Duplicates, Valid IDs)* / **FAIL** *(Non-SAR & Date-Drift Data)* | `0` duplicate `EARN` entries per booking (`idempotencyKey = rewards:booking-earn:${bookingId}`, unique index in DB). All 18 referenced bookings exist, are `CONFIRMED`, and `CAPTURED` (`capturedAmount === amount === totalPrice`). Re-running `creditEligibleBookings` at `11:28:52Z` credited `0` / skipped `59`. **Discrepancies found:** (a) **4 non-SAR stays credited 1:1 as SAR** (see Section 3); (b) some seeded bookings have `priceBreakdown.checkOut` differing from `Booking.endDate` (e.g., `cmuwmykqn0008h6asb14lcsm1`: `endDate=2026-09-22`, `priceBreakdown.checkOut=2026-10-22`); (c) `ADMIN` and `HOST` multi-role accounts earned points (`41,422` pts). |
| 10 | Verify refunds, cancellations & booking changes do not produce incorrect points | **NOT VERIFIED** *(Unwired in Live Flows)* | Code has `reconcileRefundedBookingRewards()` + `calculateRefundClawbackPoints()` (unit-tested for partial/full/over-refund capping) and **now audits zero-deduction shortfalls** (**fixed**). **However:** **0 call sites** exist in `services/refund.service.ts`, `services/booking.service.ts`, or `services/payment-webhook.service.ts`. DB has **0 refunded/partially-refunded bookings** and only **1 `VOIDED`/`CANCELLED` booking** (`cmvjfd6h800cv3nqyajuvcxcf`, `hasEarnEntry: false`). Booking date/price modifications have no automated reward adjustment hook. |

---

## 3. Live Database Wallet & Ledger Reconciliation (Read-Only Evidence)

**Audit Logs Present (3 runs on `2026-12-29`):**
- `11:28:40.303Z` `REWARDS_CREDIT_BATCH_RUN`: `18 credited (65620 pts), 41 skipped` (actor: `admin@homyz.local`)
- `11:28:52.072Z` `REWARDS_CREDIT_BATCH_RUN`: `0 credited (0 pts), 59 skipped` *(idempotency proven on live DB)*
- `11:28:55.822Z` `REWARDS_EXPIRATION_BATCH_RUN`: `0 accounts (0 pts)`

### All 5 Wallets (`0` Ledger Discrepancies)

| Email | Primary `role` (`roles`) | Paid Nights | Tier | `availableBalance` | `SUM(availableDelta)` | `pending`/`reserved` | Entries | Non-SAR Paid Stays | Expiration (`18m` from `scheduledCheckOutAt`) |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| `xamaxogi@mailinator.com` | `USER` (`[USER]`) | 26 | **AMBASSADOR** | **18,959** | **18,959** | `0 / 0` | **9** | **1 (`EUR`)** | `2028-04-17T16:30:00Z` |
| `admin@homyz.local` | `ADMIN` (`[ADMIN, HOST, USER]`) | 12 | **VOYAGER** | 29,040 | 29,040 | `0 / 0` | 1 | 0 | `2028-04-22T16:30:00Z` |
| `adams@gmail.com` | `HOST` (`[HOST, USER]`) | 13 | **VOYAGER** | 6,947 | 6,947 | `0 / 0` | 4 | **3 (`AED, AED, INR`)** | `2028-04-12T12:30:00Z` |
| `sanel@mailinator.com` | `HOST` (`[HOST, USER]`) | 7 | **VOYAGER** | 5,435 | 5,435 | `0 / 0` | 2 | 0 | `2028-04-05T13:30:00Z` |
| `user_390123456789@homyz.app` | `USER` (`[USER]`) | 6 | **VOYAGER** | 5,239 | 5,239 | `0 / 0` | 2 | 0 | `2028-04-10T13:30:00Z` |
| **TOTAL** | **5 wallets** | — | — | **65,620** | **65,620** | `0 / 0` | **18** | **4** | — |

### Ambassador Wallet Verification (`cmuksysuo000agdas2ljqfx90` — `xamaxogi@mailinator.com`)

| # | Ledger Entry ID | Booking ID | Curr | Nights | Net Paid (minor/100) | Tax / Cleaning | `pts` | Implied Mult | `scheduledCheckOutAt` | Hours Since CO | Issue |
|---:|---|---|---|---:|---:|---|---:|---:|---|---:|---|
| 1 | `cmy8mhryz000ildastqzm4e19` | `cmumhaxwm001qg4asa7ts7uef` | SAR | 1 | 204.80 | 41.60 / 24.00 | 409 | `1.9971` | `2026-09-30T13:30:00Z` | 2158.0 | Retroactive `2x` on 1st night |
| 2 | `cmy8mhrp6000cldasn15s7fbe` | `cmumchz0h000qg4as412n2chr` | SAR | 2 | 682.76 | 121.45 / 20.00 | 1,365 | `1.9992` | `2026-10-02T13:30:00Z` | 2110.0 | Retroactive `2x` |
| 3 | `cmy8mhrfa0006ldas06uxuy3q` | `cmuzfs7v50001uqasonz240dk` | SAR | 2 | 782.00 | 0.00 / 82.00 | 1,564 | `2.0000` | `2026-10-03T13:30:00Z` | 2086.0 | Retroactive `2x` |
| 4 | `cmy8mhs1r000jldaskihpad6i` | `cmunwtewp000iheas8ajcnyrq` | SAR | 2 | 554.67 | 105.25 / 23.00 | 1,109 | `1.9994` | `2026-10-03T13:30:00Z` | 2086.0 | Retroactive `2x` |
| 5 | `cmy8mhrhf0007ldasvnejckst` | `cmunvc8eb0001heassfcxbgdb` | SAR | 3 | 610.19 | 129.75 / 24.00 | 1,220 | `1.9994` | `2026-10-08T13:30:00Z` | 1966.0 | Retroactive `2x` |
| 6 | `cmy8mhs3j000kldasgys9vhva` | `cmunwrh8l000bheasglx2pg77` | SAR | 3 | 4,915.70 | 675.00 / 80.00 | 9,831 | `1.9999` | `2026-10-08T13:30:00Z` | 1966.0 | Retroactive `2x` |
| 7 | `cmy8mhrr3000dldasrh69p7tk` | `cmunxsl4m000pheas60kk9as2` | SAR | 2 | 471.72 | 94.75 / 23.00 | 943 | `1.9991` | `2026-10-14T13:30:00Z` | 1822.0 | Reaches 15 nights (Ambassador) |
| 8 | `cmy8mhs9l000mldasyh4jca04` | `cmunzyp6c001fheasds46st20` | SAR | 2 | 401.07 | 94.55 / 25.00 | 802 | `1.9997` | `2026-10-14T13:30:00Z` | 1822.0 | Valid `2x` SAR |
| 9 | `cmy8mhr9w0003ldas2k4u9y4o` | `cmuzg2mz40007uqasde8f8b1d` | **EUR** | 9 | 858.00 | 0.00 / 45.00 | 1,716 | `2.0000` | `2026-10-17T16:30:00Z` | 1747.0 | **NON-SAR (`EUR`) credited 1:1 as SAR** |
| **Sum** | **9 entries** | — | — | **26** | — | — | **18,959** | — | — | — | Matches `PointsAccount.availableBalance` |

*Other non-SAR bookings already credited 1:1 as SAR (left untouched per no-production-write rule):*
- `cmumi1oov0000clasrh844uat` (`adams@gmail.com`, Voyager): `AED 341.57` → `512 pts`
- `cmumdkuic0002m1aslyl58p3f` (`adams@gmail.com`, Voyager): `AED 1,056.53` → `1,584 pts`
- `cmuclffc1000337ash1dhfonq` (`adams@gmail.com`, Voyager): `INR 634.55` → `951 pts` *(major distortion: INR ≠ SAR)*

---

## 4. Confirmed Implementation Defects vs. Missing Policy Definitions

### A. Confirmed Implementation Defects — FIXED Now (Zero Policy Invented)
1. **Non-SAR bookings credited 1:1 as SAR** (`services/homyz-rewards.service.ts` + `lib/rewards/rewards-config.ts`): Added `isBookingEligibleCurrencyAndFullyPaid()`. `creditEligibleBookings()` now skips non-SAR bookings and reports `skippedNonSar` pending an approved FX conversion rule. Payment capture is checked *before* currency so unpaid non-SAR stays never count as paid nights or qualifying activity.
2. **`isBookingPaid()` did not verify full payment capture**: Now verifies `capturedAmount >= amount` for every qualifying payment and `capturedMinor >= booking.totalPrice` (when set), plus `capturedMinor > refundedMinor`.
3. **Month-end `18`-month expiration overflow** (`lib/rewards/rewards-config.ts`): `getExpirationDate()` replaced `setUTCMonth()` overflow with explicit UTC month-end clamping (`2025-08-31 + 18mo → 2027-02-28`, `2026-08-30/31 + 18mo → 2028-02-29`).
4. **Overview / Guests tab hid 3 of 5 active wallets (`63.1%` of points)** (`services/homyz-rewards.service.ts`): Switched `getOverview()` and `listGuests()` from `role: Role.USER` to `roles: { has: Role.USER }`, reconciling `visibleSum: 65,620 === totalOutstandingPoints: 65,620`.
5. **Transaction-retry counter inflation in `expireInactivePoints()`**: Moved `expiredAccounts` / `totalPointsExpired` increments outside `$transaction()`.
6. **Silent zero-deduction shortfalls in `reconcileRefundedBookingRewards()`**: Added conditional `updateMany` check and `AuditLog` entries (`REWARDS_REFUND_CLAWBACK_SHORTFALL` / `REWARDS_REFUND_RECONCILED`).

### B. Confirmed Implementation / Integration Gaps — NOT Changed (Requires Approval / Ops Wiring)
1. **Historical ledger entries (`4` non-SAR stays)** remain untouched in the DB (`pgdb.dddemo.net:25432`). Requires approved reversal/adjustment plan before touching live records.
2. **No automated scheduler/cron** calls `creditEligibleBookings()` or `expireInactivePoints()`.
3. **No live refund/cancellation/booking-change hook** calls `reconcileRefundedBookingRewards()` from `refund.service.ts`, `booking.service.ts`, or `payment-webhook.service.ts`.
4. **No checkout redemption UI/API integration** (intentionally gated behind `redemptionEnabled: false`).

### C. Missing / Unresolved Policy Definitions (Must Be Approved — Never Invented)
1. **Base earning rate & earn base:** Confirm whether Explorer earns `0` or `1.0 pt/SAR`, whether `1.5×`/`2×` multiply `1 pt/SAR` (giving `1.5%`/`2.0%` return at `100 pts = SAR 1.00`), and whether points accrue on **accommodation subtotal only** or **gross total including VAT, tourism fees, and cleaning**.
2. **Annual qualifying spend SAR thresholds:** DOCX #37 specifies "completed nights **or** total qualifying spend" without giving any SAR amounts.
3. **Retroactive vs. prospective tier earning:** Confirm whether crossing 5 or 15 nights upgrades multipliers *only on subsequent stays* or retroactively for the calendar year.
4. **Tier renewal & soft-landing:** Confirm calendar-year reset vs. retaining earned tier through the following calendar year.
5. **Non-SAR FX conversion rule:** Confirm whether foreign-currency stays convert using existing `exchangeRateService` (and at booking date vs. checkout date vs. credit date) or are excluded.
6. **Checkout redemption caps, min points, VAT, promo stacking:** Confirm minimum/increment rules (e.g., multiples of 100 pts), max % of booking payable by points, and coupon stacking.
7. **Account eligibility (`ADMIN` / `HOST` roles):** Confirm whether staff/host accounts booking as guests should earn points (`41,422 / 65,620` pts currently belong to `ADMIN`/`HOST` accounts with `USER` in `roles`).
8. **Qualifying activity for 18-month expiration:** Confirm whether redeeming points or receiving partial refunds resets the 18-month clock or only completed paid stays do.
9. **Informational perks SLAs:** Assign owners for seasonal rates, priority support routing, late check-out requests, 24/7 VIP concierge, and annual flexible cancellation upgrade quota.

---

## 5. Regression Test & Verification Evidence

- **Unit & Regression Tests (`lib/rewards/rewards.test.ts`):** **`7 / 7 PASS`** (includes new tests for month-end 18-month clamping, non-SAR blocking, under-captured blocking, unpaid non-SAR returning `NOT_FULLY_PAID`, fully refunded blocking, and partially refunded SAR eligibility).
- **ESLint + Diff Hygiene (`lib/rewards/rewards-config.ts`, `lib/rewards/rewards.test.ts`, `services/homyz-rewards.service.ts`):** **PASS** (exit code `0`, `0` errors, `0` warnings).
- **Live Read-Only DB Reconciliation (Post-Fix):** **`PASS`** — `enrolledActive: 190`, `tiers: { EXPLORER: 185, VOYAGER: 4, AMBASSADOR: 1 }`, `totalOutstandingPoints: 65,620`, `visibleWallets: 5`, `visibleSum: 65,620`.
- **Ambassador Wallet Check:** `xamaxogi@mailinator.com` → `AMBASSADOR`, `26` nights, `18,959` pts, `9` `EARN` entries, expires `2028-04-17T16:30:00Z`.

