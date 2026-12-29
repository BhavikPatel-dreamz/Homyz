import type { PageBuilderData } from "@/components/page-builder/types/data";
import { isSafeInformationHref, type InformationBlock, type InformationInline } from "@/lib/information/content";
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
  if (item.targetKind === "POLICY") return `/policies/${item.targetSlug}`;
  const base = item.targetAudience === "HOST" ? "/hosting-resources" : "/help";
  return `${base}/${item.targetSlug}`;
}

function pickTranslation<T extends { locale: string }>(list: T[], locale = "en"): T | undefined {
  return list.find((t) => t.locale.toLowerCase() === locale.toLowerCase())
    ?? list.find((t) => t.locale === "en")
    ?? list[0];
}

export function convertInformationDocumentToPuck(doc: LegacyDocumentInput, locale = "en"): MigrationConversionResult {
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

  // Convert section contents verbatim first so TOC anchors are complete for policies.
  const sectionNodes: PuckNode[] = [];
  for (const sec of sortedSections) {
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
          heading: heading || "Need more help?",
          description: blocksToPlainText(blocks) || "Explore Homyz resources or contact support.",
          primaryLabel: doc.audience === "HOST" ? "Hosting Resources" : "Contact Support",
          primaryHref: doc.audience === "HOST" ? "/hosting-resources" : "/contact-support",
          secondaryLabel: "Help Center",
          secondaryHref: "/help",
        },
      } as unknown as PuckNode);
      continue;
    }

    const htmlParts: string[] = [];
    if (heading) {
      stats.textLength += heading.length;
      const anchor = slugAnchor(heading, stats.toc.length + 1);
      stats.toc.push({ label: heading, anchorId: anchor });
      htmlParts.push(`<h2 id="${escapeHtml(anchor)}">${escapeHtml(heading)}</h2>`);
    }
    const bodyHtml = blocksToSafeHtml(blocks, stats, uid("sec"));
    if (bodyHtml) htmlParts.push(bodyHtml);

    if (htmlParts.length > 0) {
      sectionNodes.push({
        type: "Rich Text",
        props: {
          id: uid("rt"),
          content: htmlParts.join("\n"),
        },
      } as unknown as PuckNode);
    }
  }

  let templateId = "article";

  if (doc.kind === "POLICY") {
    templateId = "policy";
    content.push({
      type: "Breadcrumb",
      props: {
        id: uid("bc"),
        items: [
          { label: "Home", href: "/" },
          { label: "Policies", href: "/policies" },
          { label: title, href: `/policies/${doc.slug}` },
        ],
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

    if (stats.toc.length > 0) {
      content.push({
        type: "TableOfContents",
        props: {
          id: uid("toc"),
          heading: "Contents",
          items: stats.toc.slice(0, 60),
          sticky: false,
        },
      } as unknown as PuckNode);
    }

    content.push({
      type: "PolicyContent",
      props: {
        id: uid("pol"),
        policyTitle: title,
        summary: description,
        sections: [],
        contentSlot: sectionNodes,
      },
    } as unknown as PuckNode);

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
    if (doc.slug === "help-center" || doc.slug === "help") {
      content.push({
        type: "HelpSearch",
        props: {
          id: uid("hcsearch"),
          heading: localizedDocument?.heroTitle || title,
          subtitle: description || "Search guides, reservations, and policies.",
          placeholder: "Search help topics…",
          buttonLabel: "Search",
          audience: doc.audience,
          suggestions: [],
        },
      } as unknown as PuckNode);
      content.push({
        type: "HelpTopicGrid",
        props: {
          id: uid("hctopics"),
          heading: "Explore help topics",
          audience: "ALL",
          columns: 3,
          useLiveCategories: true,
        },
      } as unknown as PuckNode);
    } else if (doc.slug === "hosting-resources") {
      content.push({
        type: "ResourceHero",
        props: {
          id: uid("hrhero"),
          eyebrow: "Hosting Resources",
          title: localizedDocument?.heroTitle || title,
          description: description || "Practical guides and best practices for hosts.",
          imageUrl: "/images/information/host-landing-hero.png",
          imageAlt: title,
          primaryLabel: "Host Dashboard",
          primaryHref: "/host/dashboard",
          searchPlaceholder: "Search guides…",
        },
      } as unknown as PuckNode);
      content.push({
        type: "ResourceTopics",
        props: {
          id: uid("hrtopics"),
          heading: "Explore by topic",
          columns: 3,
          useLiveCategories: true,
          fallbackTopics: [],
        },
      } as unknown as PuckNode);
    } else {
      content.push({
        type: "Page Header",
        props: {
          id: uid("hdr"),
          eyebrow: doc.audience === "HOST" ? "Hosting Resources" : "Homyz",
          title: localizedDocument?.heroTitle || title,
          description,
        },
      } as unknown as PuckNode);
    }
    content.push(...sectionNodes);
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
        color: "#182b24",
      },
    } as unknown as PuckNode);

    content.push(...sectionNodes);

    if (doc.related.length > 0) {
      content.push({
        type: "RelatedArticles",
        props: {
          id: uid("relart"),
          heading: "Related articles",
          limit: Math.min(6, doc.related.length),
          articles: doc.related.slice(0, 6).map((r) => ({
            title: r.targetTitle,
            description: r.targetExcerpt || "",
            href: relatedHref(r),
          })),
        },
      } as unknown as PuckNode);
    }
  }

  // Append FAQs dynamically if present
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

  if (faqItems.length > 0) {
    content.push({
      type: "FAQ",
      props: {
        id: uid("faq"),
        title: "Frequently asked questions",
        items: faqItems,
        settings: { startOpen: false, compact: false },
      },
    } as unknown as PuckNode);
  }

  const data: PageBuilderData = {
    root: {
      props: {
        title: title.slice(0, 200),
        description,
        background: "white",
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
