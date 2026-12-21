"use client";

import { useRef, useState } from "react";

export type NeighborhoodReportCopy = Partial<{
  eyebrow: string; heading: string; guidance: string; emergencyNote: string;
  typeLabel: string; locationLabel: string; descriptionLabel: string; contactLabel: string; submitLabel: string;
}>;

export function NeighborhoodReportForm({ copy = {} }: { copy?: NeighborhoodReportCopy }) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const submissionKey = useRef<string | null>(null);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setNotice(null);
    const form = event.currentTarget; const data = new FormData(form);
    try {
      submissionKey.current ??= crypto.randomUUID();
      const response = await fetch("/api/v1/support/neighborhood-reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: data.get("type"), location: data.get("location"), description: data.get("description"), contact: data.get("contact"), website: data.get("website"), idempotencyKey: submissionKey.current }) });
      const result = await response.json().catch(() => ({})) as { error?: string; reference?: string };
      if (!response.ok) throw new Error(result.error || "We could not send your report. Please try again.");
      setNotice({ kind: "success", text: result.reference ? `Your report was received. Reference: ${result.reference}` : "Your report was received." }); submissionKey.current = null; form.reset();
    } catch (error) { setNotice({ kind: "error", text: error instanceof Error ? error.message : "We could not send your report. Please try again." }); }
    finally { setPending(false); }
  }
  const field = "mt-2 min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-start text-sm outline-none focus:border-neutral-700 focus:ring-2 focus:ring-neutral-200";
  return <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-8" aria-labelledby="neighborhood-report-heading"><div className="max-w-2xl"><p className="text-sm font-semibold text-neutral-500">{copy.eyebrow || "Neighborhood support"}</p><h2 id="neighborhood-report-heading" className="mt-1 text-2xl font-semibold tracking-tight">{copy.heading || "Report a neighborhood concern"}</h2><p className="mt-3 text-sm leading-6 text-neutral-600">{copy.guidance || "This form is for non-emergency concerns. Your contact details are shared with the support team handling the report."}</p><p className="mt-2 text-sm font-medium leading-6 text-neutral-800">{copy.emergencyNote || "For immediate danger, contact your local emergency services."}</p></div><form className="mt-6 grid gap-5 sm:grid-cols-2" onSubmit={submit}><label className="text-sm font-medium">{copy.typeLabel || "Concern type"}<select className={field} name="type" required defaultValue="noise"><option value="noise">Noise</option><option value="gathering">Gathering</option><option value="safety">Safety</option><option value="property">Property</option><option value="other">Other</option></select></label><label className="text-sm font-medium">{copy.locationLabel || "Location"}<input className={field} name="location" required minLength={5} maxLength={300} autoComplete="street-address" placeholder="Address or nearby location" /></label><label className="text-sm font-medium sm:col-span-2">{copy.descriptionLabel || "What happened?"}<textarea className={`${field} min-h-32`} name="description" required minLength={20} maxLength={5000} placeholder="Describe the concern and when it happened." /></label><label className="text-sm font-medium sm:col-span-2">{copy.contactLabel || "Email or phone"}<input className={field} name="contact" required minLength={5} maxLength={254} autoComplete="email" placeholder="How can the support team reach you?" /></label><label className="sr-only" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" name="website" /></label><div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center"><button className="inline-flex min-h-11 items-center justify-center rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:cursor-wait disabled:opacity-60" disabled={pending} type="submit">{pending ? "Sending…" : copy.submitLabel || "Send report"}</button>{notice ? <p className={`text-sm ${notice.kind === "success" ? "text-emerald-800" : "text-red-700"}`} role="status">{notice.text}</p> : null}</div></form></section>;
}
