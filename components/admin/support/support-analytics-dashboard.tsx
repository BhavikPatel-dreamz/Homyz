"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SupportAnalyticsQuery } from "@/services/support-analytics.service";

export type SupportAnalyticsData = Awaited<ReturnType<typeof import("@/services/support-analytics.service").supportAnalyticsService.getSupportAnalytics>>;
type Props = {
  initialAnalytics?: SupportAnalyticsData | null;
  initialFilters?: SupportAnalyticsQuery;
  embedded?: boolean;
  onAnalyticsLoaded?: (data: SupportAnalyticsData) => void;
};
const statuses = ["OPEN", "IN_REVIEW", "WAITING_FOR_GUEST", "WAITING_FOR_HOST", "WAITING_FOR_ADMIN", "RESOLVED", "CLOSED", "REOPENED", "ESCALATED"];
const priorities = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const label = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (character) => character.toUpperCase());
const minutes = (value: number | null) => value === null ? "—" : value < 60 ? `${value}m` : `${Math.floor(value / 60)}h ${value % 60}m`;
const percent = (value: number | null) => value === null ? "—" : `${value}%`;
const date = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
const colors = ["#2563eb", "#7c3aed", "#0891b2", "#d97706", "#dc2626", "#059669", "#475569", "#db2777", "#4f46e5"];

function Metric({ name, value, detail }: { name: string; value: string | number; detail?: string }) {
  return <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-sm text-slate-600">{name}</p><p className="mt-1 text-2xl font-medium tabular-nums text-slate-950">{value}</p>{detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}</article>;
}
function Empty({ text }: { text: string }) { return <p className="py-8 text-center text-sm text-slate-500">{text}</p>; }
function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) { return <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-medium text-slate-950">{title}</h2>{description && <p className="mt-1 text-xs text-slate-500">{description}</p>}{children}</section>; }

export function SupportAnalyticsDashboard({
  initialAnalytics = null,
  initialFilters = {},
  embedded = false,
  onAnalyticsLoaded,
}: Props) {
  const [analytics, setAnalytics] = useState<SupportAnalyticsData | null>(initialAnalytics);
  const [filters, setFilters] = useState<{
    period: NonNullable<SupportAnalyticsQuery["period"]>;
    startDate: string;
    endDate: string;
    status: string;
    category: string;
    priority: string;
    assignedAdminId: string;
    reporterRole: string;
    escalationState: string;
    granularity: NonNullable<SupportAnalyticsQuery["granularity"]>;
    search: string;
  }>({
    period: (initialFilters.period || "30d") as NonNullable<SupportAnalyticsQuery["period"]>,
    startDate: initialFilters.startDate || "",
    endDate: initialFilters.endDate || "",
    status: initialFilters.status || "",
    category: initialFilters.category || "",
    priority: initialFilters.priority || "",
    assignedAdminId: initialFilters.assignedAdminId || "",
    reporterRole: initialFilters.reporterRole || "",
    escalationState: initialFilters.escalationState || "",
    granularity: (initialFilters.granularity || "day") as NonNullable<SupportAnalyticsQuery["granularity"]>,
    search: initialFilters.search || ""
  });
  const [loading, setLoading] = useState(() => !initialAnalytics);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const agentOptions = useMemo(() => analytics?.agents ?? [], [analytics]);
  const categories = useMemo(() => analytics?.distributions.category.map((item) => item.label) ?? [], [analytics]);
  const apply = useCallback(async (next: Record<string, string> = filters) => {
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setLoading(true); setError(null);
    const params = new URLSearchParams(); Object.entries(next).forEach(([key, value]) => { if (value) params.set(key, String(value)); });
    try {
      const targetUrl = embedded
        ? `/admin/support?${new URLSearchParams({ ...Object.fromEntries(params.entries()), view: "analytics" }).toString()}`
        : `/admin/support/analytics?${params.toString()}`;
      window.history.replaceState(null, "", targetUrl);
      const response = await fetch(`/api/v1/admin/support/analytics?${params}`, { cache: "no-store", signal: controller.signal });
      const body = await response.json(); if (!response.ok || !body.success) throw new Error(body.error?.message || "Unable to load support analytics.");
      setAnalytics(body.data);
      onAnalyticsLoaded?.(body.data);
    } catch (reason) { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Unable to load support analytics."); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }, [embedded, filters, onAnalyticsLoaded]);

  useEffect(() => {
    if (initialAnalytics) return;
    const controller = new AbortController();
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, String(value)); });
    fetch(`/api/v1/admin/support/analytics?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || !body.success) throw new Error(body.error?.message || "Unable to load support analytics.");
        if (!controller.signal.aborted) {
          setAnalytics(body.data);
          onAnalyticsLoaded?.(body.data);
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "Unable to load support analytics.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // Load analytics once when mounted lazily without SSR payload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (key: keyof typeof filters, value: string) => setFilters((current) => ({ ...current, [key]: value }));
  const reset = () => { const next = { period: "30d" as const, startDate: "", endDate: "", status: "", category: "", priority: "", assignedAdminId: "", reporterRole: "", escalationState: "", granularity: "day" as const, search: "" }; setFilters(next); void apply(next); };
  const exportHref = useMemo(() => { const params = new URLSearchParams(); Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); }); return `/api/v1/admin/support/analytics/export?${params}`; }, [filters]);
  const tableChange = (page: number) => { void apply({ ...filters, page: String(page) }); };
  const trendData = analytics ? analytics.trends.map((item) => ({ ...item, date: date(item.date) })) : [];

  const Wrapper = embedded ? "div" : "main";
  return <Wrapper className={embedded ? "space-y-6" : "space-y-6 p-4 sm:p-6"}>
    {embedded ? (
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <p className="text-sm text-slate-600">
          Operational reporting from persisted support-case, resolution, communication, evidence, and outbox records.
        </p>
        <a href={exportHref} className="inline-flex w-fit shrink-0 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
          Export filtered CSV
        </a>
      </div>
    ) : (
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <Link href="/admin/support" className="text-sm font-medium text-indigo-700 hover:underline">← Support cases</Link>
          <h1 className="mt-2 text-3xl font-medium text-slate-950">Support analytics</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">Operational reporting from persisted support-case, resolution, communication, evidence, and outbox records.</p>
        </div>
        <a href={exportHref} className="inline-flex w-fit rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">Export filtered CSV</a>
      </header>
    )}
    <form onSubmit={(event) => { event.preventDefault(); void apply(); }} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">
      <label className="text-sm font-medium">Period<select value={filters.period} onChange={(event) => change("period", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option><option value="all">All time</option><option value="custom">Custom UTC dates</option></select></label>
      {filters.period === "custom" && <><label className="text-sm font-medium">From (UTC)<input type="date" value={filters.startDate} onChange={(event) => change("startDate", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" /></label><label className="text-sm font-medium">To (UTC)<input type="date" value={filters.endDate} onChange={(event) => change("endDate", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" /></label></>}
      <label className="text-sm font-medium">Status<select value={filters.status} onChange={(event) => change("status", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"><option value="">All statuses</option>{statuses.map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
      <label className="text-sm font-medium">Category<input list="support-category-options" value={filters.category} onChange={(event) => change("category", event.target.value)} placeholder="All categories" className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" /><datalist id="support-category-options">{categories.map((item) => <option key={item} value={item}>{label(item)}</option>)}</datalist></label>
      <label className="text-sm font-medium">Priority<select value={filters.priority} onChange={(event) => change("priority", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"><option value="">All priorities</option>{priorities.map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
      <label className="text-sm font-medium">Assigned agent<select value={filters.assignedAdminId} onChange={(event) => change("assignedAdminId", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"><option value="">All agents</option><option value="unassigned">Unassigned</option>{agentOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="text-sm font-medium">Reporter type<select value={filters.reporterRole} onChange={(event) => change("reporterRole", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"><option value="">All reporters</option><option value="GUEST">Guest</option><option value="HOST">Host</option><option value="ADMIN">Admin</option></select></label>
      <label className="text-sm font-medium">Escalation<select value={filters.escalationState} onChange={(event) => change("escalationState", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"><option value="">All cases</option><option value="ESCALATED">Escalated</option><option value="NOT_ESCALATED">Not escalated</option></select></label>
      <label className="text-sm font-medium">Trend grouping<select value={filters.granularity} onChange={(event) => change("granularity", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option></select></label>
      <label className="text-sm font-medium sm:col-span-2">Case search<input value={filters.search} onChange={(event) => change("search", event.target.value)} placeholder="Case number, subject, category" className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" /></label>
      <div className="flex items-end gap-2"><button disabled={loading} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{loading ? "Updating…" : "Apply filters"}</button><button type="button" onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">Reset</button></div>
    </form>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {!analytics ? (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      </div>
    ) : (
      <>
        {analytics.scope.truncated && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">The filtered cohort has {analytics.scope.totalCases.toLocaleString()} cases. Charts use the newest {analytics.scope.sampledCases.toLocaleString()} records to stay bounded; narrow the date range for complete historical detail.</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric name="Total cases" value={analytics.kpis.totalCases}/><Metric name="New cases" value={analytics.kpis.newCases}/><Metric name="Open" value={analytics.kpis.open}/><Metric name="In review" value={analytics.kpis.inReview}/><Metric name="Waiting for guest" value={analytics.kpis.waitingForGuest}/><Metric name="Waiting for host" value={analytics.kpis.waitingForHost}/><Metric name="Escalated" value={analytics.kpis.escalated}/><Metric name="Resolved / closed" value={`${analytics.kpis.resolved} / ${analytics.kpis.closed}`}/><Metric name="Reopened" value={analytics.kpis.reopened}/><Metric name="Unassigned" value={analytics.kpis.unassigned}/><Metric name="Overdue" value={analytics.kpis.overdue}/><Metric name="At risk" value={analytics.sla.atRisk}/><Metric name="Avg. first response" value={minutes(analytics.kpis.averageFirstResponseMinutes)}/><Metric name="Avg. / median resolution" value={`${minutes(analytics.kpis.averageResolutionMinutes)} / ${minutes(analytics.kpis.medianResolutionMinutes)}`}/><Metric name="Resolution SLA" value={percent(analytics.kpis.resolutionSlaComplianceRate)}/><Metric name="Resolution rate" value={percent(analytics.kpis.resolutionRate)}/></div>
        <div className="grid gap-6 xl:grid-cols-2"><Card title="Ticket trends" description="Created by case creation; resolved, closed, and reopened by recorded status-event time.">{trendData.length ? <div className="mt-4 h-80"><ResponsiveContainer width="100%" height="100%"><LineChart data={trendData}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="date" minTickGap={30}/><YAxis allowDecimals={false}/><Tooltip/><Legend/><Line type="monotone" dataKey="created" stroke="#2563eb"/><Line type="monotone" dataKey="resolved" stroke="#059669"/><Line type="monotone" dataKey="closed" stroke="#475569"/><Line type="monotone" dataKey="reopened" stroke="#db2777"/></LineChart></ResponsiveContainer></div> : <Empty text="No ticket activity matches these filters." />}</Card><Card title="Case status distribution" description="Current status; each case appears once.">{analytics.distributions.status.length ? <div className="mt-4 h-80"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={analytics.distributions.status.map((item) => ({ ...item, name: label(item.label) }))} dataKey="count" nameKey="name" outerRadius={105} label>{analytics.distributions.status.map((_, index) => <Cell key={index} fill={colors[index % colors.length]} />)}</Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer></div> : <Empty text="No cases match these filters." />}</Card></div>
        <div className="grid gap-6 xl:grid-cols-2"><Card title="Complaint categories"><Chart data={analytics.distributions.category} /></Card><Card title="Case priority"><Chart data={analytics.distributions.priority} /></Card></div>
        <div className="grid gap-6 xl:grid-cols-2"><Card title="SLA performance" description="Only cases with persisted due and completion timestamps are observed."><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><Stat term="Resolution observed" value={analytics.sla.resolutionObserved}/><Stat term="First response observed" value={analytics.sla.firstResponseObserved}/><Stat term="Breached open cases" value={analytics.sla.breached}/><Stat term="At-risk open cases" value={analytics.sla.atRisk}/></dl><SimpleRows rows={analytics.sla.byPriority.map((item) => ({ label: label(item.label), value: item.observed ? `${item.compliant}/${item.observed} on time` : "No observed cases" }))}/></Card><Card title="Escalation analytics"><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><Stat term="Escalated cases" value={analytics.escalations.total}/><Stat term="Unresolved escalations" value={analytics.escalations.unresolved}/></dl><SimpleRows rows={analytics.escalations.byLevel.map((item) => ({ label: `Level ${item.label}`, value: item.count }))}/><SimpleRows rows={analytics.escalations.byReason.slice(0, 6).map((item) => ({ label: item.label, value: item.count }))}/></Card></div>
        <div className="grid gap-6 xl:grid-cols-2"><Card title="Resolution Center" description="Offers are counted from linked ResolutionOffer records; accepted offers are agreements, not financial settlement."><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><Stat term="Requests" value={analytics.resolutionCenter.requests}/><Stat term="Accepted" value={analytics.resolutionCenter.accepted}/><Stat term="Rejected" value={analytics.resolutionCenter.rejected}/><Stat term="Counteroffers" value={analytics.resolutionCenter.counteroffers}/><Stat term="Withdrawn / expired" value={`${analytics.resolutionCenter.withdrawn} / ${analytics.resolutionCenter.expired}`}/><Stat term="Admin mediated" value={analytics.resolutionCenter.adminMediatedCases}/></dl></Card><Card title="Communications and evidence"><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><Stat term="Messages per case" value={analytics.communications.messagesPerCase ?? "—"}/><Stat term="Support replies" value={analytics.communications.supportReplies}/><Stat term="Waiting for replies" value={analytics.communications.waitingForReplies}/><Stat term="Evidence submitted" value={analytics.evidence.total}/><Stat term="Pending / failed scans" value={`${analytics.evidence.pendingScan} / ${analytics.evidence.scanFailures}`}/><Stat term="Legal holds" value={analytics.evidence.activeLegalHolds}/></dl><p className="mt-4 text-xs text-slate-500">Clean: {analytics.evidence.clean}; rejected or infected: {analytics.evidence.rejected}; retention-expired: {analytics.evidence.retentionExpired}; notification failures: {analytics.operational.notificationFailures}.</p></Card></div>
        <Card title="Agent workload" description="Attributed to the current assignee because historical resolution ownership is not stored. This is not a quality ranking.">{analytics.agents.length ? <div className="mt-4 overflow-x-auto"><table className="min-w-[900px] w-full text-left text-sm"><thead className="border-b text-xs uppercase text-slate-500"><tr><th className="p-2">Agent</th><th className="p-2">Assigned</th><th className="p-2">Active</th><th className="p-2">Resolved</th><th className="p-2">Overdue</th><th className="p-2">First response</th><th className="p-2">Resolution</th><th className="p-2">SLA</th></tr></thead><tbody>{analytics.agents.map((item) => <tr key={item.id} className="border-b last:border-0"><td className="p-2 font-medium">{item.name}<span className="block text-xs font-normal text-slate-500">{item.email || ""}</span></td><td className="p-2">{item.assignedCases}</td><td className="p-2">{item.activeCases}</td><td className="p-2">{item.resolvedCases}</td><td className="p-2">{item.overdueCases}</td><td className="p-2">{minutes(item.averageFirstResponseMinutes)}</td><td className="p-2">{minutes(item.averageResolutionMinutes)}</td><td className="p-2">{percent(item.resolutionSlaComplianceRate)}</td></tr>)}</tbody></table></div> : <Empty text="No assigned cases match these filters." />}</Card>
        <Card title="Support case performance" description="Server-paginated filtered case records. Communication content, private notes, and evidence links are not included.">{analytics.table.rows.length ? <div className="mt-4 overflow-x-auto"><table className="min-w-[850px] w-full text-left text-sm"><thead className="border-b text-xs uppercase text-slate-500"><tr><th className="p-2">Case</th><th className="p-2">Category</th><th className="p-2">Priority</th><th className="p-2">Status</th><th className="p-2">Assignee</th><th className="p-2">Created</th><th className="p-2">SLA due</th></tr></thead><tbody>{analytics.table.rows.map((item) => <tr key={item.id} className="border-b last:border-0"><td className="p-2"><Link href={`/admin/support/${item.id}`} className="font-medium text-indigo-700 hover:underline">{item.caseNumber}</Link><span className="block max-w-72 truncate text-xs text-slate-600">{item.subject}</span></td><td className="p-2">{label(item.category)}</td><td className="p-2">{label(item.priority)}</td><td className="p-2">{label(item.status)}</td><td className="p-2">{item.assignedAdmin?.name || "Unassigned"}</td><td className="p-2">{date(item.createdAt.toString())}</td><td className="p-2">{item.slaDueAt ? date(item.slaDueAt.toString()) : "—"}</td></tr>)}</tbody></table></div> : <Empty text="No support cases match these filters." />}<nav className="mt-4 flex items-center justify-between text-sm"><button disabled={analytics.table.page <= 1 || loading} onClick={() => tableChange(analytics.table.page - 1)} className="rounded border px-3 py-2 disabled:opacity-40">Previous</button><span>Page {analytics.table.page} of {analytics.table.totalPages} · {analytics.table.total.toLocaleString()} cases</span><button disabled={analytics.table.page >= analytics.table.totalPages || loading} onClick={() => tableChange(analytics.table.page + 1)} className="rounded border px-3 py-2 disabled:opacity-40">Next</button></nav></Card>
        <Card title="Metric definitions and limitations"><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">{analytics.definitions.map((item) => <li key={item}>{item}</li>)}<li>{analytics.financial.limitation}</li></ul></Card>
      </>
    )}
  </Wrapper>;
}
function Chart({ data }: { data: Array<{ label: string; count: number }> }) { return data.length ? <div className="mt-4 h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.map((item) => ({ ...item, label: label(item.label) }))}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="label" interval={0} angle={-20} textAnchor="end" height={70}/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></div> : <Empty text="No data matches these filters." />; }
function Stat({ term, value }: { term: string; value: string | number }) { return <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">{term}</dt><dd className="mt-1 text-lg font-medium">{value}</dd></div>; }
function SimpleRows({ rows }: { rows: Array<{ label: string; value: string | number }> }) { return rows.length ? <dl className="mt-4 divide-y text-sm">{rows.map((item) => <div key={item.label} className="flex justify-between gap-3 py-2"><dt className="truncate text-slate-600">{item.label}</dt><dd className="shrink-0 font-medium">{item.value}</dd></div>)}</dl> : null; }
