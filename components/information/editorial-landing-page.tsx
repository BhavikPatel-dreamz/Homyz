"use client";

import Link from "next/link";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { RichText } from "@/components/information/information-pages";
import { useLocalizedInformationDocument } from "@/components/information/use-localized-information";
import { isSafeInformationHref, stripDuplicateLeadingHeading } from "@/lib/information/content";
import type { InformationDocumentView } from "@/services/information-public.service";

type Action = { label: string; href: string };

export function EditorialLandingPage({ document: initialDocument, actions = [] }: { document: InformationDocumentView; actions?: Action[] }) {
  const document = useLocalizedInformationDocument(initialDocument, false);
  const savedActions = (document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata)
    ? (document.metadata as { actions?: Action[] }).actions : undefined) ?? actions;
  return <div dir={document.locale === "ar" ? "rtl" : "ltr"} lang={document.locale} className="flex min-h-screen flex-col bg-white text-neutral-950">
    <AppHeader showBottomBorder />
    <main className="flex-1">
      <section className="bg-[#f5f3ef] py-14 sm:py-20"><Container><div className="max-w-4xl">
        <nav className="text-sm text-neutral-600"><Link href="/" className="hover:underline">Home</Link><span className="px-2">/</span>{document.title}</nav>
        <h1 className="mt-8 text-4xl font-semibold tracking-tight sm:text-6xl">{document.heroTitle || document.title}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-neutral-700">{document.heroDescription || document.description}</p>
        <div className="mt-8 flex flex-wrap gap-3">{savedActions.filter((action) => isSafeInformationHref(action.href)).map((action, index) => <Link key={`${action.href}-${index}`} href={action.href} className={index === 0 ? "rounded-full bg-neutral-950 px-6 py-3 text-sm font-semibold text-white hover:bg-neutral-700" : "rounded-full border border-neutral-400 px-6 py-3 text-sm font-semibold hover:bg-white"}>{action.label}</Link>)}</div>
      </div></Container></section>
      <Container className="py-14 sm:py-20"><div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div className="space-y-12">{document.sections.map((section, index) => <section key={section.key} id={`section-${section.key}`} dir={section.locale === "ar" ? "rtl" : "ltr"} lang={section.locale} className={`scroll-mt-24 rounded-3xl p-7 sm:p-9 ${index % 2 === 0 ? "bg-neutral-50" : "border border-neutral-200"}`}>
          {section.heading && <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{section.heading}</h2>}
          <div className="mt-5 max-w-3xl text-base leading-8 text-neutral-700"><RichText blocks={stripDuplicateLeadingHeading(section.heading, section.content)} locale={section.locale} /></div>
        </section>)}
        {document.faqs.length > 0 && <section id="questions"><h2 className="text-3xl font-semibold">Common questions</h2><div className="mt-5 divide-y divide-neutral-200 rounded-2xl border border-neutral-200">{document.faqs.map((faq) => <details key={faq.question} className="group px-6 py-5"><summary className="cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">{faq.question}</summary><div className="mt-4 text-neutral-700"><RichText blocks={faq.answer} locale={faq.locale} /></div></details>)}</div></section>}
        {document.related.length > 0 && <section><h2 className="text-2xl font-semibold">Related guidance</h2><div className="mt-5 grid gap-3 sm:grid-cols-2">{document.related.map((related) => <Link key={related.slug} href={related.kind === "POLICY" ? `/policies/${related.slug}` : related.audience === "HOST" ? `/hosting-resources/${related.categorySlug}/${related.slug}` : `/help/${related.categorySlug}/${related.slug}`} className="rounded-2xl border border-neutral-200 p-5 hover:border-neutral-500"><span className="font-semibold">{related.title}</span><p className="mt-2 text-sm leading-6 text-neutral-600">{related.description}</p></Link>)}</div></section>}
        </div>
        <aside className="hidden lg:block"><nav aria-label="On this page" className="sticky top-24"><p className="font-semibold">On this page</p><ul className="mt-4 space-y-3 border-s border-neutral-200 ps-4 text-sm text-neutral-600">{document.sections.map((section) => section.heading && <li key={section.key}><a href={`#section-${section.key}`} className="hover:underline">{section.heading}</a></li>)}{document.faqs.length > 0 && <li><a href="#questions" className="hover:underline">Common questions</a></li>}</ul></nav></aside>
      </div></Container>
    </main><Footer />
  </div>;
}
