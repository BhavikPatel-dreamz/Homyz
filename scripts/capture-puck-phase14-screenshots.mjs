import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = process.env.PUCK_PREVIEW_BASE || "http://127.0.0.1:3005";
const output = "artifacts/puck-phase1-4";
const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
if (!dbUrl.includes("127.0.0.1:5439/homyz_puck_phase12")) {
  throw new Error("Refusing to run outside isolated local homyz_puck_phase12 DB.");
}

const secret = process.env.NEXTAUTH_SECRET;
if (!secret) throw new Error("NEXTAUTH_SECRET is required.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
const adminUser = await prisma.user.findFirstOrThrow({
  where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
  include: { adminRole: true },
});
const drafts = await prisma.informationPageLayout.findMany({
  where: { templateId: { in: ["showcase", "hosting-resources", "about"] } },
  orderBy: { updatedAt: "desc" },
  select: { documentId: true, templateId: true },
});
const byTemplate = new Map();
for (const d of drafts) {
  if (!byTemplate.has(d.templateId)) byTemplate.set(d.templateId, d.documentId);
}
const token = await encode({
  token: {
    sub: adminUser.id, id: adminUser.id, email: adminUser.email, name: adminUser.name || "Admin",
    role: "ADMIN", status: "ACTIVE", adminRoleSlug: adminUser.adminRole?.slug || "super_admin", permissions: ["*"],
  },
  secret,
});
await prisma.$disconnect();

const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find((i) => i.type === "page");
if (!target) throw new Error("Chrome CDP target required on 127.0.0.1:9238.");
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { socket.addEventListener("open", res, { once: true }); socket.addEventListener("error", rej, { once: true }); });

let serial = 0;
const pending = new Map();
const consoleErrors = [];
const failedRequests = [];
socket.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.consoleAPICalled" && m.params?.type === "error") {
    consoleErrors.push(m.params.args?.map((a) => a.value ?? a.description).join(" "));
  }
  if (m.method === "Runtime.exceptionThrown") {
    consoleErrors.push(m.params?.exceptionDetails?.text || "Uncaught exception");
  }
  if (m.method === "Network.responseReceived" && m.params?.response?.status >= 500) {
    failedRequests.push(`${m.params.response.status} ${m.params.response.url}`);
  }
  const w = pending.get(m.id);
  if (!w) return;
  pending.delete(m.id);
  if (m.error) w.reject(new Error(m.error.message)); else w.resolve(m.result);
});

const call = (method, params = {}) => new Promise((res, rej) => { const id = ++serial; pending.set(id, { resolve: res, reject: rej }); socket.send(JSON.stringify({ id, method, params })); });
const evalJs = async (expression) => (await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function snap(name, width = 1440, height = 900, mobile = false) {
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await sleep(350);
  const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${output}/${name}.png`, Buffer.from(shot.data, "base64"));
}
async function nav(path, waitMs = 3000, width = 1440, height = 900, mobile = false) {
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await call("Page.navigate", { url: `${base}${path}` });
  await sleep(waitMs);
}

try {
  await call("Network.enable");
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });
  await mkdir(output, { recursive: true });

  const report = {};
  const resourceId = byTemplate.get("hosting-resources");
  const aboutId = byTemplate.get("about");
  const showcaseId = byTemplate.get("showcase");

  // 1. Centralized CMS Media Library
  await nav("/admin/cms/media", 1500);
  await evalJs(`(async () => {
    const start = Date.now();
    while (Date.now() - start < 10000) {
      if (document.querySelector('h1')?.innerText?.includes('Media')) return true;
      await new Promise(r => setTimeout(r, 250));
    }
    return false;
  })()`);
  await sleep(600);
  await snap("01-cms-media-library");
  report.mediaLibrary = await evalJs(`({
    heading: document.querySelector('h1')?.innerText || '',
    imagesCount: document.querySelectorAll('img').length,
    brokenImages: Array.from(document.querySelectorAll('img')).filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src),
    hasStatusFilter: (document.body.innerText || '').includes('Archived'),
    hasSvgFilter: (document.body.innerText || '').includes('SVG'),
  })`);

  // 2. Editor with Resource Hero selected -> shows inline Media Picker field
  await nav(`/admin/information/editor/${resourceId}`, 4500);
  // Check Legacy label in sidebar
  report.legacyLabel = await evalJs(`(document.body.innerText || '').includes('LEGACY (PHASE 1.1/1.2)') || (document.body.innerText || '').includes('Legacy (Phase 1.1/1.2)')`);

  // Select Resource Hero inside iframe
  await evalJs(`document.querySelector('iframe')?.contentDocument?.querySelector('[data-puck-component]')?.click()`);
  await sleep(800);
  await snap("02-editor-media-field");
  report.mediaFieldVisible = await evalJs(`!!document.querySelector('.hpb-media-field')`);

  // 3. Open Universal Media Picker Modal
  const opened = await evalJs(`(() => {
    const btn = document.querySelector('.hpb-media-field__btn.is-primary');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  await sleep(1600);
  await snap("03-editor-media-picker-modal");
  report.modalOpened = opened;
  report.modalStats = await evalJs(`({
    cards: document.querySelectorAll('.hpb-media-modal__card').length,
    brokenThumbs: Array.from(document.querySelectorAll('.hpb-media-modal img')).filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src),
    inspectorVisible: !!document.querySelector('.hpb-media-modal__meta'),
    uploadButtonVisible: (document.querySelector('.hpb-media-modal__toolbar')?.innerText || '').includes('Upload image'),
  })`);

  // Live pick test: pick a different asset inside modal, confirm canvas updates immediately without saving!
  const pickTest = await evalJs(`(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const iframe = document.querySelector('iframe');
    const beforeSrc = iframe?.contentDocument?.querySelector('.hpb-resource-hero__media img')?.getAttribute('src') || '';
    const cards = Array.from(document.querySelectorAll('.hpb-media-modal__card'));
    const other = cards.find(c => !c.classList.contains('is-current') && !(c.innerText || '').includes('Logo'));
    if (!other) return { ok: false, reason: 'no alternate card' };
    other.click();
    await sleep(300);
    const useBtn = Array.from(document.querySelectorAll('.hpb-media-modal__actions button')).find(b => /use selected/i.test(b.innerText || ''));
    if (!useBtn) return { ok: false, reason: 'no use button' };
    useBtn.click();
    await sleep(700);
    const afterSrc = iframe?.contentDocument?.querySelector('.hpb-resource-hero__media img')?.getAttribute('src') || '';
    return { ok: beforeSrc !== afterSrc && afterSrc.length > 0, beforeSrc, afterSrc, modalClosed: !document.querySelector('.hpb-media-modal') };
  })()`);
  report.livePickTest = pickTest;

  // 4. Updated Previews (Hosting Resources desktop + mobile, Showcase SVG logo, About Homyz)
  await nav(`/admin/information/editor/${resourceId}/preview`, 2400);
  await snap("04-preview-hosting-resources");
  report.hostingPreview = await evalJs(`({
    brokenImages: Array.from(document.querySelectorAll('img')).filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src),
    usesIsolatedMediaServer: Array.from(document.querySelectorAll('img')).some(i => i.src.includes('127.0.0.1:4014')),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  })`);

  await nav(`/admin/information/editor/${resourceId}/preview`, 1800, 390, 844, true);
  await snap("05-preview-hosting-mobile", 390, 844, true);
  report.hostingMobileOverflow = await evalJs(`document.documentElement.scrollWidth > document.documentElement.clientWidth`);

  await nav(`/admin/information/editor/${showcaseId}/preview`, 2500);
  await snap("06-preview-showcase-logo");
  report.showcasePreview = await evalJs(`({
    totalImages: document.querySelectorAll('img').length,
    brokenImages: Array.from(document.querySelectorAll('img')).filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src),
    hasSvgLogo: Array.from(document.querySelectorAll('img')).some(i => i.src.endsWith('.svg')),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  })`);

  await nav(`/admin/information/editor/${aboutId}/preview`, 2200);
  await snap("07-preview-about");
  report.aboutPreview = await evalJs(`({
    brokenImages: Array.from(document.querySelectorAll('img')).filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src),
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  })`);

  console.log(JSON.stringify({ report, consoleErrors, failedRequests }, null, 2));
} finally {
  socket.close();
}

