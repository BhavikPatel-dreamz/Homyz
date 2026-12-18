import { mkdir, writeFile } from "node:fs/promises";

const base = "http://127.0.0.1:3000";
const output = process.env.PHASE15_OUTPUT || "artifacts/phase15-1-screenshots";
const cookies = new Map();
const remember = (response) => {
  for (const raw of response.headers.getSetCookie()) {
    const pair = raw.split(";", 1)[0];
    const index = pair.indexOf("=");
    if (index > 0) cookies.set(pair.slice(0, index), pair.slice(index + 1));
  }
};
const cookieHeader = () => [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");

const csrfResponse = await fetch(`${base}/api/auth/csrf`);
remember(csrfResponse);
const { csrfToken } = await csrfResponse.json();
if (process.env.PHASE15_SKIP_LOGIN !== "true") {
  const loginResponse = await fetch(`${base}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookieHeader() },
    body: new URLSearchParams({
      csrfToken,
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
      callbackUrl: `${base}/admin/information`,
      json: "true",
    }),
  });
  remember(loginResponse);
  if (![...cookies.keys()].some((key) => key.includes("session-token"))) {
    throw new Error(`Admin login failed (${loginResponse.status}).`);
  }
}

const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("Chrome CDP page target is required.");
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});
let id = 0;
const pending = new Map();
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  const waiter = pending.get(message.id);
  if (!waiter) return;
  pending.delete(message.id);
  if (message.error) waiter.reject(new Error(message.error.message));
  else waiter.resolve(message.result);
});
const call = (method, params = {}) => new Promise((resolve, reject) => {
  const callId = ++id;
  pending.set(callId, { resolve, reject });
  socket.send(JSON.stringify({ id: callId, method, params }));
});
await call("Network.enable");
await call("Page.enable");
for (const [name, value] of cookies) await call("Network.setCookie", { name, value, url: base });
await mkdir(output, { recursive: true });

const pages = [
  ["admin-overview", "/admin/information", 1440, 900, "Your information workspace"],
  ["admin-pages", "/admin/information", 1440, 900, "Show"],
  ["admin-categories", "/admin/information", 1440, 900, "Drag categories"],
  ["admin-faqs", "/admin/information", 1440, 900, "FAQs are independently"],
  ["admin-footer-menus", "/admin/information", 1440, 900, "Assign approved pages"],
  ["admin-review", "/admin/information", 1440, 900, "Publication readiness"],
  ["admin-translations", "/admin/information", 1440, 900, "Translation dashboard"],
  ["admin-editor-preview", "/admin/information", 1440, 900, "Edit information document"],
  ["admin-editor-preview-tablet", "/admin/information", 768, 1024, "Edit information document"],
  ["admin-editor-preview-mobile", "/admin/information", 390, 844, "Edit information document"],
  ["admin-navigation-preview", "/admin/information-preview/navigation?locale=ar&viewport=mobile", 390, 844, "Footer & navigation assignments"],
  ["admin-navigation-preview-tablet", "/admin/information-preview/navigation?locale=ar&viewport=tablet", 768, 1024, "Footer & navigation assignments"],
  ["admin-guest-menu", "/admin/information", 1440, 900, "Assign approved pages"],
  ["admin-host-menu", "/admin/information", 1440, 900, "Assign approved pages"],
  ["admin-footer-management", "/admin/cms/footer", 1440, 900, "Manage footer sections"],
  ["admin-media-management", "/admin/cms/media", 1440, 900, "Upload New Image"],
  ["admin-overview-mobile", "/admin/information", 390, 844, "Your information workspace"],
  ["admin-help-rtl", "/admin/information-preview/help?audience=guest&locale=ar", 390, 844, "Admin review preview (AR)"],
  ["admin-english-fallback-rtl", "/admin/information-preview/help?audience=guest&locale=ar", 390, 844, "Admin review preview (AR)"],
];
const selectedPages = process.env.PHASE15_ONLY
  ? pages.filter(([name]) => name.includes(process.env.PHASE15_ONLY))
  : pages;
const failures = [];

async function waitForMarker(marker, timeout = 90000) {
  const attempts = Math.ceil(timeout / 500);
  const normalizedMarker = marker.toLowerCase();
  let state;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const result = await call("Runtime.evaluate", {
      expression: `({text:document.body?.innerText || "", rtl:document.documentElement.dir === "rtl" || !!document.querySelector("[dir=rtl]"), broken:[...document.images].filter((image) => { const box=image.getBoundingClientRect(); return box.width > 0 && box.height > 0 && (!image.complete || image.naturalWidth === 0); }).length})`,
      returnByValue: true,
    });
    state = result.result.value;
    if (state?.text?.toLowerCase().includes(normalizedMarker) && !/loading(?:…|\.\.\.)/i.test(state.text)) return state;
  }
  throw new Error(`content marker missing: ${marker}`);
}

async function clickWorkspace(label) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const result = await call("Runtime.evaluate", {
      expression: `(()=>{const button=[...document.querySelectorAll("button")].find((item)=>item.textContent?.trim()===${JSON.stringify(label)});button?.click();return Boolean(button)})()`,
      returnByValue: true,
    });
    if (result.result.value) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const active = await call("Runtime.evaluate", {
        expression: `([...document.querySelectorAll("button")].find((item)=>item.className.includes("bg-zinc-950") && item.textContent?.trim()===${JSON.stringify(label)}) !== undefined)`,
        returnByValue: true,
      });
      if (active.result.value) return;
    }
  }
  throw new Error(`workspace control did not activate: ${label}`);
}

async function waitForButton(label, timeout = 90000) {
  const attempts = Math.ceil(timeout / 500);
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const result = await call("Runtime.evaluate", {
      expression: `([...document.querySelectorAll("button")].find((item)=>item.textContent?.trim()===${JSON.stringify(label)}) !== undefined)`,
      returnByValue: true,
    });
    if (result.result.value) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`button missing: ${label}`);
}

async function clickEditorPreviewTab() {
  const result = await call("Runtime.evaluate", {
    expression: `(()=>{const button=[...document.querySelectorAll('[role="tab"]')].find((item)=>item.textContent?.trim()==="Preview");button?.click();return Boolean(button)})()`,
    returnByValue: true,
  });
  if (!result.result.value) throw new Error("mobile editor preview tab missing");
  await new Promise((resolve) => setTimeout(resolve, 500));
}

async function clickContextual(label) {
  const result = await call("Runtime.evaluate", {
    expression: `(()=>{const button=[...document.querySelectorAll('button')].find((item)=>item.textContent?.trim()===${JSON.stringify(label)});button?.click();return Boolean(button)})()`,
    returnByValue: true,
  });
  if (!result.result.value) throw new Error(`contextual control missing: ${label}`);
  await new Promise((resolve) => setTimeout(resolve, 500));
}

async function waitForOverview(timeout = 90000) {
  const attempts = Math.ceil(timeout / 500);
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const result = await call("Runtime.evaluate", {
      expression: `Boolean(document.querySelector("#information-overview-heading"))`,
      returnByValue: true,
    });
    if (result.result.value) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("information overview did not finish loading");
}

for (const [name, path, width, height, marker] of selectedPages) {
  try {
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width <= 390 });
    await call("Page.navigate", { url: `${base}${path}` });
    // Let a full navigation replace the previous React tree before looking for
    // a semantic marker; otherwise a stale marker from the preceding capture
    // can make a loading skeleton look complete.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    if (path === "/admin/information") await waitForOverview();
    else await waitForMarker(marker);
    if (name === "admin-pages") { await clickWorkspace("Content"); await waitForMarker(marker); }
    if (name === "admin-categories") { await clickWorkspace("Categories"); await waitForMarker(marker); }
    if (name === "admin-faqs") { await clickWorkspace("FAQs"); await waitForMarker(marker); }
    if (name === "admin-footer-menus") { await clickWorkspace("Navigation"); await waitForMarker(marker); }
    if (name === "admin-review") { await clickWorkspace("Review"); await waitForMarker(marker); }
    if (name === "admin-translations") { await clickWorkspace("Translations"); await waitForMarker(marker); }
    if (name.startsWith("admin-editor-preview")) {
      await clickWorkspace("Content");
      await waitForButton("Edit");
      const edit = await call("Runtime.evaluate", {
        expression: `(()=>{const button=[...document.querySelectorAll("button")].find((item)=>item.textContent?.trim()==="Edit");button?.click();return Boolean(button)})()`,
        returnByValue: true,
      });
      if (!edit.result.value) throw new Error("document edit control missing");
      await waitForMarker("Edit information document");
      if (name.endsWith("mobile")) await clickEditorPreviewTab();
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
    if (name === "admin-guest-menu" || name === "admin-host-menu") {
      await clickWorkspace("Navigation");
      await waitForMarker(marker);
      const menuLabel = name === "admin-guest-menu" ? "Guest menu" : "Host menu";
      await clickContextual(menuLabel);
      await waitForMarker(menuLabel);
    }
    if (name.startsWith("admin-navigation-preview") && !(await waitForMarker(marker)).rtl) throw new Error("Arabic navigation preview has no RTL direction");
    if (name === "admin-help-rtl" && !(await waitForMarker(marker)).rtl) throw new Error("Arabic help preview has no RTL direction");
    if (name === "admin-english-fallback-rtl") {
      const direction = await call("Runtime.evaluate", { expression: "({rtl:document.documentElement.dir==='rtl'||Boolean(document.querySelector('[dir=rtl]')), ltrFallback:Boolean(document.querySelector('[dir=rtl] [dir=ltr]'))})", returnByValue: true });
      if (!direction.result.value?.rtl || !direction.result.value?.ltrFallback) throw new Error("Arabic layout did not preserve an LTR fallback content block");
    }
    const image = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await writeFile(`${output}/${name}.png`, Buffer.from(image.data, "base64"));
    const state = await call("Runtime.evaluate", { expression: "({broken:[...document.images].filter((image)=>{const box=image.getBoundingClientRect();return box.width>0&&box.height>0&&(!image.complete||image.naturalWidth===0)}).length, brokenSrc:[...document.images].filter((image)=>{const box=image.getBoundingClientRect();return box.width>0&&box.height>0&&(!image.complete||image.naturalWidth===0)}).map((image)=>image.currentSrc||image.src).slice(0,3), nestedAdminShell:!!document.querySelector('iframe')?.contentDocument?.querySelector('aside.sticky.top-0.h-screen')})", returnByValue: true });
    if (state.result.value?.nestedAdminShell) throw new Error("preview iframe still contains the admin sidebar shell");
    console.log(`${name}: broken=${state.result.value?.broken ?? 0} nestedAdminShell=${state.result.value?.nestedAdminShell ?? false}${state.result.value?.broken ? ` brokenSrc=${JSON.stringify(state.result.value.brokenSrc)}` : ""}`);
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
    console.error(failures.at(-1));
  }
}

socket.close();
console.log(JSON.stringify({ captured: selectedPages.length - failures.length, failures }));
if (failures.length) process.exitCode = 1;
