import assert from "node:assert/strict";
import test from "node:test";
import { collectMediaAssetIds, formatMediaBytes, resolveObjectPosition } from "../types/media";
import { computeBufferSha256, extractImageDimensions } from "../../../lib/media/image-dimensions";
import { sanitizePublicSvg, validatePublicImageUpload } from "../../../lib/media/public-image-validation";
import { pageBuilderConfig } from "./page-builder-config";

test("collectMediaAssetIds recursively finds all nested media asset references", () => {
  const sample = {
    root: { props: { backgroundAssetId: "asset-root-bg" } },
    content: [
      {
        type: "Hero",
        props: {
          id: "h1",
          imageAssetId: "asset-hero",
          backgroundAssetId: "asset-hero-bg",
          content: [
            { type: "Image", props: { id: "img1", assetId: "asset-nested-img" } },
          ],
        },
      },
      {
        type: "Gallery",
        props: {
          id: "g1",
          images: [
            { src: "/uploads/a.png", assetId: "asset-gal-1" },
            { src: "/uploads/b.png", assetId: "asset-gal-2" },
          ],
        },
      },
      {
        type: "Testimonials",
        props: {
          id: "t1",
          items: [{ author: "A", avatarAssetId: "asset-avatar-1" }],
        },
      },
      {
        type: "Header",
        props: { id: "hdr", logoAssetId: "asset-logo-1" },
      },
      {
        type: "Video",
        props: { id: "v1", posterAssetId: "asset-poster-1" },
      },
    ],
  };

  const ids = collectMediaAssetIds(sample);
  assert.deepEqual(
    [...ids].sort(),
    [
      "asset-avatar-1",
      "asset-gal-1",
      "asset-gal-2",
      "asset-hero",
      "asset-hero-bg",
      "asset-logo-1",
      "asset-nested-img",
      "asset-poster-1",
      "asset-root-bg",
    ],
  );
});

test("media helpers format bytes and resolve focal positions safely", () => {
  assert.equal(formatMediaBytes(0), "0 B");
  assert.equal(formatMediaBytes(512), "512 B");
  assert.equal(formatMediaBytes(2048), "2.0 KB");
  assert.equal(resolveObjectPosition("top-right"), "100% 0%");
  assert.equal(resolveObjectPosition(undefined), "50% 50%");
});

test("image dimension parser extracts PNG, SVG, and rejects malformed buffers", () => {
  // Minimal PNG header (120x80)
  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  png.write("IHDR", 12, "ascii");
  png.writeUInt32BE(120, 16);
  png.writeUInt32BE(80, 20);
  assert.deepEqual(extractImageDimensions("image/png", png), { width: 120, height: 80 });

  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180"/></svg>');
  assert.deepEqual(extractImageDimensions("image/svg+xml", svg), { width: 320, height: 180 });
  assert.equal(computeBufferSha256(svg).length, 64);

  assert.deepEqual(extractImageDimensions("image/png", Buffer.from("bad")), { width: null, height: null });
});

test("upload validation rejects spoofed MIME types, oversized files, and active SVG content", () => {
  // Fake PNG containing text
  const fakePng = validatePublicImageUpload({
    fileName: "hack.png",
    mimeType: "image/png",
    size: 16,
    buffer: Buffer.from("not actually png"),
  });
  assert.equal(fakePng?.status, 415);

  // Oversized file (>10MB)
  const tooBig = validatePublicImageUpload({
    fileName: "huge.png",
    mimeType: "image/png",
    size: 11 * 1024 * 1024,
    buffer: Buffer.alloc(16),
  });
  assert.equal(tooBig?.status, 413);

  // Active SVG with script
  const badSvg = sanitizePublicSvg(Buffer.from('<svg><script>alert(1)</script></svg>'));
  assert.ok(badSvg.message);

  // Clean SVG icon passes
  const goodSvg = sanitizePublicSvg(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>'));
  assert.ok(goodSvg.buffer);
});

test("all media-capable Puck components use the custom media picker field instead of raw text URL inputs", () => {
  const checkedFields: Array<[string, { type?: string } | undefined]> = [
    ["Hero.imageUrl", pageBuilderConfig.components.Hero.fields!.imageUrl],
    ["Hero.backgroundImage", pageBuilderConfig.components.Hero.fields!.backgroundImage],
    ["Header.logoUrl", pageBuilderConfig.components.Header.fields!.logoUrl],
    ["Footer.logoUrl", pageBuilderConfig.components.Footer.fields!.logoUrl],
    ["Search Hero.backgroundImage", pageBuilderConfig.components["Search Hero"].fields!.backgroundImage],
    ["Page Header.backgroundImage", pageBuilderConfig.components["Page Header"].fields!.backgroundImage],
    ["Banner.backgroundImage", pageBuilderConfig.components.Banner.fields!.backgroundImage],
    ["Image.src", pageBuilderConfig.components.Image.fields!.src],
    ["Video.posterUrl", pageBuilderConfig.components.Video.fields!.posterUrl],
    ["ArticleCard.imageUrl", pageBuilderConfig.components.ArticleCard.fields!.imageUrl],
    ["ImageCard.imageUrl", pageBuilderConfig.components.ImageCard.fields!.imageUrl],
    ["CategoryCard.imageUrl", pageBuilderConfig.components.CategoryCard.fields!.imageUrl],
    ["ImageWithText.imageUrl", pageBuilderConfig.components.ImageWithText.fields!.imageUrl],
    ["ResourceHero.imageUrl", pageBuilderConfig.components.ResourceHero.fields!.imageUrl],
    ["FeaturedGuide.imageUrl", pageBuilderConfig.components.FeaturedGuide.fields!.imageUrl],
    ["InformationBox.imageUrl", pageBuilderConfig.components.InformationBox.fields!.imageUrl],
    ["root.backgroundImage", pageBuilderConfig.root!.fields!.backgroundImage],
  ];

  for (const [label, field] of checkedFields) {
    assert.equal(field?.type, "custom", `Expected ${label} to use custom media picker field`);
  }
  assert.equal(
    (pageBuilderConfig.categories as Record<string, { title?: string }>).other?.title,
    "Legacy (Phase 1.1/1.2)",
  );
});

