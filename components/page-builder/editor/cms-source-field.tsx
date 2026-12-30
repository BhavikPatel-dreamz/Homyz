"use client";

import { useEffect, useMemo, useState } from "react";
import type { CmsEntity, CmsResolvedItem, CmsSource, CmsSourceMode } from "../types/cms-source";

const modes: Record<CmsEntity, Array<{ value: CmsSourceMode; label: string }>> = {
  document: [{ value: "manual", label: "Selected documents" }, { value: "current", label: "Current document" }],
  article: [{ value: "manual", label: "Selected articles" }, { value: "category", label: "Category articles" }, { value: "related", label: "Related articles" }, { value: "featured", label: "Featured articles" }, { value: "latest", label: "Latest articles" }],
  policy: [{ value: "manual", label: "Selected policies" }, { value: "current", label: "Current policy" }, { value: "related", label: "Related policies" }],
  category: [{ value: "manual", label: "Selected categories" }, { value: "children", label: "Child categories" }, { value: "featured", label: "Featured categories" }],
  faq: [{ value: "manual", label: "Selected FAQs" }, { value: "category", label: "Category FAQs" }, { value: "current", label: "Current document FAQs" }],
  navigation: [{ value: "manual", label: "Selected links" }, { value: "navigation", label: "Navigation placement" }],
};
const placements = ["HELP_CENTER", "HOSTING_RESOURCES", "POLICY_CENTER", "SUPPORT", "FOOTER", "GUEST_NAVIGATION", "HOST_NAVIGATION"];

export function CmsSourceControl({ label, entity, value, onChange, multiple = true }: { label: string; entity: CmsEntity; value?: CmsSource; onChange: (next: CmsSource) => void; multiple?: boolean }) {
  const source: CmsSource = value?.version === 1 && value.entity === entity ? value : { version: 1, entity, mode: "static", ids: [], limit: 6 };
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<CmsResolvedItem[]>([]);
  const [selected, setSelected] = useState<CmsResolvedItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const idsKey = useMemo(() => JSON.stringify(source.ids ?? []), [source.ids]);
  const update = (patch: Partial<CmsSource>) => onChange({ ...source, ...patch });

  useEffect(() => {
    if (source.mode === "static") return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ entity: source.mode === "category" || source.mode === "children" ? "category" : entity, q: query, page: String(page), limit: "12" });
        const response = await fetch(`/api/v1/admin/information/puck-data?${params}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error(`Could not load records (${response.status})`);
        const json = await response.json();
        if (controller.signal.aborted) return;
        setResults(json.data.items ?? []);
        setTotal(json.data.total ?? 0);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load records");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, query ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [entity, query, page, retry, source.mode]);

  useEffect(() => {
    if (!idsKey || idsKey === "[]") return;
    const controller = new AbortController();
    fetch("/api/v1/admin/information/puck-data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sources: [{ version: 1, entity, mode: "manual", ids: JSON.parse(idsKey) }] }), signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((json) => { if (!controller.signal.aborted) setSelected(json?.data?.[0]?.items ?? []); })
      .catch(() => { if (!controller.signal.aborted) setSelected([]); });
    return () => controller.abort();
  }, [entity, idsKey]);

  const add = (id: string) => update({ ids: multiple ? [...new Set([...(source.ids ?? []), id])] : [id] });
  const move = (index: number, direction: number) => {
    const ids = [...source.ids ?? []];
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    update({ ids });
  };
  return <div className="hpb-cms-source-field" dir="auto">
    <label className="hpb-cms-source-field__label">{label}
      <select aria-label={`${label} source mode`} value={source.mode} onChange={(event) => update({ mode: event.target.value as CmsSourceMode })}>
        <option value="static">Static content</option>
        {modes[entity].map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
      </select>
    </label>
    {source.mode !== "static" ? <>
      {source.mode === "category" || source.mode === "children" ? <div className="hpb-cms-source-field__filter">
        <label>Find category <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search categories" /></label>
        <p>Selected category: {results.find((item) => item.id === source.categoryId)?.title ?? source.categoryId ?? "None"}</p>
        {loading ? <p role="status">Loading categories…</p> : error ? <p role="alert">{error} <button type="button" onClick={() => setRetry((count) => count + 1)}>Retry</button></p> : null}
        <ul aria-label="Category choices">{results.filter((item) => item.entity === "category").map((item) => <li key={item.id}><button type="button" onClick={() => update({ categoryId: item.id })}>{item.title} · {item.status}</button></li>)}</ul>
      </div> : null}
      {source.mode === "navigation" ? <label>Navigation placement<select value={source.placement ?? placements[0]} onChange={(event) => update({ placement: event.target.value })}>{placements.map((placement) => <option key={placement} value={placement}>{placement.replaceAll("_", " ")}</option>)}</select></label> : null}
      {source.mode === "category" && (entity === "article" || entity === "faq") ? <label><input type="checkbox" checked={Boolean(source.includeSubcategories)} onChange={(event) => update({ includeSubcategories: event.target.checked })} /> Include subcategories</label> : null}
      <div className="hpb-cms-source-field__settings">
        <label>Maximum items <input type="number" min={1} max={100} value={source.limit ?? 6} onChange={(event) => update({ limit: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })} /></label>
        <label>Order <select value={source.order ?? "display"} onChange={(event) => update({ order: event.target.value as CmsSource["order"] })}><option value="display">CMS order</option><option value="custom">Selected order</option><option value="newest">Newest first</option><option value="alphabetical">Alphabetical</option></select></label>
      </div>
      {source.mode === "manual" ? <>
        <ul aria-label={`Selected ${entity} records`} className="hpb-cms-source-field__selected">{(source.ids ?? []).map((id, index) => { const item = selected.find((row) => row.id === id); return <li key={id}><span>{item?.title ?? id} <small>{item?.status ?? "Loading"}</small></span><button type="button" aria-label={`Move ${item?.title ?? id} up`} onClick={() => move(index, -1)} disabled={index === 0}>↑</button><button type="button" aria-label={`Move ${item?.title ?? id} down`} onClick={() => move(index, 1)} disabled={index === (source.ids?.length ?? 0) - 1}>↓</button><button type="button" aria-label={`Remove ${item?.title ?? id}`} onClick={() => update({ ids: (source.ids ?? []).filter((candidate) => candidate !== id) })}>×</button></li>; })}</ul>
        <label>Search {entity} records<input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search by title or slug" /></label>
        {loading ? <p role="status">Loading records…</p> : error ? <p role="alert">{error} <button type="button" onClick={() => setRetry((count) => count + 1)}>Retry</button></p> : results.length ? <ul aria-label={`${entity} search results`} className="hpb-cms-source-field__results">{results.map((item) => <li key={item.id}><button type="button" onClick={() => add(item.id)} disabled={(source.ids ?? []).includes(item.id)}><span>{item.title}</span><small>{item.status}{item.description ? ` · ${item.description}` : ""}</small></button></li>)}</ul> : <p>No records found.</p>}
        <div className="hpb-cms-source-field__pages"><button type="button" onClick={() => setPage((number) => number - 1)} disabled={page <= 1}>Previous</button><span>Page {page} of {Math.max(1, Math.ceil(total / 12))}</span><button type="button" onClick={() => setPage((number) => number + 1)} disabled={page * 12 >= total}>Next</button></div>
      </> : null}
    </> : null}
  </div>;
}

