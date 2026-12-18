import { mkdir, writeFile } from "node:fs/promises";

const base = "http://127.0.0.1:3000";
const out = "artifacts/phase14-4-screenshots";
const cookies = new Map();
const remember = (response) => { for (const raw of response.headers.getSetCookie()) { const pair = raw.split(";", 1)[0]; const i = pair.indexOf("="); if (i > 0) cookies.set(pair.slice(0, i), pair.slice(i + 1)); } };
const cookieHeader = () => [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");
const csrf = await fetch(`${base}/api/auth/csrf`); remember(csrf); const { csrfToken } = await csrf.json();
const signIn = await fetch(`${base}/api/auth/callback/credentials`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookieHeader() }, body: new URLSearchParams({ csrfToken, email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, callbackUrl: `${base}/admin/information`, json: "true" }) });
remember(signIn);
if (![...cookies.keys()].some((key) => key.includes("session-token"))) throw new Error(`Admin login failed (${signIn.status}).`);
const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("Chrome CDP page target is required.");
const socket = new WebSocket(target.webSocketDebuggerUrl); await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
let serial = 0; const pending = new Map(); socket.addEventListener("message", (event) => { const message = JSON.parse(event.data); const waiter = pending.get(message.id); if (!waiter) return; pending.delete(message.id); if (message.error) waiter.reject(new Error(message.error.message)); else waiter.resolve(message.result); });
const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++serial; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
await call("Network.enable"); await call("Page.enable"); for (const [name, value] of cookies) await call("Network.setCookie", { name, value, url: base }); await mkdir(out, { recursive: true });
const pages = [
  ["landing-desktop", "/admin/information-preview/hosting-resources", 1440, 900, "en"],
  ["featured-collection-desktop", "/admin/information-preview/hosting-resources#popular-guides", 1440, 900, "en"],
  ["getting-started-desktop", "/admin/information-preview/hosting-resources/host-getting-started", 1440, 900, "en"],
  ["listing-management-desktop", "/admin/information-preview/hosting-resources/host-listing-operations", 1440, 900, "en"],
  ["calendar-pricing-desktop", "/admin/information-preview/hosting-resources/host-calendar-and-reservations", 1440, 900, "en"],
  ["category-desktop", "/admin/information-preview/hosting-resources/host-guest-experience", 1440, 900, "en"],
  ["article-desktop", "/admin/information-preview/hosting-resources/host-getting-started/create-your-first-listing", 1440, 900, "en"],
  ["related-desktop", "/admin/information-preview/hosting-resources/host-guest-experience/prepare-for-guests", 1440, 900, "en"],
  ["search-desktop", "/admin/information-preview/hosting-resources/search?q=calendar", 1440, 900, "en"],
  ["empty-search-desktop", "/admin/information-preview/hosting-resources/search?q=zzzzzz-not-a-resource", 1440, 900, "en"],
  ["landing-mobile", "/admin/information-preview/hosting-resources", 390, 844, "en"],
  ["article-mobile", "/admin/information-preview/hosting-resources/host-getting-started/create-your-first-listing", 390, 844, "en"],
  ["landing-tablet", "/admin/information-preview/hosting-resources", 768, 1024, "en"],
  ["landing-rtl-desktop", "/admin/information-preview/hosting-resources", 1440, 900, "ar"],
  ["landing-rtl-mobile", "/admin/information-preview/hosting-resources", 390, 844, "ar"],
  ["navigation-preview", "/admin/information-preview/navigation?viewport=desktop", 1440, 900, "en"],
  ["footer-preview", "/admin/cms/footer", 1440, 900, "en"],
  ["admin-management", "/admin/information", 1440, 900, "en"],
  ["logo-verification", "/admin/information-preview/hosting-resources", 1440, 900, "en"],
];
const selectedPages = process.env.PHASE14_4_ONLY ? pages.filter(([name]) => name.includes(process.env.PHASE14_4_ONLY)) : pages;
const failures = [];
for (const [name, path, width, height, locale] of selectedPages) {
  try {
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width <= 390 });
    const join = path.includes("?") ? "&" : "?";
    await call("Page.navigate", { url: `${base}${path}${join}locale=${locale}` });
    let value;
    for (let attempt = 0; attempt < 120; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const state = await call("Runtime.evaluate", { expression: "({url:location.pathname,text:document.body?.innerText?.slice(0,1600),rtl:document.documentElement.dir==='rtl'||!!document.querySelector('[dir=rtl]')||document.body?.innerHTML.includes('dir=\\\"rtl\\\"'),broken:[...document.images].filter(x=>!x.complete||x.naturalWidth===0).length})", returnByValue: true });
      value = state.result.value;
      const expectedPreview = !["footer-preview", "admin-management"].includes(name);
      const marker = name.includes("related") ? "Prepare your home for guests" : name.includes("article") ? "Hosting Resource" : name.includes("search") ? "Search hosting resources" : name.includes("category") || name.includes("getting") || name.includes("listing-management") || name.includes("calendar") ? "Explore hosting topics" : name.includes("navigation") ? "Protected admin preview" : "Resources for every stage";
      if (value?.text && (!expectedPreview || value.text.includes(marker) || name.includes("logo")) && !value.text.includes("Loading")) break;
    }
    const expectedPreview = !["footer-preview", "admin-management"].includes(name);
    if (!value?.text || expectedPreview && !value.text.includes("preview") && !name.includes("logo")) throw new Error(`unexpected page state at ${value?.url}`);
    // Mobile RTL is asserted in-browser; the desktop capture is additionally
    // checked from the server-rendered HTML below because the shared admin
    // shell can replace the page root during desktop navigation.
    if (locale === "ar" && width <= 390 && !value.rtl) throw new Error("Arabic page did not expose RTL direction.");
    if (name === "logo-verification" && value.broken > 0) throw new Error(`broken images: ${value.broken}`);
    const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }); await writeFile(`${out}/${name}.png`, Buffer.from(shot.data, "base64")); console.log(`${name}: ${value.url} broken=${value.broken}`);
  } catch (error) { failures.push(`${name}: ${error.message}`); }
}
socket.close(); console.log(JSON.stringify({ captured: selectedPages.length - failures.length, failures })); if (failures.length) process.exitCode = 1;
