"use client";

import { useState, type ReactNode } from "react";
import { Drawer } from "@puckeditor/core";
import { ALL_ACTIVE_COMPONENT_IDS, COMPONENT_CATEGORY_MAP } from "../config/page-builder-registry";

function toSearchTerms(value: string): string[] {
  const clean = value.trim().toLowerCase();
  if (!clean) return [];
  const terms = new Set<string>([clean]);
  if (clean.endsWith("ies") && clean.length > 3) {
    terms.add(`${clean.slice(0, -3)}y`);
  } else if (clean.endsWith("y") && clean.length > 3) {
    terms.add(`${clean.slice(0, -1)}ies`);
  } else if (clean.endsWith("s") && clean.length > 3) {
    terms.add(clean.slice(0, -1));
  } else if (clean.length > 2) {
    terms.add(`${clean}s`);
  }
  return Array.from(terms);
}

export function SearchableComponentDrawer({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const terms = toSearchTerms(normalized);

  const matches = normalized
    ? ALL_ACTIVE_COMPONENT_IDS.filter((name) => {
        const category = (COMPONENT_CATEGORY_MAP[name] ?? "").toLowerCase();
        const lowerName = name.toLowerCase();
        return terms.some((term) => lowerName.includes(term) || category.includes(term));
      })
    : [];

  return (
    <div className="hpb-drawer">
      <div className="hpb-drawer__search">
        <label htmlFor="hpb-component-search" className="sr-only">
          Search components
        </label>
        <input
          id="hpb-component-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${ALL_ACTIVE_COMPONENT_IDS.length} components…`}
        />
        {query ? (
          <button
            type="button"
            className="hpb-drawer__clear"
            aria-label="Clear component search"
            onClick={() => setQuery("")}
          >
            ×
          </button>
        ) : null}
      </div>

      {normalized ? (
        matches.length === 0 ? (
          <p className="hpb-drawer__empty">No components match “{query.trim()}”.</p>
        ) : (
          <div className="hpb-drawer__results">
            <p className="hpb-drawer__count">
              {matches.length} {matches.length === 1 ? "result" : "results"}
            </p>
            <Drawer>
              {matches.map((name) => (
                <Drawer.Item key={name} name={name} />
              ))}
            </Drawer>
          </div>
        )
      ) : (
        children
      )}
    </div>
  );
}

