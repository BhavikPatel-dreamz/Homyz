import type { CustomField, ExternalField, ObjectField, RadioField, SelectField } from "@puckeditor/core";
import type { CmsRefItem } from "../types/schema";
import type { CmsEntity, CmsSource } from "../types/cms-source";
import { CmsSourceControl } from "../editor/cms-source-field";
import {
  COLOR_SWATCHES,
  ICON_OPTIONS,
  type ResponsiveVisibility,
} from "../types/style-tokens";
import {
  MediaUrlFieldControl,
  MultiGalleryButtonControl,
  type SiblingSyncOptions,
} from "../editor/media-picker-field";

export function mediaUrlField<T extends string | undefined = string>(
  label: string,
  options: SiblingSyncOptions = {},
): CustomField<T> {
  return {
    type: "custom",
    label,
    render: ({ value, onChange, name }) => (
      <MediaUrlFieldControl
        label={label}
        value={typeof value === "string" ? value : ""}
        fieldName={name}
        onChange={(next) => onChange(next as T)}
        options={options}
      />
    ),
  };
}

export function cmsSourceField(label: string, entity: CmsEntity, multiple = true): CustomField<CmsSource | undefined> {
  return { type: "custom", label, render: ({ value, onChange }) => <CmsSourceControl label={label} entity={entity} value={value} onChange={onChange} multiple={multiple} /> };
}

export function multiGalleryAddField(label = "Bulk add images"): CustomField<string | undefined> {
  return {
    type: "custom",
    label,
    render: () => <MultiGalleryButtonControl />,
  };
}

export function colorField(label: string, fallback = "#157a55"): CustomField<string | undefined> {
  return {
    type: "custom",
    label,
    render: ({ value, onChange }) => {
      const current = typeof value === "string" && value ? value : fallback;
      const pickerValue = /^#[0-9a-fA-F]{6}$/.test(current) ? current : fallback;
      return (
        <div className="hpb-color-control">
          <div className="homyz-puck-color-field">
            <input
              type="color"
              aria-label={label}
              value={pickerValue}
              onChange={(event) => onChange(event.target.value)}
            />
            <span className="hpb-color-hex">{current}</span>
            {value ? (
              <button type="button" className="hpb-color-reset" onClick={() => onChange("")}>
                Reset
              </button>
            ) : null}
          </div>
          <div className="hpb-swatches" aria-label={`${label} presets`}>
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Set ${label} to ${hex}`}
                title={hex}
                onClick={() => onChange(hex)}
                className={`hpb-swatch${current.toLowerCase() === hex.toLowerCase() ? " is-active" : ""}`}
                style={{ background: hex }}
              />
            ))}
          </div>
        </div>
      );
    },
  };
}

export const alignField = (label = "Alignment"): RadioField => ({
  type: "radio",
  label,
  options: [
    { label: "Start", value: "start" },
    { label: "Center", value: "center" },
    { label: "End", value: "end" },
  ],
});

export const fontFamilyField: SelectField = {
  type: "select",
  label: "Font family",
  options: [
    { label: "Inter (Homyz default)", value: "inter" },
    { label: "Poppins", value: "poppins" },
    { label: "System sans", value: "system" },
    { label: "Editorial serif", value: "serif" },
    { label: "Monospace", value: "mono" },
  ],
};

export const fontSizeField = (label = "Font size"): SelectField => ({
  type: "select",
  label,
  options: [
    { label: "Extra small", value: "xs" },
    { label: "Small", value: "sm" },
    { label: "Base", value: "base" },
    { label: "Large", value: "lg" },
    { label: "XL", value: "xl" },
    { label: "2XL", value: "2xl" },
    { label: "3XL", value: "3xl" },
    { label: "4XL", value: "4xl" },
  ],
});

export const fontWeightField: SelectField = {
  type: "select",
  label: "Font weight",
  options: [
    { label: "Normal (400)", value: "400" },
    { label: "Medium (500)", value: "500" },
    { label: "Semibold (600)", value: "600" },
    { label: "Bold (700)", value: "700" },
  ],
};

export const lineHeightField: SelectField = {
  type: "select",
  label: "Line height",
  options: [
    { label: "Tight", value: "tight" },
    { label: "Snug", value: "snug" },
    { label: "Normal", value: "normal" },
    { label: "Relaxed", value: "relaxed" },
  ],
};

export const spacingField = (label = "Spacing"): SelectField => ({
  type: "select",
  label,
  options: [
    { label: "None", value: "none" },
    { label: "XS", value: "xs" },
    { label: "Small", value: "sm" },
    { label: "Medium", value: "md" },
    { label: "Large", value: "lg" },
    { label: "XL", value: "xl" },
    { label: "2XL", value: "2xl" },
  ],
});

export const radiusField = (label = "Border radius"): SelectField => ({
  type: "select",
  label,
  options: [
    { label: "Sharp", value: "none" },
    { label: "Small", value: "sm" },
    { label: "Medium", value: "md" },
    { label: "Large", value: "lg" },
    { label: "XL", value: "xl" },
    { label: "Pill", value: "full" },
  ],
});

export const shadowField = (label = "Shadow"): SelectField => ({
  type: "select",
  label,
  options: [
    { label: "None", value: "none" },
    { label: "Subtle", value: "sm" },
    { label: "Medium", value: "md" },
    { label: "Large", value: "lg" },
  ],
});

export const borderField = (label = "Border"): SelectField => ({
  type: "select",
  label,
  options: [
    { label: "None", value: "none" },
    { label: "Subtle", value: "subtle" },
    { label: "Default", value: "default" },
    { label: "Strong", value: "strong" },
    { label: "Accent", value: "accent" },
  ],
});

export const widthField = (label = "Max width"): SelectField => ({
  type: "select",
  label,
  options: [
    { label: "Auto", value: "auto" },
    { label: "Narrow (720px)", value: "narrow" },
    { label: "Standard (1080px)", value: "standard" },
    { label: "Wide (1320px)", value: "wide" },
    { label: "Full width", value: "full" },
  ],
});

export const aspectRatioField = (label = "Aspect ratio"): SelectField => ({
  type: "select",
  label,
  options: [
    { label: "Auto", value: "auto" },
    { label: "16:9", value: "16/9" },
    { label: "4:3", value: "4/3" },
    { label: "3:2", value: "3/2" },
    { label: "1:1", value: "1/1" },
    { label: "21:9", value: "21/9" },
  ],
});

export const objectFitField: SelectField = {
  type: "select",
  label: "Image fit",
  options: [
    { label: "Cover", value: "cover" },
    { label: "Contain", value: "contain" },
    { label: "Fill", value: "fill" },
  ],
};

export const objectPositionField: SelectField = {
  type: "select",
  label: "Focal point / position",
  options: [
    { label: "Center", value: "center" },
    { label: "Top", value: "top" },
    { label: "Bottom", value: "bottom" },
    { label: "Left", value: "left" },
    { label: "Right", value: "right" },
    { label: "Top left", value: "top-left" },
    { label: "Top right", value: "top-right" },
    { label: "Bottom left", value: "bottom-left" },
    { label: "Bottom right", value: "bottom-right" },
  ],
};

export const decorativeField: RadioField = {
  type: "radio",
  label: "Decorative image",
  options: [
    { label: "No (has alt text)", value: false },
    { label: "Yes (hidden from screen readers)", value: true },
  ],
};

export const lazyLoadField: RadioField = {
  type: "radio",
  label: "Loading strategy",
  options: [
    { label: "Lazy (recommended)", value: true },
    { label: "Eager (above the fold)", value: false },
  ],
};

export const buttonVariantField = (label = "Button style"): SelectField => ({
  type: "select",
  label,
  options: [
    { label: "Primary", value: "primary" },
    { label: "Secondary", value: "secondary" },
    { label: "Outline", value: "outline" },
    { label: "Ghost", value: "ghost" },
    { label: "Accent (Homyz Gold)", value: "accent" },
  ],
});

export const iconField = (label = "Icon"): SelectField => ({
  type: "select",
  label,
  options: ICON_OPTIONS,
});

export const audienceField: SelectField = {
  type: "select",
  label: "Audience filter",
  options: [
    { label: "All audiences", value: "ALL" },
    { label: "Guests", value: "GUEST" },
    { label: "Hosts", value: "HOST" },
  ],
};

export const visibilityField: ObjectField<ResponsiveVisibility> = {
  type: "object",
  label: "Responsive visibility",
  objectFields: {
    desktop: {
      type: "radio",
      label: "Desktop",
      options: [
        { label: "Show", value: true },
        { label: "Hide", value: false },
      ],
    },
    tablet: {
      type: "radio",
      label: "Tablet",
      options: [
        { label: "Show", value: true },
        { label: "Hide", value: false },
      ],
    },
    mobile: {
      type: "radio",
      label: "Mobile",
      options: [
        { label: "Show", value: true },
        { label: "Hide", value: false },
      ],
    },
  },
};

const fallbackCmsReferences: CmsRefItem[] = [
  { title: "Help Center", href: "/help", slug: "help", description: "Browse guest and host help articles." },
  { title: "Hosting Resources", href: "/hosting-resources", slug: "hosting-resources", description: "Guides and best practices for hosts." },
  { title: "Policies", href: "/policies", slug: "policies", description: "Terms, privacy, and platform policies." },
  { title: "About Homyz", href: "/about", slug: "about", description: "Learn about Homyz and our mission." },
  { title: "Safety & Security", href: "/safety", slug: "safety", description: "Guidance for safer stays and hosting." },
  { title: "Contact Support", href: "/contact-support", slug: "contact-support", description: "Find the right support path." },
];

export function cmsReferenceField(label = "Related CMS page"): ExternalField<CmsRefItem | null> {
  return {
    type: "external",
    label,
    placeholder: "Search published CMS pages…",
    getItemSummary: (item) => item?.title ?? "Choose a page",
    fetchList: async ({ query }) => {
      const trimmed = query.trim();
      if (trimmed.length >= 2) {
        try {
          const response = await fetch(`/api/v1/information/search?q=${encodeURIComponent(trimmed)}`, {
            cache: "no-store",
          });
          if (response.ok) {
            const json = await response.json();
            const hits = Array.isArray(json?.data) ? json.data : [];
            if (hits.length > 0) {
              return hits.slice(0, 12).map((hit: { slug: string; title: string; description?: string; audience?: string; kind?: string; categorySlug?: string }) => ({
                title: hit.title,
                slug: hit.slug,
                description: hit.description ?? "",
                audience: hit.audience,
                href:
                  hit.kind === "POLICY"
                    ? `/policies/${hit.slug}`
                    : `${hit.audience === "HOST" ? "/hosting-resources" : "/help"}/${hit.categorySlug ? `${hit.categorySlug}/` : ""}${hit.slug}`,
              }));
            }
          }
        } catch {
          // Graceful fallback to safe static Homyz canonical route choices when DB has no published matches.
        }
      }
      return fallbackCmsReferences.filter((item) =>
        item.title.toLowerCase().includes(trimmed.toLowerCase()),
      );
    },
  };
}

