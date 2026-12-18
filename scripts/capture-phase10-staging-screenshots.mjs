import { mkdir, writeFile } from "node:fs/promises";

const base = "http://127.0.0.1:3000";
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD are required for staging admin captures.");

const cookies = new Map();
const remember = (response) => {
  for (const raw of response.headers.getSetCookie()) {
    const pair = raw.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
};
const cookieHeader = () => [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");
const csrfResponse = await fetch(`${base}/api/auth/csrf`);
remember(csrfResponse);
const { csrfToken } = await csrfResponse.json();
const signIn = await fetch(`${base}/api/auth/callback/credentials`, {
  method: "POST",
  redirect: "manual",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookieHeader() },
  body: new URLSearchParams({ csrfToken, email, password, callbackUrl: `${base}/admin/information`, json: "true" }),
});
remember(signIn);
if (![200, 302, 303].includes(signIn.status) || ![...cookies.keys()].some((name) => name.includes("session-token"))) {
  throw new Error(`Staging admin sign-in failed (${signIn.status}).`);
}

const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("Chrome CDP page target is unavailable on port 9238.");
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});
let serial = 0;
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
  const id = ++serial;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
await call("Network.enable");
await call("Page.enable");
for (const [name, value] of cookies) await call("Network.setCookie", { name, value, url: base });

const out = "artifacts/phase10-screenshots";
await mkdir(out, { recursive: true });
const mainPages = [
  ["help", "/admin/information-preview/help"],
  ["guest-resources", "/admin/information-preview/help/guest-planning-and-booking"],
  ["host-resources", "/admin/information-preview/help/host-getting-started"],
  ["hosting-resources", "/admin/information-preview/hosting-resources"],
  ["policy-center", "/admin/information-preview/policies"],
  ["cancellation", "/admin/information-preview/cancellation-and-refunds"],
  ["payments", "/admin/information-preview/payments-and-fees"],
  ["safety", "/admin/information-preview/trust-and-safety"],
  ["contact", "/admin/information-preview/contact-support"],
  ["hosting", "/admin/information-preview/become-a-host"],
  ["about", "/admin/information-preview/about"],
  ["how-it-works", "/admin/information-preview/how-it-works"],
  ["stayelite", "/admin/information-preview/stayelite"],
  ["referrals", "/admin/information-preview/referrals"],
];
const children = [
  ["guest-article", "/admin/information-preview/help/guest-planning-and-booking/guest-faq"],
  ["host-article", "/admin/information-preview/hosting-resources/host-getting-started/host-faq"],
  ["policy-document", "/admin/information-preview/policies/homyz-terms-of-service"],
  ["help-search", "/admin/information-preview/help/search?q=guest"],
];
const categoryResponse = await fetch(`${base}/api/v1/admin/information?view=categories`, { headers: { Cookie: cookieHeader() } });
if (!categoryResponse.ok) throw new Error(`Cannot list staging categories (${categoryResponse.status}).`);
const categoryEnvelope = await categoryResponse.json();
const categoryPages = categoryEnvelope.data.map((category) => [
  `category-${category.slug}`,
  `/admin/information-preview/help/${category.slug}`,
]);
const views = [
  { name: "desktop", width: 1440, height: 900, locale: "en" },
  { name: "tablet", width: 768, height: 1024, locale: "en" },
  { name: "mobile", width: 390, height: 844, locale: "en" },
  { name: "rtl-mobile", width: 390, height: 844, locale: "ar" },
];
const failures = [];
async function capture(name, path, view, expectedPreview = true) {
  await call("Emulation.setDeviceMetricsOverride", { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.width <= 390 });
  const join = path.includes("?") ? "&" : "?";
  await call("Page.navigate", { url: `${base}${path}${join}locale=${view.locale}` });
  let state;
  for (let attempt = 0; attempt < 30; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const result = await call("Runtime.evaluate", {
      expression: "({url:location.pathname,title:document.title,text:document.body?.innerText?.slice(0,1200),preview:document.body?.innerText?.includes('Admin review preview'),rtl:!!document.querySelector('[dir=rtl]')})",
      returnByValue: true,
    });
    state = result.result.value;
    if (expectedPreview ? state?.preview : state?.text?.includes("Information Management")) break;
  }
  if (expectedPreview && !state?.preview) throw new Error(`Preview did not render: ${state?.url} ${state?.text?.slice(0, 120)}`);
  if (!expectedPreview && !state?.text?.includes("Information Management")) throw new Error(`Admin did not render: ${state?.url}`);
  if (view.locale === "ar" && !state.rtl) throw new Error("Arabic preview has no RTL container.");
  await call("Runtime.evaluate", { expression: "Promise.race([Promise.all([...document.images].map(x=>x.complete?Promise.resolve():new Promise(r=>{x.addEventListener('load',r,{once:true});x.addEventListener('error',r,{once:true})}))),new Promise(r=>setTimeout(r,2500))])", awaitPromise: true });
  const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${out}/${name}-${view.name}.png`, Buffer.from(shot.data, "base64"));
  console.log(`${name}-${view.name}: ${state.title}`);
}
const categoriesOnly = process.env.PHASE10_CATEGORIES_ONLY === "true";
const sourceOnly = process.env.PHASE10_SOURCE_ONLY === "true";
const adminOnly = process.env.PHASE10_ADMIN_ONLY === "true";
const pages = sourceOnly ? [] : categoriesOnly ? categoryPages : adminOnly ? [] : [...mainPages, ...children];
for (const [name, path] of pages) {
  for (const view of categoriesOnly ? [views[0]] : views) {
    try { await capture(name, path, view); }
    catch (error) { failures.push(`${name}-${view.name}: ${error.message}`); console.error(failures.at(-1)); }
  }
}
if (!categoriesOnly && !sourceOnly) {
for (const [name, tab] of [["admin-content", "Content"], ["admin-categories", "Categories"], ["admin-faqs", "FAQs"], ["admin-navigation", "Navigation"], ["admin-review", "Review & Audit"]]) {
  try {
    await capture(name, "/admin/information", views[0], false);
    if (tab !== "Content") {
      const result = await call("Runtime.evaluate", { expression: `(()=>{const x=[...document.querySelectorAll('button')].find(e=>e.textContent?.trim().startsWith(${JSON.stringify(tab)}));x?.click();return !!x})()`, returnByValue: true });
      if (!result.result.value) throw new Error(`Tab ${tab} missing`);
    }
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const state = await call("Runtime.evaluate", { expression: "(()=>{const t=document.body?.innerText??'';return !t.includes('Loading information records')&&!t.includes('Loading review & audit queue')&&!t.includes('Loading…')})()", returnByValue: true });
      if (state.result.value) { ready = true; break; }
    }
    if (!ready) throw new Error(`Tab ${tab} did not finish loading`);
    const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await writeFile(`${out}/${name}-desktop.png`, Buffer.from(shot.data, "base64"));
  } catch (error) { failures.push(`${name}: ${error.message}`); console.error(failures.at(-1)); }
}
await call("Page.navigate", { url: `${base}/admin/cms/footer` });
await new Promise((resolve) => setTimeout(resolve, 2500));
const footerState = await call("Runtime.evaluate", { expression: "({url:location.pathname,text:document.body?.innerText?.slice(0,500)})", returnByValue: true });
if (footerState.result.value?.url === "/admin/cms/footer") {
  const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${out}/admin-footer-desktop.png`, Buffer.from(shot.data, "base64"));
} else failures.push(`admin-footer: ${footerState.result.value?.url}`);
}
if (categoriesOnly || sourceOnly) {
  try {
    if (!sourceOnly) await capture("policy-security-deposit", "/admin/information-preview/policies/security-deposits-and-preauthorization-policy", views[0]);
    await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await call("Page.navigate", { url: `${base}/admin/information` });
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const filtered = await call("Runtime.evaluate", { expression: "(()=>{const x=document.querySelector('select[aria-label=\"Filter by source provenance\"]');if(!x)return false;x.value='source';x.dispatchEvent(new Event('change',{bubbles:true}));return true})()", returnByValue: true });
    if (!filtered.result.value) throw new Error("Source filter missing.");
    for (let attempt = 0; attempt < 60; attempt++) {
      const row = await call("Runtime.evaluate", { expression: "!!document.querySelector('tbody tr td:first-child button')", returnByValue: true });
      if (row.result.value) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    const opened = await call("Runtime.evaluate", { expression: "(()=>{const x=document.querySelector('tbody tr td:first-child button');x?.click();return !!x})()", returnByValue: true });
    if (!opened.result.value) throw new Error("Source document row missing.");
    let editorReady = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const state = await call("Runtime.evaluate", { expression: "document.body?.innerText?.includes('Edit information document')", returnByValue: true });
      if (state.result.value) { editorReady = true; break; }
    }
    if (!editorReady) throw new Error("Source document editor did not open.");
    const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await writeFile(`${out}/admin-source-document-editor-desktop.png`, Buffer.from(shot.data, "base64"));
  } catch (error) { failures.push(`admin-source-document-editor: ${error.message}`); console.error(failures.at(-1)); }
}
socket.close();
console.log(JSON.stringify({ captured: pages.length * (categoriesOnly ? 1 : views.length) + (categoriesOnly || sourceOnly ? (sourceOnly ? 1 : 2) : 6) - failures.length, failures }));
if (failures.length) process.exitCode = 1;
