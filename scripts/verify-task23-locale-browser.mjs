import { mkdir, writeFile } from "node:fs/promises";
const base = "http://127.0.0.1:3001";
const locales = ["en", "es", "fr", "de", "hi", "ar"];
const routes = ["/help", "/hosting-resources", "/policies/homyz-privacy-policy", "/terms", "/cancellation-policy", "/about", "/hosting", "/referrals", "/accessibility"];
const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find(item => item.type === "page");
if (!target) throw new Error("Chrome CDP page target missing");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener("open", resolve, { once: true }));
let serial = 0;
const pending = new Map();
ws.addEventListener("message", event => { const m = JSON.parse(event.data); const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); });
const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++serial; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => { const result = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result?.value; };
const wait = async expression => { const until = Date.now() + 45000; while (Date.now() < until) { try { if (await evaluate(expression)) return; } catch {} await new Promise(r => setTimeout(r, 300)); } throw new Error(`Timed out: ${expression}`); };
const navigate = async path => { await call("Page.navigate", { url: base + path }); await wait("document.readyState === 'complete'"); };
await mkdir("artifacts/task23/screenshots", { recursive: true });
await call("Page.enable"); await call("Runtime.enable");
const results = [];
try {
  for (const locale of locales) {
    await call("Network.setCookie", { name: "homyz_locale", value: locale, url: base, sameSite: "Lax" });
    for (const route of routes) {
      await navigate(route);
      const status = await evaluate("document.querySelector('.homyz-puck-public-root') ? 200 : document.body.innerText.includes('404') ? 404 : 500");
      if (status !== 200) throw new Error(`${locale} ${route} did not render a Puck page`);
      results.push({ locale, route, status: "PASS" });
    }
    for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]]) {
      await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
      await navigate("/about");
      const overflow = await evaluate("document.documentElement.scrollWidth > innerWidth + 1");
      if (overflow) throw new Error(`${locale} About overflows at ${width}px`);
      if (locale === "ar") await wait("document.documentElement.innerHTML.includes('Task 2.3 اختبار العربية')");
      if (locale !== "ar") await wait("document.documentElement.innerHTML.includes('Homyz brings guests and hosts together')");
      const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      await writeFile(`artifacts/task23/screenshots/about-${locale}-${width}.png`, Buffer.from(shot.data, "base64"));
    }
  }
  const result = { status: "PASS", locales, routeCount: results.length, responsiveWidths: [390, 768, 1440], results };
  await writeFile("artifacts/task23-public-browser.json", JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ status: result.status, locales, routeCount: result.routeCount, screenshotCount: locales.length * 3 }));
} finally { ws.close(); }
