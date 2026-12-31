"use client";

import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import {
  updateHostServiceFeeAction,
  updateNonRefundableDiscountAction,
} from "@/actions/admin/settingsActions";
import { useCurrency } from "@/lib/currency-context";

interface AdminSettingsFormProps {
  initialHostServiceFee?: number;
  initialNonRefundableDiscount?: number | null;
}

export function AdminSettingsForm({
  initialHostServiceFee = 15,
  initialNonRefundableDiscount = null,
}: AdminSettingsFormProps) {
  const { currency, formatPrice } = useCurrency();

  // Host Service Fee states
  const [hostServiceFee, setHostServiceFee] = useState<number>(initialHostServiceFee);
  const [savedFee, setSavedFee] = useState<number>(initialHostServiceFee);
  const [isFeeSaving, startFeeTransition] = useTransition();
  const [nonRefundableDiscount, setNonRefundableDiscount] = useState<string>(initialNonRefundableDiscount?.toString() ?? "");
  const [savedNonRefundableDiscount, setSavedNonRefundableDiscount] = useState<number | null>(initialNonRefundableDiscount);
  const [isNonRefundableSaving, startNonRefundableTransition] = useTransition();

  function handleSaveFee(e: React.FormEvent) {
    e.preventDefault();
    if (isNaN(hostServiceFee) || hostServiceFee < 0 || hostServiceFee > 100) {
      toast.error("Guest service fee must be between 0% and 100%.");
      return;
    }

    startFeeTransition(async () => {
      const res = await updateHostServiceFeeAction({ percentage: hostServiceFee });
      if (!res.ok) {
        toast.error(res.error || "Failed to update guest service fee.");
        return;
      }
      setSavedFee(hostServiceFee);
      toast.success(`Guest service fee updated to ${hostServiceFee}% successfully!`);
    });
  }

  function handleSaveNonRefundableDiscount(e: React.FormEvent) {
    e.preventDefault();
    const percentage = Number(nonRefundableDiscount);
    if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
      toast.error("Non-refundable discount must be greater than 0% and no more than 100%.");
      return;
    }
    startNonRefundableTransition(async () => {
      const res = await updateNonRefundableDiscountAction({ percentage });
      if (!res.ok) {
        toast.error(res.error || "Failed to update the non-refundable discount.");
        return;
      }
      setSavedNonRefundableDiscount(percentage);
      toast.success("Non-refundable booking discount updated.");
    });
  }

  return (
    <div className="flex flex-col gap-8 font-sans text-muted-foreground">
      {/* Platform Pricing & Fee Configuration Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-base font-medium text-muted-foreground">Global Guest Service Fee</h2>
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-medium text-emerald-600">
                Active Fee: {savedFee}%
              </span>
            </div>
            <p className="text-xs text-[var(--muted-foreground)] max-w-2xl">
              Configure the platform service fee percentage deducted from hosts on each booking. This fee applies directly to accommodation stay amounts.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveFee} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Controls Column */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="host-service-fee-input" className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                <span>Fee Percentage (%)</span>
                <span className="text-xs font-medium text-amber-500">{hostServiceFee}%</span>
              </label>

              <div className="flex items-center gap-4">
                <div className="relative flex-1">
                  <input
                    id="host-service-fee-input"
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={hostServiceFee}
                    onChange={(e) => setHostServiceFee(Number(e.target.value))}
                    required
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 pr-10 text-sm font-medium text-muted-foreground outline-none focus:border-[var(--accent)] transition-all font-mono"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-[#727272] pointer-events-none">
                    %
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[5, 10, 12, 15, 18, 20].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setHostServiceFee(preset)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                        hostServiceFee === preset
                          ? "bg-amber-500 text-zinc-950 font-medium shadow-xs"
                          : "bg-[var(--surface-secondary)] text-[var(--muted-foreground)] hover:text-foreground border border-[var(--border-subtle)]"
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Slider Control */}
              <div className="mt-2">
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={0.5}
                  value={Math.min(50, hostServiceFee)}
                  onChange={(e) => setHostServiceFee(Number(e.target.value))}
                  aria-label="Guest service fee slider"
                  className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
                <div className="flex justify-between text-[10px] text-[var(--muted-foreground)] mt-1">
                  <span>0%</span>
                  <span>10%</span>
                  <span>15% (Default)</span>
                  <span>25%</span>
                  <span>50%</span>
                </div>
              </div>
            </div>

            {/* Non-Taxable Protection Guarantee Alert */}
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-emerald-600">
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
                <span>Tax Protection Guaranteed</span>
              </div>
              <p className="text-[11px] text-[var(--muted-foreground)] leading-relaxed">
                The platform service fee is strictly excluded from the taxable base. Tax rules apply only to the stay amount and supported guest charges.
              </p>
            </div>

            <div>
              <button
                type="submit"
                disabled={isFeeSaving || hostServiceFee === savedFee}
                className="rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-6 py-2.5 text-xs font-medium text-[var(--accent-foreground)] transition-all shadow-2xs disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
              >
                {isFeeSaving && (
                  <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                )}
                <span>{isFeeSaving ? "Saving..." : hostServiceFee === savedFee ? "Saved" : "Save Guest Service Fee"}</span>
              </button>
            </div>
          </div>

          {/* Live Preview Column */}
          <div className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)] p-4 flex flex-col justify-between text-xs">
            <div>
              <span className="font-medium text-muted-foreground block mb-2">Live Calculation Simulation</span>
              <p className="text-[11px] text-[var(--muted-foreground)] mb-4">
                Example booking with a stay amount of {formatPrice(100_000, "SAR", 2)}:
              </p>

              <dl className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-[var(--border-subtle)]">
                  <dt className="text-[var(--muted-foreground)]">Stay Amount (Accommodation)</dt>
                  <dd className="font-mono font-medium text-foreground">{formatPrice(100_000, "SAR", 2)}</dd>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--border-subtle)]">
                  <dt className="text-[var(--muted-foreground)]">Guest Service Fee ({hostServiceFee}%)</dt>
                  <dd className="font-mono font-medium text-rose-500">
                    - {formatPrice(Math.round(100_000 * (hostServiceFee / 100)), "SAR", 2)}
                  </dd>
                </div>
                <div className="flex justify-between py-1 border-b border-[var(--border-subtle)]">
                  <dt className="text-[var(--muted-foreground)]">Host Net Payout</dt>
                  <dd className="font-mono font-medium text-emerald-600">
                    {formatPrice(Math.round(100_000 * (1 - hostServiceFee / 100)), "SAR", 2)}
                  </dd>
                </div>
                <div className="flex justify-between py-1 text-[11px] text-[var(--muted-foreground)]">
                  <dt>VAT (15% on a {currency} display)</dt>
                  <dd className="font-mono">{formatPrice(15_000, "SAR", 2)}</dd>
                </div>
              </dl>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] text-[10px] text-[var(--muted-foreground)]">
              Formula: Host Payout = Stay Amount + supported host charges - Platform Service Fee
            </div>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xs">
        <div className="mb-5 space-y-1">
          <h2 className="text-base font-medium text-muted-foreground">Non-refundable booking discount</h2>
          <p className="text-xs text-[var(--muted-foreground)] max-w-2xl">
            This percentage is applied by the server after all applicable listing discounts when a guest knowingly selects a non-refundable reservation. No rate is assumed until you configure one.
          </p>
        </div>
        <form onSubmit={handleSaveNonRefundableDiscount} className="flex flex-wrap items-end gap-3">
          <label htmlFor="non-refundable-discount" className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Discount percentage (%)
            <input
              id="non-refundable-discount"
              type="number"
              min={0.01}
              max={100}
              step={0.01}
              value={nonRefundableDiscount}
              onChange={(e) => setNonRefundableDiscount(e.target.value)}
              placeholder="Set a percentage"
              required
              className="w-48 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 text-sm font-medium text-muted-foreground outline-none focus:border-[var(--accent)]"
            />
          </label>
          <button
            type="submit"
            disabled={isNonRefundableSaving || (savedNonRefundableDiscount !== null && Number(nonRefundableDiscount) === savedNonRefundableDiscount)}
            className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-xs font-medium text-[var(--accent-foreground)] shadow-2xs disabled:opacity-50"
          >
            {isNonRefundableSaving ? "Saving..." : "Save non-refundable discount"}
          </button>
          <span className="pb-2.5 text-xs text-[var(--muted-foreground)]">
            {savedNonRefundableDiscount === null ? "Not configured" : `Current: ${savedNonRefundableDiscount}%`}
          </span>
        </form>
      </div>
    </div>
  );
}
