/**
 * Lightweight, zero-dependency user-agent parser and proxy geo-header reader
 * used for Active Sessions, Login History, and New Device Login alerts.
 */

export type DeviceType = "desktop" | "mobile" | "tablet" | "unknown";

export interface ParsedDeviceInfo {
  deviceType: DeviceType;
  device: string;
  browser: string;
  os: string;
}

export function parseUserAgent(userAgent: string | null | undefined): ParsedDeviceInfo {
  const ua = (userAgent ?? "").trim();
  if (!ua) {
    return {
      deviceType: "unknown",
      device: "Unknown device",
      browser: "Unknown browser",
      os: "Unknown OS",
    };
  }

  let os = "Unknown OS";
  if (/windows nt 10\.0/i.test(ua)) os = "Windows 10/11";
  else if (/windows nt 6\.3/i.test(ua)) os = "Windows 8.1";
  else if (/windows/i.test(ua)) os = "Windows";
  else if (/iphone os ([\d_]+)/i.test(ua)) {
    const match = ua.match(/iphone os ([\d_]+)/i);
    os = match ? `iOS ${match[1].replace(/_/g, ".")}` : "iOS";
  } else if (/ipad.*os ([\d_]+)/i.test(ua)) {
    const match = ua.match(/os ([\d_]+)/i);
    os = match ? `iPadOS ${match[1].replace(/_/g, ".")}` : "iPadOS";
  } else if (/android ([\d.]+)/i.test(ua)) {
    const match = ua.match(/android ([\d.]+)/i);
    os = match ? `Android ${match[1]}` : "Android";
  } else if (/android/i.test(ua)) os = "Android";
  else if (/mac os x ([\d_]+)/i.test(ua)) {
    const match = ua.match(/mac os x ([\d_]+)/i);
    os = match ? `macOS ${match[1].replace(/_/g, ".")}` : "macOS";
  } else if (/cros/i.test(ua)) os = "ChromeOS";
  else if (/linux/i.test(ua)) os = "Linux";

  let deviceType: DeviceType = "desktop";
  let device = "Desktop";
  if (/ipad|tablet/i.test(ua)) {
    deviceType = "tablet";
    device = /ipad/i.test(ua) ? "iPad" : "Tablet";
  } else if (/iphone/i.test(ua)) {
    deviceType = "mobile";
    device = "iPhone";
  } else if (/mobile|android/i.test(ua)) {
    deviceType = "mobile";
    device = /android/i.test(ua) ? "Android Phone" : "Mobile Device";
  } else if (/macintosh|mac os x/i.test(ua)) {
    device = "Mac";
  } else if (/windows/i.test(ua)) {
    device = "Windows PC";
  } else if (/cros/i.test(ua)) {
    device = "Chromebook";
  } else if (/linux/i.test(ua)) {
    device = "Linux PC";
  }

  let browser = "Unknown browser";
  if (/edg(?:e|a|ios)?\/([\d.]+)/i.test(ua)) {
    const m = ua.match(/edg(?:e|a|ios)?\/([\d]+)/i);
    browser = m ? `Edge ${m[1]}` : "Edge";
  } else if (/opr\/([\d.]+)|opera/i.test(ua)) {
    const m = ua.match(/opr\/([\d]+)/i);
    browser = m ? `Opera ${m[1]}` : "Opera";
  } else if (/samsungbrowser\/([\d.]+)/i.test(ua)) {
    const m = ua.match(/samsungbrowser\/([\d]+)/i);
    browser = m ? `Samsung Internet ${m[1]}` : "Samsung Internet";
  } else if (/firefox\/([\d.]+)|fxios\/([\d.]+)/i.test(ua)) {
    const m = ua.match(/(?:firefox|fxios)\/([\d]+)/i);
    browser = m ? `Firefox ${m[1]}` : "Firefox";
  } else if (/chrome\/([\d.]+)|crios\/([\d.]+)/i.test(ua)) {
    const m = ua.match(/(?:chrome|crios)\/([\d]+)/i);
    browser = m ? `Chrome ${m[1]}` : "Chrome";
  } else if (/version\/([\d.]+).*safari/i.test(ua)) {
    const m = ua.match(/version\/([\d]+)/i);
    browser = m ? `Safari ${m[1]}` : "Safari";
  } else if (/safari/i.test(ua)) {
    browser = "Safari";
  } else if (/curl\//i.test(ua)) {
    browser = "curl";
  } else if (/postman/i.test(ua)) {
    browser = "Postman";
  }

  return { deviceType, device, browser, os };
}

type HeaderGetter =
  | Headers
  | Record<string, string | string[] | undefined>
  | null
  | undefined;

function readHeader(headers: HeaderGetter, name: string): string | null {
  if (!headers) return null;
  if (headers instanceof Headers) {
    return headers.get(name)?.trim() || null;
  }
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0]?.trim() || null;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function safeDecodeUriComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function extractApproxLocation(headers: HeaderGetter): string | null {
  const city =
    readHeader(headers, "x-vercel-ip-city") ||
    readHeader(headers, "cf-ipcity") ||
    readHeader(headers, "x-geo-city");
  const region =
    readHeader(headers, "x-vercel-ip-country-region") ||
    readHeader(headers, "x-geo-region");
  const country =
    readHeader(headers, "x-vercel-ip-country") ||
    readHeader(headers, "cf-ipcountry") ||
    readHeader(headers, "x-geo-country");

  if (!city && !region && !country) return null;
  const cleanCountry = country && country !== "XX" && country !== "T1" ? country : null;
  const parts = [
    city ? safeDecodeUriComponent(city) : null,
    region ? safeDecodeUriComponent(region) : null,
    cleanCountry,
  ].filter((part): part is string => Boolean(part));

  return parts.length > 0 ? parts.join(", ") : null;
}

export function extractRequestIp(headers: HeaderGetter): string | null {
  const forwarded = readHeader(headers, "x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return readHeader(headers, "x-real-ip") || readHeader(headers, "cf-connecting-ip");
}

export function extractUserAgent(headers: HeaderGetter): string | null {
  return readHeader(headers, "user-agent");
}

