"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { InformationNavigationBar } from "@/components/information/information-navigation-bar";
import { RichText, Cards, Faqs as InformationFaqs, InformationDocumentPage } from "@/components/information/information-pages";
import { informationCardPath } from "@/lib/information/paths";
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

type ResourceFaq = { question: string; answer: InformationBlock[]; locale?: string };
type ResourceCategory = InformationCard & {
  children: InformationCard[];
  articles: InformationCard[];
  faqs: ResourceFaq[];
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
  const path = informationCardPath({ ...card, categorySlug: category }, rootPath);
  return locale ? `${path}?locale=${encodeURIComponent(locale)}` : path;
}

function categoryHref(rootPath: string, categorySlug: string, locale?: string) {
  return locale ? `${rootPath}/${categorySlug}?locale=${encodeURIComponent(locale)}` : `${rootPath}/${categorySlug}`;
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

function ArrowRight() {
  return (
    <svg
      aria-hidden="true"
      className="size-4 shrink-0 rtl:rotate-180"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function SearchForm({ config, action, locale, query = "", id = "resource-search" }: { config: ResourceConfig; action: string; locale?: string; query?: string; id?: string }) {
  const router = useRouter();
  const { language } = useLanguage();
  const activeLocale = locale ?? language;
  return <form role="search" className="flex w-full max-w-2xl items-center gap-2 rounded-2xl bg-white p-2 shadow-[0_18px_45px_rgba(0,0,0,0.18)]" onSubmit={(event) => {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("q") || "").trim();
    if (query) router.push(`${action}?q=${encodeURIComponent(query)}&locale=${encodeURIComponent(activeLocale)}`);
  }}>
    <label className="sr-only" htmlFor={id}>{config.searchLabel}</label>
    <input id={id} name="q" type="search" defaultValue={query} maxLength={100} minLength={2} required placeholder={config.searchPlaceholder} className="min-w-0 flex-1 rounded-xl px-4 py-3 text-sm text-neutral-950 outline-none focus-visible:ring-2 focus-visible:ring-neutral-950" />
    <button className="rounded-xl bg-neutral-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-neutral-700" type="submit">{config.searchButtonLabel}</button>
  </form>;
}

function Breadcrumbs({ homeLabel, rootPath, previewLocale, trail }: { homeLabel: string; rootPath: string; previewLocale?: string; trail: Array<{ label: string; href?: string }> }) {
  const homeHref = previewLocale ? `${rootPath}?locale=${encodeURIComponent(previewLocale)}` : rootPath;
  return <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-neutral-500">
    <Link href={homeHref} className="rounded transition hover:text-neutral-950 hover:underline underline-offset-2">{homeLabel}</Link>
    {trail.map((item, index) => <span key={`${item.label}-${index}`} className="flex items-center gap-1.5">
      <span aria-hidden="true" className="text-neutral-300">/</span>
      {item.href ? <Link href={item.href} className="rounded transition hover:text-neutral-950 hover:underline underline-offset-2">{item.label}</Link> : <span className="font-medium text-neutral-950">{item.label}</span>}
    </span>)}
  </nav>;
}

function SectionHeading({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return <div className="max-w-2xl">
    {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">{eyebrow}</p> : null}
    <h2 className={`text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl ${eyebrow ? "mt-3" : ""}`}>{title}</h2>
    {description ? <p className="mt-3 text-base leading-7 text-neutral-600">{description}</p> : null}
  </div>;
}

function ResourceCard({ card, config, rootPath, categorySlug, image, prominent = false, locale }: { card: InformationCard; config: ResourceConfig; rootPath: string; categorySlug?: string; image?: ResourceImage; prominent?: boolean; locale?: string }) {
  const { t } = useLanguage();
  const href = hrefFor(card, rootPath, categorySlug, locale);
  const eyebrow = card.audience === "HOST" ? t("hosting_resources_host_resource", "Host resource") : t("hosting_resources_guidance", "Homyz guidance");
  return <Link dir={localeDirection(card.locale)} lang={card.locale} href={href} className={`group overflow-hidden rounded-2xl border border-neutral-200 bg-white text-start transition duration-300 hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-[0_16px_40px_rgba(0,0,0,0.10)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 ${prominent ? "grid md:grid-cols-[1.05fr_0.95fr]" : "flex h-full flex-col"}`}>
    {image ? <div className={`relative overflow-hidden bg-neutral-100 ${prominent ? "min-h-64 md:order-2 md:min-h-full" : "aspect-[4/3]"}`}>
      <Image src={image.src} alt={image.alt} fill priority={prominent} sizes={prominent ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 1024px) 31vw, (min-width: 640px) 47vw, 100vw"} className="object-cover transition duration-500 group-hover:scale-[1.04]" />
    </div> : null}
    <div className={`flex flex-1 flex-col ${prominent ? "justify-center p-7 sm:p-10" : "p-5"}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">{eyebrow}</p>
      <h3 className={`${prominent ? "text-2xl sm:text-3xl" : "text-lg"} mt-2 font-semibold leading-snug tracking-tight text-neutral-950`}>{card.title}</h3>
      {card.description ? <p className={`mt-3 leading-6 text-neutral-600 ${prominent ? "text-base" : "text-sm"}`}>{card.description}</p> : null}
      <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-neutral-950">
        {config.articleActionLabel}
        <span className="transition-transform duration-300 group-hover:translate-x-0.5"><ArrowRight /></span>
      </span>
    </div>
  </Link>;
}

function TopicCard({ category, image, config, rootPath, locale }: { category: InformationCard; image?: ResourceImage; config: ResourceConfig; rootPath: string; locale?: string }) {
  return <Link dir={localeDirection(category.locale)} lang={category.locale} href={categoryHref(rootPath, category.slug, locale)} className="group relative flex min-h-52 overflow-hidden rounded-2xl bg-neutral-900 p-6 text-white transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_40px_rgba(0,0,0,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
    {image ? <Image src={image.src} alt={image.alt} fill sizes="(min-width: 1024px) 31vw, (min-width: 640px) 47vw, 100vw" className="object-cover opacity-75 transition duration-500 group-hover:scale-[1.05]" /> : null}
    <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/5" />
    <span className="relative mt-auto flex flex-col">
      <h3 className="text-xl font-semibold tracking-tight text-white">{category.title}</h3>
      {category.description ? <p className="mt-2 text-sm leading-5 text-white/85">{category.description}</p> : null}
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-white">
        {config.allTopicsLabel}
        <span className="transition-transform duration-300 group-hover:translate-x-0.5"><ArrowRight /></span>
      </span>
    </span>
  </Link>;
}

function ChildCategoryCard({ category, config, rootPath, locale }: { category: InformationCard; config: ResourceConfig; rootPath: string; locale?: string }) {
  return (
    <Link
      dir={localeDirection(category.locale)}
      lang={category.locale}
      href={categoryHref(rootPath, category.slug, locale)}
      className="group flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 text-start transition hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-[0_12px_30px_rgba(0,0,0,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
    >
      <div>
        <h3 className="text-lg font-semibold tracking-tight text-neutral-950">{category.title}</h3>
        {category.description ? <p className="mt-2 text-sm leading-6 text-neutral-600">{category.description}</p> : null}
      </div>
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-neutral-950">
        {config.allTopicsLabel}
        <span className="transition-transform duration-300 group-hover:translate-x-0.5"><ArrowRight /></span>
      </span>
    </Link>
  );
}

function FaqList({ faqs, label }: { faqs: ResourceFaq[]; label: string }) {
  if (!faqs.length) return null;
  return <section>
    <h2 className="text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">{label}</h2>
    <div className="mt-7 divide-y divide-neutral-200 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
      {faqs.map((faq, index) => <details dir={localeDirection(faq.locale)} lang={faq.locale} className="group px-6 py-5" key={`${faq.question}-${index}`}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-start text-[15px] font-medium text-neutral-950 [&::-webkit-details-marker]:hidden">
          {faq.question}
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full border border-neutral-300 text-lg leading-none text-neutral-500 transition-transform duration-300 group-open:rotate-45">+</span>
        </summary>
        <div className="pt-4"><RichText blocks={faq.answer} locale={faq.locale} /></div>
      </details>)}
    </div>
  </section>;
}

function SupportCta({ config }: { config: ResourceConfig }) {
  const action = config.supportCta.action;
  if (!isSafeInformationHref(action.href)) return null;
  return <section className="rounded-3xl border border-[#E7E2DA] bg-[#F5F3EF] px-6 py-12 text-center sm:px-12 sm:py-14">
    <h2 className="text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">{config.supportCta.heading}</h2>
    <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-neutral-600">{config.supportCta.description}</p>
    <Link className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-neutral-950 px-7 text-sm font-medium text-white transition hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950" href={action.href}>
      {action.label}
      <ArrowRight />
    </Link>
  </section>;
}

export function HostingResourceLandingPage({ document: initialDocument, categories, rootPath = "/hosting-resources", searchPath = "/hosting-resources/search", reviewMode = false, previewLocale }: { document: InformationDocumentView; categories: InformationCard[]; rootPath?: string; searchPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const { t } = useLanguage();
  const document = useLocalizedInformationDocument(initialDocument, reviewMode, previewLocale);
  const discovery = useLocalizedInformationDiscovery(categories, [], "HOST", false, false, reviewMode, previewLocale);
  const config = configFrom(document.metadata);
  if (!config) return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="space-y-10 py-12 sm:py-20"><header className="max-w-3xl"><h1 className="text-4xl font-semibold tracking-tight">{document.heroTitle || document.title}</h1><p className="mt-4 text-lg leading-8 text-neutral-600">{document.heroDescription || document.description}</p></header><form action={searchPath} role="search" className="flex gap-2"><input aria-label="Search hosting resources" type="search" name="q" required minLength={2} maxLength={100} className="min-w-0 flex-1 rounded-xl border border-neutral-300 p-3" placeholder="Search hosting resources" /><button className="rounded-xl bg-neutral-950 px-5 text-white">Search</button></form><Cards cards={discovery.categories} basePath={rootPath} title="Browse by topic" /><Cards cards={document.related} basePath={rootPath} title="Hosting guidance" />{document.sections.map(section => <section key={section.key}>{section.heading ? <h2 className="mb-4 text-2xl font-semibold">{section.heading}</h2> : null}<RichText blocks={section.content} locale={section.locale} />{section.imageUrl ? <Image src={section.imageUrl} alt={section.heading ?? ""} width={1200} height={600} className="mt-5 h-auto w-full rounded-2xl" /> : null}</section>)}<InformationFaqs faqs={document.faqs} /><Link className="inline-block underline" href="/contact-support">Contact support</Link></Container></Shell>;
  const documents = new Map(document.related.map((card) => [card.slug, card]));
  const configuredFeatured = documents.get(config.featured.slug);
  const featured = configuredFeatured ?? document.related[0];
  const featuredLabel = configuredFeatured ? config.featuredLabel : t("hosting_resources_eyebrow", "Hosting Resource");
  const categoryBySlug = new Map(discovery.categories.map((category) => [category.slug, category]));
  const topicCards = config.topics.flatMap((topic) => {
    const category = categoryBySlug.get(topic.slug);
    return category ? [{ category, image: topic.image }] : [];
  });
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}>
    <section className="relative isolate overflow-hidden bg-neutral-950 text-white">
      <div className="absolute inset-0">
        <Image src={config.heroImage.src} alt={config.heroImage.alt} fill priority sizes="100vw" className="object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-r from-neutral-950 via-neutral-950/85 to-neutral-950/30 rtl:bg-gradient-to-l" />
      </div>
      <Container className="relative py-20 sm:py-28 lg:py-32">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-white/70">{config.navLabel}</p>
        <div className="mt-5 max-w-3xl">
          <h1 dir={localeDirection(document.locale)} lang={document.locale} className="text-4xl font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-6xl">{document.heroTitle || document.title}</h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/85">{document.heroDescription || document.description}</p>
        </div>
        <div className="mt-10"><SearchForm config={config} action={searchPath} locale={previewLocale} id="resource-search-hero" /></div>
        <div className="mt-8"><InformationNavigationBar placement="HOSTING_RESOURCES" audience="HOST" localeOverride={previewLocale} dark /></div>
        {config.heroImage.attribution ? <p className="mt-5 text-xs text-white/60">{config.heroImage.attribution}</p> : null}
      </Container>
    </section>
    <Container className="space-y-20 py-16 sm:space-y-24 sm:py-20">
      {topicCards.length ? <section>
        <SectionHeading title={config.topicsLabel} />
        <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {topicCards.map(({ category, image }) => <TopicCard key={category.slug} category={category} image={image} config={config} rootPath={rootPath} locale={previewLocale} />)}
        </div>
      </section> : null}
      {featured ? <section>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">{featuredLabel}</p>
        <div className="mt-5"><ResourceCard card={featured} config={config} rootPath={rootPath} image={configuredFeatured ? config.featured.image ?? imageFor(config, featured.slug) : imageFor(config, featured.slug)} prominent locale={previewLocale} /></div>
      </section> : null}
      {config.sections.map((section) => {
        const cards = section.articleSlugs.map((slug) => documents.get(slug)).filter((item): item is InformationCard => Boolean(item));
        if (!cards.length) return null;
        return <section key={section.id} id={section.id} className="scroll-mt-28">
          <SectionHeading title={section.heading} description={section.description} />
          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => <ResourceCard key={card.slug} card={card} config={config} rootPath={rootPath} image={imageFor(config, card.slug)} locale={previewLocale} />)}
          </div>
        </section>;
      })}
      <FaqList faqs={document.faqs} label={config.faqLabel} />
      <SupportCta config={config} />
    </Container>
  </Shell>;
}

export function HostingResourceCategoryPage({ category, landing, rootPath = "/hosting-resources", reviewMode = false, previewLocale }: { category: ResourceCategory; landing: InformationDocumentView; rootPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const config = configFrom(landing.metadata);
  if (!config) return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="space-y-8 py-12"><Link href={rootPath} className="underline">Hosting Resources</Link><h1 className="text-4xl font-semibold">{category.title}</h1><p>{category.description}</p><Cards cards={category.children} basePath={rootPath} title="Topics" /><Cards cards={category.articles} basePath={rootPath} title="Resources" />{!category.articles.length && !category.children.length ? <p role="status">No published resources in this topic yet.</p> : null}<InformationFaqs faqs={category.faqs} /></Container></Shell>;
  const topic = config.topics.find((item) => item.slug === category.slug);
  const feature = category.articles[0];
  const remaining = category.articles.slice(1);
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><section className="bg-[#f7f7f7] py-12 sm:py-16"><Container><nav aria-label="Breadcrumb" className="text-sm text-neutral-600"><Link href={previewLocale ? `${rootPath}?locale=${encodeURIComponent(previewLocale)}` : rootPath} className="hover:underline">{config.breadcrumbHomeLabel}</Link><span className="px-2">/</span>{category.title}</nav><div className="mt-6 max-w-3xl"><h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{category.title}</h1>{category.description ? <p className="mt-4 text-lg leading-8 text-neutral-600">{category.description}</p> : null}</div></Container></section><Container className="space-y-14 py-12 sm:py-16">{category.children.length ? <section><h2 className="text-3xl font-semibold tracking-tight">{config.topicsLabel}</h2><div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{category.children.map((child) => <ChildCategoryCard key={child.slug} category={child} config={config} rootPath={rootPath} locale={previewLocale} />)}</div></section> : null}{feature ? <ResourceCard card={feature} config={config} rootPath={rootPath} categorySlug={category.slug} image={topic?.image ?? imageFor(config, feature.slug)} prominent locale={previewLocale} /> : null}{remaining.length ? <section><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{remaining.map((card) => <ResourceCard key={card.slug} card={card} config={config} rootPath={rootPath} categorySlug={category.slug} image={imageFor(config, card.slug)} locale={previewLocale} />)}</div></section> : null}<SupportCta config={config} /></Container></Shell>;
}

export function HostingResourceSearchPage({ query, results, landing, rootPath = "/hosting-resources", reviewMode = false, previewLocale }: { query: string; results: InformationCard[]; landing: InformationDocumentView; rootPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const { t } = useLanguage();
  const config = configFrom(landing.metadata);
  if (!config) return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="space-y-8 py-12"><Link href={rootPath} className="underline">Hosting Resources</Link><h1 className="text-4xl font-semibold">Search hosting resources</h1><form role="search" action={`${rootPath}/search`} className="flex gap-2"><input aria-label="Search hosting resources" type="search" name="q" defaultValue={query} minLength={2} maxLength={100} required className="min-w-0 flex-1 rounded-xl border p-3" /><button className="rounded-xl bg-neutral-950 px-5 text-white">Search</button></form><Cards cards={results} basePath={rootPath} />{!results.length ? <p role="status">{query ? "No matching resources found. Try a different search term." : "Enter a topic to find hosting guidance."}</p> : null}</Container></Shell>;
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-12 sm:py-16"><div className="mx-auto max-w-6xl"><nav aria-label="Breadcrumb" className="text-sm text-neutral-600"><Link href={previewLocale ? `${rootPath}?locale=${encodeURIComponent(previewLocale)}` : rootPath} className="hover:underline">{config.breadcrumbHomeLabel}</Link></nav><p className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Host resources</p><h1 className="mt-2 text-4xl font-semibold tracking-tight">{config.searchLabel}</h1><p className="mt-3 max-w-2xl text-neutral-600">Search practical guidance, verified workflows and source-backed hosting material.</p><div className="mt-7"><SearchForm config={config} action={`${rootPath}/search`} locale={previewLocale} query={query} /></div>{query ? <section className="mt-12"><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{results.map((card) => <ResourceCard key={card.slug} card={card} config={config} rootPath={rootPath} image={imageFor(config, card.slug)} locale={previewLocale} />)}</div>{!results.length ? <p role="status" className="mt-8 rounded-2xl border border-neutral-200 bg-neutral-50 p-6 text-neutral-600">{config.noResultsLabel}</p> : null}</section> : <p className="mt-12 rounded-2xl border border-dashed border-neutral-300 p-8 text-neutral-600">Enter a topic, workflow or host question to search the resource center.</p>}</div></Container></Shell>;
}

export function HostingResourceSearchEmptyPage({ query = "", rootPath = "/hosting-resources" }: { query?: string; rootPath?: string }) {
  const { t } = useLanguage();
  return <Shell>
    <Container className="py-20 sm:py-28">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">{t("hosting_resources_eyebrow", "Hosting Resource")}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-950">{t("hosting_resources_search_prompt", "Enter a topic, workflow or host question to search the resource center.")}</h1>
        <p className="mt-4 text-lg leading-8 text-neutral-600">{query ? t("hosting_resources_empty_no_match", "The published resource center has no matching result yet.") : t("hosting_resources_empty_preparing", "The published resource center is being prepared. Search will be available when approved resources go live.")}</p>
        <Link className="mt-9 inline-flex items-center gap-2 rounded-full bg-neutral-950 px-6 py-3 text-sm font-medium text-white transition hover:bg-neutral-700" href={rootPath}>
          {t("hosting_resources_back", "Back to Hosting Resources")}
          <ArrowRight />
        </Link>
      </div>
    </Container>
  </Shell>;
}

export function HostingResourceArticlePage({ document: initialDocument, landing, rootPath = "/hosting-resources", reviewMode = false, previewLocale }: { document: InformationDocumentView; landing: InformationDocumentView; rootPath?: string; reviewMode?: boolean; previewLocale?: string }) {
  const { t } = useLanguage();
  const document = useLocalizedInformationDocument(initialDocument, reviewMode, previewLocale);
  const config = configFrom(landing.metadata);
  if (!config) return <InformationDocumentPage document={document} rootPath={rootPath} reviewMode={reviewMode} previewLocale={previewLocale} />;
  const image = imageFor(config, document.slug);
  const minutes = Math.max(1, Math.ceil(document.sections.reduce((total, section) => total + wordCount(section.content), 0) / 200));
  const applicationRoute = verifiedApplicationRoute(document);
  const headings = document.sections.filter((section) => Boolean(section.heading));
  return <Shell reviewMode={reviewMode} previewLocale={previewLocale}><Container className="py-8 sm:py-12"><div className="mx-auto max-w-6xl"><nav aria-label="Breadcrumb" className="text-sm text-neutral-600"><Link href={previewLocale ? `${rootPath}?locale=${encodeURIComponent(previewLocale)}` : rootPath} className="hover:underline">{config.breadcrumbHomeLabel}</Link>{document.categories.map((category) => <span key={category.slug}><span className="px-2">/</span><Link href={`${rootPath}/${category.slug}${previewLocale ? `?locale=${encodeURIComponent(previewLocale)}` : ""}`} className="hover:underline">{category.title}</Link></span>)}</nav><div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_220px]"><article className="min-w-0"><header className="border-b border-neutral-200 pb-8"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Hosting Resource · {minutes} {config.readTimeLabel}</p><h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{document.title}</h1>{document.description ? <p className="mt-5 text-lg leading-8 text-neutral-600">{document.description}</p> : null}<div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm text-neutral-500">{document.lastUpdatedAt ? <span>{config.updatedLabel} {document.lastUpdatedAt}</span> : null}</div>{applicationRoute ? <Link className="mt-6 inline-flex rounded-full bg-neutral-950 px-5 py-3 text-sm font-semibold text-white hover:bg-neutral-700" href={applicationRoute}>Open this in Homyz</Link> : null}</header>{image ? <div className="relative mt-8 aspect-[16/9] overflow-hidden rounded-3xl bg-neutral-100"><Image src={image.src} alt={image.alt} fill priority sizes="(min-width: 1024px) 768px, 100vw" className="object-cover" /></div> : null}<div className="mt-10 space-y-9">{document.sections.map((section) => <section className="scroll-mt-28" id={`resource-${section.key}`} key={section.key}>{section.heading ? <h2 className="mb-4 text-2xl font-semibold tracking-tight">{section.heading}</h2> : null}{section.imageUrl ? <Image width={1200} height={600} className="mb-5 max-h-[420px] w-full object-cover" src={section.imageUrl} alt={section.heading ?? ""} /> : null}<RichText blocks={section.content} locale={section.locale} /></section>)}</div><InformationFaqs faqs={document.faqs} />{document.attachments.some(item => item.url) ? <section className="mt-10"><h2 className="text-2xl font-semibold">Downloads</h2><ul className="mt-4 space-y-3">{document.attachments.filter(item => item.url).map(item => <li key={item.id}><a className="underline" href={item.url!} download>{item.label}</a></li>)}</ul></section> : null}{document.related.length ? <section className="mt-14"><h2 className="text-2xl font-semibold tracking-tight">{config.relatedLabel}</h2><div className="mt-6 grid gap-4 sm:grid-cols-2">{document.related.map((card) => <ResourceCard key={card.slug} card={card} config={config} rootPath={rootPath} image={imageFor(config, card.slug)} locale={previewLocale} />)}</div></section> : null}</article>{headings.length ? <aside className="lg:sticky lg:top-24 lg:block lg:self-start"><p className="mb-3 text-sm font-semibold">On this page</p><ul className="space-y-2 border-s border-neutral-200 ps-4 text-sm text-neutral-600">{headings.map((section) => <li key={section.key}><a className="hover:text-neutral-950" href={`#resource-${section.key}`}>{section.heading}</a></li>)}</ul></aside> : null}</div><div className="mx-auto mt-14 max-w-3xl"><SupportCta config={config} /></div></div></Container></Shell>;
}
