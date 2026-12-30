import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = "http://127.0.0.1:3005";
const output = "artifacts/puck-phase1-4-1";
const dbUrl = "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
const secret = process.env.NEXTAUTH_SECRET;
if (!secret) throw new Error("NEXTAUTH_SECRET is required.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
const adminUser = await prisma.user.findFirstOrThrow({
  where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
  include: { adminRole: true },
});
const resource = await prisma.informationPageLayout.findFirstOrThrow({
  where: { templateId: "hosting-resources" },
  orderBy: { updatedAt: "desc" },
});
const token = await encode({
  token: {
    sub: adminUser.id, id: adminUser.id, email: adminUser.email, name: "Admin",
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
const mediaRequests = [];
socket.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.consoleAPICalled" && m.params?.type === "error") {
    consoleErrors.push(m.params.args?.map((a) => a.value ?? a.description).join(" "));
  }
  if (m.method === "Network.responseReceived" && m.params?.response?.url?.includes("127.0.0.1:4014/uploads/")) {
    mediaRequests.push({
      url: m.params.response.url.split("/").pop(),
      mime: m.params.response.mimeType,
      status: m.params.response.status,
      contentLength: Number(m.params.response.headers?.["content-length"] || m.params.response.headers?.["Content-Length"] || 0),
    });
  }
  const w = pending.get(m.id);
  if (!w) return;
  pending.delete(m.id);
  if (m.error) w.reject(new Error(m.error.message)); else w.resolve(m.result);
});

const call = (method, params = {}) => new Promise((res, rej) => { const id = ++serial; pending.set(id, { resolve: res, reject: rej }); socket.send(JSON.stringify({ id, method, params })); });
const evalJs = async (expression) => (await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  await call("Network.enable");
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });
  await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await mkdir(output, { recursive: true });

  // 1. Media Library grid
  mediaRequests.length = 0;
  await call("Page.navigate", { url: `${base}/admin/cms/media` });
  await evalJs(`(async () => { const t0 = Date.now(); while (Date.now() - t0 < 12000) { if (document.querySelector('h1')?.innerText?.includes('Media')) return true; await new Promise(r => setTimeout(r, 250)); } return false; })()`);
  await sleep(1000);
  const libraryStats = await evalJs(`({
    badges: Array.from(document.querySelectorAll('button[title*="reference"], span')).map(el => (el.innerText || '').trim()).filter(t => /active|rev|Unused/.test(t)),
    imgSrcs: Array.from(document.querySelectorAll('img')).map(i => i.getAttribute('src') || ''),
    broken: Array.from(document.querySelectorAll('img')).filter(i => !i.complete || i.naturalWidth === 0).length,
    svgContain: Array.from(document.querySelectorAll('img')).filter(i => (i.getAttribute('src') || '').endsWith('.svg')).map(i => getComputedStyle(i).objectFit),
  })`);
  const totalBytesLibrary = mediaRequests.reduce((sum, r) => sum + r.contentLength, 0);
  const shot1 = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${output}/01-cms-media-library-accurate-badges.png`, Buffer.from(shot1.data, "base64"));

  // 2. Puck Editor -> Resource Hero -> Open Media Picker modal
  mediaRequests.length = 0;
  await call("Page.navigate", { url: `${base}/admin/information/editor/${resource.documentId}` });
  await sleep(3000);
  await evalJs(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => /open saved draft/i.test(x.innerText || '')); if (b) b.click(); })()`);
  await evalJs(`(async () => { const t0 = Date.now(); while (Date.now() - t0 < 12000) { if (document.getElementById('hpb-component-search') && document.querySelector('iframe')?.contentDocument?.querySelector('[data-puck-component]')) return true; await new Promise(r => setTimeout(r, 300)); } return false; })()`);
  await sleep(500);
  await evalJs(`(() => { const outline = Array.from(document.querySelectorAll('button, [role="tab"], div')).find(el => (el.innerText || '').trim() === 'Outline' && el.getBoundingClientRect().left < 80); if (outline) outline.click(); })()`);
  await sleep(400);
  await evalJs(`(() => { const btn = Array.from(document.querySelectorAll('[class*="Layer-clickable"], [class*="Layer-name"]')).find(b => /Resource Hero/i.test(b.innerText || '')); if (btn) btn.click(); })()`);
  await sleep(700);
  await evalJs(`document.querySelector('.hpb-media-field__btn.is-primary')?.click()`);
  await evalJs(`(async () => { const t0 = Date.now(); while (Date.now() - t0 < 8000) { if (document.querySelectorAll('.hpb-media-modal__card').length > 0) return true; await new Promise(r => setTimeout(r, 200)); } return false; })()`);
  await sleep(800);
  const modalStats = await evalJs(`({
    thumbSrcs: Array.from(document.querySelectorAll('.hpb-media-modal__thumb img')).map(i => i.getAttribute('src') || ''),
    inspectorSrc: document.querySelector('.hpb-media-modal__preview img')?.getAttribute('src') || '',
    svgFit: Array.from(document.querySelectorAll('.hpb-media-modal__thumb img')).filter(i => (i.getAttribute('src') || '').endsWith('.svg')).map(i => getComputedStyle(i).objectFit),
    broken: Array.from(document.querySelectorAll('.hpb-media-modal img')).filter(i => !i.complete || i.naturalWidth === 0).length,
  })`);
  const shot2 = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${output}/02-media-picker-modal-contain-and-webp.png`, Buffer.from(shot2.data, "base64"));

  console.log(JSON.stringify({
    libraryStats,
    libraryMediaBytes: totalBytesLibrary,
    libraryMediaKB: +(totalBytesLibrary / 1024).toFixed(1),
    libraryRequests: mediaRequests.length,
    modalStats,
    consoleErrors,
  }, null, 2));
} finally {
  socket.close();
}

