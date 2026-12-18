import { prisma } from "../lib/db/prisma";
import { informationReviewService } from "../services/information-public.service";

const base = "http://127.0.0.1:3000";
const email = process.env.ADMIN_EMAIL ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";
if (!email || !password) throw new Error("Staging admin credentials are required.");

const cookies = new Map<string, string>();
function remember(response: Response) {
  for (const raw of response.headers.getSetCookie()) {
    const pair = raw.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
}
const cookieHeader = () => [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");
async function request(path: string, init: RequestInit = {}) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    redirect: "manual",
    headers: { Cookie: cookieHeader(), ...init.headers },
  });
  remember(response);
  return response;
}
async function json(path: string, method = "GET", body?: unknown) {
  const response = await request(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(`${method} ${path}: ${response.status} ${result.error?.message ?? "unknown"}`);
  return result.data;
}

async function main() {
const slug = `phase10-admin-fixture-${Date.now()}`;
let documentId: string | undefined;
let faqId: string | undefined;
let navigationId: string | undefined;
try {
  const csrfResponse = await request("/api/auth/csrf");
  const { csrfToken } = await csrfResponse.json();
  const login = await request("/api/auth/callback/credentials", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken, email, password, callbackUrl: `${base}/admin/information`, json: "true" }),
  });
  if (![200, 302, 303].includes(login.status) || ![...cookies.keys()].some((name) => name.includes("session-token"))) {
    throw new Error(`Admin login failed: ${login.status}`);
  }
  const category = await prisma.informationCategory.findFirst({ where: { slug: "guest-planning-and-booking" }, select: { id: true } });
  if (!category) throw new Error("Expected staging guest category is missing.");
  const media = await prisma.cmsMediaAsset.findFirst({ where: { status: "READY" }, select: { id: true, url: true } });
  const data = (locale: "en" | "ar", title: string, body: string) => ({
    slug, kind: "ARTICLE", audience: "GUEST", displayOrder: 9999, featured: false,
    heroMediaAssetId: null, categoryIds: [category.id], relatedDocumentIds: [],
    translation: { locale, title, excerpt: title },
    sections: [{ key: "body", kind: "RICH_TEXT", displayOrder: 0, imageMediaAssetId: media?.id ?? null, heading: title,
      content: [{ type: "paragraph", content: [{ text: body }] }, ...(media ? [{ type: "image", mediaAssetId: media.id, alt: "Temporary fixture image" }] : [])] }],
  });
  const created = await json("/api/v1/admin/information", "POST", { entity: "document", data: data("en", "Temporary draft", "Initial draft body") });
  documentId = created.id;
  if (created.status !== "DRAFT" || created.approvalStatus !== "PENDING") throw new Error("Fixture was not created as an unapproved draft.");
  await json(`/api/v1/admin/information/${documentId}`, "PUT", { entity: "document", data: data("en", "Edited temporary draft", "Edited draft body") });
  await json(`/api/v1/admin/information/${documentId}`, "PUT", { entity: "document", data: data("ar", "مسودة تجريبية", "نص تجريبي معدل") });
  const detail = await json(`/api/v1/admin/information/${documentId}?entity=document`);
  if (!detail.translations.some((translation: { locale: string; title: string }) => translation.locale === "en" && translation.title === "Edited temporary draft")) throw new Error("English edit was not saved.");
  if (!detail.translations.some((translation: { locale: string; title: string }) => translation.locale === "ar" && translation.title === "مسودة تجريبية")) throw new Error("Arabic edit was not saved.");
  const reviewView = await informationReviewService.getDocument(slug);
  if (media && (!reviewView?.sections[0]?.imageUrl || !reviewView.sections[0].content.some((block) => block.type === "image" && block.url === media.url))) {
    throw new Error("Saved section or inline media did not resolve in the protected view.");
  }
  const faq = await json("/api/v1/admin/information", "POST", { entity: "faq", data: {
    documentId, categoryId: null, audience: "GUEST", displayOrder: 9999,
    translation: { locale: "en", question: "Temporary fixture question?", answer: [{ type: "paragraph", content: [{ text: "Temporary fixture answer." }] }] },
  } });
  faqId = faq.id;
  const nav = await json("/api/v1/admin/information", "POST", { entity: "navigation", data: {
    placement: "FOOTER", documentId, categoryId: null, href: null, audience: "GUEST", displayOrder: 9999,
    translation: { locale: "en", label: "Temporary fixture link" },
  } });
  navigationId = nav.id;
  const preview = await request(`/admin/information-preview/help/guest-planning-and-booking/${slug}?locale=en`);
  const previewText = await preview.text();
  if (preview.status !== 200 || !previewText.includes("Edited draft body")) throw new Error(`Edited draft preview failed: ${preview.status}`);
  const arabicPreview = await request(`/admin/information-preview/help/guest-planning-and-booking/${slug}?locale=ar`);
  const arabicText = await arabicPreview.text();
  if (arabicPreview.status !== 200 || !arabicText.includes("نص تجريبي معدل")) throw new Error(`Arabic draft preview failed: ${arabicPreview.status}`);
  const publicPage = await request(`/help/guest-planning-and-booking/${slug}`);
  if (publicPage.status !== 404) throw new Error(`Unapproved draft became public: ${publicPage.status}`);
  console.log(JSON.stringify({ adminLogin: true, draftCreate: true, englishEdit: true, arabicEdit: true,
    faqCreate: true, footerDraftAssignment: true, sectionAndInlineMedia: Boolean(media), englishPreview: preview.status,
    arabicPreview: arabicPreview.status, publicDraft: publicPage.status }));
} finally {
  if (navigationId) await prisma.informationNavigationItem.deleteMany({ where: { id: navigationId } });
  if (faqId) await prisma.informationFaq.deleteMany({ where: { id: faqId } });
  if (documentId) await prisma.informationDocument.deleteMany({ where: { id: documentId, slug, sourceDocumentNumber: null } });
  const remaining = await prisma.informationDocument.count({ where: { slug } });
  console.log(JSON.stringify({ disposableFixtureRemoved: remaining === 0 }));
  await prisma.$disconnect();
}
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
