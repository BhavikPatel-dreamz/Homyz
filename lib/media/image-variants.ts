export type GeneratedVariant = {
  variantName: "thumbnail" | "medium";
  buffer: Buffer;
  mimeType: "image/webp";
  extension: ".webp";
  width: number;
  height: number;
  size: number;
};

const VARIANT_TARGETS: Array<{ name: "thumbnail" | "medium"; maxWidth: number; quality: number }> = [
  { name: "thumbnail", maxWidth: 360, quality: 78 },
  { name: "medium", maxWidth: 960, quality: 82 },
];

/**
 * Generates genuinely resized WebP variants using the already-installed `sharp`
 * library. Skips SVGs (already vector), never upscales smaller originals, and
 * falls back cleanly to an empty list if transcoding is unavailable.
 */
export async function generateImageVariants(
  mimeType: string,
  buffer: Buffer,
): Promise<{
  originalWidth: number | null;
  originalHeight: number | null;
  variants: GeneratedVariant[];
  sharpAvailable: boolean;
}> {
  if (!mimeType.startsWith("image/") || mimeType === "image/svg+xml") {
    return { originalWidth: null, originalHeight: null, variants: [], sharpAvailable: false };
  }

  let sharpFn: (input?: Buffer, options?: import("sharp").SharpOptions) => import("sharp").Sharp;
  try {
    const mod = await import("sharp");
    sharpFn = mod.default;
  } catch {
    return { originalWidth: null, originalHeight: null, variants: [], sharpAvailable: false };
  }

  try {
    const meta = await sharpFn(buffer, { failOn: "none" }).metadata();
    const originalWidth = meta.width ?? null;
    const originalHeight = meta.height ?? null;

    if (!originalWidth || !originalHeight) {
      return { originalWidth, originalHeight, variants: [], sharpAvailable: true };
    }

    const variants: GeneratedVariant[] = [];
    for (const target of VARIANT_TARGETS) {
      // Never upscale images smaller than or equal to target width.
      if (originalWidth <= target.maxWidth) continue;

      const out = await sharpFn(buffer, { failOn: "none" })
        .rotate()
        .resize({ width: target.maxWidth, withoutEnlargement: true })
        .webp({ quality: target.quality })
        .toBuffer({ resolveWithObject: true });

      variants.push({
        variantName: target.name,
        buffer: out.data,
        mimeType: "image/webp",
        extension: ".webp",
        width: out.info.width,
        height: out.info.height,
        size: out.data.length,
      });
    }

    return { originalWidth, originalHeight, variants, sharpAvailable: true };
  } catch {
    return { originalWidth: null, originalHeight: null, variants: [], sharpAvailable: true };
  }
}

