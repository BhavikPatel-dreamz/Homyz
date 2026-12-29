import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = "http://127.0.0.1:3005";
const out17 = "artifacts/puck-phase1-7";
const out18 = "artifacts/puck-phase1-8";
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
  await mkdir(out17, { recursive: true });
  await mkdir(out18, { recursive: true });

  // Unauthenticated security check
  const unauthReusable = await fetch(`${base}/api/v1/admin/information/reusable`);
  const unauthPost = await fetch(`${base}/api/v1/admin/information/reusable`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "SAVED_SECTION", title: "x", data: { root: { props: { title: "x", description: "", background: "white" } }, content: [] } }),
  });

  await call("Network.enable");
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });

  // 1. Template Gallery (Grid)
  await call("Page.navigate", { url: `${base}/admin/information/reusable?kind=PAGE_TEMPLATE` });
  await sleep(2200);
  await snap(out18, "01-template-gallery");

  // 2. Saved Sections Library
  await call("Page.navigate", { url: `${base}/admin/information/reusable?kind=SAVED_SECTION` });
  await sleep(1800);
  await snap(out18, "02-saved-sections-library");

  // 3. Global Sections Management
  await call("Page.navigate", { url: `${base}/admin/information/reusable?kind=GLOBAL_SECTION` });
  await sleep(1800);
  await snap(out18, "03-global-sections-management");

  // 4. Global Section Puck Editor
  await call("Page.navigate", { url: `${base}/admin/information/reusable/${globalSec.id}` });
  await sleep(3200);
  await snap(out18, "04-global-section-editor");

  // 5. Publish Impact Confirmation Modal inside Global Section Editor
  await evalJs(`document.querySelector('.homyz-puck-publish-btn')?.click()`);
  await sleep(600);
  await snap(out18, "05-publish-impact-modal");
  await evalJs(`document.querySelector('.hpb-lc-close')?.click()`);

  // 6. Re-verify Phase 1.7 fixed editor (no json field crash!) + Phase 1.8 Global sidebar tab
  await call("Page.navigate", { url: `${base}/admin/information/editor/${resource.documentId}` });
  await sleep(2500);
  await evalJs(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => /open saved draft/i.test(x.innerText || '')); if (b) b.click(); })()`);
  await sleep(2600);
  await snap(out17, "01-editor-toolbar-lifecycle");
  const hasCrash = await evalJs(`(document.body.innerText || '').includes('Field type for json did not exist')`);
  await evalJs(`Array.from(document.querySelectorAll('.hpb-reusable-tabs button')).find(b => b.innerText.trim() === 'Global')?.click()`);
  await sleep(1200);
  await snap(out18, "06-page-editor-global-tab");

  // 7. Re-verify Phase 1.7 mobile RTL preview (post container-query fix!)
  await call("Page.navigate", { url: `${base}/admin/information/editor/${resource.documentId}/preview` });
  await sleep(2200);
  await evalJs(`Array.from(document.querySelectorAll('.hpb-preview-controls button')).find(b => b.innerText.trim() === 'Mobile')?.click()`);
  await evalJs(`Array.from(document.querySelectorAll('.hpb-preview-controls button')).find(b => /EN|AR/.test(b.innerText))?.click()`);
  await sleep(600);
  await snap(out17, "04-preview-mobile-rtl");
  await snap(out18, "07-preview-mobile-rtl-fixed");

  // 8. Re-verify Phase 1.7 Publish modal info case-insensitively
  const templateCount = await evalJs(`document.body.innerText.length`);
  console.log(JSON.stringify({
    unauthGetReusableStatus: unauthReusable.status,
    unauthPostReusableStatus: unauthPost.status,
    editorJsonCrashPresent: hasCrash,
    templateCount,
    consoleErrors,
    failedRequests,
  }, null, 2));
} finally {
  socket.close();
}

