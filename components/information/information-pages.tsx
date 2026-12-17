"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { useLanguage } from "@/lib/i18n/language-context";
import { InformationNavigationBar } from "@/components/information/information-navigation-bar";
import { isSafeInformationHref, type InformationBlock } from "@/lib/information/content";
import type { InformationCard, InformationDocumentView } from "@/services/information-public.service";

type Faq = { question: string; answer: InformationBlock[] };
type CategoryPage = InformationCard & { children: InformationCard[]; articles: InformationCard[]; faqs: Faq[] };

export function RichText({ blocks }: { blocks: InformationBlock[] }) {
  return <div className="space-y-4 text-[15px] leading-7 text-neutral-700">{blocks.map((block, index) => {
    const inline = (items: { text: string; href?: string }[]) => items.map((item, itemIndex) => item.href && isSafeInformationHref(item.href)
      ? <Link className="underline decoration-neutral-400 underline-offset-2 hover:text-neutral-950" href={item.href} key={`${index}-${itemIndex}`}>{item.text}</Link>
      : <span key={`${index}-${itemIndex}`}>{item.text}</span>);
    if (block.type === "heading") {
      const Tag = `h${block.level}` as "h2" | "h3" | "h4";
      return <Tag id={block.id} key={index} className="scroll-mt-28 pt-3 text-xl font-semibold tracking-tight text-neutral-950">{inline(block.content)}</Tag>;
    }
    if (block.type === "paragraph") return <p key={index}>{inline(block.content)}</p>;
    if (block.type === "list") {
      const Tag = block.ordered ? "ol" : "ul";
      return <Tag key={index} className={`space-y-2 ps-6 ${block.ordered ? "list-decimal" : "list-disc"}`}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{inline(item.content)}{item.children?.length ? <RichText blocks={item.children} /> : null}</li>)}</Tag>;
    }
    if (block.type === "table") return <div key={index} className="overflow-x-auto rounded-xl border border-neutral-200"><table className="w-full min-w-[520px] text-start text-sm"><thead className="bg-neutral-50 text-neutral-950"><tr>{block.headers.map((header) => <th className="px-4 py-3 font-medium" key={header}>{header}</th>)}</tr></thead><tbody>{block.rows.map((row, rowIndex) => <tr className="border-t border-neutral-200" key={rowIndex}>{row.map((cell, cellIndex) => <td className="px-4 py-3" key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>;
    if (block.type === "accordion") return <div key={index} className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">{block.items.map((item) => <details className="group px-5 py-4" key={item.label}><summary className="cursor-pointer list-none font-medium text-neutral-950">{item.label}<span className="float-right text-xl transition-transform group-open:rotate-45">+</span></summary><div className="pt-4"><RichText blocks={item.content} /></div></details>)}</div>;
    return null;
  })}</div>;
}

function SearchForm({ action, locale = "en" }: { action: string; locale?: string }) {
  const router = useRouter();
  const arabic = locale === "ar";
  return <form role="search" className="mx-auto flex max-w-2xl gap-2 rounded-full bg-white p-2 shadow-[0_8px_30px_rgba(0,0,0,0.12)]" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const query = String(data.get("q") || "").trim(); if (query) router.push(`${action}${action.includes("?") ? "&" : "?"}q=${encodeURIComponent(query)}`); }}>
    <label className="sr-only" htmlFor="information-search">{arabic ? "بحث" : "Search"}</label>
    <input id="information-search" name="q" minLength={2} required className="min-w-0 flex-1 rounded-full px-4 py-2 text-neutral-950 outline-none focus-visible:outline-2 focus-visible:outline-neutral-950" placeholder={arabic ? "ابحث في المقالات والإرشادات" : "Search articles and guidance"} />
    <button className="rounded-full bg-neutral-950 px-5 py-2 text-sm font-medium text-white" type="submit">{arabic ? "بحث" : "Search"}</button>
  </form>;
}

function Cards({ cards, basePath, title, previewLocale }: { cards: InformationCard[]; basePath: string; title?: string; previewLocale?: string }) {
  if (!cards.length) return null;
  return <section className="space-y-4">{title ? <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">{title}</h2> : null}<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{cards.map((card) => {
    const categoryPrefix = card.categorySlug && !basePath.endsWith(`/${card.categorySlug}`) ? `/${card.categorySlug}` : "";
    const path = `${basePath}${categoryPrefix}/${card.slug}`;
    const href = previewLocale ? `${path}?locale=${encodeURIComponent(previewLocale)}` : path;
    return <Link className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950" href={href} key={card.slug}><h3 className="font-medium text-neutral-950">{card.title}</h3>{card.description ? <p className="mt-2 text-sm leading-6 text-neutral-600">{card.description}</p> : null}</Link>;
  })}</div></section>;
}

function Faqs({ faqs }: { faqs: Faq[] }) {
  if (!faqs.length) return null;
  return <section className="space-y-4"><h2 className="text-2xl font-semibold tracking-tight text-neutral-950">Frequently asked questions</h2><div className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200">{faqs.map((faq) => <details className="group px-5 py-4" key={faq.question}><summary className="cursor-pointer list-none font-medium text-neutral-950">{faq.question}<span className="float-right text-xl transition-transform group-open:rotate-45">+</span></summary><div className="pt-4"><RichText blocks={faq.answer} /></div></details>)}</div></section>;
}

function Shell({ children, reviewMode = false, previewLocale }: { children: React.ReactNode; reviewMode?: boolean; previewLocale?: string }) {
  const { dir, language } = useLanguage();
  // The site-wide provider keeps legacy screens LTR, but information content is
  // independently RTL-safe when Arabic records are selected or previewed.
  const activeLocale = previewLocale || language;
  const contentDir = activeLocale === "ar" ? "rtl" : dir;
  return <div dir={contentDir} className="flex min-h-screen flex-col bg-white text-neutral-950"><AppHeader showBottomBorder />{reviewMode ? <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950">Admin review preview{previewLocale ? ` (${previewLocale.toUpperCase()})` : ""} — this content is not public.</div> : null}<main className="flex-1">{children}</main><Footer /></div>;
}

export function InformationLandingPage({ document, categories, articleBasePath = "/help", searchPath = "/help/search", reviewMode = false, previewLocale }: { document: InformationDocumentView; categories: InformationCard[]; articleBasePath?: string; searchPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><section className="bg-[#f7f7f7] py-14 sm:py-20"><Container><div className="mx-auto max-w-3xl text-center"><p className="mb-3 text-sm font-medium uppercase tracking-[0.18em] text-neutral-600">Homyz</p><h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{document.heroTitle || document.title}</h1>{document.heroDescription || document.description ? <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-neutral-600">{document.heroDescription || document.description}</p> : null}<div className="mt-8"><SearchForm action={`${searchPath}${previewLocale ? `?locale=${previewLocale}` : ""}`} locale={previewLocale} /></div><div className="mt-6"><InformationNavigationBar placement="HELP_CENTER" localeOverride={previewLocale} /></div></div></Container></section><Container className="py-10 sm:py-14"><div className="mx-auto max-w-6xl space-y-12"><Cards cards={categories} basePath={articleBasePath} title="Browse by topic" previewLocale={previewLocale} />{document.sections.map((section) => <section className="space-y-4" key={section.key}>{section.heading ? <h2 className="text-2xl font-semibold tracking-tight">{section.heading}</h2> : null}{section.imageUrl ? <Image loading="lazy" unoptimized width={1200} height={600} className="h-auto max-h-[440px] w-full rounded-2xl object-cover" src={section.imageUrl} alt={section.heading ?? ""} /> : null}<RichText blocks={section.content} /></section>)}<Cards cards={document.related} basePath={articleBasePath} title="Featured articles" previewLocale={previewLocale} /><Faqs faqs={document.faqs} /></div></Container></Shell>;
}

export function InformationSearchPage({ query, results, rootPath, reviewMode = false, previewLocale }: { query: string; results: InformationCard[]; rootPath: string; reviewMode?: boolean; previewLocale?: string }) {
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-10 sm:py-14"><div className="mx-auto max-w-5xl space-y-8"><nav className="text-sm text-neutral-600"><Link className="hover:underline" href={previewLocale ? `${rootPath}?locale=${previewLocale}` : rootPath}>Help Center</Link><span className="px-2">/</span>Search</nav><header><h1 className="text-4xl font-semibold tracking-tight">Search results</h1><p className="mt-3 text-neutral-600">{query ? `Results for “${query}”` : "Enter a search term to find guidance."}</p></header><SearchForm action={`${rootPath}/search${previewLocale ? `?locale=${previewLocale}` : ""}`} locale={previewLocale} />{query && results.length ? <Cards cards={results} basePath={rootPath} previewLocale={previewLocale} /> : null}{query && !results.length ? <p role="status" className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 text-neutral-700">No matching articles found. Try a different search term.</p> : null}</div></Container></Shell>;
}

export function InformationCategoryPage({ category, basePath = "/help", articleBasePath, reviewMode = false, previewLocale }: { category: CategoryPage; basePath?: string; articleBasePath?: string; reviewMode?: boolean; previewLocale?: string }) {
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-10 sm:py-14"><div className="mx-auto max-w-6xl space-y-10"><nav className="text-sm text-neutral-600"><Link className="hover:underline" href={basePath}>Help Center</Link><span className="px-2">/</span>{category.title}</nav><header className="max-w-2xl"><h1 className="text-4xl font-semibold tracking-tight">{category.title}</h1>{category.description ? <p className="mt-3 text-base leading-7 text-neutral-600">{category.description}</p> : null}{category.slug === "policies" ? <div className="mt-5 flex justify-start"><InformationNavigationBar placement="POLICY_CENTER" localeOverride={previewLocale} /></div> : null}</header><Cards cards={category.children} basePath={basePath} title="Topics" previewLocale={previewLocale} /><Cards cards={category.articles} basePath={articleBasePath ?? `${basePath}/${category.slug}`} title="Articles" previewLocale={previewLocale} /><Faqs faqs={category.faqs} /></div></Container></Shell>;
}

export function InformationDocumentPage({ document, rootPath, reviewMode = false, previewLocale }: { document: InformationDocumentView; rootPath: string; reviewMode?: boolean; previewLocale?: string }) {
  const headings = document.sections.flatMap((section) => section.content.filter((block): block is Extract<InformationBlock, { type: "heading" }> => block.type === "heading" && Boolean(block.id)));
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-8 sm:py-12"><div className="mx-auto max-w-6xl"><nav className="mb-8 text-sm text-neutral-600"><Link className="hover:underline" href={rootPath}>{document.kind === "POLICY" ? "Policy Center" : "Help Center"}</Link>{document.categories.map((category) => <span key={category.slug}><span className="px-2">/</span><Link className="hover:underline" href={`${rootPath}/${category.slug}`}>{category.title}</Link></span>)}</nav><div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_220px]"><article className="min-w-0"><header className="border-b border-neutral-200 pb-8"><h1 className="text-4xl font-semibold tracking-tight">{document.title}</h1>{document.description ? <p className="mt-4 text-lg leading-8 text-neutral-600">{document.description}</p> : null}<div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-500">{document.lastUpdatedAt ? <span>Updated {document.lastUpdatedAt}</span> : null}{document.effectiveAt ? <span>Effective {document.effectiveAt}</span> : null}{document.jurisdiction ? <span>{document.jurisdiction}</span> : null}</div></header>{document.heroMediaUrl ? <Image loading="lazy" unoptimized width={1200} height={600} className="mt-8 h-auto max-h-[480px] w-full rounded-2xl object-cover" src={document.heroMediaUrl} alt={document.title} /> : null}<div className="mt-8 space-y-8">{document.sections.map((section) => <section key={section.key}>{section.heading ? <h2 className="mb-4 text-2xl font-semibold tracking-tight">{section.heading}</h2> : null}{section.imageUrl ? <Image loading="lazy" unoptimized width={1200} height={600} className="mb-5 h-auto max-h-[420px] w-full rounded-2xl object-cover" src={section.imageUrl} alt={section.heading ?? ""} /> : null}<RichText blocks={section.content} /></section>)}</div><Faqs faqs={document.faqs} />{document.attachments.length ? <section className="mt-10"><h2 className="text-xl font-semibold">Downloads</h2><div className="mt-3 flex flex-wrap gap-3">{document.attachments.filter((attachment) => attachment.url).map((attachment) => <a className="rounded-full border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50" href={attachment.url ?? undefined} key={attachment.id} download>{attachment.label}</a>)}</div></section> : null}<Cards cards={document.related} basePath={rootPath} title="Related articles" previewLocale={previewLocale} /></article>{headings.length ? <aside className="hidden lg:block"><p className="mb-3 text-sm font-medium">On this page</p><ul className="space-y-2 border-s border-neutral-200 ps-4 text-sm text-neutral-600">{headings.map((heading, index) => <li key={heading.id ?? index}><a className="hover:text-neutral-950" href={`#${heading.id}`}>{heading.content.map((item) => item.text).join("")}</a></li>)}</ul></aside> : null}</div></div></Container></Shell>;
}

export function InformationEmptyState({ title }: { title: string }) {
  return <Shell><Container className="py-24 text-center"><h1 className="text-3xl font-semibold">{title}</h1><p className="mt-3 text-neutral-600">There is no published content here yet.</p></Container></Shell>;
}
