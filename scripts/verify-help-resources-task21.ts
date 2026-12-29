import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { encode } from "next-auth/jwt";
import { prisma } from "../lib/db/prisma";
import { loadLegacyDocuments } from "../services/information-puck-migration.service";
import { convertInformationDocumentToPuck } from "../lib/page-builder/information-migration";
import { informationPublicService } from "../services/information-public.service";
import { informationCardPath } from "../lib/information/paths";

const target = new URL(process.env.DATABASE_URL ?? "");
assert.ok(target.hostname === "127.0.0.1" && target.port === "5439" && target.pathname === "/homyz_puck_task11", "Local disposable test database required");
const base = "http://127.0.0.1:3001";
const secret = process.env.NEXTAUTH_SECRET;
assert.ok(secret?.startsWith("task21-local-test-only"));
async function main() {
  const role = await prisma.adminRole.upsert({ where: { slug: "super_admin" }, create: { slug: "super_admin", name: "Task 2.1 Local Super Admin" }, update: {} });
  const admin = await prisma.user.update({ where: { id: "puck-task1-1-test-admin" }, data: { adminRoleId: role.id } });
  const token = await encode({ token: { sub: admin.id, id: admin.id, role: "ADMIN", status: "ACTIVE", email: admin.email, adminRoleSlug: role.slug }, secret: secret! });
  const documents = await loadLegacyDocuments();
  const helpArticle = documents.find(d => d.kind === "ARTICLE" && d.audience === "GUEST" && d.primaryCategorySlug && d.status === "PUBLISHED")!;
  const hostArticle = documents.find(d => d.kind === "ARTICLE" && d.audience === "HOST" && d.primaryCategorySlug && d.status === "PUBLISHED")!;
  assert.ok(helpArticle && hostArticle);
  const selected = [documents.find(d => d.slug === "help")!, documents.find(d => d.slug === "hosting-resources")!, helpArticle, hostArticle];
  // Four isolated representative layouts only; no bulk migration or source projection.
  for (const doc of selected) {
    if (doc.existingLayoutId) continue;
    const converted = convertInformationDocumentToPuck(doc);
    await prisma.informationPageLayout.create({ data: { documentId: doc.id, templateId: converted.templateId, schemaVersion: 1, workingData: JSON.parse(JSON.stringify(converted.data)), createdById: admin.id, updatedById: admin.id } });
  }
  const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
  const ws = new WebSocket(targets.find((t: { type: string }) => t.type === "page").webSocketDebuggerUrl);
  await new Promise(resolve => ws.addEventListener("open", resolve, { once: true }));
  let serial = 0;
  let mainNavigations = 0;
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  ws.addEventListener("message", event => { const message = JSON.parse(String(event.data)); if (message.method === "Page.frameNavigated" && !message.params.frame.parentId) mainNavigations++; const request = pending.get(message.id); if (request) { pending.delete(message.id); message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result); } });
  const call = (method: string, params = {}) => new Promise<any>((resolve, reject) => { const id = ++serial; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression: string) => { const result = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result?.value; };
  const waitFor = async (expression: string) => { const until = Date.now() + 90_000; while (Date.now() < until) { try { if (await evaluate(expression)) return; } catch { /* Navigation replaces the execution context. */ } await new Promise(r => setTimeout(r, 400)); } throw new Error(`Browser wait timed out: ${expression}`); };
  const navigate = async (path: string) => { await call("Page.navigate", { url: base + path }); await new Promise(r => setTimeout(r, 1500)); await waitFor(`document.readyState === 'complete' && !document.body.innerText.includes('Loading guidance…')`); };
  await call("Page.enable");
  await call("Network.enable");
  await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });
  const results = [];
  await mkdir("artifacts/task21", { recursive: true });
  try {
    for (const doc of selected) {
      console.log(`Opening ${doc.slug}`);
      const previous = await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: doc.id }, select: { publishedRevisionId: true } });
      await navigate(`/admin/information/editor/${doc.id}`);
      await evaluate(`[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Open saved draft')?.click()`);
      await waitFor(`!!document.querySelector('#root_text_title')`);
      const title = `Task 2.1 ${doc.slug} browser checkpoint ${Date.now()}`;
      await evaluate(`(()=>{const e=document.querySelector('#root_text_title');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(title)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await waitFor(`document.body.innerText.includes('Unsaved changes')`);
      await evaluate(`document.querySelector('.homyz-puck-preview-button').click()`);
      await waitFor(`location.pathname.endsWith('/preview') && document.body.innerText.includes(${JSON.stringify(title)})`);
      await navigate(`/admin/information/editor/${doc.id}`);
      await waitFor(`document.querySelector('#root_text_title')?.value === ${JSON.stringify(title)}`);
      console.log(`Saved and previewed ${doc.slug}`);
      await call("Page.reload");
      await new Promise(r => setTimeout(r, 1500));
      await waitFor(`document.querySelector('#root_text_title')?.value === ${JSON.stringify(title)}`);
      console.log(`Reopened ${doc.slug}; publishing`);
      await waitFor(`(()=>{if(document.body.innerText.includes('Publish & Lifecycle'))return true;document.querySelector('.homyz-puck-publish-btn')?.click();return false;})()`);
      await waitFor(`[...document.querySelectorAll('button')].some(b=>b.innerText.trim()==='Publish now' && !b.disabled)`);
      assert.ok(!await evaluate(`document.body.innerText.includes('PERMISSION_DENIED') || document.body.innerText.includes('You do not have permission')`));
      await evaluate(`[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Publish now').click()`);
      await waitFor(`document.body.innerText.includes('Published live page')`);
      await evaluate(`document.querySelector('[aria-label="Close publish dialog"]')?.click()`);
      const layout = await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: doc.id }, include: { revisions: true } });
      assert.ok(layout.publishedRevisionId);
      if (previous.publishedRevisionId) assert.ok(layout.revisions.some(r => r.id === previous.publishedRevisionId), "Prior published revision remains recoverable");
      const revision = layout.revisions.find(r => r.id === layout.publishedRevisionId)!;
      assert.equal((revision.data as any).root.props.title, title);
      const path = doc.kind === "LANDING" ? `/${doc.slug}` : informationCardPath({ slug: doc.slug, kind: doc.kind, audience: doc.audience, categorySlug: doc.primaryCategorySlug ?? undefined });
      const response = await fetch(base + path); assert.equal(response.status, 200);
      assert.match(await response.text(), /homyz-puck-public-root/);
      if (doc.kind === "ARTICLE") {
        await navigate(path);
        const rendered = String(await evaluate("document.body.innerText")).replace(/\s+/g, " ");
        const sourceText: string[] = [];
        const collect = (value: unknown): void => {
          if (Array.isArray(value)) value.forEach(collect);
          else if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) {
            if (key === "text" && typeof child === "string" && child.trim().length > 12) sourceText.push(child.trim().replace(/\s+/g, " "));
            else collect(child);
          }
        };
        doc.sections.forEach(section => collect(section.translations.find(t => t.locale === "en")?.content));
        for (const text of sourceText) assert.ok(rendered.includes(text), `${doc.slug}: full source text preserved: ${text.slice(0, 80)}`);
      }
      console.log(`Verified browser lifecycle: ${doc.slug}`);
      results.push({ slug: doc.slug, path, lifecycle: "browser edit/save/preview/reopen/refresh/publish PASS" });
    }
    const draftResponse = await fetch(`${base}/api/v1/admin/information/page-layouts/${helpArticle.id}`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(draftResponse.status, 200);
    const savedDraft = (await draftResponse.json()).data;
    const unpublishedMarker = `task21-unpublished-token-${Date.now()}`;
    savedDraft.data.root.props.description = unpublishedMarker;
    const saveResponse = await fetch(`${base}/api/v1/admin/information/page-layouts/${helpArticle.id}`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ version: savedDraft.version, data: savedDraft.data }) });
    assert.equal(saveResponse.status, 200);
    assert.equal((await informationPublicService.searchPublished(unpublishedMarker)).length, 0, "Working drafts must not leak into public search");
    assert.equal((await informationPublicService.searchPublished("zzz-task21-no-result-zzz")).length, 0);
    assert.equal((await informationPublicService.searchPublished("")).length, 0);
    const bodySearch = await informationPublicService.searchPublished("BROWSER CHECKPOINT");
    assert.ok(bodySearch.some(d => d.slug === helpArticle.slug)); assert.ok(bodySearch.some(d => d.slug === hostArticle.slug));
    for (const doc of [helpArticle, hostArticle]) {
      const category = await informationPublicService.getPublishedCategory(doc.primaryCategorySlug!); assert.ok(category);
      const basePath = doc.audience === "HOST" ? "/hosting-resources" : "/help";
      const response = await fetch(`${base}${basePath}/${category.slug}`); assert.equal(response.status, 200);
      await navigate(`${basePath}/${doc.slug}`);
      await waitFor(`location.pathname === ${JSON.stringify(`${basePath}/${category.slug}/${doc.slug}`)}`);
    }
    for (const width of [390, 1440]) {
      await call("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: width < 600 });
      for (const path of ["/help", "/hosting-resources", "/help/search?q=zzz-task21-no-result-zzz", "/hosting-resources/search?q=zzz-task21-no-result-zzz"]) {
        await navigate(path); await waitFor(`!!document.querySelector('h1')`);
        assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), `${width} ${path} horizontal overflow`);
        const screenshot = await call("Page.captureScreenshot", { format: "png" });
        await writeFile(`artifacts/task21/${path.split('?')[0].replaceAll('/', '_')}-${width}.png`, Buffer.from(screenshot.data, "base64"));
      }
    }
    await writeFile("artifacts/task21/browser-results.json", JSON.stringify({ status: "PASS", results, responsiveWidths: [390, 1440], search: "empty, no results, partial/case-insensitive pinned-revision body search passed" }, null, 2));
    console.log(JSON.stringify({ status: "PASS", results }, null, 2));
  } finally { ws.close(); }
}
main().finally(() => prisma.$disconnect());
