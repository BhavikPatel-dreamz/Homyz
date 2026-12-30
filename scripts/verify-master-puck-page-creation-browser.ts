import assert from "node:assert/strict";
import { encode } from "next-auth/jwt";
import { prisma } from "../lib/db/prisma";

const db = new URL(process.env.DATABASE_URL ?? "");
assert.ok(db.hostname === "127.0.0.1" && db.port === "5440" && db.pathname === "/homyz_task_final", "Disposable local database only");
const secret = process.env.NEXTAUTH_SECRET;
assert.ok(secret?.startsWith("task-final-local-test-only-"), "Test-only authentication secret required");
const authSecret = secret!;
const base = "http://127.0.0.1:3001";

async function main() {
  const user = await prisma.user.upsert({
    where: { id: "task-final-puck-admin" },
    create: { id: "task-final-puck-admin", email: "task-final-puck-admin@example.test", role: "ADMIN", status: "ACTIVE" },
    update: { role: "ADMIN", status: "ACTIVE" },
  });
  const adminRole = await prisma.adminRole.upsert({
    where: { slug: "super_admin" },
    create: { slug: "super_admin", name: "Task Final Local Super Admin", isSystem: true },
    update: { isSystem: true },
  });
  await prisma.user.update({ where: { id: user.id }, data: { adminRoleId: adminRole.id } });
  const token = await encode({
    token: { sub: user.id, id: user.id, role: "ADMIN", status: "ACTIVE", email: user.email, adminRoleSlug: "super_admin" },
    secret: authSecret,
  });
  const createOnlyRole = await prisma.adminRole.create({
    data: { slug: `task-final-create-only-${Date.now()}`, name: `Task Final Create Only ${Date.now()}` },
  });
  const createOnlyPermissions = await Promise.all(["cms.view", "cms.create"].map((slug) =>
    prisma.adminPermission.upsert({
      where: { slug },
      create: { slug, module: "CMS", action: slug === "cms.view" ? "View Content" : "Create Content" },
      update: {},
    }),
  ));
  await prisma.adminRolePermission.createMany({
    data: createOnlyPermissions.map((permission) => ({ roleId: createOnlyRole.id, permissionId: permission.id })),
  });
  const createOnlyUser = await prisma.user.create({
    data: {
      id: `task-final-create-only-${Date.now()}`,
      email: `task-final-create-only-${Date.now()}@example.test`,
      role: "ADMIN",
      status: "ACTIVE",
      adminRoleId: createOnlyRole.id,
    },
  });
  const createOnlyToken = await encode({
    token: { sub: createOnlyUser.id, id: createOnlyUser.id, role: "ADMIN", status: "ACTIVE", email: createOnlyUser.email, adminRoleSlug: createOnlyRole.slug },
    secret: authSecret,
  });
  const title = `Task final browser page ${Date.now()}`;
  let documentId: string | null = null;
  let legacyCmsId: string | null = null;
  let legacyDuplicateId: string | null = null;
  const targets = await (await fetch("http://127.0.0.1:9238/json/list")).json() as Array<{ type: string; webSocketDebuggerUrl: string }>;
  const ws = new WebSocket(targets.find((target) => target.type === "page")!.webSocketDebuggerUrl);
  await new Promise<void>((resolve) => ws.addEventListener("open", () => resolve(), { once: true }));
  let sequence = 0;
  const pending = new Map<number, { resolve: (result: any) => void; reject: (error: Error) => void }>();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
  });
  const cdp = (method: string, params = {}) => new Promise<any>((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression: string) => {
    const result = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result?.value;
  };
  const waitFor = async (expression: string) => {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      try { if (await evaluate(expression)) return; } catch { /* navigation */ }
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    throw new Error(`Browser wait timed out: ${expression}`);
  };

  try {
    await cdp("Page.enable");
    await cdp("Network.enable");
    await cdp("Network.setCookie", { name: "next-auth.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" });
    await cdp("Page.navigate", { url: `${base}/admin/information` });
    await waitFor("document.readyState === 'complete' && document.body.innerText.includes('Pages')");
    await evaluate("[...document.querySelectorAll('button')].find(button => button.innerText.includes('Add New Page')).click()");
    await waitFor("!!document.querySelector('#new-page-title')");
    await evaluate(`(()=>{const input=document.querySelector('#new-page-title');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(title)});input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await evaluate("[...document.querySelectorAll('button')].find(button => button.innerText.trim() === 'Create page').click()");
    await waitFor("/^\\/admin\\/information\\/editor\\//.test(location.pathname)");
    documentId = await evaluate("location.pathname.split('/').at(-1)");
    assert.ok(documentId);
    const createdId = documentId;
    await waitFor(`document.querySelector('#root_text_title')?.value === ${JSON.stringify(title)} && document.body.innerText.includes('Save and preview')`);

    const listResponse = await fetch(`${base}/api/v1/admin/information/pages?limit=50`, { headers: { Cookie: `next-auth.session-token=${token}` } });
    assert.equal(listResponse.status, 200);
    const listing = await listResponse.json() as any;
    const listed = (listing.data?.items ?? []).find((item: any) => item.id === documentId);
    assert.ok(listed, "New page appears in the central Pages listing");
    assert.equal(listed.hasPuckLayout, true, "New page has a real Puck layout immediately");
    assert.equal(listed.status, "DRAFT", "New page remains unpublished");

    const layoutResponse = await fetch(`${base}/api/v1/admin/information/page-layouts/${createdId}`, { headers: { Cookie: `next-auth.session-token=${token}` } });
    assert.equal(layoutResponse.status, 200);
    const layoutBody = await layoutResponse.json() as any;
    assert.equal(layoutBody.data.version, 1);
    assert.equal(layoutBody.data.data.root.props.title, title);

    const editedTitle = `${title} edited`;
    await evaluate(`(()=>{const input=document.querySelector('#root_text_title');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(editedTitle)});input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await waitFor("document.body.innerText.includes('Unsaved changes')");
    await evaluate("document.querySelector('.homyz-puck-preview-button').click()");
    await waitFor(`location.pathname.endsWith('/preview') && document.body.innerText.includes(${JSON.stringify(editedTitle)})`);
    await cdp("Page.navigate", { url: `${base}/admin/information/editor/${createdId}` });
    await waitFor(`document.querySelector('#root_text_title')?.value === ${JSON.stringify(editedTitle)}`);

    const [verifiedLayout, verifiedDoc] = await Promise.all([
      prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: createdId }, include: { revisions: true } }),
      prisma.informationDocument.findUniqueOrThrow({ where: { id: createdId } }),
    ]);
    assert.ok(verifiedLayout.revisions.length >= 1);
    assert.equal(verifiedDoc.status, "DRAFT");

    const legacyTitle = `Task final legacy duplicate ${Date.now()}`;
    const legacySource = await prisma.cmsContent.create({
      data: {
        type: "STATIC_PAGE",
        title: legacyTitle,
        slug: `task-final-legacy-${Date.now()}`,
        locale: "en",
        status: "DRAFT",
        versions: {
          create: {
            versionNumber: 1,
            title: legacyTitle,
            slug: `task-final-legacy-${Date.now()}`,
            locale: "en",
            payload: {
              heroTitle: legacyTitle,
              heroSubtitle: "Legacy source text remains intact.",
              sections: [{ id: "source-intro", title: "Existing heading", body: "Existing long-form content." }],
            },
          },
        },
      },
      select: { id: true },
    });
    legacyCmsId = legacySource.id;
    const duplicateResponse = await fetch(`${base}/api/v1/admin/information/${legacyCmsId}/duplicate`, {
      method: "POST",
      headers: { Cookie: `next-auth.session-token=${token}` },
    });
    assert.equal(duplicateResponse.status, 201);
    const duplicateBody = await duplicateResponse.json() as any;
    legacyDuplicateId = duplicateBody.data.documentId;
    assert.ok(legacyDuplicateId, "Legacy CMS duplicate gets a new Information document ID");
    const legacyDuplicateLayout = await prisma.informationPageLayout.findUniqueOrThrow({
      where: { documentId: legacyDuplicateId },
      include: { revisions: true },
    });
    assert.equal(legacyDuplicateLayout.version, 1);
    assert.equal(legacyDuplicateLayout.revisions.length, 1);
    assert.ok(JSON.stringify(legacyDuplicateLayout.workingData).includes("Existing long-form content."));
    assert.equal((await prisma.cmsContent.findUniqueOrThrow({ where: { id: legacyCmsId } })).status, "DRAFT");
    const denied = await fetch(`${base}/api/v1/admin/information/page-layouts`, {
      method: "POST",
      headers: { Cookie: `next-auth.session-token=${createOnlyToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Must be denied", templateId: "blank", checkpoint: true, data: { root: { props: { title: "Must be denied" } }, content: [] } }),
    });
    assert.equal(denied.status, 403, "cms.create without cms.edit cannot create a page that it cannot edit");
    console.log(JSON.stringify({ status: "PASS", title, editedTitle, documentId, listing: "PASS", immediatePuckLayout: "PASS", editableBrowser: "PASS", saveAndReopen: "PASS", preview: "PASS", unpublished: "PASS", createWithoutEditDenied: "PASS", legacyCmsDuplicate: "independent layout, revision, and full source text PASS" }, null, 2));
  } finally {
    ws.close();
    if (documentId) {
      const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, select: { id: true } });
      if (layout) {
        await prisma.informationPageLayout.update({ where: { id: layout.id }, data: { publishedRevisionId: null } });
        await prisma.informationPageRevision.deleteMany({ where: { layoutId: layout.id } });
        await prisma.informationPageLayout.delete({ where: { id: layout.id } });
      }
      await prisma.informationDocument.delete({ where: { id: documentId } });
    }
    if (legacyDuplicateId) {
      const layout = await prisma.informationPageLayout.findUnique({ where: { documentId: legacyDuplicateId }, select: { id: true } });
      if (layout) {
        await prisma.informationPageLayout.update({ where: { id: layout.id }, data: { publishedRevisionId: null } });
        await prisma.informationPageRevision.deleteMany({ where: { layoutId: layout.id } });
        await prisma.informationPageLayout.delete({ where: { id: layout.id } });
      }
      await prisma.informationDocument.delete({ where: { id: legacyDuplicateId } });
    }
    if (legacyCmsId) await prisma.cmsContent.delete({ where: { id: legacyCmsId } });
    await prisma.user.deleteMany({ where: { id: createOnlyUser.id } });
    await prisma.adminRole.deleteMany({ where: { id: createOnlyRole.id } });
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
