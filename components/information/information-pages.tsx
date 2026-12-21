"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { MESSAGES, useLanguage } from "@/lib/i18n/language-context";
import { localeDirection, normalizeSupportedLocale } from "@/lib/i18n/config";
import { InformationNavigationBar } from "@/components/information/information-navigation-bar";
import { useLocalizedInformationDiscovery, useLocalizedInformationDocument } from "@/components/information/use-localized-information";
import { isSafeInformationHref, type InformationBlock } from "@/lib/information/content";
import type { InformationCard, InformationDocumentView } from "@/services/information-public.service";
import type { InformationAudience } from "@/generated/prisma/enums";

type Faq = { question: string; answer: InformationBlock[]; locale?: string };
type CategoryPage = InformationCard & { children: InformationCard[]; articles: InformationCard[]; faqs: Faq[] };

export function RichText({ blocks, locale }: { blocks: InformationBlock[]; locale?: string }) {
  const direction = locale ? localeDirection(locale) : undefined;
  return <div dir={direction} lang={locale} className="space-y-4 text-[15px] leading-7 text-neutral-700">{blocks.map((block, index) => {
    const inline = (items: { text: string; href?: string; bold?: boolean; italic?: boolean; underline?: boolean }[]) => items.map((item, itemIndex) => {
      const text = <span className={`${item.bold ? "font-semibold" : ""} ${item.italic ? "italic" : ""} ${item.underline ? "underline" : ""}`}>{item.text}</span>;
      return item.href && isSafeInformationHref(item.href)
        ? <Link className="underline decoration-neutral-400 underline-offset-2 hover:text-neutral-950" href={item.href} key={`${index}-${itemIndex}`}>{text}</Link>
        : <span key={`${index}-${itemIndex}`}>{text}</span>;
    });
    if (block.type === "heading") {
      const Tag = `h${block.level}` as "h2" | "h3" | "h4";
      return <Tag dir={direction} id={block.id} key={index} className="scroll-mt-28 pt-3 text-xl font-semibold tracking-tight text-neutral-950">{inline(block.content)}</Tag>;
    }
    if (block.type === "paragraph") return <p key={index}>{inline(block.content)}</p>;
    if (block.type === "list") {
      const Tag = block.ordered ? "ol" : "ul";
      return <Tag key={index} className={`space-y-2 ps-6 ${block.ordered ? "list-decimal" : "list-disc"}`}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{inline(item.content)}{item.children?.length ? <RichText blocks={item.children} locale={locale} /> : null}</li>)}</Tag>;
    }
    if (block.type === "table") return <div key={index} className="overflow-x-auto rounded-xl border border-neutral-200"><table className="w-full min-w-[520px] text-start text-sm"><thead className="bg-neutral-50 text-neutral-950"><tr>{block.headers.map((header) => <th className="px-4 py-3 font-medium" key={header}>{header}</th>)}</tr></thead><tbody>{block.rows.map((row, rowIndex) => <tr className="border-t border-neutral-200" key={rowIndex}>{row.map((cell, cellIndex) => <td className="px-4 py-3" key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>;
    if (block.type === "image") return block.url ? <figure key={index}><Image src={block.url} alt={block.alt ?? ""} width={1200} height={700} unoptimized loading="lazy" className="h-auto w-full rounded-2xl object-cover" />{block.caption ? <figcaption className="mt-2 text-sm text-neutral-500">{block.caption}</figcaption> : null}</figure> : null;
    if (block.type === "accordion") return <div key={index} className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">{block.items.map((item) => <details className="group px-5 py-4" key={item.label}><summary className="cursor-pointer list-none font-medium text-neutral-950">{item.label}<span className="float-right text-xl transition-transform group-open:rotate-45">+</span></summary><div className="pt-4"><RichText blocks={item.content} locale={locale} /></div></details>)}</div>;
    return null;
  })}</div>;
}

function SearchForm({ action, locale }: { action: string; locale?: string }) {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<InformationCard[]>([]);
  const activeLocale = locale ?? language;
  useEffect(() => {
    if (query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/v1/information/search?q=${encodeURIComponent(query.trim())}&locale=${encodeURIComponent(activeLocale)}`, { signal: controller.signal });
        if (!response.ok) return;
        const payload = await response.json();
        setSuggestions((payload.data?.items ?? payload.items ?? []).slice(0, 5));
      } catch { if (!controller.signal.aborted) setSuggestions([]); }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, activeLocale]);
  const searchLabel = locale ? MESSAGES[normalizeSupportedLocale(locale)].help_search_button : t("help_search_button", "Search");
  const searchPlaceholder = locale ? MESSAGES[normalizeSupportedLocale(locale)].help_search_placeholder : t("help_search_placeholder", "Search articles and guidance");
  return <form role="search" className="relative mx-auto flex max-w-2xl gap-2 rounded-full bg-white p-2 shadow-[0_8px_30px_rgba(0,0,0,0.12)]" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const query = String(data.get("q") || "").trim(); if (query) { const params = new URLSearchParams(action.split("?")[1] || ""); params.set("q", query); params.set("locale", activeLocale); router.push(`${action.split("?")[0]}?${params}`); } }}>
    <label className="sr-only" htmlFor="information-search">{searchLabel}</label>
    <input id="information-search" name="q" minLength={2} required value={query} onChange={(event) => { setQuery(event.target.value); setSuggestions([]); }} aria-controls="information-search-suggestions" aria-autocomplete="list" autoComplete="off" className="min-w-0 flex-1 rounded-full px-4 py-2 text-neutral-950 outline-none focus-visible:outline-2 focus-visible:outline-neutral-950" placeholder={searchPlaceholder} />
    <button className="rounded-full bg-neutral-950 px-5 py-2 text-sm font-medium text-white" type="submit">{searchLabel}</button>
    {suggestions.length > 0 ? <ul id="information-search-suggestions" className="absolute mt-14 w-full max-w-2xl rounded-2xl border border-neutral-200 bg-white p-2 shadow-lg" role="listbox">{suggestions.map((item) => <li key={item.slug}><Link className="block rounded-xl px-4 py-2 text-sm hover:bg-neutral-50" href={item.kind === "POLICY" ? `/policies/${item.slug}` : `${item.audience === "HOST" ? "/hosting-resources" : "/help"}/${item.categorySlug}/${item.slug}`}>{item.title}</Link></li>)}</ul> : null}
  </form>;
}

function Cards({ cards, basePath, title, previewLocale, audience }: { cards: InformationCard[]; basePath: string; title?: string; previewLocale?: string; audience?: InformationAudience }) {
  if (!cards.length) return null;
  return <section className="space-y-4">{title ? <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">{title}</h2> : null}<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{cards.map((card) => {
    const categoryPrefix = card.categorySlug && !basePath.endsWith(`/${card.categorySlug}`) ? `/${card.categorySlug}` : "";
    const previewRoot = basePath.startsWith("/admin/information-preview") ? "/admin/information-preview" : "";
    const path = card.kind === "POLICY"
      ? `${previewRoot}/policies/${card.slug}`
      : `${basePath}${categoryPrefix}/${card.slug}`;
    const params = new URLSearchParams();
    if (previewLocale) params.set("locale", previewLocale);
    if (audience) params.set("audience", audience.toLowerCase());
    const href = params.size ? `${path}?${params.toString()}` : path;
    const direction = localeDirection(card.locale);
    return <Link dir={direction} lang={card.locale} className="rounded-2xl border border-neutral-200 bg-white p-5 text-start transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950" href={href} key={card.slug}><h3 className="font-medium text-neutral-950">{card.title}</h3>{card.description ? <p className="mt-2 text-sm leading-6 text-neutral-600">{card.description}</p> : null}</Link>;
  })}</div></section>;
}

function AudienceTabs({ rootPath, searchPath, locale, selected }: { rootPath: string; searchPath?: string; locale?: string; selected?: InformationAudience }) {
  const options: Array<{ id: InformationAudience; label: string; description: string }> = [
    { id: "GUEST", label: "Guest Help", description: "Booking, stays, account and support guidance" },
    { id: "HOST", label: "Host Help", description: "Listings, reservations, operations and hosting tools" },
  ];
  return <div className="grid gap-3 sm:grid-cols-2" aria-label="Help audience">
    {options.map((option) => {
      const params = new URLSearchParams({ audience: option.id.toLowerCase() });
      if (locale) params.set("locale", locale);
      return <Link className={`rounded-2xl border p-4 text-start transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 ${selected === option.id ? "border-neutral-950 bg-neutral-950 text-white shadow-lg" : "border-neutral-200 bg-white/90 text-neutral-950 hover:border-neutral-400"}`} href={`${rootPath}?${params.toString()}`} key={option.id} aria-current={selected === option.id ? "page" : undefined}><span className="font-semibold">{option.label}</span><span className={`mt-1 block text-sm leading-6 ${selected === option.id ? "text-neutral-200" : "text-neutral-600"}`}>{option.description}</span></Link>;
    })}
    {searchPath ? <Link className="text-sm font-medium text-neutral-700 underline underline-offset-4 hover:text-neutral-950 sm:col-span-2" href={locale ? `${searchPath}?locale=${locale}` : searchPath}>Browse all guidance</Link> : null}
  </div>;
}

function Faqs({ faqs }: { faqs: Faq[] }) {
  if (!faqs.length) return null;
  return <section className="space-y-4"><h2 className="text-2xl font-semibold tracking-tight text-neutral-950">Frequently asked questions</h2><div className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200">{faqs.map((faq) => { const direction = localeDirection(faq.locale); return <details dir={direction} lang={faq.locale} className="group px-5 py-4 text-start" key={faq.question}><summary className="cursor-pointer list-none font-medium text-neutral-950">{faq.question}<span className="float-right text-xl transition-transform group-open:rotate-45">+</span></summary><div className="pt-4"><RichText blocks={faq.answer} locale={faq.locale} /></div></details>; })}</div></section>;
}

function readingTime(document: InformationDocumentView): number {
  const textLength = document.sections.flatMap((section) => section.content).reduce((total, block) => {
    if (block.type === "paragraph" || block.type === "heading") return total + block.content.reduce((sum, item) => sum + item.text.length, 0);
    if (block.type === "list") return total + block.items.reduce((sum, item) => sum + item.content.reduce((inner, value) => inner + value.text.length, 0), 0);
    return total;
  }, 0);
  return Math.max(1, Math.ceil(textLength / 900));
}

function applicationRoute(document: InformationDocumentView): string | null {
  const metadata = document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata) ? document.metadata as { phase14_2?: { route?: unknown } } : null;
  const route = metadata?.phase14_2?.route;
  return typeof route === "string" && route.startsWith("/") && !route.includes("[") && isSafeInformationHref(route) ? route : null;
}

function Shell({ children, reviewMode = false, previewLocale, contentLocale }: { children: React.ReactNode; reviewMode?: boolean; previewLocale?: string; contentLocale?: string }) {
  const { language } = useLanguage();
  // Resolve direction for the content being shown, including review previews.
  const activeLocale = contentLocale || previewLocale || language;
  const contentDir = localeDirection(activeLocale);
  return <div dir={contentDir} className="flex min-h-screen flex-col bg-white text-neutral-950"><AppHeader showBottomBorder />{reviewMode ? <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950">Admin review preview{previewLocale ? ` (${previewLocale.toUpperCase()})` : ""} — this content is not public.</div> : null}<main className="flex-1">{children}</main><Footer /></div>;
}

export function InformationLandingPage({ document: initialDocument, categories, featuredArticles = [], audience, articleBasePath = "/help", searchPath = "/help/search", reviewMode = false, previewLocale }: { document: InformationDocumentView; categories: InformationCard[]; featuredArticles?: InformationCard[]; audience?: InformationAudience; articleBasePath?: string; searchPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const document = useLocalizedInformationDocument(initialDocument, reviewMode, previewLocale);
  const discovery = useLocalizedInformationDiscovery(categories, featuredArticles, audience, true, true, reviewMode, previewLocale);
  const featured = discovery.articles.length ? discovery.articles : document.related;
  const searchParams = new URLSearchParams();
  if (previewLocale) searchParams.set("locale", previewLocale);
  if (audience) searchParams.set("audience", audience.toLowerCase());
  const searchAction = `${searchPath}${searchParams.size ? `?${searchParams.toString()}` : ""}`;
  const navigationAudience = audience === "GUEST" || audience === "HOST" ? audience : undefined;
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><section className="relative overflow-hidden bg-gradient-to-br from-[#f7f7f7] via-white to-[#f1f5f9] py-14 sm:py-20"><Container><div dir={localeDirection(document.locale)} lang={document.locale} className="mx-auto max-w-4xl text-start"><p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-neutral-600">Homyz Help Center</p><h1 className="text-4xl font-semibold tracking-tight text-neutral-950 sm:text-5xl">{document.heroTitle || document.title}</h1>{document.heroDescription || document.description ? <p className="mt-4 max-w-2xl text-lg leading-8 text-neutral-600">{document.heroDescription || document.description}</p> : null}<div className="mt-8"><SearchForm action={searchAction} locale={previewLocale} /></div><div className="mt-8 max-w-2xl"><AudienceTabs rootPath={articleBasePath} searchPath={searchPath} locale={previewLocale} selected={navigationAudience} /></div><div className="mt-6"><InformationNavigationBar placement="HELP_CENTER" audience={navigationAudience} localeOverride={previewLocale} /></div></div></Container></section><Container className="py-10 sm:py-14"><div className="mx-auto max-w-6xl space-y-14"><Cards cards={discovery.categories} basePath={articleBasePath} title="Browse by topic" previewLocale={previewLocale} audience={audience} />{document.sections.map((section) => <section dir={localeDirection(section.locale)} lang={section.locale} className="max-w-3xl space-y-4 text-start" key={section.key}>{section.heading ? <h2 className="text-2xl font-semibold tracking-tight">{section.heading}</h2> : null}{section.imageUrl ? <Image loading="lazy" unoptimized width={1200} height={600} className="h-auto max-h-[440px] w-full rounded-2xl object-cover" src={section.imageUrl} alt={section.heading ?? ""} /> : null}<RichText blocks={section.content} locale={section.locale} /></section>)}<div id="featured-guidance"><Cards cards={featured} basePath={articleBasePath} title="Featured guidance" previewLocale={previewLocale} audience={audience} /></div><div id="help-faqs"><Faqs faqs={document.faqs} /></div><section className="flex flex-col gap-4 rounded-3xl bg-neutral-950 p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8"><div><h2 className="text-xl font-semibold">Need help with your account or stay?</h2><p className="mt-1 text-sm leading-6 text-neutral-300">Contact Homyz Support with the reservation or listing details requested by the support flow.</p></div><Link className="inline-flex shrink-0 items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-neutral-950 hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" href="/profile/tab/support">Contact Support</Link></section></div></Container></Shell>;
}

export function InformationSearchPage({ query, results, rootPath, audience, reviewMode = false, previewLocale }: { query: string; results: InformationCard[]; rootPath: string; audience?: InformationAudience; reviewMode?: boolean; previewLocale?: string }) {
  const { language } = useLanguage();
  const locale = previewLocale || language;
  const [localizedResults, setLocalizedResults] = useState<{ locale: string; items: InformationCard[] } | null>(null);
  useEffect(() => {
    if (reviewMode || locale === "en" || query.length < 2) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, locale });
    if (audience) params.set("audience", audience);
    void fetch(`/api/v1/information/search?${params}`, { signal: controller.signal })
      .then(async (response) => response.ok ? (await response.json()).data?.items as InformationCard[] : null)
      .then((items) => { if (items && !controller.signal.aborted) setLocalizedResults({ locale, items }); })
      .catch(() => {});
    return () => controller.abort();
  }, [audience, locale, query, reviewMode]);
  const visibleResults = localizedResults?.locale === locale ? localizedResults.items : results;
  const params = new URLSearchParams();
  if (previewLocale) params.set("locale", previewLocale);
  if (audience) params.set("audience", audience.toLowerCase());
  const rootHref = params.size ? `${rootPath}?${params.toString()}` : rootPath;
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-10 sm:py-14"><div className="mx-auto max-w-5xl space-y-8"><nav className="text-sm text-neutral-600"><Link className="hover:underline" href={rootHref}>Help Center</Link><span className="px-2">/</span>Search</nav><header><p className="text-sm font-semibold uppercase tracking-[0.18em] text-neutral-500">{audience === "HOST" ? "Host Help" : audience === "GUEST" ? "Guest Help" : "Homyz Help Center"}</p><h1 className="mt-2 text-4xl font-semibold tracking-tight">Search results</h1><p className="mt-3 text-neutral-600">{query ? `Results for “${query}”` : "Enter a search term to find guidance."}</p></header><SearchForm action={`${rootPath}/search${params.size ? `?${params.toString()}` : ""}`} locale={previewLocale} />{query && visibleResults.length ? <Cards cards={visibleResults} basePath={rootPath} previewLocale={previewLocale} audience={audience} /> : null}{query && !visibleResults.length ? <p role="status" className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 text-neutral-700">No matching articles found. Try a different search term.</p> : null}</div></Container></Shell>;
}

export function InformationCategoryPage({ category: initialCategory, basePath = "/help", articleBasePath, reviewMode = false, previewLocale }: { category: CategoryPage; basePath?: string; articleBasePath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const { language } = useLanguage();
  const locale = previewLocale || language;
  const [localizedCategory, setLocalizedCategory] = useState<{ locale: string; value: CategoryPage } | null>(null);
  useEffect(() => {
    if (reviewMode || locale === "en") return;
    const controller = new AbortController();
    void fetch(`/api/v1/information/categories/${encodeURIComponent(initialCategory.slug)}?locale=${encodeURIComponent(locale)}`, { signal: controller.signal })
      .then(async (response) => response.ok ? (await response.json()).data as CategoryPage : null)
      .then((value) => { if (value && !controller.signal.aborted) setLocalizedCategory({ locale, value }); })
      .catch(() => {});
    return () => controller.abort();
  }, [initialCategory.slug, locale, reviewMode]);
  const category = !reviewMode && localizedCategory?.locale === locale ? localizedCategory.value : initialCategory;
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-10 sm:py-14"><div className="mx-auto max-w-6xl space-y-10"><nav className="text-sm text-neutral-600"><Link className="hover:underline" href={basePath}>Help Center</Link><span className="px-2">/</span>{category.title}</nav><header className="max-w-2xl"><h1 className="text-4xl font-semibold tracking-tight">{category.title}</h1>{category.description ? <p className="mt-3 text-base leading-7 text-neutral-600">{category.description}</p> : null}{category.slug === "policies" ? <div className="mt-5 flex justify-start"><InformationNavigationBar placement="POLICY_CENTER" localeOverride={previewLocale} /></div> : null}</header><Cards cards={category.children} basePath={basePath} title="Topics" previewLocale={previewLocale} /><Cards cards={category.articles} basePath={articleBasePath ?? `${basePath}/${category.slug}`} title="Articles" previewLocale={previewLocale} /><Faqs faqs={category.faqs} /></div></Container></Shell>;
}

export function InformationDocumentPage({ document: initialDocument, rootPath, reviewMode = false, previewLocale }: { document: InformationDocumentView; rootPath: string; reviewMode?: boolean; previewLocale?: string }) {
  const document = useLocalizedInformationDocument(initialDocument, reviewMode, previewLocale);
  const headings = document.sections.flatMap((section) => section.content.filter((block): block is Extract<InformationBlock, { type: "heading" }> => block.type === "heading" && Boolean(block.id)));
  const route = applicationRoute(document);
  const sectionHeadings = document.sections.filter((section) => Boolean(section.heading));
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-8 sm:py-12"><div className="mx-auto max-w-6xl"><nav dir={localeDirection(document.locale)} lang={document.locale} className="mb-8 text-start text-sm text-neutral-600"><Link className="hover:underline" href={rootPath}>{document.kind === "POLICY" ? "Policy Center" : "Help Center"}</Link>{document.categories.map((category) => <span key={category.slug}><span className="px-2">/</span><Link className="hover:underline" href={`${rootPath}/${category.slug}`}>{category.title}</Link></span>)}</nav><div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_240px]"><article dir={localeDirection(document.locale)} lang={document.locale} className="min-w-0 text-start"><header className="border-b border-neutral-200 pb-8"><div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500"><span>{document.audience === "HOST" ? "Host Help" : document.audience === "GUEST" ? "Guest Help" : document.kind === "POLICY" ? "Policy" : "Homyz guidance"}</span><span aria-hidden="true">·</span><span>{readingTime(document)} min read</span></div><h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{document.title}</h1>{document.description ? <p className="mt-4 max-w-3xl text-lg leading-8 text-neutral-600">{document.description}</p> : null}<div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-500">{document.lastUpdatedAt ? <span>Last reviewed {document.lastUpdatedAt}</span> : null}{document.effectiveAt ? <span>Effective {document.effectiveAt}</span> : null}{document.jurisdiction ? <span>{document.jurisdiction}</span> : null}</div>{route ? <div className="mt-6"><Link className="inline-flex rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950" href={route}>Open this in Homyz</Link></div> : null}</header>{document.heroMediaUrl ? <Image loading="lazy" unoptimized width={1200} height={600} className="mt-8 h-auto max-h-[480px] w-full rounded-2xl object-cover" src={document.heroMediaUrl} alt={document.title} /> : null}<div className="mt-8 space-y-8">{document.sections.map((section) => <section dir={localeDirection(section.locale)} lang={section.locale} className="scroll-mt-28 text-start" id={`section-${section.key}`} key={section.key}>{section.heading ? <h2 className="mb-4 text-2xl font-semibold tracking-tight">{section.heading}</h2> : null}{section.imageUrl ? <Image loading="lazy" unoptimized width={1200} height={600} className="mb-5 h-auto max-h-[420px] w-full rounded-2xl object-cover" src={section.imageUrl} alt={section.heading ?? ""} /> : null}<RichText blocks={section.content} locale={section.locale} /></section>)}</div><Faqs faqs={document.faqs} />{document.attachments.length ? <section className="mt-10"><h2 className="text-xl font-semibold">Downloads</h2><div className="mt-3 flex flex-wrap gap-3">{document.attachments.filter((attachment) => attachment.url).map((attachment) => <a className="rounded-full border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50" href={attachment.url ?? undefined} key={attachment.id} download>{attachment.label}</a>)}</div></section> : null}<Cards cards={document.related} basePath={rootPath} title="Related articles" previewLocale={previewLocale} /></article>{sectionHeadings.length || headings.length ? <aside className="lg:sticky lg:top-24 lg:block lg:self-start"><p className="mb-3 text-sm font-semibold">On this page</p><ul className="space-y-2 border-s border-neutral-200 ps-4 text-sm text-neutral-600">{sectionHeadings.map((section) => <li key={section.key}><a className="hover:text-neutral-950" href={`#section-${section.key}`}>{section.heading}</a></li>)}{headings.map((heading, index) => <li key={heading.id ?? index}><a className="hover:text-neutral-950" href={`#${heading.id}`}>{heading.content.map((item) => item.text).join("")}</a></li>)}</ul></aside> : null}</div></div></Container></Shell>;
}

export function InformationEmptyState({ title }: { title: string }) {
  return <Shell><Container className="py-24 text-center"><h1 className="text-3xl font-semibold">{title}</h1><p className="mt-3 text-neutral-600">There is no published content here yet.</p></Container></Shell>;
}
