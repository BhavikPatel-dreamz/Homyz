"use client";

/* eslint-disable react-hooks/set-state-in-effect -- asynchronous dashboard fetch owns its loading state */

import { useCallback, useEffect, useMemo, useState } from "react";

type Row = {
  campaignId: string; campaignName: string; campaignType: string; tracked: boolean;
  impressions: number | null; clicks: number | null; clickThroughRate: number | null;
  bookingInitiations: number | null; campaignAttributedBookings: number | null;
  bookingConversionRate: number | null; confirmedRedemptions: number; couponRedemptions: number;
  campaignAttributedBookingValue: number; totalCampaignDiscounts: number; homyzFundedContributions: number;
  hostFundedContributions: number; totalCampaignBudget: number | null; reservedBudget: number;
  consumedBudget: number; remainingBudget: number | null; refundAdjustments: number;
};

const money = (amount: number | null) => amount == null ? "Not configured" : new Intl.NumberFormat("en-SA", { style: "currency", currency: "SAR" }).format(amount / 100);
const metric = (value: number | null) => value == null ? "Not tracked yet" : new Intl.NumberFormat().format(value);
const rate = (value: number | null) => value == null ? "Not tracked yet" : `${(value * 100).toFixed(1)}%`;

export function CampaignAnalyticsClient() {
  const [rows, setRows] = useState<Row[]>([]);
  const [campaignType, setCampaignType] = useState("ALL");
  const [campaignId, setCampaignId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const query = useMemo(() => { const p = new URLSearchParams({ campaignType }); if (campaignId) p.set("campaignId", campaignId); if (from) p.set("from", from); if (to) p.set("to", to); return p.toString(); }, [campaignId, campaignType, from, to]);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const response = await fetch(`/api/v1/admin/cms/campaigns/analytics?${query}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || "Unable to load campaign analytics.");
      setRows(payload.data.rows || []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load campaign analytics."); }
    finally { setLoading(false); }
  }, [query]);
  useEffect(() => { void load(); }, [load]);
  return <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h1 className="text-2xl font-medium text-zinc-900">Campaign analytics</h1><p className="mt-1 text-sm text-zinc-500">Discovery is measured from durable campaign events; financial outcomes come from confirmed bookings and redemptions.</p></div><a href={`/api/v1/admin/cms/campaigns/analytics/export?${query}`} className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50">Export CSV</a></div>
    <div className="flex flex-wrap gap-3 rounded-xl border border-zinc-200 bg-white p-4"><select value={campaignId} onChange={(event) => setCampaignId(event.target.value)} className="max-w-64 rounded-lg border border-zinc-200 px-3 py-2 text-sm"><option value="">All campaigns</option>{rows.map((row) => <option key={row.campaignId} value={row.campaignId}>{row.campaignName}</option>)}</select><select value={campaignType} onChange={(event) => setCampaignType(event.target.value)} className="rounded-lg border border-zinc-200 px-3 py-2 text-sm"><option value="ALL">All campaign types</option><option value="MARKETING">Marketing</option><option value="AUTOMATIC_DISCOUNT">Automatic discount</option><option value="COUPON">Coupon</option></select><input aria-label="From date" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="rounded-lg border border-zinc-200 px-3 py-2 text-sm"/><input aria-label="To date" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="rounded-lg border border-zinc-200 px-3 py-2 text-sm"/><button onClick={() => { setCampaignId(""); setFrom(""); setTo(""); setCampaignType("ALL"); }} className="px-2 text-sm text-zinc-600 underline">Reset</button></div>
    {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white"><table className="min-w-[1300px] w-full text-left text-sm"><thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500"><tr><th className="p-3">Campaign</th><th className="p-3">Discovery</th><th className="p-3">Attribution</th><th className="p-3">Redemptions</th><th className="p-3">Discounts</th><th className="p-3">Funding</th><th className="p-3">Budget</th></tr></thead><tbody className="divide-y divide-zinc-100">{loading ? <tr><td colSpan={7} className="p-8 text-center text-zinc-500">Loading analytics…</td></tr> : rows.length === 0 ? <tr><td colSpan={7} className="p-8 text-center text-zinc-500">No campaigns match these filters.</td></tr> : rows.map((row) => <tr key={row.campaignId} className="align-top"><td className="p-3 font-medium text-zinc-900">{row.campaignName}<p className="mt-1 text-xs font-normal text-zinc-500">{row.campaignType}</p></td><td className="p-3 text-zinc-700">{metric(row.impressions)} impressions<br/>{metric(row.clicks)} clicks · {rate(row.clickThroughRate)}</td><td className="p-3 text-zinc-700">{metric(row.bookingInitiations)} initiations<br/>{metric(row.campaignAttributedBookings)} confirmed · {rate(row.bookingConversionRate)}<br/>{money(row.campaignAttributedBookingValue)} value</td><td className="p-3 text-zinc-700">{row.confirmedRedemptions} confirmed<br/>{row.couponRedemptions} coupon</td><td className="p-3 text-zinc-700">{money(row.totalCampaignDiscounts)}</td><td className="p-3 text-zinc-700">Homyz {money(row.homyzFundedContributions)}<br/>Host {money(row.hostFundedContributions)}<br/>Refunds {money(row.refundAdjustments)}</td><td className="p-3 text-zinc-700">Total {money(row.totalCampaignBudget)}<br/>Reserved {money(row.reservedBudget)} · Consumed {money(row.consumedBudget)}<br/>Remaining {money(row.remainingBudget)}</td></tr>)}</tbody></table></div>
    <p className="text-xs text-zinc-500">Campaign-attributed bookings are confirmed campaign-redemption bookings or a confirmed booking with durable campaign attribution. Historic campaign traffic before this tracking ledger is intentionally shown as “Not tracked yet”.</p>
  </div>;
}
