"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Benefit = {
  id: string;
  label: string;
  operationalStatus: "ACTIVE" | "INFORMATIONAL";
  note: string;
};

type GuestRewardsPayload = {
  guest: {
    userId: string;
    name: string;
    email: string;
    tier: "EXPLORER" | "VOYAGER" | "AMBASSADOR";
    tierName: string;
    benefits: Benefit[];
    completedNights: number;
    nextTier: string | null;
    nightsToNextTier: number;
    availableBalance: number;
    availableBalanceSar: number;
    pendingBalance: number;
    reservedBalance: number;
    lastActivityAt: string | null;
    expiresAt: string | null;
    pointsPerSarUnit: number;
    expirationMonths: number;
  };
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    availableDelta: number;
    sourceReference: string;
    reason: string | null;
    createdAt: string;
  }>;
};

function tierStyles(tier: string) {
  if (tier === "AMBASSADOR") return { bg: "bg-slate-900 text-white", bar: "bg-amber-400" };
  if (tier === "VOYAGER") return { bg: "bg-[#f7f3eb] text-zinc-950 border border-amber-200", bar: "bg-amber-600" };
  return { bg: "bg-[#f3f7f4] text-zinc-950 border border-emerald-200", bar: "bg-emerald-700" };
}

function formatDate(iso: string | null): string {
  if (!iso) return "No qualifying stay yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function GuestRewardsClient() {
  const [data, setData] = useState<GuestRewardsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/v1/rewards/me", { cache: "no-store", signal: ctrl.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error?.message || "Could not load your Rewards wallet.");
        if (!ctrl.signal.aborted) setData(body.data);
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) setError(err instanceof Error ? err.message : "Could not load your Rewards wallet.");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <div className="h-44 animate-pulse rounded-3xl bg-zinc-200/70" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-36 animate-pulse rounded-2xl bg-zinc-200/70" />
          <div className="h-36 animate-pulse rounded-2xl bg-zinc-200/70" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-zinc-200 bg-white p-8">
          <h1 className="text-xl font-semibold text-zinc-950">Homyz Rewards unavailable</h1>
          <p className="mt-2 text-sm text-zinc-600">{error || "Please try again in a moment."}</p>
          <Link href="/listings" className="mt-5 inline-flex rounded-full bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800">
            Explore stays
          </Link>
        </div>
      </div>
    );
  }

  const g = data.guest;
  const style = tierStyles(g.tier);
  const progressTarget = g.tier === "EXPLORER" ? 5 : g.tier === "VOYAGER" ? 15 : Math.max(15, g.completedNights);
  const progressPct = Math.min(100, Math.round((g.completedNights / progressTarget) * 100));

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      {/* Hero Wallet Card */}
      <section className={`rounded-3xl p-7 sm:p-10 ${style.bg}`}>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-75">Homyz Rewards</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{g.tierName}</h1>
            <p className="mt-2 text-sm opacity-80">
              {g.completedNights} completed qualifying {g.completedNights === 1 ? "night" : "nights"} this calendar year
            </p>
          </div>
          <div className="text-start sm:text-end">
            <p className="text-xs font-medium uppercase tracking-wider opacity-70">Available balance</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight">{g.availableBalance.toLocaleString()} pts</p>
            <p className="mt-1 text-sm opacity-80">
              SAR {g.availableBalanceSar.toFixed(2)} value ({g.pointsPerSarUnit} pts = SAR 1.00)
            </p>
          </div>
        </div>

        {/* Tier Progress Bar */}
        <div className="mt-8">
          <div className="mb-2 flex items-center justify-between text-xs font-medium opacity-80">
            <span>{g.tierName}</span>
            <span>
              {g.nextTier
                ? `${g.nightsToNextTier} more ${g.nightsToNextTier === 1 ? "night" : "nights"} to reach ${g.nextTier}`
                : "Top membership tier reached"}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/15">
            <div className={`h-full rounded-full transition-all ${style.bar}`} style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </section>

      {/* Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Reserved at checkout</p>
          <p className="mt-2 text-2xl font-semibold text-zinc-950">{g.reservedBalance.toLocaleString()} pts</p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Points expiration</p>
          <p className="mt-2 text-lg font-semibold text-zinc-950">{formatDate(g.expiresAt)}</p>
          <p className="mt-1 text-xs text-zinc-500">Valid {g.expirationMonths} months from last qualifying stay</p>
        </div>
        <div className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Ready to book?</p>
          <Link href="/listings" className="mt-3 inline-flex w-fit rounded-full bg-zinc-950 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-800">
            Explore stays
          </Link>
        </div>
      </section>

      {/* Benefits */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-zinc-950">Your {g.tierName} benefits</h2>
        <ul className="mt-4 divide-y divide-zinc-100">
          {g.benefits.map((b) => (
            <li key={b.id} className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-zinc-900">{b.label}</p>
                <p className="text-xs text-zinc-500">{b.note}</p>
              </div>
              <span
                className={`w-fit shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  b.operationalStatus === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600"
                }`}
              >
                {b.operationalStatus === "ACTIVE" ? "Active" : "Coming soon"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Transactions */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-zinc-950">Points activity</h2>
          <Link href="/policies/guest-loyalty-and-rewards-program" className="text-xs font-medium text-zinc-600 underline hover:text-zinc-950">
            Program terms
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-start text-sm">
            <thead className="bg-zinc-50 text-xs font-medium uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3 text-start">Activity</th>
                <th className="px-5 py-3 text-start">Date</th>
                <th className="px-5 py-3 text-end">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.transactions.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-5 py-8 text-center text-sm text-zinc-500">
                    No points activity yet. Complete a paid stay to start progressing through Homyz Rewards.
                  </td>
                </tr>
              ) : (
                data.transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-zinc-900">{tx.reason || tx.type}</p>
                      <p className="text-xs text-zinc-500">Ref: {tx.sourceReference}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-zinc-500">{formatDate(tx.createdAt)}</td>
                    <td className={`px-5 py-3.5 text-end font-semibold ${tx.availableDelta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {tx.availableDelta >= 0 ? `+${tx.availableDelta}` : tx.availableDelta}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

