"use client";

import Image from "next/image";
import Link from "next/link";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { useLanguage } from "@/lib/i18n/language-context";
import { isSafeInformationHref } from "@/lib/information/content";
import type { InformationCard, InformationDocumentView } from "@/services/information-public.service";

type HostAction = { label: string; href: string; style?: "primary" | "secondary" };
type HostCard = { title: string; description: string; eyebrow?: string; href?: string; actionLabel?: string };
type HostProcessStep = { number: string; title: string; description: string };
type HostLandingConfig = {
  eyebrow: string;
  navLabel: string;
  image: { src: string; alt: string; attribution?: string };
  heroActions: HostAction[];
  benefits: { heading: string; description: string; items: HostCard[] };
  process: { heading: string; description: string; steps: HostProcessStep[] };
  propertyTypes: { heading: string; description: string; items: HostCard[] };
  requirements: { heading: string; description: string; items: HostCard[] };
  pricing: { heading: string; description: string; items: HostCard[] };
  tools: { heading: string; description: string; items: HostCard[] };
  safety: { heading: string; description: string; action: HostAction };
  resources: { heading: string; description: string; cards: HostCard[]; relatedLabel: string; relatedEmptyLabel: string };
  faqLabel: string;
  finalCta: { heading: string; description: string; action: HostAction };
  readMoreLabel: string;
};

function configFrom(metadata: unknown): HostLandingConfig | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = metadata as { hostLanding?: unknown };
  return value.hostLanding && typeof value.hostLanding === "object" && !Array.isArray(value.hostLanding)
    ? value.hostLanding as HostLandingConfig
    : null;
}

function ActionLink({ action, inverted = false }: { action: HostAction; inverted?: boolean }) {
  if (!isSafeInformationHref(action.href)) return null;
  const classes = action.style === "secondary"
    ? inverted
      ? "border border-white/50 bg-transparent text-white hover:bg-white/10"
      : "border border-neutral-300 bg-white text-neutral-950 hover:bg-neutral-50"
    : inverted
      ? "bg-white text-neutral-950 hover:bg-neutral-100"
      : "bg-neutral-950 text-white hover:bg-neutral-700";
  return <Link href={action.href} className={`inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold transition ${classes}`}>{action.label}</Link>;
}

function Cards({ cards, readMoreLabel, className = "" }: { cards: HostCard[]; readMoreLabel: string; className?: string }) {
  return <div className={`grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>{cards.map((card) => {
    const body = <><p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">{card.eyebrow}</p><h3 className="mt-3 text-lg font-semibold tracking-tight text-neutral-950">{card.title}</h3><p className="mt-2 text-sm leading-6 text-neutral-600">{card.description}</p>{card.href && card.actionLabel ? <span className="mt-5 inline-block text-sm font-semibold text-neutral-950">{card.actionLabel || readMoreLabel}</span> : null}</>;
    return card.href && isSafeInformationHref(card.href)
      ? <Link key={`${card.title}-${card.href}`} href={card.href} className="group rounded-2xl border border-neutral-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-lg">{body}</Link>
      : <article key={card.title} className="rounded-2xl border border-neutral-200 bg-white p-5">{body}</article>;
  })}</div>;
}

function Faqs({ faqs, label }: { faqs: InformationDocumentView["faqs"]; label: string }) {
  if (!faqs.length) return null;
  return <section className="rounded-3xl bg-[#f7f7f7] p-6 sm:p-8"><h2 className="text-2xl font-semibold tracking-tight text-neutral-950">{label}</h2><div className="mt-5 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">{faqs.map((faq) => <details key={faq.question} className="group px-5 py-4"><summary className="cursor-pointer list-none font-medium text-neutral-950">{faq.question}<span className="float-right text-xl transition-transform group-open:rotate-45">+</span></summary><div className="space-y-3 pt-4 text-sm leading-6 text-neutral-600">{faq.answer.map((block, index) => block.type === "paragraph" ? <p key={index}>{block.content.map((item) => item.text).join("")}</p> : null)}</div></details>)}</div></section>;
}

export function HostLandingPage({ document, articleBasePath = "/help", reviewMode = false, previewLocale }: { document: InformationDocumentView; articleBasePath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const { dir, language } = useLanguage();
  const activeLocale = previewLocale || language;
  const config = configFrom(document.metadata);
  if (!config) return null;
  const relatedBySlug = new Map(document.related.map((card) => [card.slug, card]));
  const related = config.resources.cards.map((card) => card.href?.startsWith("/help/") ? relatedBySlug.get(card.href.split("/").pop() ?? "") : null).filter((card): card is InformationCard => Boolean(card));

  return <div dir={activeLocale === "ar" ? "rtl" : dir} className="flex min-h-screen flex-col bg-white text-neutral-950"><AppHeader showBottomBorder />{reviewMode ? <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950">Admin review preview{previewLocale ? ` (${previewLocale.toUpperCase()})` : ""} — this content is not public.</div> : null}<main className="flex-1">
    <section className="relative isolate overflow-hidden bg-neutral-950 text-white"><div className="absolute inset-0"><Image src={config.image.src} alt={config.image.alt} fill priority sizes="100vw" className="object-cover object-center" /><div className="absolute inset-0 bg-gradient-to-r from-neutral-950 via-neutral-950/80 to-neutral-950/20" /></div><Container className="relative py-14 sm:py-24 lg:py-32"><nav className="text-sm text-white/75"><Link href="/" className="hover:text-white hover:underline">{config.navLabel}</Link><span className="px-2">/</span>{document.title}</nav><div className="mt-16 max-w-xl"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">{config.eyebrow}</p><h1 className="mt-4 !text-white text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">{document.heroTitle || document.title}</h1><p className="mt-5 text-lg leading-8 text-white/85">{document.heroDescription || document.description}</p><div className="mt-8 flex flex-wrap gap-3">{config.heroActions.map((action) => <ActionLink action={action} inverted key={`${action.label}-${action.href}`} />)}</div></div></Container></section>
    <Container className="space-y-18 pb-28 pt-14 sm:space-y-24 sm:py-20">
      <section className="grid gap-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:items-start"><div><h2 className="text-3xl font-semibold tracking-tight">{config.benefits.heading}</h2><p className="mt-4 max-w-md text-base leading-7 text-neutral-600">{config.benefits.description}</p></div><Cards cards={config.benefits.items} readMoreLabel={config.readMoreLabel} /></section>
      <section className="rounded-[2rem] bg-[#f7f7f7] p-6 sm:p-10"><div className="max-w-2xl"><h2 className="text-3xl font-semibold tracking-tight">{config.process.heading}</h2><p className="mt-4 text-base leading-7 text-neutral-600">{config.process.description}</p></div><ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{config.process.steps.map((step) => <li key={step.number} className="rounded-2xl bg-white p-5"><span className="text-sm font-semibold text-neutral-500">{step.number}</span><h3 className="mt-8 text-lg font-semibold tracking-tight">{step.title}</h3><p className="mt-2 text-sm leading-6 text-neutral-600">{step.description}</p></li>)}</ol></section>
      <section><div className="max-w-2xl"><h2 className="text-3xl font-semibold tracking-tight">{config.propertyTypes.heading}</h2><p className="mt-4 text-base leading-7 text-neutral-600">{config.propertyTypes.description}</p></div><Cards cards={config.propertyTypes.items} readMoreLabel={config.readMoreLabel} className="mt-8" /></section>
      <section className="grid gap-8 rounded-[2rem] border border-neutral-200 p-6 sm:p-10 lg:grid-cols-[0.75fr_1.25fr]"><div><h2 className="text-3xl font-semibold tracking-tight">{config.requirements.heading}</h2><p className="mt-4 text-base leading-7 text-neutral-600">{config.requirements.description}</p></div><Cards cards={config.requirements.items} readMoreLabel={config.readMoreLabel} /></section>
      <section className="grid gap-8 lg:grid-cols-2"><div className="rounded-[2rem] bg-[#efe9e1] p-6 sm:p-10"><h2 className="text-3xl font-semibold tracking-tight">{config.pricing.heading}</h2><p className="mt-4 text-base leading-7 text-neutral-700">{config.pricing.description}</p><div className="mt-8 space-y-4">{config.pricing.items.map((item) => <article className="border-t border-neutral-950/15 pt-4" key={item.title}><h3 className="font-semibold">{item.title}</h3><p className="mt-1 text-sm leading-6 text-neutral-700">{item.description}</p></article>)}</div></div><div><h2 className="text-3xl font-semibold tracking-tight">{config.tools.heading}</h2><p className="mt-4 text-base leading-7 text-neutral-600">{config.tools.description}</p><Cards cards={config.tools.items} readMoreLabel={config.readMoreLabel} className="mt-8 lg:grid-cols-2" /></div></section>
      <section className="rounded-[2rem] bg-neutral-950 p-7 text-white sm:p-12"><div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end"><div className="max-w-3xl"><h2 className="text-3xl font-semibold tracking-tight">{config.safety.heading}</h2><p className="mt-4 text-base leading-7 text-white/75">{config.safety.description}</p></div><ActionLink action={config.safety.action} inverted /></div></section>
      <section><div className="max-w-2xl"><h2 className="text-3xl font-semibold tracking-tight">{config.resources.heading}</h2><p className="mt-4 text-base leading-7 text-neutral-600">{config.resources.description}</p></div><Cards cards={config.resources.cards} readMoreLabel={config.readMoreLabel} className="mt-8" />{related.length ? <div className="mt-10"><p className="text-sm font-semibold text-neutral-950">{config.resources.relatedLabel}</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{related.map((card) => <Link href={`${articleBasePath}/${card.categorySlug}/${card.slug}`} className="rounded-xl border border-neutral-200 p-4 text-sm font-semibold transition hover:border-neutral-400" key={card.slug}>{card.title}</Link>)}</div></div> : <p className="mt-6 text-sm text-neutral-500">{config.resources.relatedEmptyLabel}</p>}</section>
      <Faqs faqs={document.faqs} label={config.faqLabel} />
      <section className="rounded-[2rem] bg-[#e7f0eb] px-6 py-12 text-center sm:px-12"><h2 className="text-3xl font-semibold tracking-tight">{config.finalCta.heading}</h2><p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-neutral-700">{config.finalCta.description}</p><div className="mt-7"><ActionLink action={config.finalCta.action} /></div></section>
    </Container><div className="fixed inset-x-4 bottom-4 z-30 sm:hidden"><ActionLink action={config.finalCta.action} /></div>
  </main><Footer /></div>;
}
