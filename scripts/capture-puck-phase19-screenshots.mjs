import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = "http://127.0.0.1:3005";
const out18 = "artifacts/puck-phase1-8";
const out19 = "artifacts/puck-phase1-9";
const dbUrl = "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
const secret = process.env.NEXTAUTH_SECRET;
if (!secret) throw new Error("NEXTAUTH_SECRET is required.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
const adminUser = await prisma.user.findFirstOrThrow({
  where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
  include: { adminRole: true },
});
const globalSec = await prisma.puckReusableItem.findFirstOrThrow({
  where: { slug: "global-contact-support-cta" },
});
const resource = await prisma.informationPageLayout.findFirstOrThrow({
  where: { templateId: "hosting-resources" },
  orderBy: { updatedAt: "desc" },
});
const fixtureDocId = "cmxyhb8u5000jcnasrh890mt1";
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
async function snap(dir, name, width = 1440, height = 900) {
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${dir}/${name}.png`, Buffer.from(shot.data, "base64"));
}

try {
  await mkdir(out18, { recursive: true });
  await mkdir(out19, { recursive: true });

  // Unauthenticated security probe across Phase 1.7 + 1.8 + 1.6 APIs
  const unauthChecks = {
    pageLayouts: (await fetch(`${base}/api/v1/admin/information/page-layouts`)).status,
    pageSettings: (await fetch(`${base}/api/v1/admin/information/page-settings`)).status,
    reusableList: (await fetch(`${base}/api/v1/admin/information/reusable`)).status,
    lifecyclePost: (await fetch(`${base}/api/v1/admin/information/page-layouts/${resource.documentId}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "publish" }),
    })).status,
    publicFixtureEn: (await fetch(`${base}/puck-public-fixture/${fixtureDocId}?locale=en`)).status,
    publicFixtureAr: (await fetch(`${base}/puck-public-fixture/${fixtureDocId}?locale=ar`)).status,
  };

  await call("Network.enable");
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });

  // 1. Re-capture STYLED Global Section Editor + Publish Impact modal (Phase 1.8)
  await call("Page.navigate", { url: `${base}/admin/information/reusable/${globalSec.id}` });
  await sleep(3200);
  await snap(out18, "04-global-section-editor");
  await snap(out19, "01-styled-global-section-editor");
  await evalJs(`document.querySelector('.homyz-puck-publish-btn')?.click()`);
  await sleep(600);
  await snap(out18, "05-publish-impact-modal");
  await snap(out19, "02-styled-publish-impact-modal");
  await evalJs(`document.querySelector('.hpb-lc-close')?.click()`);

  // 2. Desktop, Tablet, Mobile & Arabic RTL preview matrix
  await call("Page.navigate", { url: `${base}/admin/information/editor/${resource.documentId}/preview` });
  await sleep(2400);
  await snap(out19, "03-preview-desktop-1440", 1440, 900);

  await evalJs(`Array.from(document.querySelectorAll('.hpb-preview-controls button')).find(b => b.innerText.trim() === 'Tablet')?.click()`);
  await sleep(500);
  await snap(out19, "04-preview-tablet-768", 1440, 900);

  await evalJs(`Array.from(document.querySelectorAll('.hpb-preview-controls button')).find(b => b.innerText.trim() === 'Mobile')?.click()`);
  await evalJs(`Array.from(document.querySelectorAll('.hpb-preview-controls button')).find(b => /EN|AR/.test(b.innerText))?.click()`);
  await sleep(500);
  await snap(out19, "05-preview-mobile-arabic-rtl", 1440, 900);

  // 3. Public Fixture check (zero admin chrome!)
  await call("Page.navigate", { url: `${base}/puck-public-fixture/${fixtureDocId}?locale=en` });
  await sleep(2000);
  const publicDir = await evalJs(`document.querySelector('.homyz-puck-public-root')?.getAttribute('dir')`);
  const hasAdminChrome = await evalJs(`!!document.querySelector('.homyz-puck-workspace__bar, .hpb-global-section__bar')`);
  await snap(out19, "06-public-fixture-clean", 1440, 900);

  // 4. Drafts list + Templates link verification
  await call("Page.navigate", { url: `${base}/admin/information/editor` });
  await sleep(2200);
  await snap(out19, "07-drafts-hub-with-reusable-link", 1440, 900);

  console.log(JSON.stringify({
    unauthChecks,
    publicDir,
    hasAdminChromeOnPublic: hasAdminChrome,
    consoleErrors,
    failedRequests,
  }, null, 2));
} finally {
  socket.close();
}

