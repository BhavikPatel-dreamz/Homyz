export function shouldContainThumbnail(asset: {
  mimeType?: string | null;
  originalFilename?: string | null;
  title?: string | null;
  width?: number | null;
  height?: number | null;
}): boolean {
  const mime = (asset.mimeType || "").toLowerCase();
  if (mime === "image/svg+xml") return true;
  const label = `${asset.title || ""} ${asset.originalFilename || ""}`.toLowerCase();
  if (/\b(logo|wordmark|mark|icon|badge|brand|seal)\b/.test(label)) return true;
  if (asset.width && asset.height && asset.height > 0) {
    const ratio = asset.width / asset.height;
    // Very wide banners or very tall strips read better uncropped inside thumbnails.
    if (ratio > 2.4 || ratio < 0.42) return true;
  }
  return false;
}

export function getPreferredVariantUrl(
  asset: {
    url: string;
    variants?: Array<{ variantName: string; url: string }>;
  },
  preferred: "thumbnail" | "medium" | "desktop",
): string {
  const variants = asset.variants ?? [];
  const exact = variants.find((v) => v.variantName === preferred);
  if (exact?.url) return exact.url;
  if (preferred === "thumbnail") {
    const med = variants.find((v) => v.variantName === "medium");
    if (med?.url) return med.url;
  }
  return asset.url;
}

