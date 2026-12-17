import type {
  FooterActionKey,
  FooterConfigPayload,
  FooterLinkType,
  InternalRouteOption,
} from "@/lib/cms/footer-config";

export type FooterAdminTab =
  | "overview"
  | "sections"
  | "social"
  | "legal"
  | "display"
  | "preview"
  | "history";

export interface FooterVersionItem {
  id: string;
  versionNumber: number;
  createdAt: string;
  changeSummary: string | null;
  isPublished: boolean;
  isDraft: boolean;
  createdBy: {
    name: string | null;
    email: string | null;
  } | null;
  payload: FooterConfigPayload;
}

export interface FooterLinkTargets {
  internalRoutes: InternalRouteOption[];
  cmsPages: Array<{ slug: string; title: string; href: string; source?: "cms" | "information" }>;
}

export interface FooterAdminResponse {
  contentId: string | null;
  status: string;
  versionNumber: number;
  draftVersionId: string | null;
  publishedVersionId: string | null;
  publishedVersionNumber: number | null;
  hasUnpublishedChanges: boolean;
  updatedAt: string | null;
  publishedAt: string | null;
  updatedBy: {
    name: string | null;
    email: string | null;
  } | null;
  payload: FooterConfigPayload;
  publishedPayload: FooterConfigPayload;
  versions: FooterVersionItem[];
  linkTargets: FooterLinkTargets;
}

export interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "danger" | "default";
  onConfirm: () => void | Promise<void>;
}

export function reorderList<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return items;
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export const LINK_TYPE_OPTIONS: Array<{ value: FooterLinkType; label: string; placeholder: string }> = [
  { value: "INTERNAL", label: "Internal Page", placeholder: "/help" },
  { value: "CMS_PAGE", label: "CMS Page", placeholder: "/privacy" },
  { value: "EXTERNAL", label: "External URL", placeholder: "https://example.com" },
  { value: "EMAIL", label: "Email", placeholder: "support@homyz.com" },
  { value: "PHONE", label: "Phone", placeholder: "+966 11 000 0000" },
  { value: "ACTION", label: "Existing Action", placeholder: "#action-open_cookie_preferences" },
];

export const ACTION_KEY_OPTIONS: Array<{ value: FooterActionKey; label: string }> = [
  { value: "open_cookie_preferences", label: "Open Cookie Preferences Modal" },
  { value: "scroll_top", label: "Scroll Back to Top" },
];
