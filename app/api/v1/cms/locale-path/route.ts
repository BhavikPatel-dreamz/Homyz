import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { informationDocumentHref } from "@/services/information-public.service";
import { normalizeSupportedLocale } from "@/lib/i18n/config";

export const GET = apiHandler(async (req) => {
  const target = normalizeSupportedLocale(req.nextUrl.searchParams.get("locale"));
  const incoming = req.nextUrl.searchParams.get("path") ?? "/";
  if (!incoming.startsWith("/") || incoming.startsWith("//") || incoming.length > 500) return ok({ href: "/", fallback: true });
  const path = incoming === "/ar" ? "/" : incoming.startsWith("/ar/") ? incoming.slice(3) : incoming;
  const pieces = path.split("/").filter(Boolean);
  const last = pieces.at(-1) ?? "home";
  const localized = await prisma.pageSettings.findFirst({
    where: { localizedSlugs: { path: ["ar"], equals: last } },
    select: { document: { select: { slug: true } } },
  });
  const canonicalSlug = localized?.document.slug ?? last;
  const document = await prisma.informationDocument.findUnique({
    where: { slug: canonicalSlug },
    select: {
      id: true, slug: true, kind: true, audience: true, status: true,
      pageLayout: { select: { publishedRevisionId: true } },
      pageSettings: { select: { localizedSlugs: true } },
      categories: { take: 1, select: { category: { select: { slug: true } } } },
      translations: { where: { locale: target === "en" ? "ar" : target }, select: { locale: true, puckStatus: true, puckPublished: true } },
    },
  });
  if (!document) return ok({ href: target === "ar" ? `/ar${path === "/" ? "" : path}` : path, fallback: false });
  const englishPath = document.slug === "home" ? "/" : informationDocumentHref(document) ?? path;
  const englishPublished = document.status === "PUBLISHED" && Boolean(document.pageLayout?.publishedRevisionId);
  if (target === "en") return ok({ href: englishPublished ? englishPath : incoming, fallback: !englishPublished });
  const translated = document.translations[0];
  if (translated?.puckStatus !== "PUBLISHED" || !translated.puckPublished) return ok({ href: englishPublished ? englishPath : incoming, fallback: true });
  const localizedSlug = (document.pageSettings?.localizedSlugs as Record<string, string> | null)?.[target];
  const localizedPath = `/${target}${englishPath === "/" ? "" : localizedSlug ? englishPath.replace(/[^/]+$/, localizedSlug) : englishPath}`;
  return ok({ href: localizedPath, fallback: false });
});
