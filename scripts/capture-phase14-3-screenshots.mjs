import { mkdir, writeFile } from "node:fs/promises";

const base = "http://127.0.0.1:3000";
const output = "artifacts/phase14-3-screenshots";
const cookies = new Map();
const remember = (response) => {
  for (const raw of response.headers.getSetCookie()) {
    const pair = raw.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
};
const cookieHeader = () => [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");

const csrf = await fetch(`${base}/api/auth/csrf`);
remember(csrf);
const { csrfToken } = await csrf.json();
const signIn = await fetch(`${base}/api/auth/callback/credentials`, {
  method: "POST", redirect: "manual",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookieHeader() },
  body: new URLSearchParams({ csrfToken, email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, callbackUrl: `${base}/admin/information`, json: "true" }),
});
remember(signIn);
if (![...cookies.keys()].some((key) => key.includes("session-token"))) throw new Error(`Admin login failed (${signIn.status}).`);

const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("A Chrome CDP page target is required.");
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
let serial = 0;
const pending = new Map();
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  const waiter = pending.get(message.id);
  if (!waiter) return;
  pending.delete(message.id);
  if (message.error) waiter.reject(new Error(message.error.message)); else waiter.resolve(message.result);
});
const call = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++serial;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
await call("Network.enable");
await call("Page.enable");
for (const [name, value] of cookies) await call("Network.setCookie", { name, value, url: base });
await mkdir(output, { recursive: true });

const pages = [
  ["help-landing-desktop", "/admin/information-preview/help", 1440, 900, "en"],
  ["guest-help-desktop", "/admin/information-preview/help?audience=guest", 1440, 900, "en"],
  ["host-help-desktop", "/admin/information-preview/help?audience=host", 1440, 900, "en"],
  ["category-desktop", "/admin/information-preview/help/guest-account-security", 1440, 900, "en"],
  ["search-desktop", "/admin/information-preview/help/search?q=calendar&audience=host", 1440, 900, "en"],
  ["operational-article-desktop", "/admin/information-preview/help/guest-account-security/create-homyz-account", 1440, 900, "en"],
  ["policy-article-desktop", "/admin/information-preview/policies/homyz-terms-of-service", 1440, 900, "en"],
  ["help-landing-mobile", "/admin/information-preview/help", 390, 844, "en"],
  ["operational-article-mobile", "/admin/information-preview/help/guest-account-security/create-homyz-account", 390, 844, "en"],
  ["help-landing-tablet", "/admin/information-preview/help", 768, 1024, "en"],
  ["help-landing-rtl-mobile", "/admin/information-preview/help?audience=guest", 390, 844, "ar"],
  ["admin-information-desktop", "/admin/information", 1440, 900, "en"],
  ["navigation-preview-desktop", "/admin/information-preview/navigation", 1440, 900, "en"],
];
const failures = [];
for (const [name, path, width, height, locale] of pages) {
  try {
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width <= 390 });
    const join = path.includes("?") ? "&" : "?";
    await call("Page.navigate", { url: `${base}${path}${join}locale=${locale}` });
    await new Promise((resolve) => setTimeout(resolve, 1800));
    const state = await call("Runtime.evaluate", { expression: "({url:location.pathname,text:document.body?.innerText?.slice(0,1600),rtl:!!document.querySelector('[dir=rtl]')})", returnByValue: true });
    const value = state.result.value;
    const needsReviewBanner = !name.startsWith("admin-information") && !name.startsWith("navigation-preview");
    if (!value?.text || needsReviewBanner && !value.text.includes("Admin review preview")) throw new Error(`unexpected page state at ${value?.url}`);
    if (locale === "ar" && !value.rtl) throw new Error("Arabic page did not expose RTL direction.");
    const screenshot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await writeFile(`${output}/${name}.png`, Buffer.from(screenshot.data, "base64"));
    console.log(`${name}: ${value.url}`);
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}
socket.close();
console.log(JSON.stringify({ captured: pages.length - failures.length, failures }));
if (failures.length) process.exitCode = 1;
