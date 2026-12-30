"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { RichText } from "@/components/information/information-pages";
import { isSafeInformationHref, type InformationBlock } from "@/lib/information/content";
import type { InformationDocumentView } from "@/services/information-public.service";

type Section = InformationDocumentView["sections"][number];
type ProgramRule = { code: string; name: string; qualification: string[]; benefits: string[] };
type ReferralRule = { guestPoints: number | null; hostAmount: string | null };

function contentAndAction(section: Section) {
  const action = section.content.flatMap((block) => block.type === "paragraph" ? block.content : []).find((item) => item.href && isSafeInformationHref(item.href));
  const content = section.content.map((block) => block.type === "paragraph" ? { ...block, content: block.content.filter((item) => item !== action) } : block).filter((block) => block.type !== "paragraph" || block.content.length) as InformationBlock[];
  return { action, content };
}

function Action({ section, dark = false }: { section: Section; dark?: boolean }) {
  const { action } = contentAndAction(section);
  return action?.href ? <Link href={action.href} className={`inline-flex min-h-11 items-center justify-center rounded-full px-6 py-3 text-sm font-medium transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 ${dark ? "bg-white text-zinc-950" : "bg-zinc-950 text-white"}`}>{action.text}<span aria-hidden="true" className="ms-2">↗</span></Link> : null;
}

function Copy({ section }: { section: Section }) {
  const { content } = contentAndAction(section);
  return <RichText blocks={content} />;
}

function SectionPhoto({ section, className = "" }: { section: Section; className?: string }) {
  return section.imageUrl ? <div className={`relative min-h-64 overflow-hidden rounded-[2rem] ${className}`}><Image src={section.imageUrl} alt={section.heading ?? ""} fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" /></div> : null;
}

function Faqs({ document }: { document: InformationDocumentView }) {
  if (!document.faqs.length) return null;
  return <section className="border-t border-zinc-200 py-16 sm:py-24"><Container><div className="grid gap-8 lg:grid-cols-[1fr_1.5fr]"><h2 className="text-3xl font-medium tracking-tight sm:text-4xl">Questions and answers</h2><div className="divide-y divide-zinc-200 border-y border-zinc-200">{document.faqs.map((faq) => <details key={faq.question} className="group py-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium"><span>{faq.question}</span><span aria-hidden="true" className="text-xl group-open:rotate-45">+</span></summary><div className="max-w-2xl pt-4"><RichText blocks={faq.answer} /></div></details>)}</div></div></Container></section>;
}

function SourceReferences({ document, reviewMode }: { document: InformationDocumentView; reviewMode: boolean }) {
  if (!document.related.length) return null;
  return <section className="border-t border-zinc-200 py-10"><Container><h2 className="text-sm font-medium uppercase tracking-[0.15em] text-zinc-500">Source guidance</h2><div className="mt-4 flex flex-wrap gap-2">{document.related.map((source) => {
    const articleBase = source.audience === "HOST" ? "hosting-resources" : "help";
    const href = reviewMode ? source.kind === "POLICY" ? `/admin/information-preview/policies/${source.slug}` : `/admin/information-preview/${articleBase}/${source.categorySlug}/${source.slug}` : source.kind === "POLICY" ? `/policies/${source.slug}` : `/${articleBase}/${source.categorySlug}/${source.slug}`;
    return <Link key={source.slug} href={href} className="rounded-full border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:border-zinc-900">{source.title} ↗</Link>;
  })}</div></Container></section>;
}

function Hero({ document, variant }: { document: InformationDocumentView; variant: "about" | "works" | "stayelite" | "referrals" }) {
  const dark = variant === "works" || variant === "stayelite";
  return <section className={`relative isolate overflow-hidden ${dark ? "bg-[#171b18] text-white" : variant === "referrals" ? "bg-[#e5eee8] text-zinc-950" : "bg-[#f2ede5] text-zinc-950"}`}>
    <Container className="relative grid min-h-[520px] gap-10 py-14 sm:py-20 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:py-24"><div className="relative z-10 max-w-xl"><p className={`text-xs font-medium uppercase tracking-[0.25em] ${dark ? "text-[#ebd5aa]" : "text-[#53715e]"}`}>Homyz · {document.title}</p><h1 className={`mt-6 text-5xl font-medium leading-[1.04] tracking-[-0.05em] sm:text-6xl lg:text-7xl ${dark ? "!text-white" : ""}`}>{document.heroTitle || document.title}</h1><p className={`mt-7 max-w-lg text-lg leading-8 ${dark ? "text-white/75" : "text-zinc-700"}`}>{document.heroDescription || document.description}</p><div className="mt-9 flex flex-wrap gap-3">{document.sections.filter((section) => section.kind === "CTA").slice(0, 2).map((section) => <Action key={section.key} section={section} dark={dark} />)}</div></div>{document.heroMediaUrl ? <div className="relative min-h-[340px] overflow-hidden rounded-[2.25rem] shadow-2xl sm:min-h-[460px]"><Image src={document.heroMediaUrl} alt={document.heroTitle || document.title} fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" /></div> : null}</Container>
  </section>;
}

function About({ document }: { document: InformationDocumentView }) {
  const byKey = new Map(document.sections.map((section) => [section.key, section]));
  const story = byKey.get("story");
  const mission = byKey.get("mission");
  const vision = byKey.get("vision");
  const values = document.sections.filter((section) => section.key.startsWith("value-"));
  const experiences = [byKey.get("guest"), byKey.get("host")].filter((section): section is Section => Boolean(section));
  return <>
    {story ? <section className="py-20 sm:py-28"><Container className="grid gap-10 lg:grid-cols-2 lg:items-center"><div className="max-w-xl"><p className="mb-5 text-sm uppercase tracking-[0.2em] text-emerald-800">01 / Homyz</p><h2 className="text-4xl font-medium tracking-tight sm:text-5xl">{story.heading}</h2><div className="mt-6"><Copy section={story} /></div></div><SectionPhoto section={story} className="min-h-[380px]" /></Container></section> : null}
    <section className="bg-[#1c2821] py-20 text-white sm:py-28"><Container className="grid gap-10 lg:grid-cols-2">{[mission, vision].filter((section): section is Section => Boolean(section)).map((section) => <div key={section.key} className="border-t border-white/25 pt-7"><h2 className="!text-white text-3xl font-medium sm:text-4xl">{section.heading}</h2><div className="mt-5 [&_p]:text-white/70"><Copy section={section} /></div></div>)}</Container></section>
    {values.length ? <section className="py-20 sm:py-28"><Container><h2 className="max-w-xl text-4xl font-medium tracking-tight sm:text-5xl">What guides us</h2><div className="mt-10 grid gap-4 md:grid-cols-3">{values.map((section, index) => <article key={section.key} className="rounded-[1.75rem] border border-zinc-200 bg-[#faf9f6] p-7 sm:p-9"><span className="text-sm text-emerald-800">0{index + 1}</span><h3 className="mt-12 text-2xl font-medium">{section.heading}</h3><div className="mt-4"><Copy section={section} /></div></article>)}</div></Container></section> : null}
    {experiences.map((section, index) => <section key={section.key} className={`py-16 sm:py-24 ${index % 2 ? "bg-[#f4f0e9]" : "bg-white"}`}><Container className="grid gap-10 lg:grid-cols-2 lg:items-center"><div className={index % 2 ? "lg:order-2" : ""}><h2 className="text-4xl font-medium tracking-tight sm:text-5xl">{section.heading}</h2><div className="mt-5 max-w-lg"><Copy section={section} /></div></div><SectionPhoto section={section} className="min-h-[320px]" /></Container></section>)}
    {document.sections.filter((section) => ["community", "safety"].includes(section.key)).map((section) => <section key={section.key} className="border-t border-zinc-200 py-12"><Container className="grid gap-5 lg:grid-cols-[1fr_2fr]"><h2 className="text-2xl font-medium">{section.heading}</h2><div><Copy section={section} /><div className="mt-5"><Action section={section} /></div></div></Container></section>)}
  </>;
}

function Steps({ steps, tone }: { steps: Section[]; tone: "light" | "dark" }) {
  return <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{steps.map((step, index) => <li key={step.key} className={`rounded-[1.75rem] p-7 ${tone === "dark" ? "border border-white/20 bg-white/8" : "border border-zinc-200 bg-white"}`}><span className={`inline-flex size-9 items-center justify-center rounded-full text-sm font-medium ${tone === "dark" ? "bg-[#e8d4a6] text-zinc-950" : "bg-[#dce8de] text-emerald-950"}`}>{String(index + 1).padStart(2, "0")}</span><h3 className="mt-9 text-xl font-medium">{step.heading}</h3><div className={`mt-3 ${tone === "dark" ? "[&_p]:text-white/70" : ""}`}><Copy section={step} /></div><div className="mt-5"><Action section={step} dark={tone === "dark"} /></div></li>)}</ol>;
}

function Works({ document }: { document: InformationDocumentView }) {
  const [view, setView] = useState<"guest" | "host">("guest");
  const guest = document.sections.filter((section) => /^guest-\d/.test(section.key));
  const host = document.sections.filter((section) => /^host-\d/.test(section.key));
  const guestSummary = document.sections.find((section) => section.key === "guest-summary");
  const hostSummary = document.sections.find((section) => section.key === "host-summary");
  return <section className="py-16 sm:py-24"><Container><div className="flex flex-wrap items-end justify-between gap-6"><div><p className="text-sm uppercase tracking-[0.2em] text-emerald-800">The journey</p><h2 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">{view === "guest" ? guestSummary?.heading : hostSummary?.heading}</h2><div className="mt-3">{view === "guest" && guestSummary ? <Copy section={guestSummary} /> : hostSummary ? <Copy section={hostSummary} /> : null}</div></div><div role="tablist" aria-label="Choose a journey" className="inline-flex rounded-full bg-zinc-100 p-1"><button role="tab" aria-selected={view === "guest"} onClick={() => setView("guest")} className={`rounded-full px-6 py-2 text-sm font-medium ${view === "guest" ? "bg-zinc-950 text-white" : "text-zinc-600"}`}>{guestSummary?.heading}</button><button role="tab" aria-selected={view === "host"} onClick={() => setView("host")} className={`rounded-full px-6 py-2 text-sm font-medium ${view === "host" ? "bg-zinc-950 text-white" : "text-zinc-600"}`}>{hostSummary?.heading}</button></div></div><div role="tabpanel" className="mt-10"><Steps steps={view === "guest" ? guest : host} tone="light" /></div></Container></section>;
}

function StayElite({ document, tiers }: { document: InformationDocumentView; tiers: ProgramRule[] }) {
  const byKey = new Map(document.sections.map((section) => [section.key, section]));
  const intro = byKey.get("intro");
  const tierCopy = byKey.get("tiers");
  return <>
    {intro ? <section className="py-16 sm:py-24"><Container className="grid gap-9 lg:grid-cols-[1fr_1.4fr]"><h2 className="text-4xl font-medium tracking-tight sm:text-5xl">{intro.heading}</h2><Copy section={intro} /></Container></section> : null}
    <section className="bg-[#eeeae2] py-20 sm:py-28"><Container><div className="max-w-2xl"><h2 className="text-4xl font-medium tracking-tight sm:text-5xl">{tierCopy?.heading}</h2>{tierCopy ? <div className="mt-5"><Copy section={tierCopy} /></div> : null}</div>{tiers.length ? <><div className="mt-10 grid gap-4 lg:grid-cols-3">{tiers.map((tier, index) => <article key={tier.code} className={`min-h-72 rounded-[1.75rem] p-8 text-white shadow-lg ${index === 0 ? "bg-[#355445]" : index === 1 ? "bg-[#886638]" : "bg-[#292a34]"}`}><p className="text-sm uppercase tracking-[0.18em] text-white/70">StayElite</p><h3 className="!text-white mt-14 text-3xl font-medium">{tier.name}</h3><ul className="mt-5 space-y-2 text-sm text-white/80">{tier.qualification.map((rule) => <li key={rule}>{rule}</li>)}</ul>{tier.benefits.length ? <ul className="mt-5 border-t border-white/25 pt-5 text-sm">{tier.benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul> : null}</article>)}</div><div className="mt-8 overflow-x-auto rounded-2xl border border-zinc-200 bg-white"><table className="w-full min-w-[620px] text-start text-sm"><caption className="sr-only">StayElite tier qualification comparison</caption><thead><tr className="border-b border-zinc-200">{tiers.map((tier) => <th scope="col" className="px-5 py-4 text-start font-medium" key={tier.code}>{tier.name}</th>)}</tr></thead><tbody><tr>{tiers.map((tier) => <td className="px-5 py-4 align-top" key={tier.code}>{tier.qualification.join(" · ")}</td>)}</tr></tbody></table></div></> : null}</Container></section>
    <section className="py-20 sm:py-28"><Container className="grid gap-5 lg:grid-cols-3">{["wallet", "stamps", "terms"].map((key) => byKey.get(key)).filter((section): section is Section => Boolean(section)).map((section) => <article key={section.key} className="rounded-[1.75rem] border border-zinc-200 p-8"><h2 className="text-2xl font-medium">{section.heading}</h2><div className="mt-4"><Copy section={section} /></div><div className="mt-6"><Action section={section} /></div></article>)}</Container></section>
  </>;
}

function Referrals({ document, rule }: { document: InformationDocumentView; rule: ReferralRule }) {
  const byKey = new Map(document.sections.map((section) => [section.key, section]));
  return <>
    <section className="py-20 sm:py-28"><Container className="grid gap-6 lg:grid-cols-2">{(["guest", "host"] as const).map((kind) => { const intro = byKey.get(`${kind}-intro`); if (!intro) return null; const steps = document.sections.filter((section) => section.key.startsWith(`${kind}-step-`)); return <article key={kind} className={`rounded-[2rem] p-7 sm:p-10 ${kind === "guest" ? "bg-[#edf4ed]" : "bg-[#f3e9dc]"}`}><p className="text-sm uppercase tracking-[0.2em] text-emerald-900">{kind}</p><h2 className="mt-5 text-3xl font-medium tracking-tight sm:text-4xl">{intro.heading}</h2><div className="mt-4"><Copy section={intro} /></div>{kind === "guest" && rule.guestPoints ? <p className="mt-4 text-sm font-medium">Current configured reward: {rule.guestPoints} points after a qualifying first completed stay.</p> : null}{kind === "host" && rule.hostAmount ? <p className="mt-4 text-sm font-medium">Current configured reward: {rule.hostAmount} after an eligible first guest stay.</p> : null}<div className="mt-7"><Action section={intro} /></div><ol className="mt-10 space-y-5 border-t border-zinc-900/15 pt-8">{steps.map((step, index) => <li key={step.key} className="flex gap-4"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-medium">{index + 1}</span><div><h3 className="font-medium">{step.heading}</h3><Copy section={step} /></div></li>)}</ol></article>; })}</Container></section>
    {byKey.get("terms") ? <section className="border-y border-zinc-200 py-12"><Container className="grid gap-5 lg:grid-cols-[1fr_2fr]"><h2 className="text-2xl font-medium">{byKey.get("terms")!.heading}</h2><Copy section={byKey.get("terms")!} /></Container></section> : null}
  </>;
}

export function CompanyProgramPage({ document, variant, reviewMode = false, previewLocale = "en", tiers = [], referralRule = { guestPoints: null, hostAmount: null } }: { document: InformationDocumentView; variant: "about" | "works" | "stayelite" | "referrals"; reviewMode?: boolean; previewLocale?: string; tiers?: ProgramRule[]; referralRule?: ReferralRule }) {
  const finalActions = document.sections.filter((section) => section.kind === "CTA");
  return <div dir={previewLocale === "ar" ? "rtl" : "ltr"} className="flex min-h-screen flex-col bg-white text-zinc-950"><AppHeader showBottomBorder />{reviewMode ? <div className="bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950">Admin review preview ({previewLocale.toUpperCase()}) — unpublished content</div> : null}<main className="flex-1"><Hero document={document} variant={variant} />{variant === "about" ? <About document={document} /> : variant === "works" ? <Works document={document} /> : variant === "stayelite" ? <StayElite document={document} tiers={tiers} /> : <Referrals document={document} rule={referralRule} />}{finalActions.length ? <section className="bg-[#1c2821] py-16 text-white sm:py-24"><Container className="grid gap-8 lg:grid-cols-2">{finalActions.map((section) => <div key={section.key}><h2 className="!text-white text-3xl font-medium">{section.heading}</h2><div className="mt-4 [&_p]:text-white/70"><Copy section={section} /></div><div className="mt-6"><Action section={section} dark /></div></div>)}</Container></section> : null}<Faqs document={document} /><SourceReferences document={document} reviewMode={reviewMode} /></main><Footer /></div>;
}
