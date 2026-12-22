import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = process.env.PUCK_PREVIEW_BASE || "http://127.0.0.1:3005";
const output = "artifacts/puck-phase1-3";
const dbUrl =
  process.env.DATABASE_URL ||
  "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
const parsedDb = new URL(dbUrl);
if (
  !["localhost", "127.0.0.1", "::1"].includes(parsedDb.hostname) ||
  parsedDb.pathname !== "/homyz_puck_phase12"
) {
  throw new Error("Refusing to run interactive test outside isolated local homyz_puck_phase12 database.");
}

const secret = process.env.NEXTAUTH_SECRET;
if (!secret) throw new Error("NEXTAUTH_SECRET is required.");

const adapter = new PrismaPg({ connectionString: dbUrl });
const prisma = new PrismaClient({ adapter });

const adminUser = await prisma.user.findFirstOrThrow({
  where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
  include: { adminRole: { include: { permissions: { include: { permission: true } } } } },
});

const drafts = await prisma.informationPageLayout.findMany({
  where: { templateId: { in: ["hosting-resources", "about", "showcase"] } },
  orderBy: { updatedAt: "desc" },
  select: { documentId: true, templateId: true },
});
const byTemplate = new Map();
for (const d of drafts) {
  if (!byTemplate.has(d.templateId)) byTemplate.set(d.templateId, d.documentId);
}
const resourceId = byTemplate.get("hosting-resources");
const aboutId = byTemplate.get("about");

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
const consoleWarnings = [];
const failedRequests = [];

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.method === "Runtime.consoleAPICalled") {
    const text = message.params?.args?.map((a) => a.value ?? a.description).join(" ") || "";
    if (message.params?.type === "error") consoleErrors.push(text);
    if (message.params?.type === "warning") consoleWarnings.push(text);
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

const evalJs = async (expression) => {
  const res = await call("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  return res.result?.value;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function snap(name, width = 1440, height = 900) {
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(350);
  const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${output}/${name}.png`, Buffer.from(shot.data, "base64"));
}

async function nav(path, waitMs = 3000) {
  await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await call("Page.navigate", { url: `${base}${path}` });
  await sleep(waitMs);
}

const createdScratchIds = [];

try {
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

  const report = {};

  // 1. Re-capture Information Management entry point waiting for overview load
  await nav("/admin/information", 5000);
  await snap("01-information-management-entry");
  report.infoEntry = await evalJs(`({
    hasBuilderButton: !!document.querySelector('a[href="/admin/information/editor"]'),
    loadingRemaining: (document.body.innerText || "").includes("Loading…") || (document.body.innerText || "").includes("Loading..."),
  })`);

  // 2. Re-capture Visual Page Builder drafts list (verify fixed template labels!)
  await nav("/admin/information/editor", 2500);
  await snap("02-visual-page-builder-drafts");
  report.draftsTemplateLabels = await evalJs(`Array.from(document.querySelectorAll('table tbody tr')).slice(0, 8).map(tr => tr.innerText.replace(/\\s+/g, ' ').trim())`);

  // 3. Open Hosting Resources editor, check Policy search (should now match 5+ Policy/Policies blocks)
  await nav(`/admin/information/editor/${resourceId}`, 4500);
  const searchCheck = await evalJs(`(() => {
    const input = document.getElementById('hpb-component-search');
    if (!input) return { found: false };
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Policy');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return { found: true };
  })()`);
  await sleep(600);
  const policyResults = await evalJs(`({
    countText: document.querySelector('.hpb-drawer__count')?.textContent?.trim() || '',
    items: Array.from(document.querySelectorAll('.hpb-drawer__results [class*="DrawerItem"], .hpb-drawer__results [data-rfd-draggable-id], .hpb-drawer__results [draggable]')).map(el => el.textContent?.trim()).filter(Boolean),
    rawText: document.querySelector('.hpb-drawer__results')?.innerText?.replace(/\\s+/g, ' ').trim() || '',
  })`);
  await snap("03b-editor-searchable-drawer");
  report.policySearch = { ...searchCheck, ...policyResults };

  // Clear search
  await evalJs(`document.querySelector('.hpb-drawer__clear')?.click()`);
  await sleep(400);

  // Inspect left sidebar tabs to reliably click Outline
  const sidebarButtons = await evalJs(`Array.from(document.querySelectorAll('button')).map(b => ({
    text: (b.innerText || b.textContent || '').trim(),
    aria: b.getAttribute('aria-label') || '',
    title: b.getAttribute('title') || '',
    role: b.getAttribute('role') || '',
    cls: String(b.className || '').slice(0, 80),
  })).filter(b => /outline|layer|block|component/i.test(b.text + ' ' + b.aria + ' ' + b.title + ' ' + b.cls))`);
  report.sidebarButtons = sidebarButtons;

  // Click Outline tab using broad selector
  const outlineClick = await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b =>
      /outline/i.test(b.getAttribute('aria-label') || '')
      || /outline/i.test(b.getAttribute('title') || '')
      || /^outline$/i.test((b.innerText || b.textContent || '').trim())
    );
    if (!btn) return { clicked: false };
    btn.click();
    return { clicked: true, label: btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.innerText?.trim() };
  })()`);
  await sleep(600);
  await snap("03c-editor-outline-and-page-settings");
  report.outlineClick = outlineClick;

  // Click a component in the Outline tree to display Selected component properties
  const outlineItems = await evalJs(`Array.from(document.querySelectorAll('[class*="LayerTree"] button, [class*="LayerTree"] [role="button"], [class*="LayerTree"] [class*="title"], [class*="Layer-inner"], [class*="Layer_"], [data-puck-component], aside button')).map(el => ({
    tag: el.tagName,
    text: (el.innerText || el.textContent || '').trim().slice(0, 60),
    cls: String(el.className || '').slice(0, 60),
  })).filter(x => x.text.length > 0 && x.text.length < 40).slice(0, 25)`);
  report.outlineItemsSample = outlineItems;

  const selectResult = await evalJs(`(() => {
    const candidates = Array.from(document.querySelectorAll('button, [role="button"], div, span'));
    const target = candidates.find(el =>
      el.children.length === 0
      && /^(ResourceHero|Resource Hero|Hero|FeatureCards|FAQ|CTA)$/i.test((el.textContent || '').trim())
      && el.closest('[class*="Sidebar"], [class*="Outline"], [class*="Layer"], [class*="PuckLayout"]')
      && !el.closest('[class*="Drawer"]')
    );
    if (target) {
      target.click();
      return { clicked: true, text: target.textContent?.trim(), cls: String(target.className || '').slice(0, 60) };
    }
    return { clicked: false };
  })()`);
  await sleep(800);
  let rightPanelHeading = await evalJs(`document.querySelector('[class*="PuckLayout-rightSideBar"] h2, [class*="rightSideBar"] h2, [class*="SidebarSection"] h2, [class*="PuckLayout-rightSideBar"]')?.innerText?.slice(0, 300) || ''`);

  // Fallback: click inside Puck preview iframe directly on first component!
  if (!selectResult?.clicked || /Page settings/i.test(rightPanelHeading)) {
    const iframeSelect = await evalJs(`(() => {
      const iframe = document.querySelector('iframe#preview-frame, iframe[name="preview-frame"], iframe');
      const doc = iframe?.contentDocument;
      if (!doc) return { iframeFound: false };
      const block = doc.querySelector('[data-puck-component]');
      if (!block) return { iframeFound: true, blockFound: false };
      block.scrollIntoView({ block: 'center' });
      block.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      block.click();
      return {
        iframeFound: true,
        blockFound: true,
        compId: block.getAttribute('data-puck-component'),
        tag: block.tagName,
      };
    })()`);
    report.iframeSelect = iframeSelect;
    await sleep(800);
    rightPanelHeading = await evalJs(`document.querySelector('[class*="PuckLayout-rightSideBar"] h2, [class*="rightSideBar"] h2, [class*="PuckLayout-rightSideBar"]')?.innerText?.slice(0, 300) || ''`);
  }

  await snap("03d-editor-selected-component-props");
  report.selectedComponent = { selectResult, rightPanelSnippet: rightPanelHeading };

  // 4. Open About Homyz editor (contains nested TwoColumn/Grid/Container slots) & click Outline + nested block
  await nav(`/admin/information/editor/${aboutId}`, 4500);
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b =>
      /outline/i.test(b.getAttribute('aria-label') || '')
      || /outline/i.test(b.getAttribute('title') || '')
      || /^outline$/i.test((b.innerText || b.textContent || '').trim())
    );
    if (btn) btn.click();
  })()`);
  await sleep(600);
  const iframeNested = await evalJs(`(() => {
    const iframe = document.querySelector('iframe#preview-frame, iframe[name="preview-frame"], iframe');
    const doc = iframe?.contentDocument;
    if (!doc) return { ok: false, reason: 'no iframe' };
    const blocks = Array.from(doc.querySelectorAll('[data-puck-component]'));
    const dropzones = Array.from(doc.querySelectorAll('[data-puck-dropzone]'));
    // Pick a nested component inside a dropzone if present, otherwise second block
    const target = blocks.find(b => b.closest('[data-puck-dropzone]') && b.closest('[data-puck-dropzone]') !== doc.querySelector('[data-puck-dropzone]')) || blocks[1] || blocks[0];
    if (target) {
      target.scrollIntoView({ block: 'center' });
      target.click();
    }
    return {
      ok: true,
      blockCount: blocks.length,
      dropzoneCount: dropzones.length,
      selected: target?.getAttribute('data-puck-component') || null,
    };
  })()`);
  await sleep(700);
  await snap("03e-editor-nested-layout");
  report.nestedLayout = iframeNested;

  // 5. Real Interactive E2E Browser Check on a scratch draft (created via API, edited in UI, saved, refreshed, duplicated, previewed, cleaned up)
  const scratchRes = await evalJs(`(async () => {
    const res = await fetch('/api/v1/admin/information/page-layouts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Phase 1.3 Interactive Scratch',
        templateId: 'blank',
        data: {
          root: { props: { title: 'Phase 1.3 Interactive Scratch', background: 'white', showPageIntro: true } },
          content: [
            { type: 'Heading', props: { id: 'scratch-heading-1', text: 'Initial Heading', level: 'h1', align: 'left' } },
            { type: 'Paragraph', props: { id: 'scratch-para-1', text: 'Initial paragraph text for interactive test.', align: 'left' } }
          ]
        }
      })
    });
    const json = await res.json();
    return { ok: res.ok, status: res.status, documentId: json?.data?.documentId, version: json?.data?.version };
  })()`);
  report.scratchCreated = scratchRes;

  if (scratchRes?.documentId) {
    createdScratchIds.push(scratchRes.documentId);
    await nav(`/admin/information/editor/${scratchRes.documentId}`, 4500);

    // Select the Heading block inside iframe
    const selectHeading = await evalJs(`(() => {
      const iframe = document.querySelector('iframe#preview-frame, iframe[name="preview-frame"], iframe');
      const doc = iframe?.contentDocument;
      const el = doc?.querySelector('[data-puck-component="scratch-heading-1"]');
      if (!el) return { found: false, all: Array.from(doc?.querySelectorAll('[data-puck-component]') || []).map(x => x.getAttribute('data-puck-component')) };
      el.click();
      return { found: true, text: el.innerText?.trim() };
    })()`);
    await sleep(700);

    // Edit its text property in the right sidebar
    const editHeading = await evalJs(`(() => {
      const inputs = Array.from(document.querySelectorAll('[class*="rightSideBar"] input, [class*="rightSideBar"] textarea'));
      const target = inputs.find(i => i.value === 'Initial Heading');
      if (!target) return { edited: false, seenValues: inputs.map(i => i.value).slice(0, 10) };
      const proto = target.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(target, 'Edited Live In Browser');
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
      return { edited: true, tag: target.tagName };
    })()`);
    await sleep(700);

    // Verify live canvas updated immediately
    const canvasAfterEdit = await evalJs(`(() => {
      const iframe = document.querySelector('iframe#preview-frame, iframe[name="preview-frame"], iframe');
      return iframe?.contentDocument?.querySelector('[data-puck-component="scratch-heading-1"]')?.innerText?.trim() || '';
    })()`);

    // Test Undo -> should revert to "Initial Heading", then Redo -> "Edited Live In Browser"
    const undoRedo = await evalJs(`(async () => {
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));
      const undoBtn = Array.from(document.querySelectorAll('button')).find(b => /undo/i.test(b.getAttribute('aria-label') || '') || /undo/i.test(b.getAttribute('title') || ''));
      const redoBtn = Array.from(document.querySelectorAll('button')).find(b => /redo/i.test(b.getAttribute('aria-label') || '') || /redo/i.test(b.getAttribute('title') || ''));
      const iframe = document.querySelector('iframe#preview-frame, iframe[name="preview-frame"], iframe');
      const getText = () => iframe?.contentDocument?.querySelector('[data-puck-component="scratch-heading-1"]')?.innerText?.trim() || '';
      if (!undoBtn || !redoBtn) return { found: false };
      undoBtn.click();
      await sleep(500);
      const afterUndo = getText();
      redoBtn.click();
      await sleep(500);
      const afterRedo = getText();
      return { found: true, afterUndo, afterRedo };
    })()`);

    // Save draft via Save draft button
    const saveClick = await evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => /save draft/i.test((b.innerText || b.textContent || '').trim()));
      if (!btn) return { clicked: false };
      btn.click();
      return { clicked: true, label: btn.innerText?.trim() };
    })()`);
    await sleep(2200);

    // Reload editor & verify persisted value from DB
    await nav(`/admin/information/editor/${scratchRes.documentId}`, 4000);
    const afterReload = await evalJs(`(() => {
      const iframe = document.querySelector('iframe#preview-frame, iframe[name="preview-frame"], iframe');
      return iframe?.contentDocument?.querySelector('[data-puck-component="scratch-heading-1"]')?.innerText?.trim() || '';
    })()`);

    // Preview route check
    await nav(`/admin/information/editor/${scratchRes.documentId}/preview`, 2000);
    const previewCheck = await evalJs(`(document.body.innerText || '').includes('Edited Live In Browser')`);

    // Duplicate draft via API (same endpoint button uses)
    const dupRes = await evalJs(`(async () => {
      const res = await fetch('/api/v1/admin/information/page-layouts/${scratchRes.documentId}/duplicate', { method: 'POST' });
      const json = await res.json();
      return { ok: res.ok, documentId: json?.data?.documentId };
    })()`);
    if (dupRes?.documentId) createdScratchIds.push(dupRes.documentId);

    report.interactiveFlow = {
      selectHeading,
      editHeading,
      canvasAfterEdit,
      undoRedo,
      saveClick,
      afterReload,
      previewShowsEdit: previewCheck,
      duplicateOk: dupRes?.ok === true,
    };
  }

  console.log(
    JSON.stringify(
      {
        report,
        consoleErrors,
        consoleWarnings,
        failedRequests,
      },
      null,
      2,
    ),
  );
} finally {
  // Clean up scratch drafts created during this test
  for (const id of createdScratchIds) {
    await prisma.informationPageRevision.deleteMany({ where: { layout: { documentId: id } } }).catch(() => {});
    await prisma.informationPageLayout.deleteMany({ where: { documentId: id } }).catch(() => {});
  }
  socket.close();
  await prisma.$disconnect();
}

