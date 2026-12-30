# Homyz Rewards — Production Review, Hardening & PASS/FAIL Report

**Date:** 2026-12-29  
**Scope:** End-to-end review and hardening of Homyz Rewards (Admin 5-tab console, Guest Rewards dashboard, transactional ledger, atomic checkout reserve/commit/release, refund clawbacks, 48h timezone-aware earning, 18-month expiration, liability guardrails, and commercial policy gaps).  
**Database Safety:** Zero production writes, zero schema migrations, zero automatic deployment.

---

## 1. Points Liability Audit (CRITICAL Finding #4)

- **Earning vs. Redemption Rate Clarification:**
  - Redemption rate (`pointsPerSarUnit`): **`100` Points = `SAR 1.00`**
  - Earning rates (per doc `#37`):
    - **Explorer (`0–4 nights`):** `0` pts/SAR (`0.00%` effective return) — doc specifies no base multiplier.
    - **Voyager (`5–14 nights`):** `1.5` pts/SAR (`1.50%` effective return).
    - **Ambassador (`15+ nights`):** `2.0` pts/SAR (`2.00%` effective return).
  - **Risk Identified:** Configuring `100 pts/SAR` as an earning rate alongside `100 pts = SAR 1.00` redemption would create **100%–200% cashback liability**.
  - **Guardrail Implemented:** Added `calculateEffectiveRewardPercent()` and `getLiabilityAssessment()` in [rewards-config.ts](file:///media/drive/shihab/Homyz/lib/rewards/rewards-config.ts) with `NORMAL` / `ELEVATED` (`>5%`) / `EXCESSIVE` (`>10%`) warnings displayed directly on the Admin **Configuration** tab — without silently altering any commercial rule.
  - **Redemption Safety Default:** `redemptionEnabled` defaults to `false` until commercial policy approval.

---

## 2. Commercial Policy Gaps Requiring Approval (Not Invented)
All 5 policy gaps are surfaced transparently inside `COMMERCIAL_POLICY_GAPS` and the Admin **Configuration** tab:
1. **Earning rate vs. redemption liability:** Confirm `0` (or `1.0`) / `1.5` / `2.0` pts per SAR on net room subtotal excluding VAT/fees.
2. **Annual qualifying spend thresholds:** Currently night-based only (`0–4 / 5–14 / 15+`). Approve explicit SAR thresholds before enabling OR-spend progression.
3. **Tier renewal & soft-landing:** Confirm calendar-year evaluation vs. rolling/next-year retention.
4. **Checkout redemption caps & promo stacking:** Approve max % of booking payable by points, min redemption threshold, VAT exclusion, and coupon stacking.
5. **Informational perks operations:** Assign owners/SLAs for seasonal member rates, priority support routing, late check-out requests, 24/7 VIP concierge, and annual flexible cancellation upgrade quota.

---

## 3. PASS / FAIL Verification Matrix

| # | Area | Status | Evidence |
|---|---|---|---|
| 1 | Five Admin tabs audited (Overview, Membership Tiers, Guests & Wallets, Transactions, Configuration) | **PASS** | [rewards-admin-client.tsx](file:///media/drive/shihab/Homyz/components/admin/rewards/rewards-admin-client.tsx) — added liability readout, policy gaps card, Explorer rate field, transaction search, CSV export, reserve/release types. |
| 2 | Approved 3-tier structure (`Explorer 0–4`, `Voyager 5–14`, `Ambassador 15+`) | **PASS** | Unit-tested boundaries `0, 4, 5, 14, 15, 40`. |
| 3 | Annual qualifying spend OR-progression | **BLOCKED (Policy)** | Intentionally deferred; `annualQualifyingSpendSar: null` pending approved SAR thresholds & renewal rules. |
| 4 | Points earning & liability review (`1.5%` / `2.0%`, `EXCESSIVE` >10% alert) | **PASS** | Live DB overview reports `explorerPct: 0, voyagerPct: 1.5, ambassadorPct: 2, riskLevel: "NORMAL"`. |
| 5 | Exactly-once 48h post-checkout crediting (timezone-aware) | **PASS** | Uses `scheduledCheckOutAt ?? endDate` + idempotency key `rewards:booking-earn:${bookingId}`. |
| 6 | Cancellations, full refunds & partial refunds clawback | **PASS** | Implemented `reconcileRefundedBookingRewards()` + `calculateRefundClawbackPoints()` (never forces negative balances; logs shortfall). |
| 7 | 18-month inactivity expiration (all-time activity) | **PASS** | `computeAllTimeLastActivityMap()` queries all-time paid stays using `scheduledCheckOutAt ?? endDate`. |
| 8 | Atomic double-spend-safe checkout redemption (`reserve` / `commit` / `release`) | **PASS** | All debits use conditional `updateMany({ where: { availableBalance: { gte } } })` + `reservedBalance` holds + idempotency keys. |
| 9 | Guest-facing Rewards dashboard (`/rewards` + `/api/v1/rewards/me`) | **PASS** | [page.tsx](file:///media/drive/shihab/Homyz/app/(protected)/rewards/page.tsx) & [guest-rewards-client.tsx](file:///media/drive/shihab/Homyz/components/rewards/guest-rewards-client.tsx) — auth-guarded, own wallet only, tier progress bar, benefits, expiration, transaction history. |
| 10 | Immutable transaction ledger & audit trail | **PASS** | Every credit, reserve, commit, release, clawback, expiration, reversal, and admin adjustment writes an immutable `PointsLedgerEntry` and `AuditLog` record. |
| 11 | Admin search, filters, pagination, wallet details, CSV reporting | **PASS** | Added `?q=` search across guest name/email/reference/reason + CSV export in Transactions tab. |
| 12 | Automated test suite (10 suites) | **PASS** | **34 / 34 tests passed** (`lib/rewards/rewards.test.ts` + CMS/Puck/URL suites). |
| 13 | Read-only live DB smoke test | **PASS** | `enrolled: 135` active (`137` total), `EXPLORER: 133`, `VOYAGER: 1`, `AMBASSADOR: 1`, `policyGapsCount: 5`, `riskLevel: "NORMAL"`. |
| 14 | Scheduled cron wiring & live checkout UI wiring | **BLOCKED (Approval/Ops)** | Service methods (`creditEligibleBookings`, `expireInactivePoints`, `reservePointsForCheckout`, `commitReservedPoints`, `releaseReservedPoints`, `reconcileRefundedBookingRewards`) are implemented and ready; wire cron triggers and checkout UI toggle only after commercial policy approval. |

