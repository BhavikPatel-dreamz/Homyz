import { prisma } from "@/lib/db/prisma";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { isCmsSource, type CmsSource } from "@/components/page-builder/types/cms-source";
import { resolvePuckCmsSources } from "@/services/information-puck-data.service";

/** Reads a pinned published revision only. WorkingData is never exposed to public callers. */
export async function resolvePublishedPuckPage(documentId: string, locale = "en") {
  const layout = await prisma.informationPageLayout.findFirst({
    where: { documentId, publishedRevisionId: { not: null }, document: { status: "PUBLISHED", approvalStatus: "APPROVED", publishedAt: { lte: new Date() } } },
    select: { id: true, publishedRevisionId: true },
  });
  if (!layout?.publishedRevisionId) return null;
  const revision = await prisma.informationPageRevision.findFirst({ where: { id: layout.publishedRevisionId, layoutId: layout.id }, select: { data: true } });
  if (!revision) return null;
  const data = revision.data as PageBuilderData;
  const collected = new Map<string, CmsSource>();
  function walk(value: unknown, depth = 0): void {
    if (depth > 20 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach((item) => walk(item, depth + 1)); return; }
    for (const [key, child] of Object.entries(value)) {
      if (key === "cmsSource" && isCmsSource(child) && child.mode !== "static") collected.set(JSON.stringify(child), child);
      else walk(child, depth + 1);
    }
  }
  walk(data);
  const entries = [...collected.entries()];
  const resolved = await resolvePuckCmsSources(entries.map(([, source]) => source), { mode: "public", locale, currentDocumentId: documentId });
  return { data, resolution: { mode: "public" as const, sources: Object.fromEntries(entries.map(([key], index) => [key, resolved[index]?.items ?? []])) } };
}
