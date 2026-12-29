import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { encode } from "next-auth/jwt";
import { prisma } from "../lib/db/prisma";
import { informationDocumentHref } from "../services/information-public.service";

const target = new URL(process.env.DATABASE_URL ?? "");
assert.ok(target.hostname === "127.0.0.1" && target.port === "5439" && target.pathname === "/homyz_puck_task11", "Disposable local DB only");
const secret = process.env.NEXTAUTH_SECRET;
assert.ok(secret?.startsWith("task22-local-test-only-"));
const base = "http://127.0.0.1:3001";

async function main() {
  const admin = await prisma.user.findUniqueOrThrow({ where: { id: "puck-task1-1-test-admin" } });
  const role = await prisma.adminRole.upsert({ where: { slug: "super_admin" }, create: { slug: "super_admin", name: "Local Super Admin" }, update: {} });
  await prisma.user.update({ where: { id: admin.id }, data: { adminRoleId: role.id } });
  const token = await encode({ token: { sub: admin.id, id: admin.id, role: "ADMIN", status: "ACTIVE", email: admin.email, adminRoleSlug: role.slug }, secret: secret! });
  const docs = await prisma.informationDocument.findMany({ include: { categories: { include: { category: true } }, pageLayout: { select: { publishedRevisionId: true } } } });
  const policy = docs.find(d => d.kind === "POLICY" && d.status === "PUBLISHED" && d.slug.includes("privacy")) ?? docs.find(d => d.kind === "POLICY" && d.status === "PUBLISHED");
  const selected = ["help", "hosting-resources", "about", "hosting", "referrals", "accessibility"].map(slug => docs.find(d => d.slug === slug));
  selected.push(policy);
  assert.ok(selected.every(Boolean));
  const pageTargets = (await (await fetch("http://127.0.0.1:9238/json/list")).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>;
  const ws = new WebSocket(pageTargets.find(t => t.type === "page")!.webSocketDebuggerUrl);
  await new Promise(resolve => ws.addEventListener("open", resolve, { once: true }));
  let serial = 0;
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  ws.addEventListener("message", event => { const message = JSON.parse(String(event.data)); const request = pending.get(message.id); if (request) { pending.delete(message.id); message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result); } });
  const call = (method: string, params = {}) => new Promise<any>((resolve, reject) => { const id = ++serial; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression: string) => { const result = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result?.value; };
  const waitFor = async (expression: string) => { const until = Date.now() + 90_000; while (Date.now() < until) { try { if (await evaluate(expression)) return; } catch { /* navigation */ } await new Promise(r => setTimeout(r, 400)); } throw new Error(`Browser timeout: ${expression}`); };
  const navigate = async (path: string) => { await call("Page.navigate", { url: base + path }); await new Promise(r => setTimeout(r, 1000)); await waitFor("document.readyState === 'complete'"); };
  const results: Array<{ slug: string; route: string; status: string }> = [];
  await mkdir("artifacts/task22/screenshots", { recursive: true });
  try {
    await call("Page.enable");
    await call("Network.enable");
    await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });
    await navigate("/admin/information");
    await waitFor("document.body.innerText.includes('Pages')");
    const listResponse = await fetch(base + "/api/v1/admin/information/pages?limit=50", { headers: { Cookie: `next-auth.session-token=${token}` } });
    assert.equal(listResponse.status, 200);
    const firstPage = await listResponse.json() as any;
    const listPayload = firstPage.data ?? firstPage;
    const allItems = [...(listPayload.items ?? [])];
    for (let page = 2; page <= (listPayload.totalPages ?? 1); page++) {
      const next = await fetch(`${base}/api/v1/admin/information/pages?limit=50&page=${page}`, { headers: { Cookie: `next-auth.session-token=${token}` } });
      assert.equal(next.status, 200);
      const body = await next.json() as any;
      allItems.push(...((body.data ?? body).items ?? []));
    }
    const listing = JSON.stringify(allItems);
    for (const doc of selected) assert.ok(listing.includes(doc!.id), `${doc!.slug} absent from unified Pages listing`);
    for (const doc of selected) {
      const path = `/admin/information/editor/${doc!.id}`;
      const previous = doc!.pageLayout!.publishedRevisionId;
      await navigate(path);
      await evaluate(`[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Open saved draft')?.click()`);
      await waitFor("!!document.querySelector('#root_text_title')");
      const title = `Task 2.2 browser ${doc!.slug} ${Date.now()}`;
      await evaluate(`(()=>{const e=document.querySelector('#root_text_title');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(title)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await waitFor("document.body.innerText.includes('Unsaved changes')");
      await evaluate("document.querySelector('.homyz-puck-preview-button').click()");
      await waitFor(`location.pathname.endsWith('/preview') && document.body.innerText.includes(${JSON.stringify(title)})`);
      await navigate(path);
      await waitFor(`document.querySelector('#root_text_title')?.value === ${JSON.stringify(title)}`);
      await call("Page.reload");
      await new Promise(r => setTimeout(r, 1000));
      await waitFor(`document.querySelector('#root_text_title')?.value === ${JSON.stringify(title)}`);
      await evaluate("document.querySelector('.homyz-puck-publish-btn').click()");
      await waitFor("[...document.querySelectorAll('button')].some(b=>b.innerText.trim()==='Publish now' && !b.disabled)");
      await evaluate("[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Publish now').click()");
      await waitFor("document.body.innerText.includes('Published live page')");
      const layout = await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: doc!.id }, include: { revisions: true } });
      assert.ok(layout.publishedRevisionId);
      assert.equal((layout.revisions.find(r => r.id === layout.publishedRevisionId)!.data as any).root.props.title, title);
      if (previous) assert.ok(layout.revisions.some(r => r.id === previous), "Previous published revision must remain recoverable");
      const route = informationDocumentHref(doc!)!;
      await navigate(route);
      await waitFor("!!document.querySelector('.homyz-puck-public-root')");
      const publicHtml = await (await fetch(base + route)).text();
      assert.ok(publicHtml.includes(title), `${doc!.slug}: public HTML must contain the newly published title`);
      for (const width of [390, 768, 1440]) {
        await call("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: width < 600 });
        await new Promise(r => setTimeout(r, 250));
        assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), `${doc!.slug} overflows at ${width}`);
        const screenshot = await call("Page.captureScreenshot", { format: "png" });
        await writeFile(`artifacts/task22/screenshots/${doc!.slug}-${width}.png`, Buffer.from(screenshot.data, "base64"));
      }
      results.push({ slug: doc!.slug, route, status: "browser edit/save/reopen/refresh/preview/publish/public/responsive PASS" });
      console.log(results.at(-1));
    }
    await writeFile("artifacts/task22/browser-results.json", JSON.stringify({ status: "PASS", adminListing: "PASS", viewportWidths: [390, 768, 1440], results }, null, 2));
  } finally { ws.close(); }
}
main().finally(() => prisma.$disconnect());
