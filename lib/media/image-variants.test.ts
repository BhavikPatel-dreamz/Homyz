import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
  getPreferredVariantUrl,
  shouldContainThumbnail,
} from "./image-display";
import { generateImageVariants } from "./image-variants";

test("shouldContainThumbnail detects SVGs, logos, wide banners, and preserves cover for photos", () => {
  assert.equal(shouldContainThumbnail({ mimeType: "image/svg+xml" }), true);
  assert.equal(shouldContainThumbnail({ mimeType: "image/png", originalFilename: "homyz-logo.png" }), true);
  assert.equal(shouldContainThumbnail({ mimeType: "image/png", width: 2000, height: 400 }), true);
  assert.equal(shouldContainThumbnail({ mimeType: "image/png", originalFilename: "bedroom.png", width: 1200, height: 800 }), false);
});

test("getPreferredVariantUrl falls back safely when variant does not exist", () => {
  const withVariants = {
    url: "/orig.png",
    variants: [
      { variantName: "thumbnail", url: "/thumb.webp" },
      { variantName: "medium", url: "/med.webp" },
    ],
  };
  assert.equal(getPreferredVariantUrl(withVariants, "thumbnail"), "/thumb.webp");
  assert.equal(getPreferredVariantUrl(withVariants, "medium"), "/med.webp");
  assert.equal(getPreferredVariantUrl({ url: "/orig.png", variants: [] }, "thumbnail"), "/orig.png");
});

test("generateImageVariants creates real resized WebP files and never upscales small images or SVGs", async () => {
  // Large 1200x800 PNG -> should create thumbnail (360) and medium (960) WebP variants
  const large = await sharp({
    create: { width: 1200, height: 800, channels: 4, background: { r: 21, g: 122, b: 85, alpha: 1 } },
  }).png().toBuffer();

  const resLarge = await generateImageVariants("image/png", large);
  assert.equal(resLarge.originalWidth, 1200);
  assert.equal(resLarge.originalHeight, 800);
  assert.equal(resLarge.variants.length, 2);
  assert.equal(resLarge.variants[0].variantName, "thumbnail");
  assert.equal(resLarge.variants[0].width, 360);
  assert.equal(resLarge.variants[0].mimeType, "image/webp");
  assert.equal(resLarge.variants[1].variantName, "medium");
  assert.equal(resLarge.variants[1].width, 960);

  // Small 240x160 PNG -> MUST NOT upscale, returns 0 variants
  const small = await sharp({
    create: { width: 240, height: 160, channels: 3, background: { r: 100, g: 120, b: 140 } },
  }).png().toBuffer();
  const resSmall = await generateImageVariants("image/png", small);
  assert.equal(resSmall.variants.length, 0);

  // SVG -> skipped (already vector)
  const resSvg = await generateImageVariants("image/svg+xml", Buffer.from("<svg></svg>"));
  assert.equal(resSvg.variants.length, 0);
});

