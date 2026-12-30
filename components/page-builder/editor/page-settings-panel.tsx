"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n/config";
import type { PageBuilderRootProps } from "@/components/page-builder/types/schema";

type PageSettingsTab = "general" | "seo" | "social" | "layout" | "languages" | "advanced";

interface PageSettingsData {
  // General
  internalName?: string;
  publicTitle?: string;
  slug?: string;
  description?: string;
  pageType?: "LANDING" | "ARTICLE" | "POLICY" | "CATEGORY" | "HELP_CENTER" | "HOSTING_RESOURCES" | "CUSTOM";
  parentDocumentId?: string;
  categoryId?: string;
  featuredMediaAssetId?: string;
  statusDisplay?: string;
  // SEO
  seoTitle?: string;
  metaDescription?: string;
  canonicalUrl?: string;
  robotsIndex?: boolean;
  robotsFollow?: boolean;
  searchVisibility?: boolean;
  breadcrumbTitle?: string;
  structuredData?: Record<string, unknown>;
  // Social
  ogTitle?: string;
  ogDescription?: string;
  ogImageAssetId?: string;
  ogUrl?: string;
  twitterCard?: "SUMMARY" | "SUMMARY_LARGE_IMAGE" | "APP" | "PLAYER";
  twitterSite?: string;
  twitterCreator?: string;
  // Layout
  headerVisible?: boolean;
  footerVisible?: boolean;
  breadcrumbVisible?: boolean;
  contentWidth?: "NARROW" | "STANDARD" | "WIDE" | "FULL";
  fullWidthLayout?: boolean;
  pageBackground?: string;
  sectionSpacing?: "COMPACT" | "COMFORTABLE" | "SPACIOUS";
  themeSettings?: Record<string, unknown>;
  // Languages
  defaultLocale?: string;
  availableLocales?: string[];
  localizedSlugs?: Record<string, string>;
  // Advanced
  customCss?: string;
  customHeadScripts?: string;
  customBodyScripts?: string;
  sitemapEnabled?: boolean;
  sitemapPriority?: number;
  sitemapChangeFreq?: "ALWAYS" | "HOURLY" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" | "NEVER";
  noindex?: boolean;
  nofollow?: boolean;
}

interface Props {
  draftId: string | null;
  documentId: string | null;
  initialSettings: PageSettingsData | null;
  initialRootProps: PageBuilderRootProps;
  activeLocale: SupportedLocale;
  onSettingsChange: (settings: PageSettingsData) => void;
  onRootPropsChange: (props: Partial<PageBuilderRootProps>) => void;
  onLocaleChange: (locale: SupportedLocale) => void;
  onSave: (settings: PageSettingsData, rootProps: PageBuilderRootProps) => Promise<void>;
  onClose: () => void;
  isDirty: boolean;
}

const PAGE_TYPES = [
  { value: "LANDING", label: "Landing Page" },
  { value: "ARTICLE", label: "Article" },
  { value: "POLICY", label: "Policy" },
  { value: "CATEGORY", label: "Category" },
  { value: "HELP_CENTER", label: "Help Center" },
  { value: "HOSTING_RESOURCES", label: "Hosting Resources" },
  { value: "CUSTOM", label: "Custom" },
] as const;

const CONTENT_WIDTH_OPTIONS = [
  { value: "NARROW", label: "Narrow (640px)" },
  { value: "STANDARD", label: "Standard (960px)" },
  { value: "WIDE", label: "Wide (1280px)" },
  { value: "FULL", label: "Full Width" },
] as const;

const SECTION_SPACING_OPTIONS = [
  { value: "COMPACT", label: "Compact" },
  { value: "COMFORTABLE", label: "Comfortable" },
  { value: "SPACIOUS", label: "Spacious" },
] as const;

const SITEMAP_CHANGE_FREQ_OPTIONS = [
  { value: "ALWAYS", label: "Always" },
  { value: "HOURLY", label: "Hourly" },
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "YEARLY", label: "Yearly" },
  { value: "NEVER", label: "Never" },
] as const;

const TWITTER_CARD_OPTIONS = [
  { value: "SUMMARY", label: "Summary" },
  { value: "SUMMARY_LARGE_IMAGE", label: "Summary Large Image" },
  { value: "APP", label: "App" },
  { value: "PLAYER", label: "Player" },
] as const;

const TABS: { id: PageSettingsTab; label: string; icon: string }[] = [
  { id: "general", label: "General", icon: "⚙️" },
  { id: "seo", label: "SEO", icon: "🔍" },
  { id: "social", label: "Social", icon: "📱" },
  { id: "layout", label: "Layout", icon: "📐" },
  { id: "languages", label: "Languages", icon: "🌐" },
  { id: "advanced", label: "Advanced", icon: "🔧" },
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function countChars(text: string | undefined, max: number): { count: number; percentage: number; isOver: boolean } {
  const count = text?.length ?? 0;
  return { count, percentage: Math.min(100, (count / max) * 100), isOver: count > max };
}

interface Props {
  initialSettings: PageSettingsData | null;
  initialRootProps: PageBuilderRootProps;
  onSettingsChange: (settings: PageSettingsData) => void;
  onRootPropsChange: (props: Partial<PageBuilderRootProps>) => void;
  onSave: (settings: PageSettingsData, rootProps: PageBuilderRootProps) => Promise<void>;
  onClose: () => void;
}

export function PageSettingsPanel({
  initialSettings,
  initialRootProps,
  onSettingsChange,
  onRootPropsChange,
  onSave,
  onClose,
}: Props) {
  const [activeTab, setActiveTab] = useState<PageSettingsTab>("general");
  const [settings, setSettings] = useState<PageSettingsData>(() => initialSettings ?? {});
  const [rootProps, setRootProps] = useState<PageBuilderRootProps>(() => initialRootProps);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showSlugSuggestion, setShowSlugSuggestion] = useState(false);
  const [suggestedSlug, setSuggestedSlug] = useState("");
  const settingsRef = useRef(settings);
  const rootPropsRef = useRef(rootProps);
  const initialSettingsRef = useRef(initialSettings);
  const initialRootPropsRef = useRef(initialRootProps);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    rootPropsRef.current = rootProps;
  }, [rootProps]);

  useEffect(() => {
    initialSettingsRef.current = initialSettings;
  }, [initialSettings]);

  useEffect(() => {
    initialRootPropsRef.current = initialRootProps;
  }, [initialRootProps]);

  useEffect(() => {
    if (initialSettingsRef.current) {
      setSettings(initialSettingsRef.current);
    }
  }, [initialSettings]);

  useEffect(() => {
    if (initialRootPropsRef.current) {
      setRootProps(initialRootPropsRef.current);
    }
  }, [initialRootProps]);

  const updateSettings = useCallback((patch: Partial<PageSettingsData>) => {
    setSettings((prev) => {
      const newSettings = { ...prev, ...patch };
      onSettingsChange(newSettings);
      return newSettings;
    });
  }, [onSettingsChange]);

  const updateRootProps = useCallback((patch: Partial<PageBuilderRootProps>) => {
    setRootProps((prev) => {
      const newRootProps = { ...prev, ...patch };
      onRootPropsChange(newRootProps);
      return newRootProps;
    });
  }, [onRootPropsChange]);

  const handleSave = async () => {
    setSaveStatus("saving");
    setSaveError(null);
    try {
      await onSave(settingsRef.current, rootPropsRef.current);
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Failed to save settings");
      setSaveStatus("error");
    }
  };

  const generateSlugSuggestion = () => {
    const title = settings.publicTitle || rootProps.title || "";
    if (title) {
      const slug = slugify(title);
      setSuggestedSlug(slug);
      setShowSlugSuggestion(true);
    }
  };

  const applySlugSuggestion = () => {
    if (suggestedSlug) {
      updateSettings({ slug: suggestedSlug });
      setShowSlugSuggestion(false);
    }
  };

  const seoTitleCount = countChars(settings.seoTitle, 60);
  const metaDescCount = countChars(settings.metaDescription, 160);
  const ogTitleCount = countChars(settings.ogTitle, 60);
  const ogDescCount = countChars(settings.ogDescription, 160);

  const renderTabContent = () => {
    switch (activeTab) {
      case "general":
        return (
          <div className="homyz-page-settings-tab">
            <div className="homyz-page-settings-section">
              <h4>Page Identity</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="internalName">Internal Name</label>
                <input
                  id="internalName"
                  type="text"
                  value={settings.internalName || ""}
                  onChange={(e) => updateSettings({ internalName: e.target.value })}
                  placeholder="Internal reference name (not shown publicly)"
                  className="homyz-page-settings-input"
                />
                <p className="homyz-page-settings-help">Used for admin identification only.</p>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="publicTitle">Public Page Title</label>
                <input
                  id="publicTitle"
                  type="text"
                  value={settings.publicTitle || rootProps.title || ""}
                  onChange={(e) => {
                    updateSettings({ publicTitle: e.target.value });
                    updateRootProps({ title: e.target.value });
                    if (!settings.slug) generateSlugSuggestion();
                  }}
                  placeholder="Page title shown to visitors"
                  className="homyz-page-settings-input"
                />
                <p className="homyz-page-settings-help">Main title displayed on the page and in search results.</p>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="slug">Page Slug (URL)</label>
                <div className="homyz-page-settings-slug-input">
                  <span className="homyz-page-settings-slug-prefix">/</span>
                  <input
                    id="slug"
                    type="text"
                    value={settings.slug || ""}
                    onChange={(e) => updateSettings({ slug: e.target.value })}
                    placeholder="page-slug"
                    className="homyz-page-settings-input"
                  />
                </div>
                <div className="homyz-page-settings-field-actions">
                  <button type="button" className="homyz-page-settings-button-secondary" onClick={generateSlugSuggestion}>
                    Auto-generate from title
                  </button>
                  {showSlugSuggestion && (
                    <button type="button" className="homyz-page-settings-button-primary" onClick={applySlugSuggestion}>
                      Use &ldquo;{suggestedSlug}&rdquo;
                    </button>
                  )}
                </div>
                <p className="homyz-page-settings-help">Lowercase letters, numbers, and hyphens only. Changing this may affect existing links.</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Page Description</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="description">Description</label>
                <textarea
                  id="description"
                  value={settings.description || rootProps.description || ""}
                  onChange={(e) => {
                    updateSettings({ description: e.target.value });
                    updateRootProps({ description: e.target.value });
                  }}
                  placeholder="Brief description of this page"
                  rows={3}
                  className="homyz-page-settings-textarea"
                />
                <p className="homyz-page-settings-help">Used for search results and social sharing previews.</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Page Type & Hierarchy</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="pageType">Page Type</label>
                <select
                  id="pageType"
                  value={settings.pageType || "LANDING"}
                  onChange={(e) => updateSettings({ pageType: e.target.value as PageSettingsData["pageType"] })}
                  className="homyz-page-settings-select"
                >
                  {PAGE_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
                <p className="homyz-page-settings-help">Determines available features and default layout behavior.</p>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="parentDocumentId">Parent Page</label>
                <select
                  id="parentDocumentId"
                  value={settings.parentDocumentId || ""}
                  onChange={(e) => updateSettings({ parentDocumentId: e.target.value || undefined })}
                  className="homyz-page-settings-select"
                >
                  <option value="">No parent (top level)</option>
                </select>
                <p className="homyz-page-settings-help">Optional parent page for breadcrumb navigation.</p>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="categoryId">Category</label>
                <select
                  id="categoryId"
                  value={settings.categoryId || ""}
                  onChange={(e) => updateSettings({ categoryId: e.target.value || undefined })}
                  className="homyz-page-settings-select"
                >
                  <option value="">No category</option>
                </select>
                <p className="homyz-page-settings-help">Assign to a content category for organization.</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Featured Image</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="featuredMediaAssetId">Featured Image</label>
                <input
                  id="featuredMediaAssetId"
                  type="text"
                  value={settings.featuredMediaAssetId || ""}
                  onChange={(e) => updateSettings({ featuredMediaAssetId: e.target.value || undefined })}
                  placeholder="Media asset ID from library"
                  className="homyz-page-settings-input"
                />
                <p className="homyz-page-settings-help">Select an image from the media library to use as the page&apos;s featured image.</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Status</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="statusDisplay">Status Display</label>
                <input
                  id="statusDisplay"
                  type="text"
                  value={settings.statusDisplay || ""}
                  onChange={(e) => updateSettings({ statusDisplay: e.target.value || undefined })}
                  placeholder="e.g., Draft, Published, Archived"
                  className="homyz-page-settings-input"
                />
                <p className="homyz-page-settings-help">Custom status label shown in admin (does not affect publication).</p>
              </div>
            </div>
          </div>
        );

      case "seo":
        return (
          <div className="homyz-page-settings-tab">
            <div className="homyz-page-settings-section">
              <h4>Search Engine Optimization</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="seoTitle">SEO Title</label>
                <input
                  id="seoTitle"
                  type="text"
                  value={settings.seoTitle || ""}
                  onChange={(e) => updateSettings({ seoTitle: e.target.value })}
                  placeholder="Leave empty to use page title"
                  className="homyz-page-settings-input"
                  maxLength={60}
                />
                <div className={`homyz-page-settings-char-count ${seoTitleCount.isOver ? "over-limit" : ""}`}>
                  {seoTitleCount.count}/60 characters
                  <div className="homyz-page-settings-char-bar">
                    <div className="homyz-page-settings-char-fill" style={{ width: `${seoTitleCount.percentage}%` }} />
                  </div>
                </div>
                <p className="homyz-page-settings-help">Optimal length: 50-60 characters. Shown in search results.</p>
              </div>

              <div className="homyz-page-settings-field">
                <label htmlFor="metaDescription">Meta Description</label>
                <textarea
                  id="metaDescription"
                  value={settings.metaDescription || ""}
                  onChange={(e) => updateSettings({ metaDescription: e.target.value })}
                  placeholder="Leave empty to use page description"
                  rows={3}
                  className="homyz-page-settings-textarea"
                  maxLength={160}
                />
                <div className={`homyz-page-settings-char-count ${metaDescCount.isOver ? "over-limit" : ""}`}>
                  {metaDescCount.count}/160 characters
                  <div className="homyz-page-settings-char-bar">
                    <div className="homyz-page-settings-char-fill" style={{ width: `${metaDescCount.percentage}%` }} />
                  </div>
                </div>
                <p className="homyz-page-settings-help">Optimal length: 150-160 characters. Shown in search results.</p>
              </div>

              <div className="homyz-page-settings-field">
                <label htmlFor="canonicalUrl">Canonical URL</label>
                <input
                  id="canonicalUrl"
                  type="url"
                  value={settings.canonicalUrl || ""}
                  onChange={(e) => updateSettings({ canonicalUrl: e.target.value })}
                  placeholder="https://example.com/page"
                  className="homyz-page-settings-input"
                />
                <p className="homyz-page-settings-help">Preferred URL for search engines. Leave empty for auto.</p>
              </div>

              <div className="homyz-page-settings-field">
                <label htmlFor="breadcrumbTitle">Breadcrumb Title</label>
                <input
                  id="breadcrumbTitle"
                  type="text"
                  value={settings.breadcrumbTitle || ""}
                  onChange={(e) => updateSettings({ breadcrumbTitle: e.target.value })}
                  placeholder="Short title for breadcrumbs"
                  className="homyz-page-settings-input"
                />
                <p className="homyz-page-settings-help">Override the breadcrumb label (defaults to page title).</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Robots Directives</h4>
              <div className="homyz-page-settings-checkbox-group">
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.robotsIndex !== false}
                    onChange={(e) => updateSettings({ robotsIndex: e.target.checked })}
                  />
                  <span>Allow indexing (noindex when unchecked)</span>
                </label>
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.robotsFollow !== false}
                    onChange={(e) => updateSettings({ robotsFollow: e.target.checked })}
                  />
                  <span>Follow links (nofollow when unchecked)</span>
                </label>
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.searchVisibility !== false}
                    onChange={(e) => updateSettings({ searchVisibility: e.target.checked })}
                  />
                  <span>Show in internal search results</span>
                </label>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Structured Data (JSON-LD)</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="structuredData">Custom Structured Data</label>
                <textarea
                  id="structuredData"
                  value={JSON.stringify(settings.structuredData || {}, null, 2)}
                  onChange={(e) => {
                    try {
                      const parsed = JSON.parse(e.target.value);
                      updateSettings({ structuredData: parsed });
                    } catch {
                      // Invalid JSON, ignore
                    }
                  }}
                  placeholder='{ "@context": "https://schema.org", "@type": "WebPage", ... }'
                  rows={8}
                  className="homyz-page-settings-textarea homyz-page-settings-monospace"
                />
                <p className="homyz-page-settings-help">Additional JSON-LD structured data. Merged with auto-generated data.</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Google Search Preview</h4>
              <div className="homyz-page-settings-preview">
                <div className="homyz-page-settings-preview-url">{settings.canonicalUrl || "https://example.com/" + (settings.slug || "page")}</div>
                <div className="homyz-page-settings-preview-title">{settings.seoTitle || rootProps.title || "Page Title"}</div>
                <div className="homyz-page-settings-preview-description">{settings.metaDescription || rootProps.description || "Page description will appear here..."}</div>
              </div>
            </div>
          </div>
        );

      case "social":
        return (
          <div className="homyz-page-settings-tab">
            <div className="homyz-page-settings-section">
              <h4>Open Graph (Facebook, LinkedIn, etc.)</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="ogTitle">OG Title</label>
                <input
                  id="ogTitle"
                  type="text"
                  value={settings.ogTitle || ""}
                  onChange={(e) => updateSettings({ ogTitle: e.target.value })}
                  placeholder="Leave empty to use SEO title or page title"
                  className="homyz-page-settings-input"
                  maxLength={60}
                />
                <div className={`homyz-page-settings-char-count ${ogTitleCount.isOver ? "over-limit" : ""}`}>
                  {ogTitleCount.count}/60 characters
                </div>
              </div>

              <div className="homyz-page-settings-field">
                <label htmlFor="ogDescription">OG Description</label>
                <textarea
                  id="ogDescription"
                  value={settings.ogDescription || ""}
                  onChange={(e) => updateSettings({ ogDescription: e.target.value })}
                  placeholder="Leave empty to use meta description or page description"
                  rows={3}
                  className="homyz-page-settings-textarea"
                  maxLength={160}
                />
                <div className={`homyz-page-settings-char-count ${ogDescCount.isOver ? "over-limit" : ""}`}>
                  {ogDescCount.count}/160 characters
                </div>
              </div>

              <div className="homyz-page-settings-field">
                <label htmlFor="ogImageAssetId">OG Image</label>
                <input
                  id="ogImageAssetId"
                  type="text"
                  value={settings.ogImageAssetId || ""}
                  onChange={(e) => updateSettings({ ogImageAssetId: e.target.value || undefined })}
                  placeholder="Media asset ID from library"
                  className="homyz-page-settings-input"
                />
                <p className="homyz-page-settings-help">Recommended: 1200x630px. Falls back to featured image.</p>
              </div>

              <div className="homyz-page-settings-field">
                <label htmlFor="ogUrl">OG URL</label>
                <input
                  id="ogUrl"
                  type="url"
                  value={settings.ogUrl || ""}
                  onChange={(e) => updateSettings({ ogUrl: e.target.value })}
                  placeholder="https://example.com/page"
                  className="homyz-page-settings-input"
                />
                <p className="homyz-page-settings-help">Canonical URL for social sharing. Leave empty for auto.</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>X / Twitter Card</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="twitterCard">Card Type</label>
                <select
                  id="twitterCard"
                  value={settings.twitterCard || "SUMMARY_LARGE_IMAGE"}
                  onChange={(e) => updateSettings({ twitterCard: e.target.value as PageSettingsData["twitterCard"] })}
                  className="homyz-page-settings-select"
                >
                  {TWITTER_CARD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="twitterSite">Twitter Site (@username)</label>
                <input
                  id="twitterSite"
                  type="text"
                  value={settings.twitterSite || ""}
                  onChange={(e) => updateSettings({ twitterSite: e.target.value })}
                  placeholder="@homyz"
                  className="homyz-page-settings-input"
                />
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="twitterCreator">Twitter Creator (@username)</label>
                <input
                  id="twitterCreator"
                  type="text"
                  value={settings.twitterCreator || ""}
                  onChange={(e) => updateSettings({ twitterCreator: e.target.value })}
                  placeholder="@author"
                  className="homyz-page-settings-input"
                />
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Social Sharing Preview</h4>
              <div className="homyz-page-settings-preview homyz-page-settings-preview-social">
                <div className="homyz-page-settings-preview-social-image">
                  {settings.ogImageAssetId ? `📷 ${settings.ogImageAssetId}` : "📷 Featured Image"}
                </div>
                <div className="homyz-page-settings-preview-social-content">
                  <div className="homyz-page-settings-preview-social-title">{settings.ogTitle || settings.seoTitle || rootProps.title || "Page Title"}</div>
                  <div className="homyz-page-settings-preview-social-desc">{settings.ogDescription || settings.metaDescription || rootProps.description || "Description will appear here..."}</div>
                  <div className="homyz-page-settings-preview-social-domain">{settings.ogUrl || "example.com"}</div>
                </div>
              </div>
            </div>
          </div>
        );

      case "layout":
        return (
          <div className="homyz-page-settings-tab">
            <div className="homyz-page-settings-section">
              <h4>Visibility</h4>
              <div className="homyz-page-settings-checkbox-group">
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.headerVisible !== false}
                    onChange={(e) => updateSettings({ headerVisible: e.target.checked })}
                  />
                  <span>Show Header</span>
                </label>
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.footerVisible !== false}
                    onChange={(e) => updateSettings({ footerVisible: e.target.checked })}
                  />
                  <span>Show Footer</span>
                </label>
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.breadcrumbVisible !== false}
                    onChange={(e) => updateSettings({ breadcrumbVisible: e.target.checked })}
                  />
                  <span>Show Breadcrumb</span>
                </label>
              </div>
              <p className="homyz-page-settings-help">Legal and accessibility elements (cookie notice, skip links) cannot be hidden.</p>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Content Width</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="contentWidth">Content Width</label>
                <select
                  id="contentWidth"
                  value={settings.contentWidth || "WIDE"}
                  onChange={(e) => updateSettings({ contentWidth: e.target.value as PageSettingsData["contentWidth"] })}
                  className="homyz-page-settings-select"
                >
                  {CONTENT_WIDTH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="homyz-page-settings-field">
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.fullWidthLayout || false}
                    onChange={(e) => updateSettings({ fullWidthLayout: e.target.checked })}
                  />
                  <span>Full-width layout (ignore content width for sections)</span>
                </label>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Background & Spacing</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="pageBackground">Page Background</label>
                <input
                  id="pageBackground"
                  type="text"
                  value={settings.pageBackground || ""}
                  onChange={(e) => updateSettings({ pageBackground: e.target.value || undefined })}
                  placeholder="CSS color, gradient, or media asset ID"
                  className="homyz-page-settings-input"
                />
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="sectionSpacing">Section Spacing</label>
                <select
                  id="sectionSpacing"
                  value={settings.sectionSpacing || "COMFORTABLE"}
                  onChange={(e) => updateSettings({ sectionSpacing: e.target.value as PageSettingsData["sectionSpacing"] })}
                  className="homyz-page-settings-select"
                >
                  {SECTION_SPACING_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Theme Settings (JSON)</h4>
              <div className="homyz-page-settings-field">
                <textarea
                  value={JSON.stringify(settings.themeSettings || {}, null, 2)}
                  onChange={(e) => {
                    try {
                      const parsed = JSON.parse(e.target.value);
                      updateSettings({ themeSettings: parsed });
                    } catch {
                      // Ignore invalid JSON
                    }
                  }}
                  placeholder='{ "primaryColor": "#157a55", "borderRadius": "lg" }'
                  rows={6}
                  className="homyz-page-settings-textarea homyz-page-settings-monospace"
                />
                <p className="homyz-page-settings-help">Override design tokens for this page. Use with caution.</p>
              </div>
            </div>
          </div>
        );

      case "languages":
        return (
          <div className="homyz-page-settings-tab">
            <div className="homyz-page-settings-section">
              <h4>Language Configuration</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="defaultLocale">Default Language</label>
                <select
                  id="defaultLocale"
                  value={settings.defaultLocale || "en"}
                  onChange={(e) => updateSettings({ defaultLocale: e.target.value })}
                  className="homyz-page-settings-select"
                >
                  {SUPPORTED_LOCALES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeLabel} ({l.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="homyz-page-settings-field">
                <label>Available Languages</label>
                <div className="homyz-page-settings-locale-checkboxes">
                  {SUPPORTED_LOCALES.map((l) => (
                    <label key={l.code} className="homyz-page-settings-checkbox">
                      <input
                        type="checkbox"
                        checked={settings.availableLocales?.includes(l.code) ?? l.code === "en"}
                        onChange={(e) => {
                          const locales = settings.availableLocales || ["en"];
                          if (e.target.checked) {
                            updateSettings({ availableLocales: [...locales, l.code] });
                          } else if (locales.length > 1) {
                            updateSettings({ availableLocales: locales.filter((loc) => loc !== l.code) });
                          }
                        }}
                        disabled={l.code === "en" && (settings.availableLocales?.length ?? 1) <= 1}
                      />
                      <span>{l.nativeLabel} ({l.code}) {l.direction === "rtl" && "📖 RTL"}</span>
                    </label>
                  ))}
                </div>
                <p className="homyz-page-settings-help">Select which languages this page supports. English is always required.</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Localized Slugs</h4>
              <p className="homyz-page-settings-help">Override the URL slug for specific languages. Only works if your routing supports locale-specific slugs.</p>
              {SUPPORTED_LOCALES.filter((l) => settings.availableLocales?.includes(l.code)).map((l) => (
                <div key={l.code} className="homyz-page-settings-field">
                  <label htmlFor={`localizedSlug-${l.code}`}>{l.nativeLabel} ({l.code}) Slug</label>
                  <input
                    id={`localizedSlug-${l.code}`}
                    type="text"
                    value={settings.localizedSlugs?.[l.code] || ""}
                    onChange={(e) => {
                      const next: Record<string, string> = { ...(settings.localizedSlugs ?? {}) };
                      if (e.target.value.trim()) next[l.code] = e.target.value;
                      else delete next[l.code];
                      updateSettings({ localizedSlugs: next });
                    }}
                    placeholder={settings.slug || "page-slug"}
                    className="homyz-page-settings-input"
                  />
                </div>
              ))}
            </div>

            <div className="homyz-page-settings-section">
              <h4>Translation Notes</h4>
              <ul className="homyz-page-settings-notes">
                <li>Layout and component structure are shared across all languages.</li>
                <li>Translatable content fields (text, titles, descriptions) can be edited per language.</li>
                <li>Media assets (images, videos) are shared; only alt text can be localized.</li>
                <li>CMS references (articles, categories) resolve to the selected language automatically.</li>
                <li>RTL languages (Arabic) automatically flip layout direction.</li>
                <li>Unpublished translations are never shown publicly.</li>
              </ul>
            </div>
          </div>
        );

      case "advanced":
        return (
          <div className="homyz-page-settings-tab">
            <div className="homyz-page-settings-section">
              <h4>Custom Code</h4>
              <div className="homyz-page-settings-field">
                <label htmlFor="customCss">Custom CSS</label>
                <textarea
                  id="customCss"
                  value={settings.customCss || ""}
                  onChange={(e) => updateSettings({ customCss: e.target.value })}
                  placeholder="/* Page-specific CSS */"
                  rows={6}
                  className="homyz-page-settings-textarea homyz-page-settings-monospace"
                />
                <p className="homyz-page-settings-help">Injected in &lt;head&gt;. Use sparingly; prefer design tokens.</p>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="customHeadScripts">Custom &lt;head&gt; Scripts</label>
                <textarea
                  id="customHeadScripts"
                  value={settings.customHeadScripts || ""}
                  onChange={(e) => updateSettings({ customHeadScripts: e.target.value })}
                  placeholder="&lt;script&gt;...&lt;/script&gt;"
                  rows={4}
                  className="homyz-page-settings-textarea homyz-page-settings-monospace"
                />
                <p className="homyz-page-settings-help">Scripts injected in &lt;head&gt;. Avoid blocking scripts.</p>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="customBodyScripts">Custom &lt;body&gt; Scripts</label>
                <textarea
                  id="customBodyScripts"
                  value={settings.customBodyScripts || ""}
                  onChange={(e) => updateSettings({ customBodyScripts: e.target.value })}
                  placeholder="&lt;script&gt;...&lt;/script&gt;"
                  rows={4}
                  className="homyz-page-settings-textarea homyz-page-settings-monospace"
                />
                <p className="homyz-page-settings-help">Scripts injected before &lt;/body&gt;.</p>
              </div>
            </div>

            <div className="homyz-page-settings-section">
              <h4>Sitemap & Indexing</h4>
              <div className="homyz-page-settings-field">
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.sitemapEnabled !== false}
                    onChange={(e) => updateSettings({ sitemapEnabled: e.target.checked })}
                  />
                  <span>Include in XML sitemap</span>
                </label>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="sitemapPriority">Priority</label>
                <input
                  id="sitemapPriority"
                  type="number"
                  step="0.1"
                  min={0}
                  max={1}
                  value={settings.sitemapPriority ?? 0.5}
                  onChange={(e) => updateSettings({ sitemapPriority: parseFloat(e.target.value) })}
                  className="homyz-page-settings-input"
                  style={{ width: "80px" }}
                />
                <p className="homyz-page-settings-help">0.0 to 1.0 (default 0.5).</p>
              </div>
              <div className="homyz-page-settings-field">
                <label htmlFor="sitemapChangeFreq">Change Frequency</label>
                <select
                  id="sitemapChangeFreq"
                  value={settings.sitemapChangeFreq || "WEEKLY"}
                  onChange={(e) => updateSettings({ sitemapChangeFreq: e.target.value as PageSettingsData["sitemapChangeFreq"] })}
                  className="homyz-page-settings-select"
                >
                  {SITEMAP_CHANGE_FREQ_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="homyz-page-settings-field">
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.noindex || false}
                    onChange={(e) => updateSettings({ noindex: e.target.checked })}
                  />
                  <span>Add noindex meta tag (override SEO robots setting)</span>
                </label>
              </div>
              <div className="homyz-page-settings-field">
                <label className="homyz-page-settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.nofollow || false}
                    onChange={(e) => updateSettings({ nofollow: e.target.checked })}
                  />
                  <span>Add nofollow meta tag (override SEO robots setting)</span>
                </label>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="homyz-page-settings-panel" role="dialog" aria-label="Page Settings">
      <div className="homyz-page-settings-header">
        <h2>Page Settings</h2>
        <div className="homyz-page-settings-header-actions">
          <button type="button" className="homyz-page-settings-button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="homyz-page-settings-button-primary"
            onClick={handleSave}
            disabled={saveStatus === "saving"}
          >
            {saveStatus === "saving" ? "Saving..." : saveStatus === "saved" ? "Saved" : "Save Settings"}
          </button>
        </div>
      </div>

      <div className="homyz-page-settings-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`homyz-page-settings-tab-button ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span className="homyz-page-settings-tab-icon">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      <div className="homyz-page-settings-content" role="tabpanel">
        {renderTabContent()}
      </div>

      {saveError && (
        <div className="homyz-page-settings-error" role="alert">
          {saveError}
        </div>
      )}
    </div>
  );
}
