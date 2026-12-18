const base = "http://127.0.0.1:3000";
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
const errors = [];
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.method === "Runtime.exceptionThrown") {
    errors.push({ type: "exception", text: message.params.exceptionDetails?.text ?? "Runtime exception" });
  }
  if (message.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(message.params.type)) {
    errors.push({ type: "console", text: message.params.args?.map((arg) => arg.value ?? arg.description ?? "").join(" ") ?? message.params.type });
  }
  if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
    errors.push({ type: "log", text: message.params.entry.text });
  }
  if (message.method === "Network.loadingFailed" && message.params.type !== "Image") {
    errors.push({ type: "network", text: `${message.params.errorText} (${message.params.type})` });
  }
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

await call("Runtime.enable");
await call("Log.enable");
await call("Network.enable");
await call("Page.enable");
await call("Page.navigate", { url: `${base}/admin/information` });
await new Promise((resolve) => setTimeout(resolve, 8000));
const state = await call("Runtime.evaluate", { expression: "({url:location.href, title:document.title, hasWorkspace:Boolean(document.querySelector('#information-overview-heading'))})", returnByValue: true });
console.log(JSON.stringify({ ...state.result.value, errors }, null, 2));
socket.close();
if (errors.length) process.exitCode = 1;
