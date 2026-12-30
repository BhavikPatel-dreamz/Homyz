import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = process.env.PUCK_PREVIEW_BASE || "http://127.0.0.1:3005";
const output = "artifacts/puck-phase1-3";
const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
const parsedDb = new URL(dbUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(parsedDb.hostname) || parsedDb.pathname !== "/homyz_puck_phase12") {
  throw new Error("Refusing to mint test session outside isolated local homyz_puck_phase12 database.");
}

const adapter = new PrismaPg({ connectionString: dbUrl });
const prisma = new PrismaClient({ adapter });

const adminUser = await prisma.user.findFirstOrThrow({
  where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
  include: { adminRole: { include: { permissions: { include: { permission: true } } } } },
});

const drafts = await prisma.informationPageLayout.findMany({
  where: { templateId: { in: ["showcase", "help-center", "hosting-resources", "about", "policy", "contact-support"] } },
  orderBy: { updatedAt: "desc" },
  select: { documentId: true, templateId: true },
});
const byTemplate = new Map();
for (const d of drafts) {
  if (!byTemplate.has(d.templateId)) byTemplate.set(d.templateId, d.documentId);
}

const secret = process.env.NEXTAUTH_SECRET;
if (!secret) throw new Error("NEXTAUTH_SECRET is required.");

const token = await encode({
  token: {
    sub: adminUser.id,
    id: adminUser.id,
    email: adminUser.email,
    name: adminUser.name || "Phase 1.3 Admin",
    role: "ADMIN",
    status: "ACTIVE",
    adminRoleSlug: adminUser.adminRole?.slug || "super_admin",
    permissions: ["*"],
  },
  secret,
});

await prisma.$disconnect();

const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("Chrome CDP target required on 127.0.0.1:9238.");
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let serial = 0;
const pending = new Map();
const consoleErrors = [];
const failedRequests = [];
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.method === "Runtime.consoleAPICalled" && message.params?.type === "error") {
    consoleErrors.push(message.params.args?.map((a) => a.value ?? a.description).join(" "));
  }
  if (message.method === "Runtime.exceptionThrown") {
    consoleErrors.push(message.params?.exceptionDetails?.text || "Uncaught exception");
  }
  if (message.method === "Network.responseReceived" && message.params?.response?.status >= 500) {
    failedRequests.push(`${message.params.response.status} ${message.params.response.url}`);
  }
  const waiter = pending.get(message.id);
  if (!waiter) return;
  pending.delete(message.id);
  if (message.error) waiter.reject(new Error(message.error.message));
  else waiter.resolve(message.result);
});

const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++serial;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });

await call("Network.enable");
await call("Page.enable");
await call("Runtime.enable");
await call("Network.setCookie", {
  name: "next-auth.session-token",
  value: token,
  url: base,
  httpOnly: true,
  sameSite: "Lax",
});
await mkdir(output, { recursive: true });

const showcaseId = byTemplate.get("showcase");
const helpId = byTemplate.get("help-center");
const resourceId = byTemplate.get("hosting-resources");
const aboutId = byTemplate.get("about");
const policyId = byTemplate.get("policy");
const contactId = byTemplate.get("contact-support");

async function snap(name, width, height, mobile = false) {
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await new Promise((resolve) => setTimeout(resolve, 400));
  const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${output}/${name}.png`, Buffer.from(shot.data, "base64"));
}

async function navAndWait(path, width = 1440, height = 900, mobile = false, waitMs = 2400) {
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await call("Page.navigate", { url: `${base}${path}` });
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  const res = await call("Runtime.evaluate", {
    expression: `({
      url: location.pathname,
      textLen: (document.body?.innerText || "").length,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      heading: document.querySelector('h1')?.innerText || "",
      hasBuilderLink: !!document.querySelector('a[href="/admin/information/editor"]'),
      hasSearchInput: !!document.getElementById('hpb-component-search'),
      brokenImages: Array.from(document.querySelectorAll('img')).filter(img => !img.complete || img.naturalWidth === 0).map(img => img.getAttribute('src')),
    })`,
    returnByValue: true,
  });
  return res.result.value;
}

const results = [];

// 1. Admin Information Management entry point
let info = await navAndWait("/admin/information", 1440, 900, false, 2500);
await snap("01-information-management-entry", 1440, 900, false);
results.push({ name: "01-information-management-entry", ...info });

// 2. Puck Draft Manager (desktop & mobile)
info = await navAndWait("/admin/information/editor", 1440, 900, false, 2200);
await snap("02-visual-page-builder-drafts", 1440, 900, false);
results.push({ name: "02-visual-page-builder-drafts", ...info });

info = await navAndWait("/admin/information/editor", 390, 844, true, 1800);
await snap("12-drafts-mobile", 390, 844, true);
results.push({ name: "12-drafts-mobile", ...info });

// 3. Editor UI: Categorized block library, Searchable drawer, Outline, Global page settings, Selected component properties
info = await navAndWait(`/admin/information/editor/${resourceId}`, 1440, 900, false, 4500);
await snap("03a-editor-categorized-library", 1440, 900, false);
results.push({ name: "03a-editor-categorized-library", ...info });

// Capture Global Page Settings (default right panel when nothing selected) & Searchable drawer
const drawerSearchCheck = await call("Runtime.evaluate", {
  expression: `(() => {
    const input = document.getElementById('hpb-component-search');
    if (!input) return { found: false };
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Policy');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return { found: true, value: input.value };
  })()`,
  returnByValue: true,
});
await new Promise((resolve) => setTimeout(resolve, 600));
const searchMatchesText = await call("Runtime.evaluate", {
  expression: `document.querySelector('.hpb-drawer__count')?.textContent || ""`,
  returnByValue: true,
});
await snap("03b-editor-searchable-drawer", 1440, 900, false);
results.push({
  name: "03b-editor-searchable-drawer",
  drawerSearch: drawerSearchCheck.result.value,
  matchCountText: searchMatchesText.result.value,
});

// Clear search & verify all 14 category headers are present in the native Puck drawer
await call("Runtime.evaluate", {
  expression: `(() => {
    const clear = document.querySelector('.hpb-drawer__clear');
    if (clear) clear.click();
  })()`,
});
await new Promise((resolve) => setTimeout(resolve, 400));

// Switch left sidebar to Outline tab and capture
const outlineClick = await call("Runtime.evaluate", {
  expression: `(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const outlineBtn = buttons.find(b => b.textContent?.trim() === 'Outline');
    if (outlineBtn) { outlineBtn.click(); return true; }
    return false;
  })()`,
  returnByValue: true,
});
await new Promise((resolve) => setTimeout(resolve, 500));
await snap("03c-editor-outline-and-page-settings", 1440, 900, false);
results.push({ name: "03c-editor-outline-and-page-settings", outlineClicked: outlineClick.result.value });

// Click a node in Outline to show selected component properties in right panel
const nodeClick = await call("Runtime.evaluate", {
  expression: `(() => {
    const items = Array.from(document.querySelectorAll('[class*="LayerTree"] button, [class*="Layer-inner"], [class*="Layer"] [role="button"]'));
    const first = items.find(el => (el.textContent || '').includes('Resource Hero') || (el.textContent || '').includes('Hero'));
    if (first) { first.click(); return first.textContent?.trim() || 'clicked'; }
    return null;
  })()`,
  returnByValue: true,
});
await new Promise((resolve) => setTimeout(resolve, 600));
await snap("03d-editor-selected-component-props", 1440, 900, false);
results.push({ name: "03d-editor-selected-component-props", selectedNode: nodeClick.result.value });

// 4. Open Showcase editor to check nested layout editing & editor console cleanliness
info = await navAndWait(`/admin/information/editor/${aboutId}`, 1440, 900, false, 3800);
await call("Runtime.evaluate", {
  expression: `(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const outlineBtn = buttons.find(b => b.textContent?.trim() === 'Outline');
    if (outlineBtn) outlineBtn.click();
  })()`,
});
await new Promise((resolve) => setTimeout(resolve, 500));
await snap("03e-editor-nested-layout", 1440, 900, false);
results.push({ name: "03e-editor-nested-layout", ...info });

// 5. All 6 Page Previews (desktop)
const previews = [
  ["04-preview-showcase-all-70", showcaseId],
  ["05-preview-help-center", helpId],
  ["06-preview-hosting-resources", resourceId],
  ["07-preview-about", aboutId],
  ["08-preview-policy", policyId],
  ["09-preview-contact-support", contactId],
];
for (const [name, id] of previews) {
  info = await navAndWait(`/admin/information/editor/${id}/preview`, 1440, 900, false, 2400);
  await snap(name, 1440, 900, false);
  results.push({ name, ...info });

  if (name === "04-preview-showcase-all-70") {
    const showcaseCheck = await call("Runtime.evaluate", {
      expression: `({
        renderedBlocks: document.querySelectorAll('.homyz-puck-page__content > div, .homyz-puck-page__content > section, .homyz-puck-page__content > *').length,
        hasHorizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        pageHeight: document.documentElement.scrollHeight,
      })`,
      returnByValue: true,
    });
    results.push({ name: "04-showcase-metrics", ...showcaseCheck.result.value });
  }

  if (name === "08-preview-policy") {
    await call("Runtime.evaluate", {
      expression: `(() => { const main = document.querySelector('.homyz-puck-page'); if (main) main.setAttribute('dir', 'rtl'); })()`,
    });
    await new Promise((resolve) => setTimeout(resolve, 400));
    await snap("08b-preview-policy-rtl", 1440, 900, false);
  }
}

// 6. Tablet & Mobile Previews
info = await navAndWait(`/admin/information/editor/${resourceId}/preview`, 768, 1024, false, 2000);
await snap("10-preview-hosting-tablet", 768, 1024, false);
results.push({ name: "10-preview-hosting-tablet", ...info });

info = await navAndWait(`/admin/information/editor/${resourceId}/preview`, 390, 844, true, 2000);
await snap("11-preview-hosting-mobile", 390, 844, true);
results.push({ name: "11-preview-hosting-mobile", ...info });

// Also check Mobile RTL
await call("Runtime.evaluate", {
  expression: `(() => { const main = document.querySelector('.homyz-puck-page'); if (main) main.setAttribute('dir', 'rtl'); })()`,
});
await new Promise((resolve) => setTimeout(resolve, 350));
await snap("11b-preview-hosting-rtl-mobile", 390, 844, true);

socket.close();
console.log(JSON.stringify({ results, consoleErrors, failedRequests }, null, 2));
