"use client";

import { useEffect, useState } from "react";
import type { CmsResolvedItem, CmsSource } from "../types/cms-source";
import { useCmsResolutionContext } from "./cms-resolution-context";

type Response = { key?: string; items: CmsResolvedItem[]; loading: boolean; error: string | null };
type Pending = { source: CmsSource; resolve: (items: CmsResolvedItem[]) => void; reject: (error: Error) => void };
let pending: Pending[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function enqueue(source: CmsSource): Promise<CmsResolvedItem[]> {
  return new Promise((resolve, reject) => {
    pending.push({ source, resolve, reject });
    if (timer) return;
    timer = setTimeout(async () => {
      timer = null;
      const queue = pending;
      pending = [];
      const deduped = [...new Map(queue.map((entry) => [JSON.stringify(entry.source), entry.source])).values()];
      try {
        const response = await fetch("/api/v1/admin/information/puck-data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sources: deduped, currentDocumentId: window.location.pathname.match(/\/editor\/([^/]+)/)?.[1] }), cache: "no-store" });
        if (!response.ok) throw new Error(`CMS data unavailable (${response.status})`);
        const json = await response.json();
        const data = json.data as Array<{ items: CmsResolvedItem[] }>;
        for (const entry of queue) entry.resolve(data[deduped.findIndex((item) => JSON.stringify(item) === JSON.stringify(entry.source))]?.items ?? []);
      } catch (cause) {
        for (const entry of queue) entry.reject(cause instanceof Error ? cause : new Error("CMS data unavailable"));
      }
    }, 0);
  });
}

export function useCmsSource(source?: CmsSource): Response {
  const context = useCmsResolutionContext();
  const key = source && source.mode !== "static" ? JSON.stringify(source) : "";
  const [state, setState] = useState<Response>({ items: [], loading: Boolean(key), error: null });
  useEffect(() => {
    if (context?.mode === "public") return;
    if (!key) return;
    let active = true;
    enqueue(JSON.parse(key) as CmsSource).then((items) => { if (active) setState({ key, items, loading: false, error: null }); }).catch((error: Error) => { if (active) setState({ key, items: [], loading: false, error: error.message }); });
    return () => { active = false; };
  }, [key, context?.mode]);
  if (context?.mode === "public") return { items: context.sources[key] ?? [], loading: false, error: null };
  return key ? state.key === key ? state : { items: [], loading: true, error: null } : { items: [], loading: false, error: null };
}
