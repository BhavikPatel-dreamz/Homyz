import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.PHASE8_PREVIEW_BASE || "http://127.0.0.1:3108";
const email = process.env.PHASE8_PREVIEW_EMAIL;
const password = process.env.PHASE8_PREVIEW_PASSWORD;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base) || !email || !password) throw new Error("Use a local preview URL and supply preview credentials.");

const cookies = new Map();
function remember(response) {
  for (const raw of response.headers.getSetCookie()) {
    const pair = raw.split(";", 1)[0];
    const divider = pair.indexOf("=");
    if (divider > 0) cookies.set(pair.slice(0, divider), pair.slice(divider + 1));
  }
}
function cookieHeader() { return [...cookies].map(([name, value]) => `${name}=${value}`).join("; "); }

const csrfResponse = await fetch(`${base}/api/auth/csrf`);
remember(csrfResponse);
const { csrfToken } = await csrfResponse.json();
const signIn = await fetch(`${base}/api/auth/callback/credentials`, {
  method: "POST", redirect: "manual",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookieHeader() },
  body: new URLSearchParams({ csrfToken, email, password, callbackUrl: `${base}/admin/information`, json: "true" }),
});
remember(signIn);
if (![200, 302, 303].includes(signIn.status) || ![...cookies.keys()].some((name) => name.includes("session-token"))) throw new Error(`Local sign-in failed (${signIn.status}).`);

const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("No local Chrome CDP page target.");
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
let serial = 0;
const pending = new Map();
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  const waiter = pending.get(message.id);
  if (!waiter) return;
  pending.delete(message.id);
  if (message.error) waiter.reject(new Error(message.error.message)); else waiter.resolve(message.result);
});
function call(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
await call("Network.enable");
await call("Page.enable");
for (const [name, value] of cookies) await call("Network.setCookie", { name, value, url: base });

const out = "artifacts/phase8-screenshots";
await mkdir(out, { recursive: true });
const pages = ["about", "how-it-works", "stayelite", "referrals"];
const views = [
  { name: "desktop", width: 1440, height: 900, locale: "en" },
  { name: "tablet", width: 768, height: 1024, locale: "en" },
  { name: "mobile", width: 390, height: 844, locale: "en" },
  { name: "rtl-mobile", width: 390, height: 844, locale: "ar" },
];
for (const page of pages) for (const view of views) {
  await call("Emulation.setDeviceMetricsOverride", { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.width <= 390 });
  await call("Page.navigate", { url: `${base}/admin/information-preview/${page}?locale=${view.locale}` });
  await new Promise((resolve) => setTimeout(resolve, 2000));
  let state;
  for (let attempt = 0; attempt < 12; attempt++) {
    const rendered = await call("Runtime.evaluate", { expression: "({title: document.title, text: document.body?.innerText?.slice(-500), preview: document.body?.innerText?.includes('Admin review preview'), dir: document.querySelector('[dir=rtl]') ? 'rtl' : 'ltr'})", returnByValue: true });
    state = rendered.result.value;
    if (state?.preview) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!state?.preview) throw new Error(`Preview did not render for ${page} ${view.name}: ${state?.text}`);
  if (view.locale === "ar" && state.dir !== "rtl") throw new Error(`RTL direction missing for ${page}`);
  await call("Runtime.evaluate", { expression: "(async()=>{for(let y=0;y<document.body.scrollHeight;y+=700){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,70))}window.scrollTo(0,0);await new Promise(r=>setTimeout(r,250))})()", awaitPromise: true });
  const metrics = await call("Page.getLayoutMetrics");
  const height = Math.min(Math.ceil(metrics.cssContentSize.height), 16000);
  const screenshot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: view.width, height, scale: 1 } });
  const file = `${out}/${page}-${view.name}.png`;
  await writeFile(file, Buffer.from(screenshot.data, "base64"));
  console.log(`${file} (${view.width} × ${height}; ${state.dir || "ltr"})`);
}
await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await call("Page.navigate", { url: `${base}/admin/information-preview/how-it-works?locale=en` });
await new Promise((resolve) => setTimeout(resolve, 1800));
const switched = await call("Runtime.evaluate", { expression: "(()=>{const tab=[...document.querySelectorAll('[role=tab]')].find(x=>x.textContent?.includes('hosts'));tab?.click();return Boolean(tab)})()", returnByValue: true });
if (!switched.result.value) throw new Error("Host journey tab missing.");
await new Promise((resolve) => setTimeout(resolve, 350));
const hostHeight = Math.min(Math.ceil((await call("Page.getLayoutMetrics")).cssContentSize.height), 16000);
const hostCapture = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1440, height: hostHeight, scale: 1 } });
await writeFile(`${out}/how-it-works-host-desktop.png`, Buffer.from(hostCapture.data, "base64"));
console.log(`${out}/how-it-works-host-desktop.png`);
await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await call("Page.navigate", { url: `${base}/admin/information` });
await new Promise((resolve) => setTimeout(resolve, 2300));
const adminState = await call("Runtime.evaluate", { expression: "document.body?.innerText?.slice(0,500)", returnByValue: true });
if (!adminState.result.value?.includes("Information Management")) throw new Error("Information Management was not visible to the local admin.");
const adminCapture = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
await writeFile(`${out}/admin-information.png`, Buffer.from(adminCapture.data, "base64"));
console.log(`${out}/admin-information.png`);
socket.close();
