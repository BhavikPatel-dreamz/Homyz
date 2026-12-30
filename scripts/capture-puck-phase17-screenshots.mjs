import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = "http://127.0.0.1:3005";
const output = "artifacts/puck-phase1-7";
const dbUrl = "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
const secret = process.env.NEXTAUTH_SECRET;
if (!secret) throw new Error("NEXTAUTH_SECRET is required.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
const adminUser = await prisma.user.findFirstOrThrow({
  where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
  include: { adminRole: true },
});
const fixtureDocId = "cmxyhb8u5000jcnasrh890mt1";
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

let serial = 0; const pending = new Map();
const consoleErrors = [];
const failedRequests = [];
socket.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.method === "Runtime.consoleAPICalled" && m.params?.type === "error") {
    consoleErrors.push(m.params.args?.map((a) => a.value ?? a.description).join(" "));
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
async function snap(name, width = 1440, height = 900) {
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(450);
  const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${output}/${name}.png`, Buffer.from(shot.data, "base64"));
}

try {
  await mkdir(output, { recursive: true });

  // 0. Unauthenticated admin API security check (BEFORE setting cookie!)
  const unauthApi = await fetch(`${base}/api/v1/admin/information/page-layouts/${resource.documentId}/lifecycle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "publish" }),
  });

  // 0b. Public fixture HTTP status & metadata check (UNAUTHENTICATED — must be 200!)
  const pubResEn = await fetch(`${base}/puck-public-fixture/${fixtureDocId}?locale=en`);
  const pubHtmlEn = await pubResEn.text();
  const pubResAr = await fetch(`${base}/puck-public-fixture/${fixtureDocId}?locale=ar`);
  const pubHtmlAr = await pubResAr.text();

  await call("Network.enable");
  await call("Page.enable");
  await call("Runtime.enable");

  // 1. Public fixture screenshot (unauthenticated!)
  await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await call("Page.navigate", { url: `${base}/puck-public-fixture/${fixtureDocId}?locale=en` });
  await sleep(2500);
  await snap("05-public-fixture-http-200");

  // Now set authenticated admin cookie
  await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });

  // 2. Editor toolbar with Publish button
  await call("Page.navigate", { url: `${base}/admin/information/editor/${resource.documentId}` });
  await sleep(2500);
  await evalJs(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => /open saved draft/i.test(x.innerText || '')); if (b) b.click(); })()`);
  await evalJs(`(async () => { const t0 = Date.now(); while (Date.now() - t0 < 15000) { if (document.querySelector('.homyz-puck-publish-btn')) return true; await new Promise(r => setTimeout(r, 300)); } return false; })()`);
  await sleep(1000);
  await snap("01-editor-toolbar-lifecycle");

  // 3. Open Publish & Lifecycle modal
  await evalJs(`document.querySelector('.homyz-puck-publish-btn')?.click()`);
  await evalJs(`(async () => { const t0 = Date.now(); while (Date.now() - t0 < 8000) { if (document.querySelector('.hpb-lc-status-card')) return true; await new Promise(r => setTimeout(r, 200)); } return false; })()`);
  await sleep(600);
  await snap("02-publish-lifecycle-modal");
  const modalInfo = await evalJs(`({
    hasValidation: /pre-publish validation/i.test(document.querySelector('.hpb-lc-modal')?.innerText || ''),
    hasSchedule: /schedule publication/i.test(document.querySelector('.hpb-lc-modal')?.innerText || ''),
  })`);
  await evalJs(`document.querySelector('.hpb-lc-close')?.click()`);
  await sleep(400);

  // 4. Open Revision History drawer & click Compare
  await evalJs(`Array.from(document.querySelectorAll('button')).find(b => (b.innerText || '').trim() === 'History')?.click()`);
  await evalJs(`(async () => { const t0 = Date.now(); while (Date.now() - t0 < 8000) { if (document.querySelectorAll('.hpb-rev-item').length > 0) return true; await new Promise(r => setTimeout(r, 200)); } return false; })()`);
  await sleep(500);
  await evalJs(`Array.from(document.querySelectorAll('.hpb-rev-compare-bar button')).find(b => /compare/i.test(b.innerText || ''))?.click()`);
  await sleep(800);
  await snap("03-revision-history-and-compare");
  const historyInfo = await evalJs(`({
    revisionsShown: document.querySelectorAll('.hpb-rev-item').length,
    diffVisible: !!document.querySelector('.hpb-rev-diff'),
  })`);

  // 5. Upgraded Preview screen (Mobile + Arabic RTL!)
  await call("Page.navigate", { url: `${base}/admin/information/editor/${resource.documentId}/preview` });
  await sleep(2500);
  await evalJs(`Array.from(document.querySelectorAll('.hpb-preview-controls button')).find(b => b.innerText.trim() === 'Mobile')?.click()`);
  await evalJs(`Array.from(document.querySelectorAll('.hpb-preview-controls button')).find(b => /EN|AR/.test(b.innerText))?.click()`);
  await sleep(600);
  await snap("04-preview-mobile-rtl");

  console.log(JSON.stringify({
    unauthPublishApiStatus: unauthApi.status,
    publicFixtureEnStatus: pubResEn.status,
    publicFixtureEnHasTitle: pubHtmlEn.includes("<title>"),
    publicFixtureEnHasHreflang: pubHtmlEn.includes("hreflang") || pubHtmlEn.includes("alternate"),
    publicFixtureArStatus: pubResAr.status,
    publicFixtureArHasRtl: pubHtmlAr.includes("rtl"),
    modalInfo,
    historyInfo,
    consoleErrors,
    failedRequests,
  }, null, 2));
} finally {
  socket.close();
}

