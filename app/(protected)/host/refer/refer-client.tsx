"use client";

import { useEffect, useState } from "react";
import { Container } from "@/components/ui/container";

type Referral = { id: string; hostName: string; status: string; rewardStatus: "PENDING" | "QUALIFIED" | "APPROVED" | "REJECTED" | "PAID"; createdAt: string };
type Data = { referralUrl: string; program: { rewardAmountCents: number; currency: string; attributionDeadlineDays: number } | null; totals: Record<Referral["rewardStatus"], number>; activity: Referral[] };
const labels: Record<Referral["rewardStatus"], string> = { PENDING: "In progress", QUALIFIED: "Qualified", APPROVED: "Approved", REJECTED: "Not approved", PAID: "Paid" };

export function ReferClient() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/v1/host/referrals/me", { credentials: "same-origin" }).then(async (response) => {
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.error?.message || "Unable to load your host referral details.");
      if (active) setData(body.data);
    }).catch((reason) => active && setError(reason instanceof Error ? reason.message : "Unable to load your host referral details."));
    return () => { active = false; };
  }, []);
  async function copyLink() { if (data?.referralUrl) { await navigator.clipboard?.writeText(data.referralUrl); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } }
  function share() { if (data?.referralUrl) window.open(`https://wa.me/?text=${encodeURIComponent(`Start hosting with Homyz: ${data.referralUrl}`)}`, "_blank", "noopener,noreferrer"); }
  const reward = data?.program ? new Intl.NumberFormat(undefined, { style: "currency", currency: data.program.currency }).format(data.program.rewardAmountCents / 100) : null;
  return <div className="flex min-h-screen flex-col bg-white text-[#1F1F1F]"><main className="flex-1 py-8 sm:py-12"><Container><div className="mx-auto max-w-5xl space-y-8">
    <section className="rounded-[28px] bg-[#FCDF9C] p-6 sm:p-10"><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#695217]">Host community</p><h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">Refer a host</h1><p className="mt-4 max-w-xl text-sm leading-6 text-[#51472C] sm:text-base">Invite someone who would make a thoughtful Homyz host. Follow their verified journey from onboarding through a qualifying completed stay.</p><p className="mt-6 text-lg font-semibold">{reward ? `Configured reward: ${reward}` : "Referral rewards are not currently configured."}</p></section>
    {error ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{error}</div> : !data ? <div className="grid gap-4 sm:grid-cols-3" aria-label="Loading host referrals">{[1, 2, 3].map((key) => <div key={key} className="h-28 animate-pulse rounded-2xl bg-zinc-100" />)}</div> : <>
      <section className="rounded-2xl border border-zinc-200 p-5 sm:p-6"><h2 className="text-base font-semibold">Your personal invitation link</h2><div className="mt-4 flex flex-col gap-3 sm:flex-row"><input readOnly value={data.referralUrl} aria-label="Host referral link" className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-3 text-sm" /><div className="flex gap-2"><button type="button" onClick={copyLink} className="rounded-full bg-[#1F1F1F] px-5 py-3 text-sm font-medium text-white">{copied ? "Copied" : "Copy"}</button><button type="button" onClick={share} className="rounded-full border border-zinc-900 px-5 py-3 text-sm font-medium">Share</button></div></div></section>
      <section className="grid gap-3 sm:grid-cols-4">{(["PENDING", "QUALIFIED", "APPROVED", "PAID"] as const).map((status) => <div key={status} className="rounded-2xl border border-zinc-200 p-4"><p className="text-xs text-zinc-600">{labels[status]}</p><p className="mt-2 text-2xl font-semibold">{data.totals[status] || 0}</p></div>)}</section>
      <section className="grid gap-5 lg:grid-cols-[.85fr_1.15fr]"><div className="rounded-2xl border border-zinc-200 p-5"><h2 className="font-semibold">How it works</h2><ol className="mt-4 space-y-3 text-sm leading-6 text-zinc-700"><li>1. Your invitee opens this dedicated host link.</li><li>2. They sign in, begin host onboarding, and publish an eligible listing.</li><li>3. A qualifying reservation completes. Approved program rules then determine reward eligibility.</li></ol><p className="mt-5 text-xs leading-5 text-zinc-500">No reward is issued automatically. Eligibility, approval, and payment are recorded separately under the configured program terms.</p></div><div className="rounded-2xl border border-zinc-200 p-5"><h2 className="font-semibold">Invited hosts and reward history</h2>{data.activity.length === 0 ? <p className="mt-6 text-sm text-zinc-600">No hosts have used your link yet.</p> : <ul className="mt-4 divide-y divide-zinc-100">{data.activity.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium">{item.hostName}</p><p className="text-xs text-zinc-500">{new Date(item.createdAt).toLocaleDateString()} · {item.status.replaceAll("_", " ").toLowerCase()}</p></div><span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium">{labels[item.rewardStatus]}</span></li>)}</ul>}</div></section>
    </>}</div></Container></main></div>;
}
