"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { useLanguage } from "@/lib/i18n/language-context";
import { localeDirection } from "@/lib/i18n/config";
import type {
  PolicyDirectory,
  PolicyGroupKey,
} from "@/services/information-public.service";

type ActiveGroup = "all" | PolicyGroupKey;

interface PolicyCenterPageProps {
  directory: PolicyDirectory;
  initialGroup?: ActiveGroup;
  initialCategory?: string;
  initialQuery?: string;
}

export function PolicyCenterPage({
  directory,
  initialGroup = "all",
  initialCategory = "",
  initialQuery = "",
}: PolicyCenterPageProps) {
  const router = useRouter();
  const { language } = useLanguage();
  const dir = localeDirection(language);

  const [group, setGroup] = useState<ActiveGroup>(initialGroup);
  const [category, setCategory] = useState<string>(initialCategory);
  const [query, setQuery] = useState<string>(initialQuery);

  const syncUrl = (nextGroup: ActiveGroup, nextCategory: string, nextQuery: string) => {
    const params = new URLSearchParams();
    if (nextGroup !== "all") params.set("group", nextGroup);
    if (nextCategory) params.set("category", nextCategory);
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    const qs = params.toString();
    router.replace(qs ? `/policies?${qs}` : "/policies", { scroll: false });
  };

  const filteredPolicies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return directory.policies.filter((policy) => {
      if (group !== "all" && policy.group !== group) return false;
      if (category && !policy.categories.some((cat) => cat.slug === category)) return false;
      if (q) {
        const hay = [
          policy.title,
          policy.description ?? "",
          ...policy.categories.map((cat) => cat.title),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [directory.policies, group, category, query]);

  const pageTitle =
    group === "legal"
      ? "Legal Terms"
      : group === "community"
        ? "Community Policies"
        : "Policy Center";

  const handleGroupChange = (next: ActiveGroup) => {
    setGroup(next);
    setCategory("");
    syncUrl(next, "", query);
  };

  const handleCategoryChange = (nextSlug: string) => {
    const next = category === nextSlug ? "" : nextSlug;
    setCategory(next);
    syncUrl(group, next, query);
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    syncUrl(group, category, nextQuery);
  };

  const groupTabs: Array<{ key: ActiveGroup; label: string; count: number }> = [
    { key: "all", label: "All Policies", count: directory.counts.all },
    { key: "community", label: "Community Policies", count: directory.counts.community },
    { key: "legal", label: "Legal Terms", count: directory.counts.legal },
  ];

  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-white text-neutral-950">
      <AppHeader showBottomBorder />
      <main className="flex-1">
        <section className="bg-gradient-to-br from-[#f7f7f7] via-white to-[#f1f5f9] py-12 sm:py-16">
          <Container>
            <div className="mx-auto max-w-6xl space-y-6">
              <nav aria-label="Breadcrumb" className="text-sm text-neutral-600">
                <Link className="hover:text-neutral-950" href="/help">
                  Help Center
                </Link>
                <span className="px-2">/</span>
                <span>{pageTitle}</span>
              </nav>

              <header className="max-w-3xl space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500">
                  Homyz Governance & Standards
                </p>
                <h1 className="text-4xl font-semibold tracking-tight text-neutral-950 sm:text-5xl">
                  {pageTitle}
                </h1>
                <p className="text-base leading-7 text-neutral-600">
                  Browse all {directory.counts.all} published Homyz policies, legal terms, and
                  community standards — loaded dynamically from the live policy catalog.
                </p>
              </header>

              <div className="max-w-2xl">
                <label className="sr-only" htmlFor="policy-search">
                  Search policies
                </label>
                <div className="flex items-center gap-2 rounded-full bg-white p-2 shadow-[0_8px_30px_rgba(0,0,0,0.08)] border border-neutral-200">
                  <input
                    id="policy-search"
                    type="search"
                    value={query}
                    onChange={(event) => handleQueryChange(event.target.value)}
                    placeholder="Search policies by title, topic, or keyword..."
                    className="min-w-0 flex-1 rounded-full px-4 py-2 text-sm text-neutral-950 outline-none"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => handleQueryChange("")}
                      className="rounded-full px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Policy groups">
                {groupTabs.map((tab) => {
                  const active = group === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleGroupChange(tab.key)}
                      className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                        active
                          ? "bg-neutral-950 text-white"
                          : "border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-950"
                      }`}
                    >
                      {tab.label}
                      <span
                        className={`ms-2 text-xs ${
                          active ? "text-neutral-300" : "text-neutral-500"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Container>
        </section>

        <Container className="py-10 sm:py-14">
          <div className="mx-auto max-w-6xl space-y-8">
            {directory.categories.length > 0 ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">
                  Filter by topic
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCategory("");
                      syncUrl(group, "", query);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      !category
                        ? "bg-neutral-900 text-white"
                        : "border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-950"
                    }`}
                  >
                    All topics
                  </button>
                  {directory.categories.map((cat) => {
                    const active = category === cat.slug;
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => handleCategoryChange(cat.slug)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                          active
                            ? "bg-neutral-900 text-white"
                            : "border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-950"
                        }`}
                      >
                        {cat.title}
                        <span className={`ms-1.5 ${active ? "text-neutral-300" : "text-neutral-400"}`}>
                          {cat.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between text-sm text-neutral-600">
              <span>
                Showing <strong className="font-medium text-neutral-950">{filteredPolicies.length}</strong>{" "}
                {filteredPolicies.length === 1 ? "policy" : "policies"}
              </span>
              {(group !== "all" || category || query.trim()) ? (
                <button
                  type="button"
                  onClick={() => {
                    setGroup("all");
                    setCategory("");
                    setQuery("");
                    syncUrl("all", "", "");
                  }}
                  className="text-xs font-medium text-neutral-700 hover:text-neutral-950"
                >
                  Reset filters
                </button>
              ) : null}
            </div>

            {filteredPolicies.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPolicies.map((policy) => (
                  <Link
                    key={policy.slug}
                    href={`/policies/${policy.slug}`}
                    dir={localeDirection(policy.locale)}
                    lang={policy.locale}
                    className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 text-start transition hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
                  >
                    <div>
                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        {policy.group ? (
                          <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700">
                            {policy.group === "legal" ? "Legal" : "Community"}
                          </span>
                        ) : null}
                        {policy.categories[0] ? (
                          <span className="text-[11px] text-neutral-500">
                            {policy.categories[0].title}
                          </span>
                        ) : null}
                      </div>
                      <h2 className="font-medium text-neutral-950">{policy.title}</h2>
                      {policy.description ? (
                        <p className="mt-2 line-clamp-3 text-sm leading-6 text-neutral-600">
                          {policy.description}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div
                role="status"
                className="rounded-2xl border border-neutral-200 bg-neutral-50 p-8 text-center text-sm text-neutral-600"
              >
                No published policies match your filters. Try clearing your search or selecting
                another topic.
              </div>
            )}
          </div>
        </Container>
      </main>
      <Footer />
    </div>
  );
}

