import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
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
  // Import services after env guards pass
  const { cmsMediaService } = await import("../services/cms-media.service");
  const { informationPageLayoutService } = await import("../services/information-page-layout.service");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });

  try {
    const adminRow = await prisma.user.findFirstOrThrow({
      where: { email: "phase12-browser@example.test", role: "ADMIN" },
    });
    const actor: AuthUser = {
      id: adminRow.id,
      email: adminRow.email,
      name: adminRow.name || "Phase 1.4 Admin",
      role: "ADMIN",
      status: "ACTIVE",
      permissions: ["*"],
    };

    const seedFiles: Array<{ path: string; name: string; mime: string; title: string; alt: string; kind: "cms-media" | "homepage" | "branding" }> = [
      { path: "public/images/information/host-landing-hero.png", name: "host-landing-hero.png", mime: "image/png", title: "Host Landing Hero", alt: "Host preparing a welcoming Homyz home", kind: "homepage" },
      { path: "public/images/listing/listing-img-01.png", name: "listing-living-room.png", mime: "image/png", title: "Sunlit Living Room", alt: "Bright living room setup for Homyz guests", kind: "cms-media" },
      { path: "public/images/listing/listing-img-02.png", name: "listing-bedroom.png", mime: "image/png", title: "Guest Bedroom", alt: "Calm bedroom ready for guest arrival", kind: "cms-media" },
      { path: "public/images/listing/listing-img-03.png", name: "listing-workspace.png", mime: "image/png", title: "Host Workspace", alt: "Dedicated desk and natural light workspace", kind: "cms-media" },
    ];

    // 1. Seed real assets into isolated media server & DB (skip duplicate seed if already present)
    const uploaded = new Map<string, { id: string; url: string; width: number | null; height: number | null; alt: string }>();
    for (const file of seedFiles) {
      const existing = await prisma.cmsMediaAsset.findFirst({
        where: { originalFilename: file.name, status: "READY" },
      });
      if (existing) {
        uploaded.set(file.name, {
          id: existing.id,
          url: `http://127.0.0.1:4014/uploads/${existing.url.split("/uploads/")[1] ?? existing.key}`,
          width: existing.width,
          height: existing.height,
          alt: existing.altText || file.alt,
        });
        continue;
      }
      const buffer = await readFile(file.path);
      const asset = await cmsMediaService.uploadMedia(actor, {
        buffer,
        fileName: file.name,
        mimeType: file.mime,
        size: buffer.length,
        title: file.title,
        altText: file.alt,
        caption: `Authorized Phase 1.4 test asset (${file.title})`,
        kind: file.kind,
      });
      assert.ok(asset.width && asset.height, `Expected dimensions for ${file.name}`);
      uploaded.set(file.name, {
        id: asset.id,
        url: asset.url,
        width: asset.width,
        height: asset.height,
        alt: file.alt,
      });
    }

    // Also seed a sanitized SVG brand mark
    const cleanSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 36"><rect width="36" height="36" rx="10" fill="#157a55"/><text x="18" y="24" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="700" fill="#fff">H</text><text x="48" y="24" font-family="sans-serif" font-size="18" font-weight="700" fill="#182b24">Homyz</text></svg>');
    let logoAsset = await prisma.cmsMediaAsset.findFirst({ where: { originalFilename: "homyz-mark.svg", status: "READY" } });
    if (!logoAsset) {
      logoAsset = await cmsMediaService.uploadMedia(actor, {
        buffer: cleanSvg,
        fileName: "homyz-mark.svg",
        mimeType: "image/svg+xml",
        size: cleanSvg.length,
        title: "Homyz Logo Mark",
        altText: "Homyz brand mark",
        kind: "branding",
      });
    }
    const logoUrl = logoAsset.url.includes("http") ? logoAsset.url : `http://127.0.0.1:4014/uploads/${logoAsset.url.split("/uploads/")[1] ?? logoAsset.key}`;

    // Verify HTTP delivery on isolated media server
    for (const [, info] of uploaded) {
      const head = await fetch(info.url, { method: "HEAD" });
      assert.equal(head.status, 200, `Expected HTTP 200 for ${info.url}`);
    }

    // 2. Security negative tests
    const securityResults: Record<string, string> = {};

    // Spoofed PNG
    await assert.rejects(
      () => cmsMediaService.uploadMedia(actor, {
        buffer: Buffer.from("<html>not a png</html>"),
        fileName: "spoof.png",
        mimeType: "image/png",
        size: 22,
      }),
      /does not match/i,
    );
    securityResults.spoofedPng = "REJECTED";

    // Oversized file (>10MB)
    await assert.rejects(
      () => cmsMediaService.uploadMedia(actor, {
        buffer: Buffer.alloc(1024),
        fileName: "huge.png",
        mimeType: "image/png",
        size: 11 * 1024 * 1024,
      }),
      /10 MB/i,
    );
    securityResults.oversized = "REJECTED";

    // Malicious SVG
    await assert.rejects(
      () => cmsMediaService.uploadMedia(actor, {
        buffer: Buffer.from('<svg><script>alert(1)</script></svg>'),
        fileName: "evil.svg",
        mimeType: "image/svg+xml",
        size: 36,
      }),
      /unsupported active|sanitize/i,
    );
    securityResults.maliciousSvg = "REJECTED";

    // Duplicate SHA-256 detection (and immediate cleanup of temp duplicate)
    const dupBuf = await readFile("public/images/listing/listing-img-01.png");
    const dupUpload = await cmsMediaService.uploadMedia(actor, {
      buffer: dupBuf,
      fileName: "duplicate-check.png",
      mimeType: "image/png",
      size: dupBuf.length,
    });
    assert.ok(dupUpload.duplicateOf?.id, "Expected duplicateOf hint for identical SHA-256 upload");
    securityResults.duplicateDetection = `DETECTED (${dupUpload.duplicateOf.id})`;

    // Delete unused duplicate asset -> MUST succeed
    const delUnused = await cmsMediaService.deleteMedia(actor, dupUpload.id);
    assert.equal(delUnused.deleted, true);
    securityResults.unusedDelete = "DELETED";

    // Base64 data URL inside Puck draft JSON -> MUST reject
    await assert.rejects(
      () => informationPageLayoutService.create(actor.id, {
        title: "Bad Base64",
        templateId: "blank",
        data: {
          root: { props: { title: "Bad Base64", description: "", background: "white" } },
          content: [{ type: "Image", props: { id: "b64-1", src: "data:image/png;base64,iVBORw0KGgo=", alt: "", caption: "", radius: 8 } }],
        },
      }),
      /base64/i,
    );
    securityResults.base64Rejected = "REJECTED";

    // Unknown assetId inside Puck draft JSON -> MUST reject
    await assert.rejects(
      () => informationPageLayoutService.create(actor.id, {
        title: "Bad Asset ID",
        templateId: "blank",
        data: {
          root: { props: { title: "Bad Asset ID", description: "", background: "white" } },
          content: [{ type: "Image", props: { id: "bad-aid-1", src: "", assetId: "does-not-exist-xyz", alt: "", caption: "", radius: 8 } }],
        },
      }),
      /does not exist/i,
    );
    securityResults.unknownAssetIdRejected = "REJECTED";

    // Archived asset newly attached -> MUST reject
    const archTemp = await cmsMediaService.uploadMedia(actor, {
      buffer: cleanSvg,
      fileName: "archived-temp.svg",
      mimeType: "image/svg+xml",
      size: cleanSvg.length,
    });
    await cmsMediaService.updateMediaMetadata(actor, archTemp.id, { status: "ARCHIVED" });
    await assert.rejects(
      () => informationPageLayoutService.create(actor.id, {
        title: "Archived Asset Test",
        templateId: "blank",
        data: {
          root: { props: { title: "Archived Asset Test", description: "", background: "white" } },
          content: [{ type: "Image", props: { id: "arch-1", src: archTemp.url, assetId: archTemp.id, alt: "", caption: "", radius: 8 } }],
        },
      }),
      /archived/i,
    );
    securityResults.archivedAssetRejected = "REJECTED";
    await cmsMediaService.deleteMedia(actor, archTemp.id);

    // 3. Attach real isolated Media Library assets to all 6 Phase 1.3 sample drafts (by URL + *AssetId)
    const heroInfo = uploaded.get("host-landing-hero.png")!;
    const img1 = uploaded.get("listing-living-room.png")!;
    const img2 = uploaded.get("listing-bedroom.png")!;
    const img3 = uploaded.get("listing-workspace.png")!;

    const mapUrlToAsset = new Map<string, { id: string; url: string }>([
      ["/images/information/host-landing-hero.png", { id: heroInfo.id, url: heroInfo.url }],
      ["/images/listing/listing-img-01.png", { id: img1.id, url: img1.url }],
      ["/images/listing/listing-img-02.png", { id: img2.id, url: img2.url }],
      ["/images/listing/listing-img-03.png", { id: img3.id, url: img3.url }],
    ]);

    function rewriteMedia(node: Record<string, unknown>, type?: string): void {
      if (type === "Header" || type === "Footer") {
        node.logoUrl = logoUrl;
        node.logoAssetId = logoAsset!.id;
      }
      if (type === "ResourceHero") {
        node.searchPlaceholder = "Search guides…";
      }
      const pairs: Array<[string, string]> = [
        ["imageUrl", "imageAssetId"],
        ["backgroundImage", "backgroundAssetId"],
        ["posterUrl", "posterAssetId"],
        ["src", "assetId"],
        ["avatarUrl", "avatarAssetId"],
        ["logoUrl", "logoAssetId"],
      ];
      for (const [urlKey, idKey] of pairs) {
        const val = node[urlKey];
        if (typeof val === "string" && mapUrlToAsset.has(val)) {
          const hit = mapUrlToAsset.get(val)!;
          node[urlKey] = hit.url;
          node[idKey] = hit.id;
        }
      }
      for (const [key, val] of Object.entries(node)) {
        if (Array.isArray(val)) {
          for (const item of val) {
            if (item && typeof item === "object" && !Array.isArray(item)) {
              const obj = item as Record<string, unknown>;
              if (typeof obj.type === "string" && obj.props && typeof obj.props === "object") {
                rewriteMedia(obj.props as Record<string, unknown>, obj.type);
              } else {
                rewriteMedia(obj);
              }
            }
          }
        } else if (val && typeof val === "object" && key === "props") {
          rewriteMedia(val as Record<string, unknown>, typeof node.type === "string" ? node.type : undefined);
        }
      }
    }

    const updatedDrafts: Array<{ templateId: string; documentId: string; version: number }> = [];
    for (const templateId of ["showcase", "help-center", "hosting-resources", "about", "policy", "contact-support"]) {
      const row = await prisma.informationPageLayout.findFirst({
        where: { templateId },
        orderBy: { updatedAt: "desc" },
      });
      if (!row) continue;
      const cloned = structuredClone(row.workingData) as Record<string, unknown>;
      const content = Array.isArray(cloned.content) ? cloned.content : [];
      for (const block of content) {
        if (block && typeof block === "object" && (block as Record<string, unknown>).props) {
          rewriteMedia((block as Record<string, unknown>).props as Record<string, unknown>, String((block as Record<string, unknown>).type));
        }
      }
      const saved = await informationPageLayoutService.save(actor.id, row.documentId, {
        version: row.version,
        data: cloned,
        checkpoint: true,
      });
      updatedDrafts.push({ templateId, documentId: saved.documentId, version: saved.version });
    }

    // 4. Verify deletion protection for referenced asset
    const heroUsage = await cmsMediaService.getMediaUsage(heroInfo.id);
    assert.ok(heroUsage.currentDraftCount > 0, "Expected Puck draft reference count > 0");
    assert.equal(heroUsage.canPermanentlyDelete, false);
    await assert.rejects(
      () => cmsMediaService.deleteMedia(actor, heroInfo.id),
      /currently used/i,
    );

    // 5. Verify draft duplication preserves media references
    const resourceRow = updatedDrafts.find((d) => d.templateId === "hosting-resources")!;
    const dupDraft = await informationPageLayoutService.duplicate(actor.id, resourceRow.documentId);
    const dupJson = JSON.stringify(dupDraft.data);
    assert.ok(dupJson.includes(heroInfo.id), "Expected duplicated draft to preserve hero assetId");
    // Clean up duplicated scratch draft
    await prisma.informationPageRevision.deleteMany({ where: { layout: { documentId: dupDraft.documentId } } });
    await prisma.informationPageLayout.delete({ where: { documentId: dupDraft.documentId } });
    await prisma.informationDocumentTranslation.deleteMany({ where: { documentId: dupDraft.documentId } });
    await prisma.informationDocument.delete({ where: { id: dupDraft.documentId } });

    console.log(
      JSON.stringify(
        {
          seededAssets: [...uploaded.entries()].map(([name, v]) => ({ name, ...v })),
          logoAsset: { id: logoAsset.id, url: logoUrl },
          securityResults,
          updatedDrafts,
          heroUsage: {
            totalReferences: heroUsage.totalReferences,
            currentDraftCount: heroUsage.currentDraftCount,
            historicalCount: heroUsage.historicalCount,
            canPermanentlyDelete: heroUsage.canPermanentlyDelete,
            deleteBlocked: true,
          },
          duplicatePreservesAssetIds: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

