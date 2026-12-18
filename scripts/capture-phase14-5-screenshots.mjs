import { mkdir, writeFile } from "node:fs/promises";

const base = "http://127.0.0.1:3000";
const output = "artifacts/phase14-5-screenshots";
const cookies = new Map();
const remember = (response) => { for (const raw of response.headers.getSetCookie()) { const pair = raw.split(";", 1)[0]; const i = pair.indexOf("="); if (i > 0) cookies.set(pair.slice(0, i), pair.slice(i + 1)); } };
const header = () => [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");
const csrf = await fetch(`${base}/api/auth/csrf`); remember(csrf); const { csrfToken } = await csrf.json();
const login = await fetch(`${base}/api/auth/callback/credentials`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: header() }, body: new URLSearchParams({ csrfToken, email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, callbackUrl: `${base}/admin/information`, json: "true" }) });
remember(login);
if (![...cookies.keys()].some((key) => key.includes("session-token"))) throw new Error(`Admin login failed (${login.status}).`);
const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json(); const target = targets.find((item) => item.type === "page"); if (!target) throw new Error("Chrome CDP page target is required.");
const socket = new WebSocket(target.webSocketDebuggerUrl); await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
let id = 0; const pending = new Map(); socket.addEventListener("message", (event) => { const message = JSON.parse(event.data); const waiter = pending.get(message.id); if (!waiter) return; pending.delete(message.id); if (message.error) waiter.reject(new Error(message.error.message)); else waiter.resolve(message.result); });
const call = (method, params = {}) => new Promise((resolve, reject) => { const callId = ++id; pending.set(callId, { resolve, reject }); socket.send(JSON.stringify({ id: callId, method, params })); });
await call("Network.enable"); await call("Page.enable"); for (const [name, value] of cookies) await call("Network.setCookie", { name, value, url: base }); await mkdir(output, { recursive: true });
const pages = [
  ["help-desktop", "/admin/information-preview/help", 1440, 900, "en", "How can we help"],
  ["guest-help-mobile", "/admin/information-preview/help?audience=guest", 390, 844, "en", "Guest Help"],
  ["host-help-desktop", "/admin/information-preview/help?audience=host", 1440, 900, "en", "Host Help"],
  ["help-search", "/admin/information-preview/help/search?q=calendar&audience=host", 1440, 900, "en", "Search results"],
  ["help-article", "/admin/information-preview/help/guest-account-security/create-homyz-account", 1440, 900, "en", "Create and verify"],
  ["hosting-desktop", "/admin/information-preview/hosting-resources", 1440, 900, "en", "Resources for every stage"],
  ["hosting-mobile", "/admin/information-preview/hosting-resources", 390, 844, "en", "Resources for every stage"],
  ["hosting-article", "/admin/information-preview/hosting-resources/host-getting-started/create-your-first-listing", 1440, 900, "en", "Create your first Homyz listing"],
  ["hosting-search", "/admin/information-preview/hosting-resources/search?q=calendar", 1440, 900, "en", "Search hosting resources"],
  ["policy-center", "/admin/information-preview/policies", 1440, 900, "en", "Policy"],
  ["policy-detail", "/admin/information-preview/policies/homyz-terms-of-service", 1440, 900, "en", "Terms"],
  ["contact-support", "/admin/information-preview/contact-support", 1440, 900, "en", "Support"],
  ["become-host", "/admin/information-preview/become-a-host", 1440, 900, "en", "Host"],
  ["company-about", "/admin/information-preview/about", 1440, 900, "en", "About"],
  ["rtl-help-mobile", "/admin/information-preview/help?audience=guest", 390, 844, "ar", "Admin review preview"],
  ["rtl-hosting-desktop", "/admin/information-preview/hosting-resources", 1440, 900, "ar", "Admin review preview"],
  ["navigation-preview", "/admin/information-preview/navigation?viewport=desktop", 1440, 900, "en", "Footer & navigation assignments"],
  ["footer-preview", "/admin/cms/footer", 1440, 900, "en", "Footer"],
  ["admin-information", "/admin/information", 1440, 900, "en", "Information Management"],
  ["branding", "/admin/information-preview/help", 1440, 900, "en", "How can we help"],
];
const selectedPages = process.env.PHASE14_5_ONLY
  ? pages.filter(([name]) => name.includes(process.env.PHASE14_5_ONLY))
  : pages;
const failures = [];
for (const [name, path, width, height, locale, marker] of selectedPages) {
  try {
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width <= 390 });
    const join = path.includes("?") ? "&" : "?"; await call("Page.navigate", { url: `${base}${path}${join}locale=${locale}` });
    let state;
    for (let attempt = 0; attempt < 60; attempt++) { await new Promise((resolve) => setTimeout(resolve, 500)); const result = await call("Runtime.evaluate", { expression: "({text:document.body?.innerText?.slice(0,2200),rtl:document.documentElement.dir==='rtl'||!!document.querySelector('[dir=rtl]'),broken:[...document.images].filter(x=>!x.complete||x.naturalWidth===0).length})", returnByValue: true }); state = result.result.value; if (state?.text?.includes(marker) && !state.text.includes("Loading")) break; }
    if (!state?.text?.includes(marker)) throw new Error(`content marker missing: ${marker}`);
    if (locale === "ar" && width <= 390 && !state.rtl) throw new Error("RTL direction missing");
    const image = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }); await writeFile(`${output}/${name}.png`, Buffer.from(image.data, "base64")); console.log(`${name}: broken=${state.broken}`);
  } catch (error) { failures.push(`${name}: ${error.message}`); }
}
socket.close(); console.log(JSON.stringify({ captured: selectedPages.length - failures.length, failures })); if (failures.length) process.exitCode = 1;
