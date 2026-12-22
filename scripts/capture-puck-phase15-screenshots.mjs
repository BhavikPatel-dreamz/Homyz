import { mkdir, writeFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { encode } from "next-auth/jwt";

const base = "http://127.0.0.1:3005";
const dbUrl = "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
const secret = process.env.NEXTAUTH_SECRET;
if (!secret) throw new Error("NEXTAUTH_SECRET required");
if (new URL(dbUrl).pathname !== "/homyz_puck_phase12") throw new Error("Isolated DB required");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
const admin = await prisma.user.findFirstOrThrow({ where: { email: "phase12-browser@example.test", role: "ADMIN" }, include: { adminRole: true } });
const layouts = await prisma.informationPageLayout.findMany({ where: { templateId: { in: ["showcase", "help-center", "hosting-resources", "policy"] } }, orderBy: { updatedAt: "desc" }, select: { documentId: true, templateId: true } });
await prisma.$disconnect();
const ids = Object.fromEntries(layouts.map((layout) => [layout.templateId, layout.documentId]));
const token = await encode({ token: { sub: admin.id, id: admin.id, email: admin.email, name: "Admin", role: "ADMIN", status: "ACTIVE", adminRoleSlug: admin.adminRole?.slug ?? "super_admin", permissions: ["*"] }, secret });
const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json();
const target = targets.find((entry) => entry.type === "page" && entry.webSocketDebuggerUrl);
if (!target) throw new Error("Chrome CDP page target unavailable");
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
let serial = 0;
const pending = new Map();
const errors = [];
const failedRequests = [];
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.method === "Runtime.exceptionThrown") errors.push(message.params?.exceptionDetails?.text ?? "Browser exception");
  if (message.method === "Runtime.consoleAPICalled" && message.params?.type === "error") errors.push(message.params.args?.map((item) => item.value ?? item.description).join(" "));
  if (message.method === "Network.loadingFailed") failedRequests.push(message.params?.errorText ?? "Request failed");
  const active = pending.get(message.id);
  if (!active) return;
  pending.delete(message.id);
  message.error ? active.reject(new Error(message.error.message)) : active.resolve(message.result);
});
const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++serial; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => { const result = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.text); return result.result?.value; };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const output = "artifacts/puck-phase1-5";
await mkdir(output, { recursive: true });
const shot = async (name, width = 1440, height = 900) => {
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await sleep(500);
  const capture = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(`${output}/${name}.png`, Buffer.from(capture.data, "base64"));
};
const navigate = async (path) => {
  await call("Page.navigate", { url: `${base}${path}` });
  await evaluate("(async()=>{for(let i=0;i<160;i++){const t=document.body?.innerText??'';if(document.readyState==='complete'&&t.length>40&&!t.includes('Loading preview…')&&!t.includes('Loading draft…'))return true;await new Promise(r=>setTimeout(r,200))}return false})()");
  await sleep(1200);
};

try {
  await call("Network.enable"); await call("Page.enable"); await call("Runtime.enable");
  await call("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });
  const states = {};
  for (const [template, name] of [["help-center", "help-center-preview"], ["hosting-resources", "hosting-resources-preview"], ["policy", "policy-page-preview"]]) {
    await navigate(`/admin/information/editor/${ids[template]}/preview`);
    states[template] = await evaluate("({url:location.href,text:document.body.innerText.slice(0,900),brokenImages:[...document.images].filter(i=>!i.complete||i.naturalWidth===0).length,overflow:document.documentElement.scrollWidth>innerWidth})");
    await shot(name);
  }
  await shot("policy-tablet", 768, 1024);
  await shot("policy-mobile", 390, 844);
  await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await navigate(`/admin/information/editor/${ids.showcase}`);
  states.editor = await evaluate("({url:location.href,text:document.body.innerText.slice(0,1200),buttons:[...document.querySelectorAll('button')].map(b=>({text:b.innerText.slice(0,60),title:b.getAttribute('title'),'aria-label':b.getAttribute('aria-label')})).filter(b=>b.text||b.title||b['aria-label']).slice(0,30),frames:[...document.querySelectorAll('iframe')].map(f=>({src:f.src,text:f.contentDocument?.body?.innerText.slice(0,1200),sample:f.contentDocument?.body?.querySelector('[id*=showcase]')?.outerHTML.slice(0,900)}))})");
  await shot("dynamic-editor-overview");
  console.log(JSON.stringify({ states, errors, failedRequests }, null, 2));
} finally { socket.close(); }
