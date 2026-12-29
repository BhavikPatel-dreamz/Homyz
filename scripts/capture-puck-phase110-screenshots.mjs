import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = "http://127.0.0.1:3005";
const out = "artifacts/puck-phase1-10";
const dbUrl = "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
const secret = process.env.NEXTAUTH_SECRET;
if (!secret) throw new Error("NEXTAUTH_SECRET is required.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
const adminUser = await prisma.user.findFirstOrThrow({
  where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
  include: { adminRole: true },
});
const legacyDoc = await prisma.informationDocument.findFirstOrThrow({
  where: { pageLayout: { is: null } },
  orderBy: { updatedAt: "desc" },
});
const puckDoc = await prisma.informationPageLayout.findFirstOrThrow({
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
  await sleep(500);
  const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${out}/${name}.png`, Buffer.from(shot.data, "base64"));
}

try {
  await mkdir(out, { recursive: true });
  const unauthPagesApi = (await fetch(`${base}/api/v1/admin/information/pages`)).status;

  await call("Network.enable");
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });

  // 1. Unified Pages List
  await call("Page.navigate", { url: `${base}/admin/information` });
  await sleep(2400);
  await snap("01-unified-pages-list");

  // 2. Add New Page modal (Blank + Templates)
  await evalJs(`Array.from(document.querySelectorAll('button')).find(b => /add new page/i.test(b.innerText || ''))?.click()`);
  await sleep(1000);
  await snap("02-add-new-page-modal");
  await evalJs(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === 'Cancel')?.click()`);

  // 3. Safe migration-readiness screen for legacy doc
  await call("Page.navigate", { url: `${base}/admin/information/editor/${legacyDoc.id}` });
  await sleep(1800);
  await snap("03-legacy-page-safe-guard");

  // 4. Redirect check: /admin/information/editor -> /admin/information
  await call("Page.navigate", { url: `${base}/admin/information/editor` });
  await sleep(1600);
  const redirectedUrl = await evalJs(`window.location.pathname`);

  // 5. Direct Puck editor for visual page with simplified "← Pages" button
  await call("Page.navigate", { url: `${base}/admin/information/editor/${puckDoc.documentId}` });
  await sleep(2500);
  await evalJs(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => /open saved draft/i.test(x.innerText || '')); if (b) b.click(); })()`);
  await sleep(2400);
  await snap("04-simplified-editor-toolbar");

  console.log(JSON.stringify({
    unauthPagesApi,
    redirectedUrl,
    legacyDocId: legacyDoc.id,
    consoleErrors,
    failedRequests,
  }, null, 2));
} finally {
  socket.close();
}

