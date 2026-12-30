import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import sharp from "sharp";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import type { AuthUser } from "../lib/auth/types";

const dbUrl = process.env.DATABASE_URL || "";
const mediaUrl = process.env.MEDIA_SERVER_URL || "";

if (!dbUrl.includes("127.0.0.1:5439/homyz_puck_phase12")) {
  throw new Error("Refusing to run outside isolated local homyz_puck_phase12 DB.");
}
if (mediaUrl !== "http://127.0.0.1:4014") {
  throw new Error("Refusing to run outside isolated local media server http://127.0.0.1:4014.");
}

async function main() {
  const { cmsMediaService } = await import("../services/cms-media.service");
  const { informationPageLayoutService } = await import("../services/information-page-layout.service");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });

  const createdAssetIds: string[] = [];
  const createdDocIds: string[] = [];

  try {
    const adminRow = await prisma.user.findFirstOrThrow({
      where: { email: "phase12-browser@example.test", role: "ADMIN" },
    });
    const actor: AuthUser = {
      id: adminRow.id,
      email: adminRow.email,
      name: adminRow.name || "Phase 1.4.1 Admin",
      role: "ADMIN",
      status: "ACTIVE",
      permissions: ["*"],
    };

    // 1. Regenerate real WebP variants for all existing assets & remove fake placeholder rows
    const existingAssets = await prisma.cmsMediaAsset.findMany({ orderBy: { createdAt: "asc" } });
    const variantReport = [];
    for (const asset of existingAssets) {
      const res = await cmsMediaService.regenerateVariantsForAsset(asset.id);
      if (asset.mimeType === "image/svg+xml") {
        assert.equal(res.variants.length, 0, "SVG should have 0 fake raster variant rows");
      } else {
        for (const v of res.variants) {
          const head = await fetch(v.url, { method: "HEAD" });
          assert.equal(head.status, 200, `Expected real WebP variant HTTP 200: ${v.url}`);
        }
      }
      const origSize = asset.size;
      const thumb = res.variants.find((v) => v.name === "thumbnail");
      variantReport.push({
        filename: asset.originalFilename,
        mimeType: asset.mimeType,
        originalKB: +(origSize / 1024).toFixed(1),
        thumbnailKB: thumb ? +(thumb.size / 1024).toFixed(1) : null,
        thumbSavingsPct: thumb ? Math.round((1 - thumb.size / origSize) * 100) : null,
        variants: res.variants.map((v) => `${v.name} ${v.width}x${v.height} (${(v.size / 1024).toFixed(1)} KB)`),
      });
    }

    // 2. Verify listMedia() usage counts match getMediaUsage() 100% identically
    const listing = await cmsMediaService.listMedia({ page: 1, limit: 24, status: "READY" });
    const usageParity = [];
    for (const item of listing.items) {
      const full = await cmsMediaService.getMediaUsage(item.id);
      assert.equal(item.usage.totalReferences, full.totalReferences, `Total mismatch for ${item.originalFilename}`);
      assert.equal(item.usage.currentDraftCount, full.currentDraftCount, `Draft mismatch for ${item.originalFilename}`);
      assert.equal(item.usage.historicalCount, full.historicalCount, `Historical mismatch for ${item.originalFilename}`);
      assert.equal(item.usage.livePublishedCount, full.livePublishedCount, `Live mismatch for ${item.originalFilename}`);
      usageParity.push({
        filename: item.originalFilename,
        active: item.usage.activeCount,
        historical: item.usage.historicalCount,
        total: item.usage.totalReferences,
        canDelete: item.usage.canPermanentlyDelete,
      });
    }

    // 3. Complete reference lifecycle test (save -> replace -> duplicate -> restore -> delete)
    const pngA = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 21, g: 122, b: 85 } } }).png().toBuffer();
    const pngB = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 23, g: 63, b: 48 } } }).png().toBuffer();

    const assetA = await cmsMediaService.uploadMedia(actor, {
      buffer: pngA, fileName: "lifecycle-a.png", mimeType: "image/png", size: pngA.length, title: "Lifecycle A",
    });
    createdAssetIds.push(assetA.id);
    const assetB = await cmsMediaService.uploadMedia(actor, {
      buffer: pngB, fileName: "lifecycle-b.png", mimeType: "image/png", size: pngB.length, title: "Lifecycle B",
    });
    createdAssetIds.push(assetB.id);

    // Initially unused
    let usageA = await cmsMediaService.getMediaUsage(assetA.id);
    assert.equal(usageA.totalReferences, 0);

    // Save draft with checkpoint using assetA
    const draft = await informationPageLayoutService.create(actor.id, {
      title: "Lifecycle Test Draft",
      templateId: "blank",
      checkpoint: true,
      data: {
        root: { props: { title: "Lifecycle Test Draft", description: "", background: "white" } },
        content: [{ type: "Image", props: { id: "lc-img-1", src: assetA.url, assetId: assetA.id, alt: "A", caption: "", radius: 8 } }],
      },
    });
    createdDocIds.push(draft.documentId);

    usageA = await cmsMediaService.getMediaUsage(assetA.id);
    assert.equal(usageA.currentDraftCount, 1);
    assert.equal(usageA.historicalCount, 1);

    // Replace assetA with assetB on draft (with checkpoint)
    const replacedData = structuredClone(draft.data);
    (replacedData.content[0].props as Record<string, unknown>).src = assetB.url;
    (replacedData.content[0].props as Record<string, unknown>).assetId = assetB.id;
    const savedV2 = await informationPageLayoutService.save(actor.id, draft.documentId, {
      version: draft.version,
      data: replacedData,
      checkpoint: true,
    });

    usageA = await cmsMediaService.getMediaUsage(assetA.id);
    const usageB = await cmsMediaService.getMediaUsage(assetB.id);
    assert.equal(usageA.currentDraftCount, 0, "Old asset should leave active draft");
    assert.equal(usageA.historicalCount, 1, "Old asset must stay protected by rev #1");
    assert.equal(usageA.canPermanentlyDelete, false, "Old asset still protected from permanent delete");
    assert.equal(usageB.currentDraftCount, 1);

    // Duplicate draft -> assetB active count becomes 2
    const dup = await informationPageLayoutService.duplicate(actor.id, draft.documentId);
    createdDocIds.push(dup.documentId);
    assert.equal((await cmsMediaService.getMediaUsage(assetB.id)).currentDraftCount, 2);

    // Restore rev #1 -> assetA returns to active draft
    const revs = await prisma.informationPageRevision.findMany({
      where: { layout: { documentId: draft.documentId } },
      orderBy: { revisionNumber: "asc" },
    });
    await informationPageLayoutService.save(actor.id, draft.documentId, {
      version: savedV2.version,
      data: revs[0].data,
      checkpoint: true,
      action: "RESTORE",
    });
    assert.equal((await cmsMediaService.getMediaUsage(assetA.id)).currentDraftCount, 1, "Restored rev #1 must reactivate assetA");

    // 4. Larger dataset benchmark (24 additional synthetic PNGs -> total ~29 assets across 2 pages)
    const benchIds: string[] = [];
    for (let i = 1; i <= 24; i += 1) {
      const buf = await sharp({
        create: { width: 480, height: 320, channels: 3, background: { r: (i * 9) % 255, g: (i * 15) % 255, b: 100 } },
      }).png().toBuffer();
      const asset = await cmsMediaService.uploadMedia(actor, {
        buffer: buf,
        fileName: `bench-asset-${String(i).padStart(2, "0")}.png`,
        mimeType: "image/png",
        size: buf.length,
        title: `Benchmark Asset ${String(i).padStart(2, "0")}`,
      });
      benchIds.push(asset.id);
      createdAssetIds.push(asset.id);
    }

    const t0 = performance.now();
    const page1 = await cmsMediaService.listMedia({ page: 1, limit: 24, status: "READY" });
    const p1Ms = Math.round(performance.now() - t0);

    const t1 = performance.now();
    const page2 = await cmsMediaService.listMedia({ page: 2, limit: 24, status: "READY" });
    const p2Ms = Math.round(performance.now() - t1);

    const t2 = performance.now();
    const searchRes = await cmsMediaService.listMedia({ page: 1, limit: 24, search: "bench-asset-05", status: "READY" });
    const searchMs = Math.round(performance.now() - t2);

    assert.equal(page1.items.length, 24);
    assert.ok(page2.items.length >= 5);
    assert.equal(searchRes.items.length, 1);

    console.log(JSON.stringify({
      variantReport,
      usageParity,
      lifecycle: "PASS (upload -> save -> replace -> duplicate -> restore -> historical protection)",
      benchmark: {
        totalReadyAssets: page1.total,
        page1Count: page1.items.length,
        page1Ms: p1Ms,
        page2Count: page2.items.length,
        page2Ms: p2Ms,
        totalPages: page1.totalPages,
        searchResultCount: searchRes.items.length,
        searchMs,
      },
    }, null, 2));
  } finally {
    for (const docId of createdDocIds) {
      await prisma.informationPageRevision.deleteMany({ where: { layout: { documentId: docId } } }).catch(() => {});
      await prisma.informationPageLayout.deleteMany({ where: { documentId: docId } }).catch(() => {});
      await prisma.informationDocumentTranslation.deleteMany({ where: { documentId: docId } }).catch(() => {});
      await prisma.informationDocument.deleteMany({ where: { id: docId } }).catch(() => {});
    }
    const adminRow = await prisma.user.findFirst({ where: { email: "phase12-browser@example.test" } });
    if (adminRow) {
      const cleanupActor: AuthUser = { id: adminRow.id, email: adminRow.email, name: "Cleanup", role: "ADMIN", status: "ACTIVE", permissions: ["*"] };
      for (const id of createdAssetIds) {
        await cmsMediaService.deleteMedia(cleanupActor, id).catch(() => {});
      }
    }
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

