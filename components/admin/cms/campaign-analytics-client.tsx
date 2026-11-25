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
  return (
    <div className="mx-auto w-full max-w-[1680px] space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-medium text-zinc-900 tracking-tight">Campaign analytics</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Discovery is measured from durable campaign events; financial outcomes come from confirmed bookings and redemptions.
          </p>
        </div>
        <a
          href={`/api/v1/admin/cms/campaigns/analytics/export?${query}`}
          className="self-start rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 sm:self-auto"
        >
          Export CSV
        </a>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
        <select
          value={campaignId}
          onChange={(event) => setCampaignId(event.target.value)}
          className="max-w-72 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800"
        >
          <option value="">All campaigns</option>
          {rows.map((row) => (
            <option key={row.campaignId} value={row.campaignId}>
              {row.campaignName}
            </option>
          ))}
        </select>
        <select
          value={campaignType}
          onChange={(event) => setCampaignType(event.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800"
        >
          <option value="ALL">All campaign types</option>
          <option value="MARKETING">Marketing</option>
          <option value="AUTOMATIC_DISCOUNT">Automatic discount</option>
          <option value="COUPON">Coupon</option>
        </select>
        <input
          aria-label="From date"
          type="date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          className="rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-800"
        />
        <input
          aria-label="To date"
          type="date"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          className="rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-800"
        />
        <button
          type="button"
          onClick={() => {
            setCampaignId("");
            setFrom("");
            setTo("");
            setCampaignType("ALL");
          }}
          className="px-2 text-sm font-medium text-zinc-600 underline hover:text-zinc-900"
        >
          Reset
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1220px] text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50/70 text-xs font-medium uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3.5 min-w-[200px]">Campaign</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Discovery</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Attribution</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Redemptions</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Discounts</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Funding</th>
                <th className="px-5 py-3.5 min-w-[230px]">Budget</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-zinc-500">
                    Loading analytics…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-zinc-500">
                    No campaigns match these filters.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.campaignId} className="align-top hover:bg-zinc-50/50 transition">
                    <td className="px-5 py-4 font-medium text-zinc-900">
                      {row.campaignName}
                      <p className="mt-1 text-xs font-normal text-zinc-500">{row.campaignType}</p>
                    </td>
                    <td className="px-4 py-4 text-zinc-700 leading-relaxed whitespace-nowrap">
                      <div>{metric(row.impressions)} impressions</div>
                      <div className="text-zinc-600">
                        {metric(row.clicks)} clicks · {rate(row.clickThroughRate)}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-zinc-700 leading-relaxed whitespace-nowrap">
                      <div>{metric(row.bookingInitiations)} initiations</div>
                      <div>
                        {metric(row.campaignAttributedBookings)} confirmed ·{" "}
                        {rate(row.bookingConversionRate)}
                      </div>
                      <div className="text-zinc-600">
                        {money(row.campaignAttributedBookingValue)} value
                      </div>
                    </td>
                    <td className="px-4 py-4 text-zinc-700 leading-relaxed whitespace-nowrap">
                      <div>{row.confirmedRedemptions} confirmed</div>
                      <div className="text-zinc-600">{row.couponRedemptions} coupon</div>
                    </td>
                    <td className="px-4 py-4 font-medium text-zinc-900 whitespace-nowrap">
                      {money(row.totalCampaignDiscounts)}
                    </td>
                    <td className="px-4 py-4 text-zinc-700 leading-relaxed whitespace-nowrap">
                      <div>Homyz {money(row.homyzFundedContributions)}</div>
                      <div>Host {money(row.hostFundedContributions)}</div>
                      <div className="text-zinc-600">Refunds {money(row.refundAdjustments)}</div>
                    </td>
                    <td className="px-5 py-4 text-zinc-700 leading-relaxed whitespace-nowrap">
                      <div>
                        <span className="text-zinc-500">Total:</span>{" "}
                        <span className="font-medium text-zinc-900">{money(row.totalCampaignBudget)}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500">Reserved:</span> {money(row.reservedBudget)} ·{" "}
                        <span className="text-zinc-500">Consumed:</span> {money(row.consumedBudget)}
                      </div>
                      <div>
                        <span className="text-zinc-500">Remaining:</span>{" "}
                        <span className="font-medium text-zinc-900">{money(row.remainingBudget)}</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        Campaign-attributed bookings are confirmed campaign-redemption bookings or a confirmed
        booking with durable campaign attribution. Historic campaign traffic before this tracking
        ledger is intentionally shown as &ldquo;Not tracked yet&rdquo;.
      </p>
    </div>
  );
}
