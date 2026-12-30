"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { hasPermission, PERMISSIONS } from "@/lib/permissions/permissions";

type TabId = "overview" | "tiers" | "guests" | "transactions" | "config";

type RewardsBenefit = {
  id: string;
  label: string;
  operationalStatus: "ACTIVE" | "INFORMATIONAL";
  note: string;
};

type TierRule = {
  code: "EXPLORER" | "VOYAGER" | "AMBASSADOR";
  name: string;
  minNights: number;
  maxNights: number | null;
  pointsMultiplier: number;
  benefits: RewardsBenefit[];
};

type RewardsConfig = {
  policyVersion: string;
  enabled: boolean;
  redemptionEnabled: boolean;
  explorerMultiplier: number;
  voyagerMultiplier: number;
  ambassadorMultiplier: number;
  pointsPerSarUnit: number;
  creditDelayHours: number;
  expirationMonths: number;
  cashRedemptionAllowed: false;
};

type OverviewData = {
  totalEnrolledGuests: number;
  tiers: { EXPLORER: number; VOYAGER: number; AMBASSADOR: number };
  tierRules: TierRule[];
  liability: {
    explorerPct: number;
    voyagerPct: number;
    ambassadorPct: number;
    maxPct: number;
    riskLevel: "NORMAL" | "ELEVATED" | "EXCESSIVE";
    warning: string | null;
  };
  policyGaps: Array<{
    id: string;
    topic: string;
    status: "APPROVAL_REQUIRED";
    currentBehavior: string;
    recommendedProposal: string;
  }>;
  totalOutstandingPoints: number;
  totalOutstandingSar: number;
  totalPendingPoints: number;
  totalReservedPoints: number;
  pointsEarned: number;
  pointsRedeemed: number;
  pointsExpired: number;
  pointsExpiringSoon: number;
  config: RewardsConfig;
  recentTransactions: TransactionRow[];
};

type GuestRow = {
  userId: string;
  name: string;
  email: string;
  tier: "EXPLORER" | "VOYAGER" | "AMBASSADOR";
  completedNights: number;
  availableBalance: number;
  pendingBalance: number;
  lifetimeEarned: number;
  lifetimeRedeemed: number;
  enrolledAt: string;
  lastActivityAt: string | null;
  expiresAt: string | null;
};

type GuestProfile = {
  guest: {
    userId: string;
    name: string;
    email: string;
    status: string;
    enrolledAt: string;
    tier: "EXPLORER" | "VOYAGER" | "AMBASSADOR";
    completedNights: number;
    nextTier: string | null;
    nightsToNextTier: number;
    availableBalance: number;
    availableBalanceSar: number;
    pendingBalance: number;
    reservedBalance: number;
    lastActivityAt: string | null;
    expiresAt: string | null;
  };
  qualifyingBookings: Array<{
    id: string;
    startDate: string;
    endDate: string;
    nights: number;
    paid: boolean;
    paidAmountSar: number;
  }>;
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    availableDelta: number;
    sourceType: string;
    sourceReference: string;
    reason: string | null;
    reversalOfEntryId: string | null;
    actor: string;
    createdAt: string;
  }>;
};

type TransactionRow = {
  id: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  type: string;
  amount: number;
  availableDelta: number;
  sourceType: string;
  sourceReference: string;
  reason: string | null;
  reversalOfEntryId?: string | null;
  actor?: string;
  createdAt: string;
};

function tierBadgeClass(tier: string): string {
  if (tier === "AMBASSADOR") return "bg-slate-900 text-white border-slate-900";
  if (tier === "VOYAGER") return "bg-amber-50 text-amber-900 border-amber-200";
  return "bg-emerald-50 text-emerald-800 border-emerald-200";
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function RewardsAdminClient() {
  const { data: session } = useSession();
  const user = session?.user;
  const canViewPoints = hasPermission(user, PERMISSIONS.LOYALTY_POINTS_VIEW);
  const canAdjustPoints = hasPermission(user, PERMISSIONS.LOYALTY_POINTS_ADJUST);
  const canManageConfig = hasPermission(user, PERMISSIONS.LOYALTY_TIERS_MANAGE);
  const canViewHistory = hasPermission(user, PERMISSIONS.LOYALTY_HISTORY_VIEW);

  const [tab, setTab] = useState<TabId>("overview");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Overview
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  // Guests
  const [guests, setGuests] = useState<GuestRow[]>([]);
  const [guestsTotal, setGuestsTotal] = useState(0);
  const [guestsPage, setGuestsPage] = useState(1);
  const [guestsTotalPages, setGuestsTotalPages] = useState(1);
  const [guestQuery, setGuestQuery] = useState("");
  const [guestTierFilter, setGuestTierFilter] = useState("ALL");
  const [guestsLoading, setGuestsLoading] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<GuestProfile | null>(null);

  // Adjust modal
  const [adjustTarget, setAdjustTarget] = useState<{ userId: string; name: string } | null>(null);
  const [adjustDelta, setAdjustDelta] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  // Reverse modal
  const [reverseTarget, setReverseTarget] = useState<{ id: string; summary: string } | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  // Transactions
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txPage, setTxPage] = useState(1);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [txType, setTxType] = useState("ALL");
  const [txQuery, setTxQuery] = useState("");
  const [txStart, setTxStart] = useState("");
  const [txEnd, setTxEnd] = useState("");
  const [txLoading, setTxLoading] = useState(false);

  // Config
  const [configDraft, setConfigDraft] = useState<RewardsConfig | null>(null);
  const [configReason, setConfigReason] = useState("");

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/rewards/overview", { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not load Rewards overview.");
      setOverview(body.data);
      setConfigDraft(body.data.config);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Rewards overview.");
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadGuests = useCallback(async () => {
    if (!canViewPoints) return;
    setGuestsLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(guestsPage),
        limit: "20",
        tier: guestTierFilter,
        ...(guestQuery.trim() ? { q: guestQuery.trim() } : {}),
      });
      const res = await fetch(`/api/v1/admin/rewards/guests?${sp.toString()}`, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not load guests.");
      setGuests(body.data.items ?? []);
      setGuestsTotal(body.data.total ?? 0);
      setGuestsTotalPages(body.data.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load guests.");
    } finally {
      setGuestsLoading(false);
    }
  }, [canViewPoints, guestsPage, guestTierFilter, guestQuery]);

  const loadTransactions = useCallback(async () => {
    if (!canViewHistory) return;
    setTxLoading(true);
    try {
      const sp = new URLSearchParams({
        page: String(txPage),
        limit: "25",
        type: txType,
        ...(txQuery.trim() ? { q: txQuery.trim() } : {}),
        ...(txStart ? { startDate: txStart } : {}),
        ...(txEnd ? { endDate: txEnd } : {}),
      });
      const res = await fetch(`/api/v1/admin/rewards/transactions?${sp.toString()}`, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not load transactions.");
      setTransactions(body.data.items ?? []);
      setTxTotal(body.data.total ?? 0);
      setTxTotalPages(body.data.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load transactions.");
    } finally {
      setTxLoading(false);
    }
  }, [canViewHistory, txPage, txType, txQuery, txStart, txEnd]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadOverview(), 0);
    return () => window.clearTimeout(t);
  }, [loadOverview]);

  useEffect(() => {
    if (tab === "guests") {
      const t = window.setTimeout(() => void loadGuests(), 180);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [tab, loadGuests]);

  useEffect(() => {
    if (tab === "transactions") {
      const t = window.setTimeout(() => void loadTransactions(), 0);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [tab, loadTransactions]);

  const openGuestProfile = async (userId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/rewards/guests/${encodeURIComponent(userId)}`, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not load guest profile.");
      setSelectedProfile(body.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load guest profile.");
    }
  };

  const runBatch = async (action: "credit_eligible" | "expire_inactive") => {
    const label = action === "credit_eligible" ? "credit eligible completed paid stays" : "expire inactive points (18+ months)";
    if (!window.confirm(`Run batch job to ${label}? Duplicate entries are prevented idempotently.`)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/rewards/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Batch job failed.");
      setNotice(
        action === "credit_eligible"
          ? `Credited ${body.data.credited} stays (${body.data.totalPointsCredited} pts); skipped ${body.data.skipped}.`
          : `Expired ${body.data.expiredAccounts} accounts (${body.data.totalPointsExpired} pts).`,
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch job failed.");
    } finally {
      setBusy(false);
    }
  };

  const submitAdjustment = async () => {
    if (!adjustTarget) return;
    const delta = Number(adjustDelta);
    if (!Number.isSafeInteger(delta) || delta === 0) {
      setError("Enter a non-zero whole number of points (positive to add, negative to deduct).");
      return;
    }
    if (adjustReason.trim().length < 5) {
      setError("Please provide a reason of at least 5 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/rewards/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: adjustTarget.userId, delta, reason: adjustReason.trim() }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Adjustment failed.");
      setNotice(`Adjusted ${adjustTarget.name}'s wallet by ${delta > 0 ? `+${delta}` : delta} pts.`);
      setAdjustTarget(null);
      setAdjustDelta("");
      setAdjustReason("");
      await Promise.all([loadOverview(), tab === "guests" ? loadGuests() : Promise.resolve()]);
      if (selectedProfile?.guest.userId === adjustTarget.userId) {
        await openGuestProfile(adjustTarget.userId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Adjustment failed.");
    } finally {
      setBusy(false);
    }
  };

  const submitReversal = async () => {
    if (!reverseTarget) return;
    if (reverseReason.trim().length < 5) {
      setError("Please provide a reason of at least 5 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/rewards/reverse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId: reverseTarget.id, reason: reverseReason.trim() }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Reversal failed.");
      setNotice(`Reversed transaction ${reverseTarget.id}.`);
      setReverseTarget(null);
      setReverseReason("");
      await Promise.all([loadOverview(), loadTransactions()]);
      if (selectedProfile) await openGuestProfile(selectedProfile.guest.userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reversal failed.");
    } finally {
      setBusy(false);
    }
  };

  const saveConfig = async () => {
    if (!configDraft) return;
    if (configReason.trim().length < 5) {
      setError("Enter a change reason of at least 5 characters.");
      return;
    }
    if (!window.confirm("Save updated Homyz Rewards rules? Existing historical transactions will not be altered.")) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/rewards/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: configDraft.enabled,
          redemptionEnabled: configDraft.redemptionEnabled,
          explorerMultiplier: Number(configDraft.explorerMultiplier),
          voyagerMultiplier: Number(configDraft.voyagerMultiplier),
          ambassadorMultiplier: Number(configDraft.ambassadorMultiplier),
          pointsPerSarUnit: Number(configDraft.pointsPerSarUnit),
          creditDelayHours: Number(configDraft.creditDelayHours),
          expirationMonths: Number(configDraft.expirationMonths),
          reason: configReason.trim(),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not update configuration.");
      setConfigDraft(body.data);
      setConfigReason("");
      setNotice("Homyz Rewards configuration saved and audited.");
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update configuration.");
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: TabId; label: string; visible: boolean }> = [
    { id: "overview", label: "Overview", visible: true },
    { id: "tiers", label: "Membership Tiers", visible: true },
    { id: "guests", label: "Guests & Wallets", visible: canViewPoints },
    { id: "transactions", label: "Transactions", visible: canViewHistory },
    { id: "config", label: "Configuration", visible: true },
  ];

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">Homyz Rewards</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            Manage guest membership tiers, points wallets, transactions, and program rules.
          </p>
        </div>
        {canAdjustPoints && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runBatch("credit_eligible")}
              className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              Credit eligible stays
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runBatch("expire_inactive")}
              className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              Run expiration check
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-2xl border border-zinc-200 bg-zinc-50 p-1">
        {tabs.filter((t) => t.visible).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-xl px-4 py-2 text-xs font-medium transition ${
              tab === item.id ? "bg-white text-zinc-950 shadow-xs" : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Overview Tab */}
      {tab === "overview" && (
        overviewLoading || !overview ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-zinc-100" />)}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <p className="text-xs font-medium text-zinc-500">Enrolled guests</p>
                <p className="mt-2 text-2xl font-semibold text-zinc-950">{overview.totalEnrolledGuests.toLocaleString()}</p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <p className="text-xs font-medium text-zinc-500">Outstanding points</p>
                <p className="mt-2 text-2xl font-semibold text-zinc-950">{overview.totalOutstandingPoints.toLocaleString()}</p>
                <p className="mt-1 text-xs text-zinc-500">SAR {overview.totalOutstandingSar.toFixed(2)} value</p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <p className="text-xs font-medium text-zinc-500">Points earned / redeemed</p>
                <p className="mt-2 text-xl font-semibold text-zinc-950">
                  {overview.pointsEarned.toLocaleString()} / {overview.pointsRedeemed.toLocaleString()}
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-white p-5">
                <p className="text-xs font-medium text-zinc-500">Expiring within 30 days</p>
                <p className="mt-2 text-2xl font-semibold text-amber-800">{overview.pointsExpiringSoon.toLocaleString()}</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {(["EXPLORER", "VOYAGER", "AMBASSADOR"] as const).map((tier) => (
                <div key={tier} className="rounded-2xl border border-zinc-200 bg-white p-5">
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${tierBadgeClass(tier)}`}>
                    {tier}
                  </span>
                  <p className="mt-3 text-3xl font-semibold text-zinc-950">{overview.tiers[tier].toLocaleString()}</p>
                  <p className="mt-1 text-xs text-zinc-500">Active members</p>
                </div>
              ))}
            </div>

            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
              <div className="border-b border-zinc-200 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-zinc-950">Recent rewards transactions</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-start text-sm">
                  <thead className="bg-zinc-50 text-xs font-medium uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-4 py-3 text-start">Guest</th>
                      <th className="px-4 py-3 text-start">Type</th>
                      <th className="px-4 py-3 text-start">Points</th>
                      <th className="px-4 py-3 text-start">Reference</th>
                      <th className="px-4 py-3 text-start">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {overview.recentTransactions.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-zinc-500">No rewards transactions recorded yet.</td></tr>
                    ) : (
                      overview.recentTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-zinc-900">{tx.guestName}</p>
                            <p className="text-xs text-zinc-500">{tx.guestEmail}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-700">{tx.type}</td>
                          <td className={`px-4 py-3 font-medium ${tx.availableDelta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                            {tx.availableDelta >= 0 ? `+${tx.availableDelta}` : tx.availableDelta}
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-500">{tx.reason || tx.sourceReference}</td>
                          <td className="px-4 py-3 text-xs text-zinc-500">{formatDate(tx.createdAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}

      {/* Membership Tiers Tab */}
      {tab === "tiers" && overview && (
        <div className="grid gap-5 lg:grid-cols-3">
          {overview.tierRules.map((tier) => (
            <article key={tier.code} className="rounded-2xl border border-zinc-200 bg-white p-6">
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${tierBadgeClass(tier.code)}`}>
                  {tier.name}
                </span>
                <span className="text-xs font-medium text-zinc-500">
                  {tier.maxNights === null ? `${tier.minNights}+ nights` : `${tier.minNights}–${tier.maxNights} nights`}
                </span>
              </div>
              <p className="mt-4 text-sm font-medium text-zinc-900">
                Points multiplier: {tier.pointsMultiplier > 0 ? `${tier.pointsMultiplier}x per SAR` : "None specified"}
              </p>
              <ul className="mt-4 space-y-3 border-t border-zinc-100 pt-4">
                {tier.benefits.map((b) => (
                  <li key={b.id} className="text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-zinc-900">{b.label}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          b.operationalStatus === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {b.operationalStatus}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">{b.note}</p>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}

      {/* Guests & Wallets Tab */}
      {tab === "guests" && canViewPoints && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3">
            <input
              type="search"
              value={guestQuery}
              onChange={(e) => { setGuestQuery(e.target.value); setGuestsPage(1); }}
              placeholder="Search guests by name or email..."
              className="min-w-[240px] flex-1 rounded-xl border border-zinc-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <select
              value={guestTierFilter}
              onChange={(e) => { setGuestTierFilter(e.target.value); setGuestsPage(1); }}
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">All tiers</option>
              <option value="EXPLORER">Explorer</option>
              <option value="VOYAGER">Voyager</option>
              <option value="AMBASSADOR">Ambassador</option>
            </select>
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-start text-sm">
                <thead className="bg-zinc-50 text-xs font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 text-start">Guest</th>
                    <th className="px-4 py-3 text-start">Tier</th>
                    <th className="px-4 py-3 text-start">Nights</th>
                    <th className="px-4 py-3 text-start">Balance</th>
                    <th className="px-4 py-3 text-start">Earned / Redeemed</th>
                    <th className="px-4 py-3 text-start">Enrolled</th>
                    <th className="px-4 py-3 text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {guestsLoading ? (
                    <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-zinc-500">Loading guests...</td></tr>
                  ) : guests.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-zinc-500">No guests found.</td></tr>
                  ) : (
                    guests.map((g) => (
                      <tr key={g.userId}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-zinc-900">{g.name}</p>
                          <p className="text-xs text-zinc-500">{g.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${tierBadgeClass(g.tier)}`}>
                            {g.tier}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-zinc-700">{g.completedNights}</td>
                        <td className="px-4 py-3 font-medium text-zinc-950">{g.availableBalance.toLocaleString()} pts</td>
                        <td className="px-4 py-3 text-xs text-zinc-600">{g.lifetimeEarned.toLocaleString()} / {g.lifetimeRedeemed.toLocaleString()}</td>
                        <td className="px-4 py-3 text-xs text-zinc-500">{formatDate(g.enrolledAt)}</td>
                        <td className="px-4 py-3 text-end">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openGuestProfile(g.userId)}
                              className="whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                            >
                              View wallet
                            </button>
                            {canAdjustPoints && (
                              <button
                                type="button"
                                onClick={() => { setAdjustTarget({ userId: g.userId, name: g.name }); setAdjustDelta(""); setAdjustReason(""); }}
                                className="whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                              >
                                Adjust
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500">
              <span>{guestsTotal} total guests</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={guestsPage <= 1} onClick={() => setGuestsPage((p) => p - 1)} className="rounded-lg border px-2.5 py-1 disabled:opacity-40">Previous</button>
                <span>Page {guestsPage} of {guestsTotalPages}</span>
                <button type="button" disabled={guestsPage >= guestsTotalPages} onClick={() => setGuestsPage((p) => p + 1)} className="rounded-lg border px-2.5 py-1 disabled:opacity-40">Next</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transactions Tab */}
      {tab === "transactions" && canViewHistory && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3">
            <input
              type="search"
              value={txQuery}
              onChange={(e) => { setTxQuery(e.target.value); setTxPage(1); }}
              placeholder="Search guest, booking ref, or reason..."
              className="min-w-[220px] flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-sm"
            />
            <select value={txType} onChange={(e) => { setTxType(e.target.value); setTxPage(1); }} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm">
              <option value="ALL">All types</option>
              <option value="EARN">Earn</option>
              <option value="REDEEM_RESERVE">Reserve (hold)</option>
              <option value="REDEEM_COMMIT">Redeem</option>
              <option value="REDEEM_RELEASE">Release</option>
              <option value="ADMIN_ADJUSTMENT">Admin adjustment</option>
              <option value="REVERSE">Reversal</option>
              <option value="EXPIRE">Expire</option>
            </select>
            <input type="date" value={txStart} onChange={(e) => { setTxStart(e.target.value); setTxPage(1); }} className="rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
            <input type="date" value={txEnd} onChange={(e) => { setTxEnd(e.target.value); setTxPage(1); }} className="rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
            <button
              type="button"
              disabled={transactions.length === 0}
              onClick={() => {
                const escape = (v: string) => `"${String(v ?? "").replaceAll('"', '""')}"`;
                const header = ["ID", "Guest", "Email", "Type", "Delta", "Reference", "Reason", "Actor", "Date"].join(",");
                const rows = transactions.map((tx) =>
                  [tx.id, tx.guestName, tx.guestEmail, tx.type, String(tx.availableDelta), tx.sourceReference, tx.reason ?? "", tx.actor ?? "System", tx.createdAt].map(escape).join(","),
                );
                const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `homyz-rewards-transactions-page-${txPage}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="whitespace-nowrap rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
            >
              Export CSV
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-start text-sm">
                <thead className="bg-zinc-50 text-xs font-medium uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 text-start">Guest</th>
                    <th className="px-4 py-3 text-start">Type</th>
                    <th className="px-4 py-3 text-start">Delta</th>
                    <th className="px-4 py-3 text-start">Reason / Reference</th>
                    <th className="px-4 py-3 text-start">Actor</th>
                    <th className="px-4 py-3 text-start">Date</th>
                    <th className="px-4 py-3 text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {txLoading ? (
                    <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-zinc-500">Loading transactions...</td></tr>
                  ) : transactions.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-zinc-500">No transactions found.</td></tr>
                  ) : (
                    transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-zinc-900">{tx.guestName}</p>
                          <p className="text-xs text-zinc-500">{tx.guestEmail}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-700">{tx.type}</td>
                        <td className={`px-4 py-3 font-medium ${tx.availableDelta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                          {tx.availableDelta >= 0 ? `+${tx.availableDelta}` : tx.availableDelta}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-600">{tx.reason || tx.sourceReference}</td>
                        <td className="px-4 py-3 text-xs text-zinc-500">{tx.actor || "System"}</td>
                        <td className="px-4 py-3 text-xs text-zinc-500">{formatDate(tx.createdAt)}</td>
                        <td className="px-4 py-3 text-end">
                          {canAdjustPoints && tx.type !== "REVERSE" && !tx.reversalOfEntryId && (
                            <button
                              type="button"
                              onClick={() => { setReverseTarget({ id: tx.id, summary: `${tx.type} ${tx.availableDelta} pts` }); setReverseReason(""); }}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                            >
                              Reverse
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500">
              <span>{txTotal} total transactions</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={txPage <= 1} onClick={() => setTxPage((p) => p - 1)} className="rounded-lg border px-2.5 py-1 disabled:opacity-40">Previous</button>
                <span>Page {txPage} of {txTotalPages}</span>
                <button type="button" disabled={txPage >= txTotalPages} onClick={() => setTxPage((p) => p + 1)} className="rounded-lg border px-2.5 py-1 disabled:opacity-40">Next</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Configuration Tab */}
      {tab === "config" && configDraft && (
        <div className="space-y-6">
          {overview?.liability.warning && (
            <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-sm text-amber-950">
              <strong>Liability warning:</strong> {overview.liability.warning}
            </div>
          )}

          <div className="max-w-3xl space-y-5 rounded-2xl border border-zinc-200 bg-white p-6">
            <div>
              <h2 className="text-base font-semibold text-zinc-950">Centralized Rewards Rules</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Earning rates (points per SAR spent) are strictly separate from the redemption rate (points equal to SAR 1.00). Changes are audited and never retroactively alter past wallet transactions.
              </p>
            </div>
            {overview && (
              <div className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-zinc-500">Explorer effective return</p>
                  <p className="mt-1 text-base font-semibold text-zinc-900">{overview.liability.explorerPct.toFixed(2)}%</p>
                </div>
                <div>
                  <p className="text-zinc-500">Voyager effective return</p>
                  <p className="mt-1 text-base font-semibold text-zinc-900">{overview.liability.voyagerPct.toFixed(2)}%</p>
                </div>
                <div>
                  <p className="text-zinc-500">Ambassador effective return</p>
                  <p className="mt-1 text-base font-semibold text-zinc-900">{overview.liability.ambassadorPct.toFixed(2)}%</p>
                </div>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm text-zinc-800">
                <input type="checkbox" disabled={!canManageConfig} checked={configDraft.enabled} onChange={(e) => setConfigDraft({ ...configDraft, enabled: e.target.checked })} />
                Program enabled
              </label>
              <label className="flex items-center gap-2 text-sm text-zinc-800">
                <input type="checkbox" disabled={!canManageConfig} checked={configDraft.redemptionEnabled} onChange={(e) => setConfigDraft({ ...configDraft, redemptionEnabled: e.target.checked })} />
                Checkout redemption enabled
              </label>
              <label className="block text-xs font-medium text-zinc-700">
                Explorer earn rate (pts / SAR spent)
                <input type="number" step="0.1" min="0" max="10" disabled={!canManageConfig} value={configDraft.explorerMultiplier} onChange={(e) => setConfigDraft({ ...configDraft, explorerMultiplier: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-medium text-zinc-700">
                Voyager earn rate (pts / SAR spent)
                <input type="number" step="0.1" min="0" max="10" disabled={!canManageConfig} value={configDraft.voyagerMultiplier} onChange={(e) => setConfigDraft({ ...configDraft, voyagerMultiplier: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-medium text-zinc-700">
                Ambassador earn rate (pts / SAR spent)
                <input type="number" step="0.1" min="0" max="10" disabled={!canManageConfig} value={configDraft.ambassadorMultiplier} onChange={(e) => setConfigDraft({ ...configDraft, ambassadorMultiplier: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-medium text-zinc-700">
                Redemption denominator (pts = SAR 1.00)
                <input type="number" min="1" max="10000" disabled={!canManageConfig} value={configDraft.pointsPerSarUnit} onChange={(e) => setConfigDraft({ ...configDraft, pointsPerSarUnit: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-medium text-zinc-700">
                Credit delay after checkout (hours)
                <input type="number" min="0" max="720" disabled={!canManageConfig} value={configDraft.creditDelayHours} onChange={(e) => setConfigDraft({ ...configDraft, creditDelayHours: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-medium text-zinc-700">
                Expiration inactivity (months)
                <input type="number" min="1" max="120" disabled={!canManageConfig} value={configDraft.expirationMonths} onChange={(e) => setConfigDraft({ ...configDraft, expirationMonths: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
              </label>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 sm:col-span-2">
                <p className="font-medium text-zinc-800">Cash redemption</p>
                <p className="mt-0.5">Not supported (points apply strictly toward eligible accommodation bookings).</p>
              </div>
            </div>
            {canManageConfig && (
              <>
                <label className="block text-xs font-medium text-zinc-700">
                  Change reason (required for audit log)
                  <input type="text" value={configReason} onChange={(e) => setConfigReason(e.target.value)} placeholder="e.g. Verified commercial policy update" className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
                </label>
                <button type="button" disabled={busy} onClick={() => void saveConfig()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50">
                  Save configuration
                </button>
              </>
            )}
          </div>

          {overview?.policyGaps && overview.policyGaps.length > 0 && (
            <div className="max-w-3xl rounded-2xl border border-zinc-200 bg-white p-6">
              <h3 className="text-sm font-semibold text-zinc-950">Commercial policy decisions awaiting approval</h3>
              <ul className="mt-3 divide-y divide-zinc-100 text-xs">
                {overview.policyGaps.map((gap) => (
                  <li key={gap.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-900">{gap.topic}</span>
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                        Approval required
                      </span>
                    </div>
                    <p className="mt-1 text-zinc-600"><strong>Current:</strong> {gap.currentBehavior}</p>
                    <p className="mt-0.5 text-zinc-600"><strong>Proposal:</strong> {gap.recommendedProposal}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Guest Wallet Modal */}
      {selectedProfile && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-950">{selectedProfile.guest.name}</h2>
                <p className="text-xs text-zinc-500">{selectedProfile.guest.email}</p>
              </div>
              <button type="button" onClick={() => setSelectedProfile(null)} className="rounded-lg border px-2.5 py-1 text-xs">Close</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border p-3">
                <p className="text-xs text-zinc-500">Tier</p>
                <p className="mt-1 font-semibold">{selectedProfile.guest.tier}</p>
                <p className="text-xs text-zinc-500">{selectedProfile.guest.completedNights} nights</p>
              </div>
              <div className="rounded-xl border p-3">
                <p className="text-xs text-zinc-500">Balance</p>
                <p className="mt-1 font-semibold">{selectedProfile.guest.availableBalance.toLocaleString()} pts</p>
                <p className="text-xs text-zinc-500">SAR {selectedProfile.guest.availableBalanceSar.toFixed(2)}</p>
              </div>
              <div className="rounded-xl border p-3">
                <p className="text-xs text-zinc-500">Expires</p>
                <p className="mt-1 font-semibold">{formatDate(selectedProfile.guest.expiresAt)}</p>
              </div>
            </div>
            <h3 className="mt-5 text-sm font-semibold text-zinc-900">Wallet ledger ({selectedProfile.transactions.length})</h3>
            <div className="mt-2 divide-y divide-zinc-100 rounded-xl border">
              {selectedProfile.transactions.length === 0 ? (
                <p className="p-4 text-xs text-zinc-500">No ledger entries yet.</p>
              ) : (
                selectedProfile.transactions.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                    <div>
                      <p className="font-medium text-zinc-900">{t.type} · {t.reason || t.sourceReference}</p>
                      <p className="text-zinc-500">{formatDate(t.createdAt)} · {t.actor}</p>
                    </div>
                    <span className={`font-semibold ${t.availableDelta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {t.availableDelta >= 0 ? `+${t.availableDelta}` : t.availableDelta}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Adjust Points Modal */}
      {adjustTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-zinc-950">Adjust points — {adjustTarget.name}</h2>
            <label className="block text-xs font-medium text-zinc-700">
              Points delta (use negative to deduct)
              <input type="number" step="1" value={adjustDelta} onChange={(e) => setAdjustDelta(e.target.value)} placeholder="e.g. 500 or -200" className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-medium text-zinc-700">
              Mandatory reason (audited)
              <textarea value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} rows={3} placeholder="Explain why this adjustment is required..." className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustTarget(null)} className="rounded-xl border px-4 py-2 text-xs font-medium">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void submitAdjustment()} className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50">Apply adjustment</button>
            </div>
          </div>
        </div>
      )}

      {/* Reverse Transaction Modal */}
      {reverseTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-zinc-950">Reverse transaction</h2>
            <p className="text-xs text-zinc-600">Creates a permanent compensating entry reversing: <strong>{reverseTarget.summary}</strong></p>
            <label className="block text-xs font-medium text-zinc-700">
              Mandatory reason (audited)
              <textarea value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReverseTarget(null)} className="rounded-xl border px-4 py-2 text-xs font-medium">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void submitReversal()} className="rounded-xl bg-rose-700 px-4 py-2 text-xs font-medium text-white hover:bg-rose-800 disabled:opacity-50">Reverse entry</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
