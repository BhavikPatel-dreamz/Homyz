export type FontFamilyToken = "inter" | "poppins" | "system" | "serif" | "mono";
export type FontSizeToken = "xs" | "sm" | "base" | "lg" | "xl" | "2xl" | "3xl" | "4xl";
export type FontWeightToken = "400" | "500" | "600" | "700";
export type LineHeightToken = "tight" | "snug" | "normal" | "relaxed";
export type TextAlignToken = "start" | "center" | "end" | "left" | "right";
export type SpacingToken = "none" | "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
export type RadiusToken = "none" | "sm" | "md" | "lg" | "xl" | "full";
export type ShadowToken = "none" | "sm" | "md" | "lg";
export type BorderToken = "none" | "subtle" | "default" | "strong" | "accent";
export type WidthToken = "auto" | "narrow" | "standard" | "wide" | "full";
export type AspectRatioToken = "auto" | "16/9" | "4/3" | "3/2" | "1/1" | "21/9";
export type ObjectFitToken = "cover" | "contain" | "fill";
export type ButtonVariantToken = "primary" | "secondary" | "outline" | "ghost" | "accent";

export type ResponsiveVisibility = {
  desktop?: boolean;
  tablet?: boolean;
  mobile?: boolean;
};

export type IconName =
  | "home"
  | "shield"
  | "help"
  | "book"
  | "calendar"
  | "star"
  | "check"
  | "alert"
  | "info"
  | "globe"
  | "mail"
  | "phone"
  | "message"
  | "lock"
  | "sparkles"
  | "users"
  | "clock"
  | "award"
  | "layers"
  | "map"
  | "search"
  | "file"
  | "trending"
  | "heart"
  | "settings";

export const ICON_OPTIONS: Array<{ label: string; value: IconName }> = [
  { label: "Home", value: "home" },
  { label: "Shield", value: "shield" },
  { label: "Help", value: "help" },
  { label: "Book", value: "book" },
  { label: "Calendar", value: "calendar" },
  { label: "Star", value: "star" },
  { label: "Check", value: "check" },
  { label: "Alert", value: "alert" },
  { label: "Info", value: "info" },
  { label: "Globe", value: "globe" },
  { label: "Mail", value: "mail" },
  { label: "Phone", value: "phone" },
  { label: "Message", value: "message" },
  { label: "Lock", value: "lock" },
  { label: "Sparkles", value: "sparkles" },
  { label: "Users", value: "users" },
  { label: "Clock", value: "clock" },
  { label: "Award", value: "award" },
  { label: "Layers", value: "layers" },
  { label: "Map", value: "map" },
  { label: "Search", value: "search" },
  { label: "Document", value: "file" },
  { label: "Trending", value: "trending" },
  { label: "Heart", value: "heart" },
  { label: "Settings", value: "settings" },
];

export const HOMYZ_TOKENS = {
  background: "#ffffff",
  backgroundMist: "#f5f7f5",
  surface: "#ffffff",
  surfaceMuted: "#f4f4f6",
  surfaceWarm: "#f7f4ee",
  foreground: "#182b24",
  mutedForeground: "#5f6d65",
  primary: "#157a55",
  primaryHover: "#116344",
  primaryForeground: "#ffffff",
  secondary: "#1f1f1f",
  secondaryForeground: "#ffffff",
  accent: "#fcdf9c",
  accentForeground: "#291e05",
  border: "#dce5df",
  danger: "#b42318",
  warning: "#b54708",
  info: "#175cd3",
  success: "#067647",
} as const;

export const FONT_FAMILY_MAP: Record<FontFamilyToken, string> = {
  inter: "var(--font-inter), Inter, ui-sans-serif, system-ui, sans-serif",
  poppins: "Poppins, var(--font-inter), Inter, ui-sans-serif, system-ui, sans-serif",
  system: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  serif: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};

export const FONT_SIZE_MAP: Record<FontSizeToken, string> = {
  xs: "0.75rem",
  sm: "0.875rem",
  base: "1rem",
  lg: "1.125rem",
  xl: "1.25rem",
  "2xl": "clamp(1.375rem, 2.2vw, 1.75rem)",
  "3xl": "clamp(1.75rem, 3.2vw, 2.35rem)",
  "4xl": "clamp(2.1rem, 4.4vw, 3.25rem)",
};

export const LINE_HEIGHT_MAP: Record<LineHeightToken, number> = {
  tight: 1.15,
  snug: 1.3,
  normal: 1.55,
  relaxed: 1.75,
};

export const SPACING_MAP: Record<SpacingToken, string> = {
  none: "0px",
  xs: "0.5rem",
  sm: "1rem",
  md: "1.5rem",
  lg: "2.5rem",
  xl: "3.75rem",
  "2xl": "5rem",
};

export const RADIUS_MAP: Record<RadiusToken, string> = {
  none: "0px",
  sm: "8px",
  md: "12px",
  lg: "18px",
  xl: "26px",
  full: "9999px",
};

export const SHADOW_MAP: Record<ShadowToken, string> = {
  none: "none",
  sm: "0 2px 8px rgba(15, 23, 42, 0.06)",
  md: "0 10px 26px rgba(15, 23, 42, 0.08)",
  lg: "0 20px 44px rgba(15, 23, 42, 0.12)",
};

export const BORDER_MAP: Record<BorderToken, string> = {
  none: "none",
  subtle: "1px solid #eceff1",
  default: "1px solid #dce5df",
  strong: "1px solid #9db0a4",
  accent: "1px solid #157a55",
};

export const WIDTH_MAP: Record<WidthToken, string> = {
  auto: "auto",
  narrow: "720px",
  standard: "1080px",
  wide: "1320px",
  full: "100%",
};

export const COLOR_SWATCHES = [
  "#ffffff",
  "#f5f7f5",
  "#f4f4f6",
  "#f7f4ee",
  "#fcdf9c",
  "#157a55",
  "#173f30",
  "#182b24",
  "#1f1f1f",
  "#5f6d65",
  "#dbeafe",
  "#fef3c7",
  "#fee4e2",
  "#d1fae5",
] as const;

export function normalizeTextAlign(align?: TextAlignToken): "start" | "center" | "end" | undefined {
  if (!align) return undefined;
  if (align === "left") return "start";
  if (align === "right") return "end";
  return align;
}

export function isSafeHref(href: unknown): boolean {
  if (typeof href !== "string") return false;
  const trimmed = href.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (trimmed.startsWith("#")) return true;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) return true;
  if (/^tel:\+?[0-9()\-\s.]{5,25}$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeMediaUrl(src: unknown): boolean {
  if (typeof src !== "string") return false;
  const trimmed = src.trim();
  if (!trimmed) return true;
  return isSafeHref(trimmed) && !/^mailto:|^tel:|^#/i.test(trimmed);
}

const SAFE_COLOR_REGEX =
  /^(transparent|currentColor|#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)|hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(\s*,\s*(0|1|0?\.\d+))?\s*\))$/;

export function isSafeCssColor(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return SAFE_COLOR_REGEX.test(trimmed);
}

export function toSafeVideoEmbedUrl(raw: string): { kind: "iframe" | "video" | "invalid"; src: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: "invalid", src: "" };
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && /\.(mp4|webm|ogg)(\?.*)?$/i.test(trimmed)) {
    return { kind: "video", src: trimmed };
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return { kind: "invalid", src: "" };
    const host = url.hostname.toLowerCase();
    if (host === "www.youtube.com" || host === "youtube.com" || host === "www.youtube-nocookie.com" || host === "youtube-nocookie.com") {
      if (url.pathname.startsWith("/embed/")) {
        return { kind: "iframe", src: `https://www.youtube-nocookie.com${url.pathname}` };
      }
      const videoId = url.searchParams.get("v");
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${videoId}` };
      }
    }
    if (host === "youtu.be") {
      const id = url.pathname.replace(/^\//, "");
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}` };
      }
    }
    if (host === "player.vimeo.com" && /^\/video\/\d+/.test(url.pathname)) {
      return { kind: "iframe", src: `https://player.vimeo.com${url.pathname}` };
    }
    if (host === "vimeo.com" && /^\/\d+$/.test(url.pathname)) {
      return { kind: "iframe", src: `https://player.vimeo.com/video${url.pathname}` };
    }
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url.pathname)) {
      return { kind: "video", src: url.toString() };
    }
  } catch {
    return { kind: "invalid", src: "" };
  }
  return { kind: "invalid", src: "" };
}

export function isUnsafeRichText(html: string): boolean {
  return /<\s*(script|iframe|object|embed|form|style|meta|link|base)\b|\bon[a-z]+\s*=|javascript\s*:|vbscript\s*:/i.test(html)
    || /\b(?:href|src|xlink:href|action|formaction|poster)\s*=\s*(?:["']\s*)?data\s*:/i.test(html);
}

export function visibilityClasses(visibility?: ResponsiveVisibility): string {
  if (!visibility) return "";
  const classes: string[] = [];
  if (visibility.desktop === false) classes.push("hpb-hide-desktop");
  if (visibility.tablet === false) classes.push("hpb-hide-tablet");
  if (visibility.mobile === false) classes.push("hpb-hide-mobile");
  return classes.join(" ");
}

