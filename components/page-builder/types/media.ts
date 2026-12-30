import type { AspectRatioToken, ObjectFitToken, RadiusToken, TextAlignToken } from "./style-tokens";

export type MediaAssetSummary = {
  id: string;
  key: string;
  url: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  title: string | null;
  altText: string | null;
  status: string;
  metadata?: {
    caption?: string;
    sha256?: string;
    altTexts?: Record<string, string>;
  } | null;
  createdAt?: string;
  variants?: Array<{
    variantName: string;
    url: string;
    width: number;
    height: number;
    size: number;
  }>;
  _count?: {
    references: number;
  };
};

/**
 * Compact, stable media reference persisted in Puck component JSON.
 * Keeps assetId authoritative without duplicating full DB rows or base64 blobs.
 */
export type MediaReference = {
  assetId: string;
  url: string;
  title?: string;
  altText?: string;
  caption?: string;
  mimeType?: string;
  width?: number | null;
  height?: number | null;
};

export type ImagePositionToken =
  | "center"
  | "top"
  | "bottom"
  | "left"
  | "right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export type ImageDisplaySettings = {
  aspectRatio?: AspectRatioToken;
  objectFit?: ObjectFitToken;
  objectPosition?: ImagePositionToken;
  radius?: RadiusToken;
  align?: TextAlignToken;
  overlayColor?: string;
  overlayOpacity?: number;
  decorative?: boolean;
  lazyLoad?: boolean;
  width?: number;
  height?: number;
};

export const IMAGE_POSITION_CSS_MAP: Record<ImagePositionToken, string> = {
  center: "50% 50%",
  top: "50% 0%",
  bottom: "50% 100%",
  left: "0% 50%",
  right: "100% 50%",
  "top-left": "0% 0%",
  "top-right": "100% 0%",
  "bottom-left": "0% 100%",
  "bottom-right": "100% 100%",
};

export function resolveObjectPosition(pos?: ImagePositionToken): string {
  if (!pos) return "50% 50%";
  return IMAGE_POSITION_CSS_MAP[pos] ?? "50% 50%";
}

export function formatMediaBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function extractMediaUrl(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as { url?: unknown }).url === "string") {
    return (value as { url: string }).url;
  }
  return "";
}

export function extractMediaAssetId(value: unknown): string | null {
  if (value && typeof value === "object" && typeof (value as { assetId?: unknown }).assetId === "string") {
    const id = (value as { assetId: string }).assetId.trim();
    return id || null;
  }
  return null;
}

/**
 * Recursively collects all CMS media asset IDs referenced inside a Puck payload.
 * Recognizes assetId, mediaAssetId, imageAssetId, backgroundAssetId, posterAssetId,
 * logoAssetId, and avatarAssetId keys.
 */
const ASSET_ID_KEYS = new Set([
  "assetId",
  "mediaAssetId",
  "imageAssetId",
  "backgroundAssetId",
  "posterAssetId",
  "logoAssetId",
  "avatarAssetId",
]);

export function collectMediaAssetIds(value: unknown, out = new Set<string>()): Set<string> {
  if (!value || typeof value !== "object") return out;
  if (Array.isArray(value)) {
    for (const item of value) collectMediaAssetIds(item, out);
    return out;
  }
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (ASSET_ID_KEYS.has(key) && typeof entry === "string" && entry.trim()) {
      out.add(entry.trim());
    } else if (entry && typeof entry === "object") {
      collectMediaAssetIds(entry, out);
    }
  }
  return out;
}

