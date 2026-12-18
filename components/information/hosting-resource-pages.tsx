"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { InformationNavigationBar } from "@/components/information/information-navigation-bar";
import { RichText } from "@/components/information/information-pages";
import { useLocalizedInformationDiscovery, useLocalizedInformationDocument } from "@/components/information/use-localized-information";
import { useLanguage } from "@/lib/i18n/language-context";
import { localeDirection } from "@/lib/i18n/config";
import { isSafeInformationHref, type InformationBlock } from "@/lib/information/content";
import type { InformationCard, InformationDocumentView } from "@/services/information-public.service";

type ResourceImage = { src: string; alt: string };
type ResourceAction = { label: string; href: string; style?: "primary" | "secondary" };
type ResourceTopic = { slug: string; image?: ResourceImage };
type ResourceSection = { id: string; heading: string; description: string; articleSlugs: string[] };
type ResourceConfig = {
  navLabel: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchButtonLabel: string;
  topicsLabel: string;
  allTopicsLabel: string;
  articleActionLabel: string;
  featuredLabel: string;
  relatedLabel: string;
  faqLabel: string;
  noResultsLabel: string;
  readTimeLabel: string;
  updatedLabel: string;
  breadcrumbHomeLabel: string;
  heroImage: ResourceImage & { attribution?: string };
  featured: { slug: string; image?: ResourceImage };
  topics: ResourceTopic[];
  sections: ResourceSection[];
  articleImages: Array<{ slug: string } & ResourceImage>;
  supportCta: { heading: string; description: string; action: ResourceAction };
};

type ResourceCategory = InformationCard & {
  children: InformationCard[];
  articles: InformationCard[];
  faqs: Array<{ question: string; answer: InformationBlock[]; locale?: string }>;
};

function configFrom(metadata: unknown): ResourceConfig | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const config = (metadata as { hostingResourceCenter?: unknown }).hostingResourceCenter;
  return config && typeof config === "object" && !Array.isArray(config) ? config as ResourceConfig : null;
}

function imageFor(config: ResourceConfig, slug: string) {
  return config.articleImages.find((image) => image.slug === slug);
}

function hrefFor(card: InformationCard, rootPath: string, categorySlug?: string, locale?: string) {
  const category = categorySlug ?? card.categorySlug;
  const path = category ? `${rootPath}/${category}/${card.slug}` : rootPath;
  return locale ? `${path}?locale=${encodeURIComponent(locale)}` : path;
}

function wordCount(blocks: InformationBlock[]): number {
  const textFor = (items: InformationBlock[]): string[] => items.flatMap((block) => {
    if (block.type === "list") return block.items.flatMap((item) => [item.content.map((piece) => piece.text).join(" "), ...textFor(item.children ?? [])]);
    if (block.type === "table") return [...block.headers, ...block.rows.flat()];
    if (block.type === "accordion") return block.items.flatMap((item) => [item.label, ...textFor(item.content)]);
    return block.type === "paragraph" || block.type === "heading" ? block.content.map((piece) => piece.text) : [];
  });
  const text = textFor(blocks).join(" ");
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function verifiedApplicationRoute(document: InformationDocumentView): string | null {
  const metadata = document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata) ? document.metadata as { phase14_2?: { route?: unknown } } : null;
  const route = metadata?.phase14_2?.route;
  return typeof route === "string" && route.startsWith("/") && !route.includes("[") && isSafeInformationHref(route) ? route : null;
}

function Shell({ children, reviewMode = false, previewLocale }: { children: React.ReactNode; reviewMode?: boolean; previewLocale?: string }) {
  const { language } = useLanguage();
  const activeLocale = previewLocale || language;
  return <div dir={localeDirection(activeLocale)} className="flex min-h-screen flex-col bg-white text-neutral-950">
    <AppHeader showBottomBorder />
    {reviewMode ? <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950">Admin review preview{previewLocale ? ` (${previewLocale.toUpperCase()})` : ""} — this content is not public.</div> : null}
    <main className="flex-1">{children}</main>
    <Footer />
  </div>;
}

function SearchForm({ config, action, locale }: { config: ResourceConfig; action: string; locale?: string }) {
  const router = useRouter();
  const { language } = useLanguage();
  const activeLocale = locale ?? language;
  return <form className="flex w-full max-w-2xl items-center gap-2 rounded-2xl bg-white p-2 shadow-[0_18px_45px_rgba(0,0,0,0.18)]" onSubmit={(event) => {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("q") || "").trim();
    if (query) router.push(`${action}?q=${encodeURIComponent(query)}&locale=${encodeURIComponent(activeLocale)}`);
  }}>
    <label className="sr-only" htmlFor="resource-search">{config.searchLabel}</label>
    <input id="resource-search" name="q" minLength={2} required placeholder={config.searchPlaceholder} className="min-w-0 flex-1 rounded-xl px-4 py-3 text-sm text-neutral-950 outline-none" />
    <button className="rounded-xl bg-neutral-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-neutral-700" type="submit">{config.searchButtonLabel}</button>
  </form>;
}

function ResourceCard({ card, config, rootPath, categorySlug, image, prominent = false, locale }: { card: InformationCard; config: ResourceConfig; rootPath: string; categorySlug?: string; image?: ResourceImage; prominent?: boolean; locale?: string }) {
  const href = hrefFor(card, rootPath, categorySlug, locale);
  return <Link dir={localeDirection(card.locale)} lang={card.locale} href={href} className={`group overflow-hidden rounded-2xl border border-neutral-200 bg-white text-start transition hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-xl ${prominent ? "grid md:grid-cols-[1.1fr_0.9fr]" : "flex h-full flex-col"}`}>
    {image ? <div className={`relative overflow-hidden bg-neutral-100 ${prominent ? "min-h-60 md:order-2" : "aspect-[4/3]"}`}><Image src={image.src} alt={image.alt} fill sizes={prominent ? "(min-width: 768px) 48vw, 100vw" : "(min-width: 1024px) 31vw, (min-width: 640px) 48vw, 100vw"} className="object-cover transition duration-500 group-hover:scale-[1.03]" /></div> : null}
    <div className={`flex flex-1 flex-col ${prominent ? "p-7 sm:p-9" : "p-5"}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">{card.audience === "HOST" ? "Host resource" : "Homyz guidance"}</p>
      <h3 className={`${prominent ? "text-2xl sm:text-3xl" : "text-lg"} font-semibold tracking-tight text-neutral-950`}>{card.title}</h3>
      {card.description ? <p className="mt-3 text-sm leading-6 text-neutral-600">{card.description}</p> : null}
      <span className="mt-6 text-sm font-semibold text-neutral-950">{config.articleActionLabel} <span aria-hidden="true">→</span></span>
    </div>
  </Link>;
}

function TopicCard({ topic, categories, config, rootPath, locale }: { topic: ResourceTopic; categories: InformationCard[]; config: ResourceConfig; rootPath: string; locale?: string }) {
  const category = categories.find((item) => item.slug === topic.slug);
  if (!category) return null;
  return <Link href={`${rootPath}/${category.slug}${locale ? `?locale=${encodeURIComponent(locale)}` : ""}`} className="group relative min-h-44 overflow-hidden rounded-2xl bg-neutral-900 p-5 text-white">
    {topic.image ? <Image src={topic.image.src} alt={topic.image.alt} fill sizes="(min-width: 1024px) 31vw, (min-width: 640px) 48vw, 100vw" className="object-cover opacity-70 transition duration-500 group-hover:scale-[1.04]" /> : null}
    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />
    <div className="relative flex h-full flex-col justify-end"><h3 className="text-xl font-semibold tracking-tight text-white">{category.title}</h3>{category.description ? <p className="mt-2 text-sm leading-5 text-white/85">{category.description}</p> : null}<span className="mt-4 text-sm font-semibold text-white">{config.allTopicsLabel} <span aria-hidden="true">→</span></span></div>
  </Link>;
}

function ChildCategoryCard({ category, config, rootPath, locale }: { category: InformationCard; config: ResourceConfig; rootPath: string; locale?: string }) {
  const image = config.topics.find((topic) => topic.slug === category.slug)?.image;
  return <Link href={`${rootPath}/${category.slug}${locale ? `?locale=${encodeURIComponent(locale)}` : ""}`} className="group relative min-h-40 overflow-hidden rounded-2xl bg-neutral-900 p-5 text-white">
    {image ? <Image src={image.src} alt={image.alt} fill sizes="(min-width: 1024px) 31vw, (min-width: 640px) 48vw, 100vw" className="object-cover opacity-70 transition duration-500 group-hover:scale-[1.04]" /> : null}
    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
    <div className="relative flex h-full flex-col justify-end"><h2 className="text-xl font-semibold tracking-tight text-white">{category.title}</h2>{category.description ? <p className="mt-2 text-sm leading-5 text-white/85">{category.description}</p> : null}<span className="mt-4 text-sm font-semibold text-white">{config.allTopicsLabel} <span aria-hidden="true">→</span></span></div>
  </Link>;
}

function SectionCards({ section, documents, config, rootPath, locale }: { section: ResourceSection; documents: Map<string, InformationCard>; config: ResourceConfig; rootPath: string; locale?: string }) {
  const cards = section.articleSlugs.map((slug) => documents.get(slug)).filter((item): item is InformationCard => Boolean(item));
  if (!cards.length) return null;
  return <section id={section.id} className="scroll-mt-28"><div className="max-w-2xl"><h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{section.heading}</h2><p className="mt-3 text-base leading-7 text-neutral-600">{section.description}</p></div><div className="mt-8 grid gap-5 md:grid-cols-3">{cards.map((card) => <ResourceCard key={card.slug} card={card} config={config} rootPath={rootPath} image={imageFor(config, card.slug)} locale={locale} />)}</div></section>;
}

function SupportCta({ config }: { config: ResourceConfig }) {
  const action = config.supportCta.action;
  if (!isSafeInformationHref(action.href)) return null;
  return <section className="rounded-[2rem] bg-[#e7f0eb] px-6 py-12 text-center sm:px-12"><h2 className="text-3xl font-semibold tracking-tight">{config.supportCta.heading}</h2><p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-neutral-700">{config.supportCta.description}</p><Link className="mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-700" href={action.href}>{action.label}</Link></section>;
}

function Faqs({ document, config }: { document: InformationDocumentView; config: ResourceConfig }) {
  if (!document.faqs.length) return null;
  return <section><h2 className="text-3xl font-semibold tracking-tight">{config.faqLabel}</h2><div className="mt-6 divide-y divide-neutral-200 rounded-2xl border border-neutral-200">{document.faqs.map((faq) => <details dir={localeDirection(faq.locale)} lang={faq.locale} className="group px-5 py-4 text-start" key={faq.question}><summary className="cursor-pointer list-none font-medium text-neutral-950">{faq.question}<span className="float-right text-xl transition-transform group-open:rotate-45">+</span></summary><div className="pt-4"><RichText blocks={faq.answer} locale={faq.locale} /></div></details>)}</div></section>;
}

export function HostingResourceLandingPage({ document: initialDocument, categories, rootPath = "/hosting-resources", searchPath = "/hosting-resources/search", reviewMode = false, previewLocale }: { document: InformationDocumentView; categories: InformationCard[]; rootPath?: string; searchPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const document = useLocalizedInformationDocument(initialDocument, reviewMode, previewLocale);
  const discovery = useLocalizedInformationDiscovery(categories, [], "HOST", false, false, reviewMode, previewLocale);
  const config = configFrom(document.metadata);
  if (!config) return null;
  const documents = new Map(document.related.map((card) => [card.slug, card]));
  const configuredFeatured = documents.get(config.featured.slug);
  const featured = configuredFeatured ?? document.related[0];
  const featuredLabel = configuredFeatured ? config.featuredLabel : "A place to start";
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}>
    <section className="relative isolate overflow-hidden bg-neutral-950 text-white"><div className="absolute inset-0"><Image src={config.heroImage.src} alt={config.heroImage.alt} fill priority sizes="100vw" className="object-cover object-center" /><div className="absolute inset-0 bg-gradient-to-r from-neutral-950 via-neutral-950/80 to-neutral-950/25" /></div><Container className="relative py-16 sm:py-24 lg:py-32"><p className="text-sm font-semibold uppercase tracking-[0.18em] text-white/70">{config.navLabel}</p><div className="mt-5 max-w-3xl"><h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">{document.heroTitle || document.title}</h1><p className="mt-5 max-w-2xl text-lg leading-8 text-white/85">{document.heroDescription || document.description}</p></div><div className="mt-9"><SearchForm config={config} action={searchPath} locale={previewLocale} /></div><div className="mt-6 flex justify-start"><InformationNavigationBar placement="HOSTING_RESOURCES" audience="HOST" localeOverride={previewLocale} dark /></div>{config.heroImage.attribution ? <p className="mt-4 text-xs text-white/65">{config.heroImage.attribution}</p> : null}</Container></section>
    <Container className="space-y-18 py-14 sm:space-y-24 sm:py-20">
      <section><div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{config.topicsLabel}</h2></div></div><div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{config.topics.map((topic) => <TopicCard key={topic.slug} topic={topic} categories={discovery.categories} config={config} rootPath={rootPath} locale={previewLocale} />)}</div></section>
      {featured ? <section><p className="mb-4 text-sm font-semibold uppercase tracking-[0.15em] text-neutral-500">{featuredLabel}</p><ResourceCard card={featured} config={config} rootPath={rootPath} image={configuredFeatured ? config.featured.image ?? imageFor(config, featured.slug) : imageFor(config, featured.slug)} prominent locale={previewLocale} /></section> : null}
      {config.sections.map((section) => <SectionCards key={section.id} section={section} documents={documents} config={config} rootPath={rootPath} locale={previewLocale} />)}
      <Faqs document={document} config={config} />
      <SupportCta config={config} />
    </Container>
  </Shell>;
}

export function HostingResourceCategoryPage({ category, landing, rootPath = "/hosting-resources", reviewMode = false, previewLocale }: { category: ResourceCategory; landing: InformationDocumentView; rootPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const config = configFrom(landing.metadata);
  if (!config) return null;
  const topic = config.topics.find((item) => item.slug === category.slug);
  const feature = category.articles[0];
  const remaining = category.articles.slice(1);
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><section className="bg-[#f7f7f7] py-12 sm:py-16"><Container><nav className="text-sm text-neutral-600"><Link href={previewLocale ? `${rootPath}?locale=${encodeURIComponent(previewLocale)}` : rootPath} className="hover:underline">{config.breadcrumbHomeLabel}</Link><span className="px-2">/</span>{category.title}</nav><div className="mt-6 max-w-3xl"><h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{category.title}</h1>{category.description ? <p className="mt-4 text-lg leading-8 text-neutral-600">{category.description}</p> : null}</div></Container></section><Container className="space-y-14 py-12 sm:py-16">{category.children.length ? <section><h2 className="text-3xl font-semibold tracking-tight">{config.topicsLabel}</h2><div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{category.children.map((child) => <ChildCategoryCard key={child.slug} category={child} config={config} rootPath={rootPath} locale={previewLocale} />)}</div></section> : null}{feature ? <ResourceCard card={feature} config={config} rootPath={rootPath} categorySlug={category.slug} image={topic?.image ?? imageFor(config, feature.slug)} prominent locale={previewLocale} /> : null}{remaining.length ? <section><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{remaining.map((card) => <ResourceCard key={card.slug} card={card} config={config} rootPath={rootPath} categorySlug={category.slug} image={imageFor(config, card.slug)} locale={previewLocale} />)}</div></section> : null}<SupportCta config={config} /></Container></Shell>;
}

export function HostingResourceSearchPage({ query, results, landing, rootPath = "/hosting-resources", reviewMode = false, previewLocale }: { query: string; results: InformationCard[]; landing: InformationDocumentView; rootPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const config = configFrom(landing.metadata);
  if (!config) return null;
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-12 sm:py-16"><div className="mx-auto max-w-6xl"><nav className="text-sm text-neutral-600"><Link href={previewLocale ? `${rootPath}?locale=${encodeURIComponent(previewLocale)}` : rootPath} className="hover:underline">{config.breadcrumbHomeLabel}</Link></nav><p className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Host resources</p><h1 className="mt-2 text-4xl font-semibold tracking-tight">{config.searchLabel}</h1><p className="mt-3 max-w-2xl text-neutral-600">Search practical guidance, verified workflows and source-backed hosting material.</p><div className="mt-7"><SearchForm config={config} action={`${rootPath}/search`} locale={previewLocale} /></div>{query ? <section className="mt-12"><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{results.map((card) => <ResourceCard key={card.slug} card={card} config={config} rootPath={rootPath} image={imageFor(config, card.slug)} locale={previewLocale} />)}</div>{!results.length ? <p role="status" className="mt-8 rounded-2xl border border-neutral-200 bg-neutral-50 p-6 text-neutral-600">{config.noResultsLabel}</p> : null}</section> : <p className="mt-12 rounded-2xl border border-dashed border-neutral-300 p-8 text-neutral-600">Enter a topic, workflow or host question to search the resource center.</p>}</div></Container></Shell>;
}

export function HostingResourceSearchEmptyPage({ query = "", rootPath = "/hosting-resources" }: { query?: string; rootPath?: string }) {
  return <Shell><Container className="py-16 sm:py-24"><div className="mx-auto max-w-2xl text-center"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Resource Center</p><h1 className="mt-3 text-4xl font-semibold tracking-tight">Search hosting resources</h1><p className="mt-4 text-lg leading-8 text-neutral-600">{query ? "The published resource center has no matching result yet." : "The published resource center is being prepared. Search will be available when approved resources go live."}</p><Link className="mt-8 inline-flex rounded-full bg-neutral-950 px-5 py-3 text-sm font-semibold text-white" href={rootPath}>Back to Hosting Resources</Link></div></Container></Shell>;
}

export function HostingResourceArticlePage({ document: initialDocument, landing, rootPath = "/hosting-resources", reviewMode = false, previewLocale }: { document: InformationDocumentView; landing: InformationDocumentView; rootPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const document = useLocalizedInformationDocument(initialDocument, reviewMode, previewLocale);
  const config = configFrom(landing.metadata);
  if (!config) return null;
  const image = imageFor(config, document.slug);
  const minutes = Math.max(1, Math.ceil(document.sections.reduce((total, section) => total + wordCount(section.content), 0) / 200));
  const applicationRoute = verifiedApplicationRoute(document);
  const headings = document.sections.filter((section) => Boolean(section.heading));
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-8 sm:py-12"><div className="mx-auto max-w-6xl"><nav className="text-sm text-neutral-600"><Link href={previewLocale ? `${rootPath}?locale=${encodeURIComponent(previewLocale)}` : rootPath} className="hover:underline">{config.breadcrumbHomeLabel}</Link>{document.categories.map((category) => <span key={category.slug}><span className="px-2">/</span><Link href={`${rootPath}/${category.slug}${previewLocale ? `?locale=${encodeURIComponent(previewLocale)}` : ""}`} className="hover:underline">{category.title}</Link></span>)}</nav><div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_220px]"><article className="min-w-0"><header className="border-b border-neutral-200 pb-8"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Hosting Resource · {minutes} {config.readTimeLabel}</p><h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{document.title}</h1>{document.description ? <p className="mt-5 text-lg leading-8 text-neutral-600">{document.description}</p> : null}<div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm text-neutral-500">{document.lastUpdatedAt ? <span>{config.updatedLabel} {document.lastUpdatedAt}</span> : null}</div>{applicationRoute ? <Link className="mt-6 inline-flex rounded-full bg-neutral-950 px-5 py-3 text-sm font-semibold text-white hover:bg-neutral-700" href={applicationRoute}>Open this in Homyz</Link> : null}</header>{image ? <div className="relative mt-8 aspect-[16/9] overflow-hidden rounded-3xl bg-neutral-100"><Image src={image.src} alt={image.alt} fill priority sizes="(min-width: 1024px) 768px, 100vw" className="object-cover" /></div> : null}<div className="mt-10 space-y-9">{document.sections.map((section) => <section className="scroll-mt-28" id={`resource-${section.key}`} key={section.key}>{section.heading ? <h2 className="mb-4 text-2xl font-semibold tracking-tight">{section.heading}</h2> : null}{section.imageUrl ? <Image width={1200} height={600} className="mb-5 max-h-[420px] w-full object-cover" src={section.imageUrl} alt={section.heading ?? ""} /> : null}<RichText blocks={section.content} locale={section.locale} /></section>)}</div>{document.related.length ? <section className="mt-14"><h2 className="text-2xl font-semibold tracking-tight">{config.relatedLabel}</h2><div className="mt-6 grid gap-4 sm:grid-cols-2">{document.related.map((card) => <ResourceCard key={card.slug} card={card} config={config} rootPath={rootPath} image={imageFor(config, card.slug)} locale={previewLocale} />)}</div></section> : null}</article>{headings.length ? <aside className="lg:sticky lg:top-24 lg:block lg:self-start"><p className="mb-3 text-sm font-semibold">On this page</p><ul className="space-y-2 border-s border-neutral-200 ps-4 text-sm text-neutral-600">{headings.map((section) => <li key={section.key}><a className="hover:text-neutral-950" href={`#resource-${section.key}`}>{section.heading}</a></li>)}</ul></aside> : null}</div><div className="mx-auto mt-14 max-w-3xl"><SupportCta config={config} /></div></div></Container></Shell>;
}
