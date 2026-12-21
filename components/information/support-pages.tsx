"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { useLanguage } from "@/lib/i18n/language-context";
import { localeDirection } from "@/lib/i18n/config";
import { InformationNavigationBar } from "@/components/information/information-navigation-bar";
import { useLocalizedInformationDocument } from "@/components/information/use-localized-information";
import { isSafeInformationHref, type InformationBlock } from "@/lib/information/content";
import { NeighborhoodReportForm, type NeighborhoodReportCopy } from "@/components/information/NeighborhoodReportForm";
import type { InformationCard, InformationDocumentView } from "@/services/information-public.service";

type SupportAction = { label: string; href: string; style?: "primary" | "secondary" };
type SupportTopic = { label: string; description: string; articleSlugs: string[] };
type SupportAudience = { id: string; label: string; description: string; supportAction: SupportAction; topics: SupportTopic[] };
type SupportPageConfig = {
  layout?: "cancellation" | "payments" | "safety" | "contact";
  eyebrow?: string;
  actions?: SupportAction[];
  articlesLabel?: string;
  faqLabel?: string;
  audiences?: SupportAudience[];
  reportForm?: NeighborhoodReportCopy;
};

function configFrom(metadata: unknown): SupportPageConfig {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  const value = metadata as { supportPage?: unknown; actions?: unknown };
  const config = value.supportPage && typeof value.supportPage === "object" && !Array.isArray(value.supportPage) ? value.supportPage as SupportPageConfig : {};
  const actions = Array.isArray(config.actions) ? config.actions : Array.isArray(value.actions) ? value.actions : [];
  return { ...config, actions: actions.filter((item): item is SupportAction => Boolean(item && typeof item === "object" && typeof (item as SupportAction).label === "string" && typeof (item as SupportAction).href === "string")) };
}

function RichText({ blocks, locale }: { blocks: InformationBlock[]; locale?: string }) {
  const direction = locale ? localeDirection(locale) : undefined;
  return <div dir={direction} lang={locale} className="space-y-3 text-[15px] leading-7 text-neutral-700">{blocks.map((block, index) => {
    const inline = (items: { text: string; href?: string; bold?: boolean; italic?: boolean; underline?: boolean }[]) => items.map((item, itemIndex) => {
      const text = <span className={`${item.bold ? "font-semibold" : ""} ${item.italic ? "italic" : ""} ${item.underline ? "underline" : ""}`}>{item.text}</span>;
      return item.href && isSafeInformationHref(item.href)
        ? <Link className="underline decoration-neutral-400 underline-offset-2 hover:text-neutral-950" href={item.href} key={`${index}-${itemIndex}`}>{text}</Link>
        : <span key={`${index}-${itemIndex}`}>{text}</span>;
    });
    if (block.type === "heading") {
      const Tag = `h${block.level}` as "h2" | "h3" | "h4";
      return <Tag dir={direction} id={block.id} key={index} className="scroll-mt-28 pt-2 text-xl font-semibold tracking-tight text-neutral-950">{inline(block.content)}</Tag>;
    }
    if (block.type === "paragraph") return <p key={index}>{inline(block.content)}</p>;
    if (block.type === "list") {
      const Tag = block.ordered ? "ol" : "ul";
      return <Tag className={`space-y-2 ps-6 ${block.ordered ? "list-decimal" : "list-disc"}`} key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{inline(item.content)}{item.children?.length ? <RichText blocks={item.children} locale={locale} /> : null}</li>)}</Tag>;
    }
    if (block.type === "table") return <div className="overflow-x-auto rounded-2xl border border-neutral-200" key={index}><table className="w-full min-w-[520px] text-start text-sm"><thead className="bg-neutral-50 text-neutral-950"><tr>{block.headers.map((header) => <th className="px-4 py-3 font-medium" key={header}>{header}</th>)}</tr></thead><tbody>{block.rows.map((row, rowIndex) => <tr className="border-t border-neutral-200" key={rowIndex}>{row.map((cell, cellIndex) => <td className="px-4 py-3" key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>;
    if (block.type === "image") return block.url ? <figure key={index}><Image src={block.url} alt={block.alt ?? ""} width={1200} height={700} unoptimized loading="lazy" className="h-auto w-full rounded-2xl object-cover" />{block.caption ? <figcaption className="mt-2 text-sm text-neutral-500">{block.caption}</figcaption> : null}</figure> : null;
    if (block.type === "accordion") return <div key={index} className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">{block.items.map((item, itemIndex) => <details key={itemIndex} className="group px-5 py-4"><summary className="cursor-pointer font-medium text-neutral-950">{item.label}</summary><div className="pt-4"><RichText blocks={item.content} locale={locale} /></div></details>)}</div>;
    return null;
  })}</div>;
}

function Shell({ children, reviewMode, previewLocale }: { children: React.ReactNode; reviewMode: boolean; previewLocale?: string }) {
  const { language } = useLanguage();
  const activeLocale = previewLocale || language;
  return <div dir={localeDirection(activeLocale)} className="flex min-h-screen flex-col bg-white text-neutral-950"><AppHeader showBottomBorder />{reviewMode ? <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950">Admin review preview{previewLocale ? ` (${previewLocale.toUpperCase()})` : ""} — this content is not public.</div> : null}<main className="flex-1">{children}</main><Footer /></div>;
}

function ActionLink({ action }: { action: SupportAction }) {
  if (!isSafeInformationHref(action.href)) return null;
  const styles = action.style === "secondary"
    ? "border border-neutral-300 bg-white text-neutral-950 hover:bg-neutral-50"
    : "bg-neutral-950 text-white hover:bg-neutral-700";
  return <Link className={`inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold transition ${styles}`} href={action.href}>{action.label}</Link>;
}

function ArticleGrid({ cards, articleBasePath }: { cards: InformationCard[]; articleBasePath: string }) {
  if (!cards.length) return null;
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{cards.map((card) => <Link className="group rounded-2xl border border-neutral-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-lg" href={card.categorySlug ? `${articleBasePath}/${card.categorySlug}/${card.slug}` : `${articleBasePath}/${card.slug}`} key={card.slug}><p className="text-xs font-medium uppercase tracking-[0.14em] text-neutral-500">{card.kind === "POLICY" ? "Policy" : "Guide"}</p><h3 className="mt-3 font-semibold text-neutral-950 group-hover:underline">{card.title}</h3>{card.description ? <p className="mt-2 text-sm leading-6 text-neutral-600">{card.description}</p> : null}<span className="mt-5 inline-block text-sm font-semibold text-neutral-950">Read more</span></Link>)}</div>;
}

function Faqs({ faqs, title }: { faqs: InformationDocumentView["faqs"]; title?: string }) {
  if (!faqs.length) return null;
  return <section className="rounded-3xl bg-[#f7f7f7] p-6 sm:p-8"><h2 className="text-2xl font-semibold tracking-tight">{title}</h2><div className="mt-5 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">{faqs.map((faq) => <details dir={localeDirection(faq.locale)} lang={faq.locale} className="group px-5 py-4 text-start" key={faq.question}><summary className="cursor-pointer list-none font-medium text-neutral-950">{faq.question}<span className="float-right text-xl transition-transform group-open:rotate-45">+</span></summary><div className="pt-4"><RichText blocks={faq.answer} locale={faq.locale} /></div></details>)}</div></section>;
}

const heroClass: Record<NonNullable<SupportPageConfig["layout"]>, string> = {
  cancellation: "bg-[#fff8f6]",
  payments: "bg-[#f4f8ff]",
  safety: "bg-[#f3f8f4]",
  contact: "bg-[#f7f7f7]",
};

export function SupportLandingPage({ document: initialDocument, articleBasePath = "/help", reviewMode = false, previewLocale }: { document: InformationDocumentView; articleBasePath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const document = useLocalizedInformationDocument(initialDocument, reviewMode, previewLocale);
  const config = configFrom(document.metadata);
  const layout = config.layout && config.layout !== "contact" ? config.layout : document.slug === "cancellation-and-refunds" ? "cancellation" : document.slug === "payments-and-fees" ? "payments" : "safety";
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><section className={`${heroClass[layout]} border-b border-neutral-100`}><Container className="py-12 sm:py-20"><nav className="text-sm text-neutral-600"><Link className="hover:underline" href={articleBasePath}>Help Center</Link><span className="px-2">/</span>{document.title}</nav><div className="mt-10 grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_300px]"><div className="max-w-3xl"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-600">{config.eyebrow}</p><h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{document.heroTitle || document.title}</h1>{document.heroDescription || document.description ? <p className="mt-5 max-w-2xl text-lg leading-8 text-neutral-600">{document.heroDescription || document.description}</p> : null}<div className="mt-5 flex justify-start"><InformationNavigationBar placement="SUPPORT" localeOverride={previewLocale} /></div></div><div className="flex flex-wrap gap-3 lg:justify-end">{config.actions?.map((action) => <ActionLink action={action} key={`${action.label}-${action.href}`} />)}</div></div></Container></section><Container className="py-12 sm:py-16"><div className="mx-auto max-w-6xl space-y-14">{document.sections.map((section) => <section className="max-w-3xl space-y-4" key={section.key}>{section.heading ? <h2 className="text-2xl font-semibold tracking-tight">{section.heading}</h2> : null}{section.imageUrl ? <Image src={section.imageUrl} alt={section.heading ?? ""} width={1200} height={600} unoptimized className="h-auto max-h-[440px] w-full rounded-2xl object-cover" /> : null}<RichText blocks={section.content} locale={section.locale} /></section>)}{document.slug === "neighborhood-support" ? <NeighborhoodReportForm copy={config.reportForm} /> : null}<section><div className="mb-6 flex items-end justify-between gap-4"><div><p className="text-sm font-medium text-neutral-500">{config.eyebrow}</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">{config.articlesLabel}</h2></div></div><ArticleGrid cards={document.related} articleBasePath={articleBasePath} /></section><Faqs faqs={document.faqs} title={config.faqLabel} /></div></Container></Shell>;
}

export function ContactSupportPage({ document: initialDocument, articleBasePath = "/help", reviewMode = false, previewLocale }: { document: InformationDocumentView; articleBasePath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const document = useLocalizedInformationDocument(initialDocument, reviewMode, previewLocale);
  const config = configFrom(document.metadata);
  const audiences = config.audiences ?? [];
  const [audienceId, setAudienceId] = useState(audiences[0]?.id ?? "");
  const audience = audiences.find((item) => item.id === audienceId) ?? audiences[0];
  const [topicIndex, setTopicIndex] = useState(0);
  const topic = audience?.topics[topicIndex];
  const matches = topic ? document.related.filter((article) => topic.articleSlugs.includes(article.slug)) : document.related;
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><section className={heroClass.contact}><Container className="py-12 sm:py-20"><nav className="text-sm text-neutral-600"><Link className="hover:underline" href={articleBasePath}>Help Center</Link><span className="px-2">/</span>{document.title}</nav><div className="mt-10 max-w-3xl"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-600">{config.eyebrow}</p><h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{document.heroTitle || document.title}</h1>{document.heroDescription || document.description ? <p className="mt-5 text-lg leading-8 text-neutral-600">{document.heroDescription || document.description}</p> : null}<div className="mt-5 flex justify-start"><InformationNavigationBar placement="SUPPORT" localeOverride={previewLocale} /></div></div></Container></section><Container className="py-10 sm:py-14"><div className="mx-auto max-w-6xl space-y-12">{document.sections.map((section) => <section className="max-w-3xl space-y-4" key={section.key}>{section.heading ? <h2 className="text-2xl font-semibold tracking-tight">{section.heading}</h2> : null}{section.imageUrl ? <Image src={section.imageUrl} alt={section.heading ?? ""} width={1200} height={600} unoptimized className="h-auto max-h-[440px] w-full rounded-2xl object-cover" /> : null}<RichText blocks={section.content} locale={section.locale} /></section>)}<section className="rounded-3xl border border-neutral-200 p-5 sm:p-8"><div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]"><div><p className="text-sm font-semibold text-neutral-950">Choose your role</p><div className="mt-4 flex gap-2 lg:flex-col">{audiences.map((item) => <button className={`rounded-xl px-4 py-3 text-start text-sm font-semibold transition ${item.id === audience?.id ? "bg-neutral-950 text-white" : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"}`} key={item.id} onClick={() => { setAudienceId(item.id); setTopicIndex(0); }} type="button">{item.label}</button>)}</div></div><div><p className="text-sm font-semibold text-neutral-950">Select a topic</p>{audience?.description ? <p className="mt-2 text-sm leading-6 text-neutral-600">{audience.description}</p> : null}<div className="mt-5 grid gap-3 sm:grid-cols-2">{audience?.topics.map((item, index) => <button className={`rounded-2xl border p-4 text-start transition ${index === topicIndex ? "border-neutral-950 bg-neutral-950 text-white" : "border-neutral-200 bg-white text-neutral-950 hover:border-neutral-400"}`} key={item.label} onClick={() => setTopicIndex(index)} type="button"><span className="font-semibold">{item.label}</span><span className={`mt-2 block text-sm leading-6 ${index === topicIndex ? "text-neutral-200" : "text-neutral-600"}`}>{item.description}</span></button>)}</div>{topic ? <div className="mt-8"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold tracking-tight">{config.articlesLabel}</h2>{audience?.supportAction ? <ActionLink action={audience.supportAction} /> : null}</div><div className="mt-5"><ArticleGrid cards={matches} articleBasePath={articleBasePath} /></div></div> : null}</div></div></section><Faqs faqs={document.faqs} title={config.faqLabel} /></div></Container></Shell>;
}
