export type CmsEntity = "document" | "article" | "policy" | "category" | "faq" | "navigation";
export type CmsSourceMode = "static" | "manual" | "category" | "children" | "related" | "featured" | "latest" | "current" | "navigation";

/** Version 1 stores identities and presentation choices, never source content. */
export type CmsSource = {
  version: 1;
  entity: CmsEntity;
  mode: CmsSourceMode;
  ids?: string[];
  categoryId?: string;
  documentId?: string;
  placement?: string;
  includeSubcategories?: boolean;
  order?: "custom" | "newest" | "alphabetical" | "display";
  limit?: number;
};

export type CmsResolvedItem = {
  id: string;
  entity: CmsEntity;
  status: string;
  missing?: boolean;
  title: string;
  description?: string;
  href?: string;
  audience?: string;
  kind?: string;
  slug?: string;
  locale?: string;
  categoryId?: string;
  parentId?: string;
  count?: number;
  icon?: string;
  imageUrl?: string;
  updatedAt?: string;
  effectiveAt?: string;
  answer?: unknown;
  sections?: Array<{ id: string; heading: string; content: unknown }>;
};

export type CmsResolvedSource = { items: CmsResolvedItem[]; mode: CmsSourceMode };

export const CMS_SOURCE_ENTITIES: CmsEntity[] = ["document", "article", "policy", "category", "faq", "navigation"];
export const CMS_SOURCE_MODES: CmsSourceMode[] = ["static", "manual", "category", "children", "related", "featured", "latest", "current", "navigation"];

export function isCmsSource(value: unknown): value is CmsSource {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const source = value as Record<string, unknown>;
  return source.version === 1
    && CMS_SOURCE_ENTITIES.includes(source.entity as CmsEntity)
    && CMS_SOURCE_MODES.includes(source.mode as CmsSourceMode)
    && (source.ids === undefined || (Array.isArray(source.ids) && source.ids.length <= 100 && source.ids.every((id) => typeof id === "string" && id.length <= 100)))
    && (source.categoryId === undefined || typeof source.categoryId === "string")
    && (source.documentId === undefined || typeof source.documentId === "string")
    && (source.placement === undefined || typeof source.placement === "string")
    && (source.limit === undefined || (Number.isInteger(source.limit) && Number(source.limit) >= 1 && Number(source.limit) <= 100));
}
