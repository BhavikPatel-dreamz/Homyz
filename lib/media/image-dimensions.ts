import { createHash } from "node:crypto";

export interface ImageDimensions {
  width: number | null;
  height: number | null;
}

export function computeBufferSha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function parsePngDimensions(buffer: Buffer): ImageDimensions {
  if (buffer.length < 24) return { width: null, height: null };
  // IHDR chunk starts at byte 16 (width uint32 BE, height uint32 BE)
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: null, height: null };
  }
  return { width, height };
}

function parseJpegDimensions(buffer: Buffer): ImageDimensions {
  let offset = 2;
  while (offset + 8 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    // Standalone markers without length field
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (offset + 4 > buffer.length) break;
    const segmentLength = buffer.readUInt16BE(offset + 2);
    if (segmentLength < 2) break;
    // Start Of Frame markers (SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15)
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3)
      || (marker >= 0xc5 && marker <= 0xc7)
      || (marker >= 0xc9 && marker <= 0xcb)
      || (marker >= 0xcd && marker <= 0xcf);
    if (isSof && offset + 9 <= buffer.length) {
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      if (width > 0 && height > 0) return { width, height };
      return { width: null, height: null };
    }
    offset += 2 + segmentLength;
  }
  return { width: null, height: null };
}

function parseWebpDimensions(buffer: Buffer): ImageDimensions {
  if (buffer.length < 30) return { width: null, height: null };
  const chunk = buffer.subarray(12, 16).toString("ascii");
  if (chunk === "VP8X") {
    const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
    const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
    return width > 0 && height > 0 ? { width, height } : { width: null, height: null };
  }
  if (chunk === "VP8L" && buffer.length >= 25) {
    const b0 = buffer[21];
    const b1 = buffer[22];
    const b2 = buffer[23];
    const b3 = buffer[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return width > 0 && height > 0 ? { width, height } : { width: null, height: null };
  }
  if (chunk === "VP8 " && buffer.length >= 30) {
    const width = buffer.readUInt16LE(26) & 0x3fff;
    const height = buffer.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : { width: null, height: null };
  }
  return { width: null, height: null };
}

function parseSvgDimensions(buffer: Buffer): ImageDimensions {
  const text = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("utf8");
  const svgTag = text.match(/<svg\b[^>]*>/i)?.[0];
  if (!svgTag) return { width: null, height: null };
  const widthMatch = svgTag.match(/\bwidth\s*=\s*["']\s*(\d+(?:\.\d+)?)/i);
  const heightMatch = svgTag.match(/\bheight\s*=\s*["']\s*(\d+(?:\.\d+)?)/i);
  if (widthMatch && heightMatch) {
    return {
      width: Math.round(Number(widthMatch[1])),
      height: Math.round(Number(heightMatch[1])),
    };
  }
  const viewBox = svgTag.match(/\bviewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/i);
  if (viewBox) {
    return {
      width: Math.round(Number(viewBox[1])),
      height: Math.round(Number(viewBox[2])),
    };
  }
  return { width: null, height: null };
}

export function extractImageDimensions(mimeType: string, buffer: Buffer): ImageDimensions {
  try {
    if (mimeType === "image/png") return parsePngDimensions(buffer);
    if (mimeType === "image/jpeg") return parseJpegDimensions(buffer);
    if (mimeType === "image/webp") return parseWebpDimensions(buffer);
    if (mimeType === "image/svg+xml") return parseSvgDimensions(buffer);
    return { width: null, height: null };
  } catch {
    return { width: null, height: null };
  }
}

