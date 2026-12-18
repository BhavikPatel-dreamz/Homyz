const base = "http://127.0.0.1:3000";
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) throw new Error("Staging admin credentials are required.");

const cookies = new Map();
function remember(response) {
  for (const raw of response.headers.getSetCookie()) {
    const pair = raw.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
}
const cookieHeader = () => [...cookies].map(([key, value]) => `${key}=${value}`).join("; ");
let response = await fetch(`${base}/api/auth/csrf`);
remember(response);
const { csrfToken } = await response.json();
response = await fetch(`${base}/api/auth/callback/credentials`, {
  method: "POST", redirect: "manual",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookieHeader() },
  body: new URLSearchParams({ csrfToken, email, password, callbackUrl: `${base}/admin/information`, json: "true" }),
});
remember(response);
if (![...cookies.keys()].some((key) => key.includes("session-token"))) throw new Error("Staging login failed.");

const listResponse = await fetch(`${base}/api/v1/admin/information?view=documents&source=source`, { headers: { Cookie: cookieHeader() } });
if (!listResponse.ok) throw new Error(`Source list failed: ${listResponse.status}`);
const sourceDocuments = (await listResponse.json()).data;
if (sourceDocuments.length !== 74) throw new Error(`Expected 74 sources, got ${sourceDocuments.length}.`);
const results = [];
for (const document of sourceDocuments) {
  const category = document.categories[0]?.slug;
  const path = document.kind === "POLICY"
    ? `/admin/information-preview/policies/${document.slug}`
    : document.audience === "HOST"
      ? `/admin/information-preview/hosting-resources/${category}/${document.slug}`
      : `/admin/information-preview/help/${category}/${document.slug}`;
  const page = await fetch(`${base}${path}`, { headers: { Cookie: cookieHeader() }, redirect: "manual" });
  const html = await page.text();
  results.push({ number: document.sourceDocumentNumber, path, status: page.status, hasPreview: html.includes("Admin review preview") });
}
const failures = results.filter((result) => result.status !== 200 || !result.hasPreview);
console.log(JSON.stringify({ checked: results.length, passed: results.length - failures.length, failures }));
if (failures.length) process.exitCode = 1;
