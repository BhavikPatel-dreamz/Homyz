import type { PageBuilderData } from "@/components/page-builder/types/data";
import { isSafeInformationHref, stripDuplicateLeadingHeading, type InformationBlock, type InformationInline } from "@/lib/information/content";
import { informationCardPath } from "@/lib/information/paths";
import { buildHomyzRewardsPuckData, HOMYZ_REWARDS_SLUG } from "./homyz-rewards";
import type { PuckNode } from "./reusable-utils";

export type LegacyDocumentInput = {
  id: string;
  slug: string;
  kind: "LANDING" | "ARTICLE" | "POLICY";
  audience: "PUBLIC" | "GUEST" | "HOST";
  status: string;
  approvalStatus: string;
  sourceDocumentNumber: string | null;
  documentNumber: string | null;
  documentVersion: string | null;
  effectiveAt: Date | string | null;
  jurisdiction: string | null;
  updatedAt: Date | string;
  publishedAt: Date | string | null;
  metadata?: unknown;
  translations: Array<{
    locale: string;
    title: string;
    excerpt: string | null;
    heroTitle: string | null;
    heroDescription: string | null;
    metaTitle: string | null;
    metaDescription: string | null;
    metadata?: unknown;
  }>;
  sections: Array<{
    id: string;
    kind: string;
    sortOrder: number;
    translations: Array<{
      locale: string;
      heading: string | null;
      content: unknown;
    }>;
  }>;
  faqs: Array<{
    id: string;
    sortOrder: number;
    translations: Array<{
      locale: string;
      question: string;
      answer: unknown;
    }>;
  }>;
  related: Array<{
    targetSlug: string;
    targetKind: string;
    targetAudience: string;
    targetTitle: string;
    targetExcerpt: string | null;
    targetCategorySlug?: string | null;
  }>;
  primaryCategorySlug: string | null;
};

export type MigrationConversionResult = {
  data: PageBuilderData;
  templateId: string;
  unsupportedBlocks: string[];
  originalTextLength: number;
  convertedBlockCount: number;
  tocCount: number;
  faqCount: number;
  tableCount: number;
};

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderInline(inlines: InformationInline[] | undefined): string {
  if (!Array.isArray(inlines)) return "";
  return inlines
    .map((item) => {
      const safeText = escapeHtml(item.text ?? "");
      if (item.href && isSafeInformationHref(item.href)) {
        return `<a href="${escapeHtml(item.href)}">${safeText}</a>`;
      }
      return safeText;
    })
    .join("");
}

function plainTextFromInlines(inlines: InformationInline[] | undefined): string {
  if (!Array.isArray(inlines)) return "";
  return inlines.map((i) => i.text ?? "").join("");
}

function slugAnchor(text: string, idx: number): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return base || `section-${idx}`;
}

export function blocksToSafeHtml(
  blocks: InformationBlock[],
  stats: {
    unsupported: Set<string>;
    toc: Array<{ label: string; anchorId: string }>;
    tableCount: number;
    textLength: number;
  },
  idPrefix: string,
): string {
  const parts: string[] = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (!block || typeof block !== "object") continue;

    switch (block.type) {
      case "heading": {
        const lvl = block.level === 2 || block.level === 3 || block.level === 4 ? block.level : 2;
        const plain = plainTextFromInlines(block.content);
        stats.textLength += plain.length;
        const anchor = block.id || slugAnchor(plain, stats.toc.length + 1);
        if (lvl === 2 && plain.trim()) {
          stats.toc.push({ label: plain.trim(), anchorId: anchor });
        }
        parts.push(`<h${lvl} id="${escapeHtml(anchor)}">${renderInline(block.content)}</h${lvl}>`);
        break;
      }
      case "paragraph": {
        const plain = plainTextFromInlines(block.content);
        stats.textLength += plain.length;
        parts.push(`<p>${renderInline(block.content)}</p>`);
        break;
      }
      case "list": {
        const tag = block.ordered ? "ol" : "ul";
        const itemsHtml = (block.items ?? [])
          .map((item, j) => {
            stats.textLength += plainTextFromInlines(item.content).length;
            const childHtml = item.children?.length
              ? blocksToSafeHtml(item.children, stats, `${idPrefix}-l${i}-${j}`)
              : "";
            return `<li>${renderInline(item.content)}${childHtml}</li>`;
          })
          .join("");
        parts.push(`<${tag}>${itemsHtml}</${tag}>`);
        break;
      }
      case "table": {
        stats.tableCount += 1;
        const headers = Array.isArray(block.headers) ? block.headers : [];
        const rows = Array.isArray(block.rows) ? block.rows : [];
        const headHtml = headers
          .map((h) => {
            stats.textLength += (h ?? "").length;
            return `<th>${escapeHtml(h ?? "")}</th>`;
          })
          .join("");
        const bodyHtml = rows
          .map((row) => {
            const tds = row
              .map((cell) => {
                stats.textLength += (cell ?? "").length;
                return `<td>${escapeHtml(cell ?? "")}</td>`;
              })
              .join("");
            return `<tr>${tds}</tr>`;
          })
          .join("");
        parts.push(`<table>${headHtml ? `<thead><tr>${headHtml}</tr></thead>` : ""}<tbody>${bodyHtml}</tbody></table>`);
        break;
      }
      case "image": {
        const url = block.url && isSafeInformationHref(block.url) ? block.url : "";
        const alt = escapeHtml(block.alt ?? "");
        const caption = block.caption ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : "";
        if (url) {
          parts.push(`<figure><img src="${escapeHtml(url)}" alt="${alt}" />${caption}</figure>`);
        } else if (block.mediaAssetId) {
          parts.push(`<figure><p>[Media asset: ${escapeHtml(block.mediaAssetId)}]${block.alt ? ` — ${alt}` : ""}</p>${caption}</figure>`);
        }
        break;
      }
      case "accordion": {
        const details = (block.items ?? [])
          .map((item, j) => {
            stats.textLength += (item.label ?? "").length;
            const inner = blocksToSafeHtml(item.content ?? [], stats, `${idPrefix}-a${i}-${j}`);
            return `<details><summary>${escapeHtml(item.label ?? "")}</summary>${inner}</details>`;
          })
          .join("");
        parts.push(`<div>${details}</div>`);
        break;
      }
      default: {
        const unknownType = String((block as { type?: unknown }).type ?? "unknown");
        stats.unsupported.add(unknownType);
        break;
      }
    }
  }

  return parts.join("\n");
}

function blocksToPlainText(blocks: InformationBlock[]): string {
  const chunks: string[] = [];
  for (const block of blocks) {
    if (block.type === "paragraph" || block.type === "heading") {
      chunks.push(plainTextFromInlines(block.content));
    } else if (block.type === "list") {
      for (const item of block.items ?? []) {
        chunks.push(plainTextFromInlines(item.content));
        if (item.children?.length) chunks.push(blocksToPlainText(item.children));
      }
    } else if (block.type === "table") {
      chunks.push((block.headers ?? []).join(" | "));
      for (const row of block.rows ?? []) chunks.push(row.join(" | "));
    } else if (block.type === "accordion") {
      for (const item of block.items ?? []) {
        chunks.push(item.label);
        chunks.push(blocksToPlainText(item.content ?? []));
      }
    }
  }
  return chunks.join("\n").trim();
}

function formatDateIso(val: Date | string | null | undefined): string {
  if (!val) return "";
  const d = typeof val === "string" ? new Date(val) : val;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function relatedHref(item: LegacyDocumentInput["related"][number]): string {
  return informationCardPath({
    slug: item.targetSlug,
    kind: item.targetKind,
    audience: item.targetAudience,
    categorySlug: item.targetCategorySlug ?? undefined,
  });
}

function extractHeroActions(metadata: unknown): Array<{ label: string; href: string; style: "primary" | "secondary" }> {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];
  const rec = metadata as { actions?: unknown; supportPage?: { actions?: unknown } };
  const raw = Array.isArray(rec.actions)
    ? rec.actions
    : Array.isArray(rec.supportPage?.actions)
      ? rec.supportPage.actions
      : [];
  return raw
    .map((entry, idx) => {
      if (!entry || typeof entry !== "object") return null;
      const item = entry as { label?: unknown; href?: unknown; style?: unknown };
      if (typeof item.label !== "string" || typeof item.href !== "string") return null;
      if (!item.label.trim() || !isSafeInformationHref(item.href)) return null;
      return {
        label: item.label.trim(),
        href: item.href.trim(),
        style: item.style === "secondary" || (item.style !== "primary" && idx > 0) ? "secondary" : "primary",
      } as const;
    })
    .filter((x): x is { label: string; href: string; style: "primary" | "secondary" } => Boolean(x));
}

function pickTranslation<T extends { locale: string }>(list: T[], locale = "en"): T | undefined {
  return list.find((t) => t.locale.toLowerCase() === locale.toLowerCase())
    ?? list.find((t) => t.locale === "en")
    ?? list[0];
}

export function convertInformationDocumentToPuck(doc: LegacyDocumentInput, locale = "en"): MigrationConversionResult {
  if (doc.slug === HOMYZ_REWARDS_SLUG) {
    const data = buildHomyzRewardsPuckData();
    return {
      data,
      templateId: "homyz-rewards",
      unsupportedBlocks: [],
      originalTextLength: JSON.stringify(data).length,
      convertedBlockCount: data.content.length,
      tocCount: 0,
      faqCount: 0,
      tableCount: 1,
    };
  }
  const localizedDocument = pickTranslation(doc.translations, locale);
  const title = localizedDocument?.title?.trim() || doc.slug;
  const description = (localizedDocument?.heroDescription || localizedDocument?.excerpt || localizedDocument?.metaDescription || "").slice(0, 1900);
  const content: PuckNode[] = [];
  const stats = {
    unsupported: new Set<string>(),
    toc: [] as Array<{ label: string; anchorId: string }>,
    tableCount: 0,
    textLength: 0,
  };
  let seq = 0;
  const uid = (prefix: string) => `mig-${doc.id.slice(-8)}-${prefix}-${++seq}`;

  const sortedSections = [...doc.sections].sort((a, b) => a.sortOrder - b.sortOrder);

  // Convert section contents verbatim into alternating editorial cards matching public pages.
  const sectionNodes: PuckNode[] = [];
  for (let sIdx = 0; sIdx < sortedSections.length; sIdx += 1) {
    const sec = sortedSections[sIdx];
    const st = pickTranslation(sec.translations, locale);
    const heading = st?.heading?.trim() || "";
    const blocks = Array.isArray(st?.content) ? (st.content as InformationBlock[]) : [];

    if (sec.kind === "CTA") {
      if (blocks.length) {
        const preservedHtml = blocksToSafeHtml(blocks, stats, uid("cta-source"));
        if (preservedHtml) sectionNodes.push({ type: "Rich Text", props: { id: uid("cta-body"), content: preservedHtml } } as unknown as PuckNode);
      }
      sectionNodes.push({
        type: "CTA",
        props: {
          id: uid("cta"),
          heading: heading || title,
          description: blocksToPlainText(blocks) || description,
          primaryLabel: doc.audience === "HOST" ? "Hosting Resources" : "Contact Support",
          primaryHref: doc.audience === "HOST" ? "/hosting-resources" : "/contact-support",
          secondaryLabel: "Help Center",
          secondaryHref: "/help",
        },
      } as unknown as PuckNode);
      continue;
    }

    const htmlParts: string[] = [];
    const dedupedBlocks = heading ? stripDuplicateLeadingHeading(heading, blocks) : blocks;
    const matchedHeadingBlock =
      heading && dedupedBlocks.length < blocks.length && blocks[0]?.type === "heading"
        ? blocks[0]
        : null;
    if (heading) {
      stats.textLength += heading.length;
      const lvl =
        matchedHeadingBlock && (matchedHeadingBlock.level === 2 || matchedHeadingBlock.level === 3 || matchedHeadingBlock.level === 4)
          ? matchedHeadingBlock.level
          : 2;
      const anchor = matchedHeadingBlock?.id || slugAnchor(heading, stats.toc.length + 1);
      stats.toc.push({ label: heading, anchorId: anchor });
      const inner = matchedHeadingBlock ? renderInline(matchedHeadingBlock.content) : escapeHtml(heading);
      htmlParts.push(`<h${lvl} id="${escapeHtml(anchor)}">${inner}</h${lvl}>`);
    }
    const bodyHtml = blocksToSafeHtml(dedupedBlocks, stats, uid("sec"));
    if (bodyHtml) htmlParts.push(bodyHtml);

    if (htmlParts.length > 0) {
      const rtNode = {
        type: "Rich Text",
        props: {
          id: uid("rt"),
          content: htmlParts.join("\n"),
        },
      } as unknown as PuckNode;
      sectionNodes.push({
        type: "Section",
        props: {
          id: uid("card"),
          eyebrow: "",
          title: "",
          subtitle: "",
          background: sIdx % 2 === 0 ? "#fafafa" : "#ffffff",
          padding: "compact",
          border: sIdx % 2 === 0 ? "none" : "subtle",
          radius: "xl",
          maxWidth: "full",
          content: [rtNode],
        },
      } as unknown as PuckNode);
    }
  }

  // Extract FAQs early so they can live inside the main column alongside the TOC.
  const sortedFaqs = [...doc.faqs].sort((a, b) => a.sortOrder - b.sortOrder);
  const faqItems = sortedFaqs
    .map((faq) => {
      const ft = pickTranslation(faq.translations, locale);
      if (!ft?.question?.trim()) return null;
      const ansBlocks = Array.isArray(ft.answer) ? (ft.answer as InformationBlock[]) : [];
      const answerText = blocksToPlainText(ansBlocks);
      stats.textLength += ft.question.length + answerText.length;
      return { question: ft.question.trim(), answer: answerText };
    })
    .filter((x): x is { question: string; answer: string } => Boolean(x));

  const faqNode: PuckNode | null = faqItems.length > 0
    ? ({
        type: "FAQ",
        props: {
          id: uid("faq"),
          title: "Common questions",
          items: faqItems,
          settings: { startOpen: false, compact: false },
        },
      } as unknown as PuckNode)
    : null;

  const relatedRefs = doc.related.slice(0, 6).map((r) => ({
    item: {
      title: r.targetTitle,
      href: relatedHref(r),
      slug: r.targetSlug,
      description: r.targetExcerpt || "",
      audience: r.targetAudience,
    },
  }));

  const heroActions = extractHeroActions(
    doc.metadata ?? (localizedDocument as { metadata?: unknown } | undefined)?.metadata,
  );

  let templateId = "article";

  if (doc.kind === "POLICY") {
    templateId = "policy";
    content.push({
      type: "Page Header",
      props: {
        id: uid("hdr"),
        eyebrow: "Policy",
        title: localizedDocument?.heroTitle || title,
        subtitle: description,
        variant: "editorial",
        breadcrumbs: [
          { label: "Home", href: "/" },
          { label: "Policies", href: "/policies" },
          { label: title, href: `/policies/${doc.slug}` },
        ],
        actions: heroActions,
        align: "start",
        showDivider: false,
        padding: "md",
      },
    } as unknown as PuckNode);

    content.push({
      type: "EffectiveDate",
      props: {
        id: uid("eff"),
        effectiveDate: formatDateIso(doc.effectiveAt) || "See document text",
        lastUpdated: formatDateIso(doc.updatedAt),
        version: doc.documentVersion || "",
        jurisdiction: doc.jurisdiction || "",
        sourceNumber: doc.sourceDocumentNumber !== null ? String(doc.sourceDocumentNumber) : (doc.documentNumber || ""),
      },
    } as unknown as PuckNode);

    const mainColumn: PuckNode[] = [
      {
        type: "PolicyContent",
        props: {
          id: uid("pol"),
          policyTitle: "",
          summary: "",
          sections: [],
          contentSlot: sectionNodes,
        },
      } as unknown as PuckNode,
      ...(faqNode ? [faqNode] : []),
    ];

    if (stats.toc.length > 0) {
      content.push({
        type: "TwoColumn",
        props: {
          id: uid("twocol"),
          ratio: "editorial",
          gap: 40,
          stackOnMobile: true,
          verticalAlign: "start",
          padding: "none",
          left: mainColumn,
          right: [
            {
              type: "TableOfContents",
              props: {
                id: uid("toc"),
                heading: "On this page",
                items: [
                  ...stats.toc.slice(0, 60),
                  ...(faqNode ? [{ label: "Common questions", anchorId: "questions" }] : []),
                ],
                sticky: true,
              },
            } as unknown as PuckNode,
          ],
        },
      } as unknown as PuckNode);
    } else {
      content.push(...mainColumn);
    }

    const relPolicies = doc.related.filter((r) => r.targetKind === "POLICY");
    if (relPolicies.length > 0) {
      content.push({
        type: "RelatedPolicies",
        props: {
          id: uid("relpol"),
          heading: "Related policies",
          policies: relPolicies.slice(0, 6).map((r) => ({
            title: r.targetTitle,
            description: r.targetExcerpt || "",
            href: relatedHref(r),
          })),
        },
      } as unknown as PuckNode);
    }
  } else if (doc.kind === "LANDING") {
    templateId = doc.audience === "HOST" ? "hosting-resources" : "help-center";
    const metaRec = doc.metadata && typeof doc.metadata === "object" && !Array.isArray(doc.metadata)
      ? doc.metadata as Record<string, unknown>
      : null;

    if (doc.slug === "help-center" || doc.slug === "help") {
      content.push({
        type: "HelpSearch",
        props: {
          id: uid("hcsearch"),
          heading: localizedDocument?.heroTitle || title,
          subtitle: description,
          placeholder: "Search articles and guidance",
          buttonLabel: "Search",
          audience: doc.audience,
          suggestions: [],
        },
      } as unknown as PuckNode);
      content.push({
        type: "HelpTopicGrid",
        props: {
          id: uid("hctopics"),
          heading: "Browse by topic",
          audience: "ALL",
          columns: 3,
          useLiveCategories: true,
          fallbackTopics: [],
        },
      } as unknown as PuckNode);
      content.push(...sectionNodes);
      content.push({
        type: "PopularArticles",
        props: {
          id: uid("hcart"),
          heading: "Featured guidance",
          audience: "ALL",
          limit: 6,
          useLiveArticles: true,
          fallbackArticles: relatedRefs.map((r) => ({
            title: r.item.title,
            description: r.item.description,
            href: r.item.href,
          })),
        },
      } as unknown as PuckNode);
      if (faqNode) content.push(faqNode);
      content.push({
        type: "CTA",
        props: {
          id: uid("hccta"),
          eyebrow: "",
          heading: "Need help with your account or stay?",
          description: "Contact Homyz Support with the reservation or listing details requested by the support flow.",
          primaryLabel: "Contact Support",
          primaryHref: "/profile/tab/support",
          secondaryLabel: "",
          secondaryHref: "",
          variant: "forest",
        },
      } as unknown as PuckNode);
    } else if (doc.slug === "hosting-resources") {
      const hr = metaRec?.hostingResourceCenter && typeof metaRec.hostingResourceCenter === "object" && !Array.isArray(metaRec.hostingResourceCenter)
        ? metaRec.hostingResourceCenter as {
            searchPlaceholder?: string;
            topicsLabel?: string;
            heroImage?: { src?: string; alt?: string };
            supportCta?: { heading?: string; description?: string; action?: { label?: string; href?: string } };
          }
        : null;
      const hrHeroImg = hr?.heroImage?.src && isSafeInformationHref(hr.heroImage.src)
        ? hr.heroImage.src
        : "/images/information/host-landing-hero.png";
      content.push({
        type: "ResourceHero",
        props: {
          id: uid("hrhero"),
          eyebrow: "Hosting Resources",
          title: localizedDocument?.heroTitle || title,
          description,
          imageUrl: hrHeroImg,
          imageAlt: hr?.heroImage?.alt || title,
          primaryLabel: "Host Dashboard",
          primaryHref: "/host/dashboard",
          searchPlaceholder: hr?.searchPlaceholder || "Search guides…",
        },
      } as unknown as PuckNode);
      content.push({
        type: "ResourceTopics",
        props: {
          id: uid("hrtopics"),
          heading: hr?.topicsLabel || "Explore by topic",
          columns: 3,
          useLiveCategories: true,
          fallbackTopics: [],
        },
      } as unknown as PuckNode);
      content.push(...sectionNodes);
      if (faqNode) content.push(faqNode);
      if (hr?.supportCta?.heading && hr.supportCta.action?.label && hr.supportCta.action?.href && isSafeInformationHref(hr.supportCta.action.href)) {
        content.push({
          type: "CTA",
          props: {
            id: uid("hrcta"),
            eyebrow: "",
            heading: hr.supportCta.heading,
            description: hr.supportCta.description || "",
            primaryLabel: hr.supportCta.action.label,
            primaryHref: hr.supportCta.action.href,
            secondaryLabel: "",
            secondaryHref: "",
            variant: "forest",
          },
        } as unknown as PuckNode);
      }
    } else if (doc.slug === "become-a-host" && metaRec?.hostLanding && typeof metaRec.hostLanding === "object" && !Array.isArray(metaRec.hostLanding)) {
      const hl = metaRec.hostLanding as {
        eyebrow?: string;
        image?: { src?: string; alt?: string };
        heroActions?: Array<{ label?: string; href?: string; style?: string }>;
        benefits?: { heading?: string; description?: string; items?: Array<{ title?: string; description?: string; href?: string; actionLabel?: string }> };
        process?: { heading?: string; description?: string; steps?: Array<{ number?: string; title?: string; description?: string }> };
        propertyTypes?: { heading?: string; description?: string; items?: Array<{ eyebrow?: string; title?: string; description?: string; href?: string; actionLabel?: string }> };
        requirements?: { heading?: string; description?: string; items?: Array<{ eyebrow?: string; title?: string; description?: string; href?: string; actionLabel?: string }> };
        pricing?: { heading?: string; description?: string; items?: Array<{ title?: string; description?: string }> };
        tools?: { heading?: string; description?: string; items?: Array<{ title?: string; description?: string; href?: string; actionLabel?: string }> };
        safety?: { heading?: string; description?: string; action?: { label?: string; href?: string } };
        resources?: { heading?: string; description?: string; cards?: Array<{ eyebrow?: string; title?: string; description?: string; href?: string; actionLabel?: string }> };
        faqLabel?: string;
        finalCta?: { heading?: string; description?: string; action?: { label?: string; href?: string } };
      };
      const safeHlActions = (hl.heroActions ?? [])
        .filter((a): a is { label: string; href: string; style?: string } => Boolean(a?.label && a?.href && isSafeInformationHref(a.href)))
        .map((a, idx) => ({ label: a.label, href: a.href, style: (a.style === "secondary" || idx > 0 ? "secondary" : "primary") as "primary" | "secondary" }));
      content.push({
        type: "Hero",
        props: {
          id: uid("hlhero"),
          eyebrow: hl.eyebrow || "Become a host",
          title: localizedDocument?.heroTitle || title,
          description,
          variant: "forest",
          showBadge: false,
          badgeText: "",
          imageUrl: hl.image?.src && isSafeInformationHref(hl.image.src) ? hl.image.src : "",
          imageAlt: hl.image?.alt || title,
          backgroundColor: "#0a0a0a",
          content: safeHlActions.map((a) => ({
            type: "Button",
            props: { id: uid("hlbtn"), label: a.label, href: a.href, variant: a.style === "secondary" ? "outline" : "accent" },
          })),
        },
      } as unknown as PuckNode);
      if (hl.benefits?.items?.length) {
        content.push({
          type: "FeatureCards",
          props: {
            id: uid("hlben"),
            heading: hl.benefits.heading || "",
            description: hl.benefits.description || "",
            columns: 3,
            variant: "bordered",
            items: hl.benefits.items.map((item) => ({
              icon: "sparkles",
              title: item.title || "",
              description: item.description || "",
              href: item.href && isSafeInformationHref(item.href) ? item.href : "",
              actionLabel: item.actionLabel || "",
            })),
          },
        } as unknown as PuckNode);
      }
      if (hl.process?.steps?.length) {
        content.push({
          type: "HowItWorks",
          props: {
            id: uid("hlproc"),
            heading: hl.process.heading || "",
            description: hl.process.description || "",
            layout: "horizontal",
            steps: hl.process.steps.map((s, i) => ({
              number: s.number || String(i + 1).padStart(2, "0"),
              title: s.title || "",
              description: s.description || "",
            })),
          },
        } as unknown as PuckNode);
      }
      for (const group of [hl.propertyTypes, hl.requirements, hl.tools]) {
        if (!group?.items?.length) continue;
        content.push({
          type: "CardGrid",
          props: {
            id: uid("hlgrid"),
            heading: group.heading || "",
            columns: 3,
            gap: 16,
            items: group.items.map((item) => ({
              eyebrow: "eyebrow" in item && typeof item.eyebrow === "string" ? item.eyebrow : "",
              title: item.title || "",
              description: item.description || "",
              href: "href" in item && item.href && isSafeInformationHref(item.href) ? item.href : "",
              actionLabel: "actionLabel" in item && typeof item.actionLabel === "string" ? item.actionLabel : "",
            })),
          },
        } as unknown as PuckNode);
      }
      if (hl.pricing?.heading && hl.pricing.items?.length) {
        content.push({
          type: "Section",
          props: {
            id: uid("hlprice"),
            eyebrow: "",
            title: hl.pricing.heading,
            subtitle: hl.pricing.description || "",
            background: "#efe9e1",
            padding: "comfortable",
            border: "none",
            radius: "xl",
            maxWidth: "full",
            content: [{
              type: "CardGrid",
              props: {
                id: uid("hlpricegrid"),
                heading: "",
                columns: Math.min(3, Math.max(2, hl.pricing.items.length)) as 2 | 3,
                gap: 16,
                items: hl.pricing.items.map((item) => ({
                  eyebrow: "",
                  title: item.title || "",
                  description: item.description || "",
                  href: "",
                  actionLabel: "",
                })),
              },
            }],
          },
        } as unknown as PuckNode);
      }
      if (hl.safety?.heading && hl.safety.action?.label && hl.safety.action?.href && isSafeInformationHref(hl.safety.action.href)) {
        content.push({
          type: "CTA",
          props: {
            id: uid("hlsafe"),
            eyebrow: "",
            heading: hl.safety.heading,
            description: hl.safety.description || "",
            primaryLabel: hl.safety.action.label,
            primaryHref: hl.safety.action.href,
            secondaryLabel: "",
            secondaryHref: "",
            variant: "forest",
          },
        } as unknown as PuckNode);
      }
      if (hl.resources?.cards?.length) {
        content.push({
          type: "CardGrid",
          props: {
            id: uid("hlres"),
            heading: hl.resources.heading || "",
            columns: 3,
            gap: 16,
            items: hl.resources.cards.map((item) => ({
              eyebrow: item.eyebrow || "",
              title: item.title || "",
              description: item.description || "",
              href: item.href && isSafeInformationHref(item.href) ? item.href : "",
              actionLabel: item.actionLabel || "",
            })),
          },
        } as unknown as PuckNode);
      }
      if (faqNode) {
        if (hl.faqLabel) (faqNode.props as Record<string, unknown>).title = hl.faqLabel;
        content.push(faqNode);
      }
      if (hl.finalCta?.heading && hl.finalCta.action?.label && hl.finalCta.action?.href && isSafeInformationHref(hl.finalCta.action.href)) {
        content.push({
          type: "CTA",
          props: {
            id: uid("hlfinal"),
            eyebrow: "",
            heading: hl.finalCta.heading,
            description: hl.finalCta.description || "",
            primaryLabel: hl.finalCta.action.label,
            primaryHref: hl.finalCta.action.href,
            secondaryLabel: "",
            secondaryHref: "",
            variant: "sage",
          },
        } as unknown as PuckNode);
      }
    } else if (doc.slug === "about" || doc.slug === "how-it-works" || doc.slug === "stayelite" || doc.slug === "referrals") {
      const darkHero = doc.slug === "how-it-works" || doc.slug === "stayelite";
      const heroBg = darkHero ? "#171b18" : doc.slug === "referrals" ? "#e5eee8" : "#f2ede5";
      if (darkHero) {
        content.push({
          type: "Hero",
          props: {
            id: uid("cphero"),
            eyebrow: `Homyz · ${title}`,
            title: localizedDocument?.heroTitle || title,
            description,
            variant: "forest",
            showBadge: false,
            badgeText: "",
            imageUrl: "",
            backgroundColor: heroBg,
            content: heroActions.map((a) => ({
              type: "Button",
              props: { id: uid("cpbtn"), label: a.label, href: a.href, variant: a.style === "secondary" ? "outline" : "accent" },
            })),
          },
        } as unknown as PuckNode);
      } else {
        content.push({
          type: "Page Header",
          props: {
            id: uid("cphdr"),
            eyebrow: `Homyz · ${title}`,
            title: localizedDocument?.heroTitle || title,
            subtitle: description,
            variant: "editorial",
            backgroundColor: heroBg,
            breadcrumbs: [
              { label: "Home", href: "/" },
              { label: title, href: `/${doc.slug}` },
            ],
            actions: heroActions,
            align: "start",
            showDivider: false,
            padding: "md",
          },
        } as unknown as PuckNode);
      }
      content.push(...sectionNodes);
      if (faqNode) {
        (faqNode.props as Record<string, unknown>).title = "Questions and answers";
        content.push(faqNode);
      }
      if (relatedRefs.length > 0) {
        content.push({
          type: "RelatedArticles",
          props: {
            id: uid("cprel"),
            heading: "Source guidance",
            audience: "ALL",
            categorySlug: "",
            selectedRefs: relatedRefs,
            limit: relatedRefs.length,
          },
        } as unknown as PuckNode);
      }
    } else {
      content.push({
        type: "Page Header",
        props: {
          id: uid("hdr"),
          eyebrow: doc.audience === "HOST" ? "Hosting Resources" : "Homyz",
          title: localizedDocument?.heroTitle || title,
          subtitle: description,
          variant: "editorial",
          breadcrumbs: [
            { label: "Home", href: "/" },
            { label: title, href: `/${doc.slug}` },
          ],
          actions: heroActions,
          align: "start",
          showDivider: false,
          padding: "md",
        },
      } as unknown as PuckNode);

      const mainColumn: PuckNode[] = [
        ...sectionNodes,
        ...(faqNode ? [faqNode] : []),
        ...(relatedRefs.length > 0
          ? [{
              type: "RelatedArticles",
              props: {
                id: uid("relart"),
                heading: "Related guidance",
                audience: "ALL",
                categorySlug: "",
                selectedRefs: relatedRefs,
                limit: relatedRefs.length,
              },
            } as unknown as PuckNode]
          : []),
      ];

      if (stats.toc.length > 0) {
        content.push({
          type: "TwoColumn",
          props: {
            id: uid("twocol"),
            ratio: "editorial",
            gap: 40,
            stackOnMobile: true,
            verticalAlign: "start",
            padding: "none",
            left: mainColumn,
            right: [
              {
                type: "TableOfContents",
                props: {
                  id: uid("toc"),
                  heading: "On this page",
                  items: [
                    ...stats.toc.slice(0, 60),
                    ...(faqNode ? [{ label: "Common questions", anchorId: "questions" }] : []),
                  ],
                  sticky: true,
                },
              } as unknown as PuckNode,
            ],
          },
        } as unknown as PuckNode);
      } else {
        content.push(...mainColumn);
      }
    }
  } else {
    templateId = "article";
    const baseHref = doc.audience === "HOST" ? "/hosting-resources" : "/help";
    content.push({
      type: "Breadcrumb",
      props: {
        id: uid("bc"),
        items: [
          { label: "Home", href: "/" },
          { label: doc.audience === "HOST" ? "Hosting Resources" : "Help Center", href: baseHref },
          ...(doc.primaryCategorySlug ? [{ label: doc.primaryCategorySlug.replaceAll("-", " "), href: `${baseHref}/${doc.primaryCategorySlug}` }] : []),
          { label: title, href: `${baseHref}/${doc.slug}` },
        ],
      },
    } as unknown as PuckNode);

    content.push({
      type: "Heading",
      props: {
        id: uid("h1"),
        text: localizedDocument?.heroTitle || title,
        level: "h1",
        align: "left",
        color: "#0a0a0a",
      },
    } as unknown as PuckNode);

    if (description) {
      content.push({
        type: "Paragraph",
        props: {
          id: uid("desc"),
          text: description,
          align: "left",
          fontSize: "lg",
          textColor: "#525252",
        },
      } as unknown as PuckNode);
    }

    const articleMain: PuckNode[] = [
      ...sectionNodes,
      ...(faqNode ? [faqNode] : []),
      ...(relatedRefs.length > 0
        ? [{
            type: "RelatedArticles",
            props: {
              id: uid("relart"),
              heading: "Related articles",
              audience: "ALL",
              categorySlug: "",
              selectedRefs: relatedRefs,
              limit: relatedRefs.length,
            },
          } as unknown as PuckNode]
        : []),
    ];

    if (stats.toc.length > 0) {
      content.push({
        type: "TwoColumn",
        props: {
          id: uid("twocol"),
          ratio: "editorial",
          gap: 40,
          stackOnMobile: true,
          verticalAlign: "start",
          padding: "none",
          left: articleMain,
          right: [
            {
              type: "TableOfContents",
              props: {
                id: uid("toc"),
                heading: "On this page",
                items: [
                  ...stats.toc.slice(0, 60),
                  ...(faqNode ? [{ label: "Common questions", anchorId: "questions" }] : []),
                ],
                sticky: true,
              },
            } as unknown as PuckNode,
          ],
        },
      } as unknown as PuckNode);
    } else {
      content.push(...articleMain);
    }
  }

  const data: PageBuilderData = {
    root: {
      props: {
        title: title.slice(0, 200),
        description,
        background: "white",
        fontFamily: "poppins",
        showPageIntro: false,
        slug: doc.slug,
        seoTitle: localizedDocument?.metaTitle || undefined,
        metaDescription: localizedDocument?.metaDescription || undefined,
        pageType: doc.kind === "POLICY" ? "POLICY" : doc.kind === "LANDING" ? "LANDING" : "ARTICLE",
      },
    },
    content,
  };

  return {
    data,
    templateId,
    unsupportedBlocks: Array.from(stats.unsupported),
    originalTextLength: stats.textLength,
    convertedBlockCount: content.length,
    tocCount: stats.toc.length,
    faqCount: faqItems.length,
    tableCount: stats.tableCount,
  };
}
