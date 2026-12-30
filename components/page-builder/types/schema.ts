import type { RichText, Slot } from "@puckeditor/core";
import type {
  AspectRatioToken,
  BorderToken,
  ButtonVariantToken,
  FontFamilyToken,
  FontSizeToken,
  FontWeightToken,
  IconName,
  LineHeightToken,
  ObjectFitToken,
  RadiusToken,
  ResponsiveVisibility,
  ShadowToken,
  SpacingToken,
  TextAlignToken,
  WidthToken,
} from "./style-tokens";
import type { ImagePositionToken } from "./media";
import type { CmsSource } from "./cms-source";

export const COMPONENT_SCHEMA_VERSION = 2;

export type PageBuilderRootProps = {
  title: string;
  description: string;
  background: "white" | "mist";
  // Phase 1.3 optional global design settings (backwards-compatible with Phase 1.1/1.2)
  fontFamily?: FontFamilyToken;
  backgroundColor?: string;
  foregroundColor?: string;
  primaryColor?: string;
  secondaryColor?: string;
  buttonTextColor?: string;
  borderRadius?: RadiusToken;
  contentWidth?: WidthToken;
  pageSpacing?: SpacingToken;
  baseFontSize?: FontSizeToken;
  lineHeight?: LineHeightToken;
  showPageIntro?: boolean;
  direction?: "auto" | "ltr" | "rtl";
  backgroundImage?: string;
  backgroundAssetId?: string;
  backgroundOverlayOpacity?: number;
  // Phase 1.6: Page Settings (SEO, Social, Layout, Languages, Advanced)
  // General
  internalName?: string;
  publicTitle?: string;
  slug?: string;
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
  // Social Sharing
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
  contentWidthSetting?: "NARROW" | "STANDARD" | "WIDE" | "FULL";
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
};

export type CommonLayoutProps = {
  backgroundColor?: string;
  textColor?: string;
  padding?: SpacingToken;
  margin?: SpacingToken;
  border?: BorderToken;
  radius?: RadiusToken;
  shadow?: ShadowToken;
  maxWidth?: WidthToken;
  minHeight?: number;
  visibility?: ResponsiveVisibility;
};

export type CmsRefItem = {
  title: string;
  href: string;
  slug?: string;
  description?: string;
  audience?: string;
};

export type NavLinkItem = { label: string; href: string };

export type PageBuilderComponents = {
  /** Live, database-backed homepage regions. Puck stores only composition and presentation. */
  HomepageSection: {
    section: "LISTINGS" | "DESTINATIONS" | "CAMPAIGNS" | "MARKETING";
    heading: string;
    visible: boolean;
    spacing: "COMPACT" | "STANDARD" | "SPACIOUS";
  };
  // 1. Navigation (4)
  Header: {
    cmsSource?: CmsSource;
    brandLabel: string;
    logoUrl?: string;
    logoAssetId?: string;
    logoHref: string;
    useSharedHomyzNav: boolean;
    links: NavLinkItem[];
    ctaLabel: string;
    ctaHref: string;
    sticky: boolean;
    backgroundColor?: string;
    textColor?: string;
    border?: BorderToken;
    visibility?: ResponsiveVisibility;
  };
  Footer: {
    cmsSource?: CmsSource;
    brandLabel: string;
    logoUrl?: string;
    logoAssetId?: string;
    description: string;
    useSharedHomyzFooter: boolean;
    columns: Array<{ heading: string; links: NavLinkItem[] }>;
    copyright: string;
    backgroundColor?: string;
    textColor?: string;
    visibility?: ResponsiveVisibility;
  };
  Breadcrumb: {
    cmsSource?: CmsSource;
    items: NavLinkItem[];
    separator: "/" | "›" | "•";
    align?: TextAlignToken;
    textColor?: string;
    visibility?: ResponsiveVisibility;
  };
  "Navigation Menu": {
    cmsSource?: CmsSource;
    title: string;
    orientation: "horizontal" | "vertical";
    links: NavLinkItem[];
    variant: "pills" | "underline" | "cards";
    align?: TextAlignToken;
    backgroundColor?: string;
    visibility?: ResponsiveVisibility;
  };

  // 2. Introduction (4)
  Hero: {
    eyebrow: string;
    title: string;
    description: string;
    variant: "light" | "forest";
    showBadge: boolean;
    badgeText: string;
    imageUrl: string;
    imageAssetId?: string;
    imageAlt?: string;
    imageObjectFit?: ObjectFitToken;
    imageObjectPosition?: ImagePositionToken;
    decorativeImage?: boolean;
    backgroundColor?: string;
    backgroundImage?: string;
    backgroundAssetId?: string;
    overlayOpacity?: number;
    padding?: SpacingToken;
    radius?: RadiusToken;
    shadow?: ShadowToken;
    minHeight?: number;
    align?: TextAlignToken;
    visibility?: ResponsiveVisibility;
    content: Slot;
  };
  "Search Hero": {
    eyebrow: string;
    title: string;
    subtitle: string;
    placeholder: string;
    buttonLabel: string;
    searchTarget: "/help/search" | "/hosting-resources/search";
    audience: "PUBLIC" | "GUEST" | "HOST";
    popularTags: Array<{ label: string; query: string }>;
    variant: "dark" | "light" | "sage";
    backgroundImage?: string;
    backgroundAssetId?: string;
    overlayOpacity?: number;
    visibility?: ResponsiveVisibility;
  };
  "Page Header": {
    eyebrow: string;
    title: string;
    subtitle: string;
    variant?: "default" | "editorial";
    breadcrumbs?: NavLinkItem[];
    actions?: Array<{ label: string; href: string; style?: "primary" | "secondary" }>;
    align?: TextAlignToken;
    showDivider: boolean;
    backgroundColor?: string;
    backgroundImage?: string;
    backgroundAssetId?: string;
    textColor?: string;
    padding?: SpacingToken;
    visibility?: ResponsiveVisibility;
  };
  Banner: {
    badge: string;
    title: string;
    description: string;
    ctaLabel: string;
    ctaHref: string;
    variant: "accent" | "forest" | "info" | "neutral";
    backgroundImage?: string;
    backgroundAssetId?: string;
    align?: TextAlignToken;
    radius?: RadiusToken;
    visibility?: ResponsiveVisibility;
  };

  // 3. Basic content (7 + legacy Text)
  Heading: {
    text: string;
    level: "h1" | "h2" | "h3";
    align: "left" | "center" | "right";
    color: string;
    fontFamily?: FontFamilyToken;
    fontSize?: FontSizeToken;
    fontWeight?: FontWeightToken;
    lineHeight?: LineHeightToken;
    margin?: SpacingToken;
    visibility?: ResponsiveVisibility;
  };
  "Rich Text": {
    content: RichText;
    maxWidth?: WidthToken;
    textColor?: string;
    fontSize?: FontSizeToken;
    lineHeight?: LineHeightToken;
    padding?: SpacingToken;
    visibility?: ResponsiveVisibility;
  };
  Paragraph: {
    text: string;
    align?: TextAlignToken;
    fontFamily?: FontFamilyToken;
    fontSize?: FontSizeToken;
    fontWeight?: FontWeightToken;
    lineHeight?: LineHeightToken;
    textColor?: string;
    maxWidth?: WidthToken;
    margin?: SpacingToken;
    visibility?: ResponsiveVisibility;
  };
  Text: { text: string; align: "left" | "center" | "right" };
  List: {
    heading: string;
    style: "bullet" | "numbered" | "check";
    items: Array<{ text: string; description?: string }>;
    textColor?: string;
    gap?: SpacingToken;
    visibility?: ResponsiveVisibility;
  };
  Quote: {
    quote: string;
    author: string;
    role: string;
    variant: "bordered" | "card" | "centered";
    accentColor?: string;
    backgroundColor?: string;
    visibility?: ResponsiveVisibility;
  };
  Divider: {
    style: "solid" | "dashed" | "subtle";
    color?: string;
    margin?: SpacingToken;
    maxWidth?: WidthToken;
    visibility?: ResponsiveVisibility;
  };
  Spacer: {
    height: number;
    tone: "none" | "line";
    visibility?: ResponsiveVisibility;
  };

  // 4. Layout (7 + legacy Columns)
  Container: {
    maxWidth: "narrow" | "standard" | "wide";
    padding: number;
    backgroundColor?: string;
    radius?: RadiusToken;
    border?: BorderToken;
    shadow?: ShadowToken;
    visibility?: ResponsiveVisibility;
    content: Slot;
  };
  Section: {
    eyebrow: string;
    title: string;
    subtitle?: string;
    background: string;
    padding: "compact" | "comfortable" | "spacious";
    border?: BorderToken;
    radius?: RadiusToken;
    maxWidth?: WidthToken;
    minHeight?: number;
    visibility?: ResponsiveVisibility;
    content: Slot;
  };
  TwoColumn: {
    ratio: "50-50" | "60-40" | "40-60" | "66-33" | "editorial";
    gap: number;
    stackOnMobile: boolean;
    verticalAlign: "start" | "center" | "stretch";
    padding?: SpacingToken;
    backgroundColor?: string;
    visibility?: ResponsiveVisibility;
    left: Slot;
    right: Slot;
  };
  ThreeColumn: {
    gap: number;
    verticalAlign: "start" | "center" | "stretch";
    padding?: SpacingToken;
    backgroundColor?: string;
    visibility?: ResponsiveVisibility;
    col1: Slot;
    col2: Slot;
    col3: Slot;
  };
  Grid: {
    columns: 2 | 3 | 4;
    gap: number;
    padding?: SpacingToken;
    backgroundColor?: string;
    visibility?: ResponsiveVisibility;
    items: Slot;
  };
  Flex: {
    direction: "row" | "column";
    wrap: boolean;
    justify: "start" | "center" | "end" | "between";
    align: "start" | "center" | "end" | "stretch";
    gap: number;
    padding?: SpacingToken;
    backgroundColor?: string;
    visibility?: ResponsiveVisibility;
    items: Slot;
  };
  Bento: {
    title: string;
    gap: number;
    padding?: SpacingToken;
    backgroundColor?: string;
    visibility?: ResponsiveVisibility;
    primary: Slot;
    secondaryTop: Slot;
    secondaryBottom: Slot;
    wideBottom: Slot;
  };
  Columns: { layout: "balanced" | "content"; gap: number; left: Slot; right: Slot };

  // 5. Content and cards (7 + legacy Card)
  ArticleCard: {
    cmsSource?: CmsSource;
    eyebrow: string;
    title: string;
    summary: string;
    href: string;
    imageUrl: string;
    imageAssetId?: string;
    imageAlt: string;
    readTime: string;
    actionLabel: string;
    relatedPage: CmsRefItem | null;
    radius?: RadiusToken;
    shadow?: ShadowToken;
    visibility?: ResponsiveVisibility;
  };
  Card: { eyebrow: string; title: string; body: string; accent: string; relatedPage: { title: string; href: string } | null };
  FeatureCards: {
    heading: string;
    description: string;
    columns: 2 | 3 | 4;
    items: Array<{ icon: IconName; title: string; description: string; href?: string; actionLabel?: string; imageUrl?: string; assetId?: string }>;
    variant: "bordered" | "soft" | "elevated";
    accentColor?: string;
    visibility?: ResponsiveVisibility;
  };
  CardGrid: {
    heading: string;
    columns: 2 | 3 | 4;
    gap: number;
    items: Array<{ eyebrow?: string; title: string; description: string; href: string; actionLabel?: string; badge?: string; imageUrl?: string; assetId?: string }>;
    visibility?: ResponsiveVisibility;
  };
  ImageCard: {
    imageUrl: string;
    imageAssetId?: string;
    imageAlt: string;
    aspectRatio: AspectRatioToken;
    objectFit: ObjectFitToken;
    objectPosition?: ImagePositionToken;
    decorative?: boolean;
    lazyLoad?: boolean;
    eyebrow: string;
    title: string;
    description: string;
    href: string;
    actionLabel: string;
    radius?: RadiusToken;
    visibility?: ResponsiveVisibility;
  };
  CategoryCard: {
    cmsSource?: CmsSource;
    icon: IconName;
    title: string;
    description: string;
    articleCount: string;
    href: string;
    imageUrl?: string;
    imageAssetId?: string;
    tone: "white" | "warm" | "sage" | "dark";
    visibility?: ResponsiveVisibility;
  };
  IconCard: {
    icon: IconName;
    title: string;
    description: string;
    accentColor?: string;
    align?: TextAlignToken;
    border?: BorderToken;
    radius?: RadiusToken;
    visibility?: ResponsiveVisibility;
  };
  ImageWithText: {
    eyebrow: string;
    title: string;
    description: string;
    imageUrl: string;
    imageAssetId?: string;
    imageAlt: string;
    imagePosition: "start" | "end";
    aspectRatio: AspectRatioToken;
    objectFit: ObjectFitToken;
    objectPosition?: ImagePositionToken;
    decorative?: boolean;
    lazyLoad?: boolean;
    ctaLabel: string;
    ctaHref: string;
    ctaVariant?: ButtonVariantToken;
    backgroundColor?: string;
    radius?: RadiusToken;
    visibility?: ResponsiveVisibility;
  };

  // 6. Media (3)
  Image: {
    src: string;
    assetId?: string;
    alt: string;
    caption: string;
    radius: number;
    aspectRatio?: AspectRatioToken;
    objectFit?: ObjectFitToken;
    objectPosition?: ImagePositionToken;
    align?: TextAlignToken;
    width?: number;
    height?: number;
    decorative?: boolean;
    lazyLoad?: boolean;
    maxWidth?: WidthToken;
    visibility?: ResponsiveVisibility;
  };
  Gallery: {
    heading: string;
    columns: 2 | 3 | 4;
    aspectRatio: AspectRatioToken;
    gap: number;
    images: Array<{ src: string; assetId?: string; alt: string; caption?: string }>;
    bulkAdd?: string;
    radius?: RadiusToken;
    visibility?: ResponsiveVisibility;
  };
  Video: {
    title: string;
    url: string;
    posterUrl: string;
    posterAssetId?: string;
    caption: string;
    aspectRatio: AspectRatioToken;
    radius?: RadiusToken;
    visibility?: ResponsiveVisibility;
  };

  // 7. Dynamic CMS content (5)
  Articles: {
    cmsSource?: CmsSource;
    heading: string;
    audience: "ALL" | "GUEST" | "HOST";
    categorySlug: string;
    limit: number;
    columns: 2 | 3;
    showDescription: boolean;
    visibility?: ResponsiveVisibility;
  };
  FeaturedArticles: {
    cmsSource?: CmsSource;
    heading: string;
    audience: "ALL" | "GUEST" | "HOST";
    limit: number;
    layout: "hero" | "grid";
    visibility?: ResponsiveVisibility;
  };
  RelatedArticles: {
    cmsSource?: CmsSource;
    heading: string;
    audience: "ALL" | "GUEST" | "HOST";
    categorySlug: string;
    selectedRefs: Array<{ item: CmsRefItem | null }>;
    limit: number;
    visibility?: ResponsiveVisibility;
  };
  Categories: {
    cmsSource?: CmsSource;
    heading: string;
    audience: "ALL" | "GUEST" | "HOST";
    rootOnly: boolean;
    columns: 2 | 3 | 4;
    visibility?: ResponsiveVisibility;
  };
  SearchResults: {
    heading: string;
    placeholder: string;
    audience: "ALL" | "GUEST" | "HOST";
    initialQuery: string;
    emptyMessage: string;
    visibility?: ResponsiveVisibility;
  };

  // 8. Interactive (6)
  FAQ: {
    cmsSource?: CmsSource;
    title: string;
    items: Array<{ question: string; answer: string }>;
    settings: { startOpen: boolean; compact: boolean };
    accentColor?: string;
    visibility?: ResponsiveVisibility;
  };
  Accordion: {
    cmsSource?: CmsSource;
    heading: string;
    allowMultiple: boolean;
    items: Array<{ title: string; content: string; defaultOpen?: boolean }>;
    variant: "bordered" | "divided" | "filled";
    visibility?: ResponsiveVisibility;
  };
  Tabs: {
    heading: string;
    tabs: Array<{ label: string; heading?: string; body: string; ctaLabel?: string; ctaHref?: string }>;
    variant: "underline" | "pills";
    visibility?: ResponsiveVisibility;
  };
  Button: {
    label: string;
    href: string;
    variant: ButtonVariantToken;
    align?: TextAlignToken;
    openInNewTab?: boolean;
    fullWidth?: boolean;
    visibility?: ResponsiveVisibility;
  };
  ButtonGroup: {
    align: "start" | "center" | "end";
    gap: number;
    buttons: Array<{ label: string; href: string; variant: ButtonVariantToken; openInNewTab?: boolean }>;
    visibility?: ResponsiveVisibility;
  };
  CTA: {
    eyebrow: string;
    heading: string;
    description: string;
    primaryLabel: string;
    primaryHref: string;
    secondaryLabel: string;
    secondaryHref: string;
    variant: "sage" | "forest" | "accent" | "white";
    align?: TextAlignToken;
    radius?: RadiusToken;
    visibility?: ResponsiveVisibility;
  };

  // 9. Social proof (4)
  Testimonials: {
    heading: string;
    subtitle: string;
    columns: 2 | 3;
    items: Array<{ quote: string; author: string; role: string; location?: string; rating?: number; avatarUrl?: string; avatarAssetId?: string }>;
    visibility?: ResponsiveVisibility;
  };
  Stats: {
    heading: string;
    subtitle: string;
    columns: 2 | 3 | 4;
    variant: "cards" | "minimal" | "dark";
    items: Array<{ value: string; label: string; detail?: string }>;
    visibility?: ResponsiveVisibility;
  };
  Customers: {
    heading: string;
    description: string;
    items: Array<{ name: string; category: string; summary: string; logoUrl?: string; logoAssetId?: string }>;
    visibility?: ResponsiveVisibility;
  };
  LogoGrid: {
    heading: string;
    columns: 3 | 4 | 5;
    grayscale: boolean;
    items: Array<{ name: string; src?: string; assetId?: string; href?: string }>;
    visibility?: ResponsiveVisibility;
  };

  // 10. Business (5)
  Pricing: {
    heading: string;
    subtitle: string;
    note: string;
    tiers: Array<{
      name: string;
      price: string;
      period: string;
      description: string;
      featuresText: string;
      ctaLabel: string;
      ctaHref: string;
      highlighted: boolean;
    }>;
    visibility?: ResponsiveVisibility;
  };
  ContactUs: {
    heading: string;
    description: string;
    channels: Array<{ icon: IconName; title: string; detail: string; href: string; actionLabel: string }>;
    visibility?: ResponsiveVisibility;
  };
  ContactForm: {
    heading: string;
    description: string;
    submitLabel: string;
    topics: Array<{ label: string }>;
    showSubject: boolean;
    noticeText: string;
    visibility?: ResponsiveVisibility;
  };
  Benefits: {
    heading: string;
    description: string;
    columns: 2 | 3;
    items: Array<{ icon: IconName; eyebrow?: string; title: string; description: string }>;
    visibility?: ResponsiveVisibility;
  };
  HowItWorks: {
    heading: string;
    description: string;
    layout: "horizontal" | "vertical";
    steps: Array<{ number: string; title: string; description: string }>;
    visibility?: ResponsiveVisibility;
  };

  // 11. Help Center (4)
  HelpSearch: {
    heading: string;
    subtitle: string;
    placeholder: string;
    buttonLabel: string;
    audience: "PUBLIC" | "GUEST" | "HOST";
    suggestions: Array<{ label: string; query: string }>;
    visibility?: ResponsiveVisibility;
  };
  HelpTopicGrid: {
    cmsSource?: CmsSource;
    heading: string;
    audience: "ALL" | "GUEST" | "HOST";
    columns: 2 | 3 | 4;
    useLiveCategories: boolean;
    fallbackTopics: Array<{ icon: IconName; title: string; description: string; href: string }>;
    visibility?: ResponsiveVisibility;
  };
  PopularArticles: {
    cmsSource?: CmsSource;
    heading: string;
    audience: "ALL" | "GUEST" | "HOST";
    limit: number;
    useLiveArticles: boolean;
    fallbackArticles: Array<{ title: string; description: string; href: string }>;
    visibility?: ResponsiveVisibility;
  };
  SupportOptions: {
    heading: string;
    description: string;
    options: Array<{ icon: IconName; title: string; description: string; ctaLabel: string; ctaHref: string }>;
    visibility?: ResponsiveVisibility;
  };

  // 12. Hosting Resources (4)
  ResourceHero: {
    eyebrow: string;
    title: string;
    description: string;
    imageUrl: string;
    imageAssetId?: string;
    imageAlt: string;
    primaryLabel: string;
    primaryHref: string;
    searchPlaceholder: string;
    visibility?: ResponsiveVisibility;
  };
  ResourceTopics: {
    cmsSource?: CmsSource;
    heading: string;
    columns: 2 | 3;
    useLiveCategories: boolean;
    fallbackTopics: Array<{ title: string; description: string; href: string; imageUrl?: string; assetId?: string }>;
    visibility?: ResponsiveVisibility;
  };
  FeaturedGuide: {
    cmsSource?: CmsSource;
    eyebrow: string;
    title: string;
    description: string;
    imageUrl: string;
    imageAssetId?: string;
    imageAlt: string;
    readTime: string;
    ctaLabel: string;
    ctaHref: string;
    reference: CmsRefItem | null;
    visibility?: ResponsiveVisibility;
  };
  ResourceArticles: {
    cmsSource?: CmsSource;
    heading: string;
    description: string;
    categorySlug: string;
    limit: number;
    useLiveArticles: boolean;
    fallbackArticles: Array<{ title: string; description: string; href: string; imageUrl?: string; assetId?: string }>;
    visibility?: ResponsiveVisibility;
  };

  // 13. Policies (5)
  PolicyContent: {
    cmsSource?: CmsSource;
    policyTitle: string;
    summary: string;
    sections: Array<{ id: string; heading: string; body: string }>;
    contentSlot: Slot;
    visibility?: ResponsiveVisibility;
  };
  TableOfContents: {
    cmsSource?: CmsSource;
    heading: string;
    items: Array<{ label: string; anchorId: string }>;
    sticky: boolean;
    visibility?: ResponsiveVisibility;
  };
  PolicyNotice: {
    label: string;
    message: string;
    tone: "legal" | "info" | "warning";
    visibility?: ResponsiveVisibility;
  };
  EffectiveDate: {
    cmsSource?: CmsSource;
    effectiveDate: string;
    lastUpdated: string;
    version: string;
    jurisdiction: string;
    sourceNumber: string;
    visibility?: ResponsiveVisibility;
  };
  RelatedPolicies: {
    cmsSource?: CmsSource;
    heading: string;
    policies: Array<{ title: string; description: string; href: string }>;
    visibility?: ResponsiveVisibility;
  };

  // 14. Support (5)
  Alert: {
    title: string;
    message: string;
    tone: "info" | "success" | "warning" | "danger";
    ctaLabel?: string;
    ctaHref?: string;
    visibility?: ResponsiveVisibility;
  };
  InformationBox: {
    icon: IconName;
    title: string;
    body: string;
    imageUrl?: string;
    imageAssetId?: string;
    tone: "neutral" | "sage" | "warm" | "blue";
    visibility?: ResponsiveVisibility;
  };
  SafetyNotice: {
    heading: string;
    emergencyMessage: string;
    description: string;
    actionLabel: string;
    actionHref: string;
    visibility?: ResponsiveVisibility;
  };
  ReportForm: {
    heading: string;
    description: string;
    categories: Array<{ label: string }>;
    submitLabel: string;
    disclaimer: string;
    visibility?: ResponsiveVisibility;
  };
  ContactSupport: {
    heading: string;
    description: string;
    primaryLabel: string;
    primaryHref: string;
    secondaryLabel: string;
    secondaryHref: string;
    hoursNote: string;
    visibility?: ResponsiveVisibility;
  };
  GlobalSection: {
    globalSectionId: string;
    label?: string;
    showSyncBadge?: boolean;
    visibility?: ResponsiveVisibility;
  };
};

export const pageBuilderComponentSlots: Record<string, readonly string[]> = {
  HomepageSection: [],
  // Navigation
  Header: [],
  Footer: [],
  Breadcrumb: [],
  "Navigation Menu": [],
  // Introduction
  Hero: ["content"],
  "Search Hero": [],
  "Page Header": [],
  Banner: [],
  // Basic content
  Heading: [],
  "Rich Text": [],
  Paragraph: [],
  Text: [], // legacy Phase 1.1/1.2 alias
  List: [],
  Quote: [],
  Divider: [],
  Spacer: [],
  // Layout
  Container: ["content"],
  Section: ["content"],
  TwoColumn: ["left", "right"],
  ThreeColumn: ["col1", "col2", "col3"],
  Grid: ["items"],
  Flex: ["items"],
  Bento: ["primary", "secondaryTop", "secondaryBottom", "wideBottom"],
  Columns: ["left", "right"], // legacy Phase 1.1/1.2 alias
  // Content and cards
  ArticleCard: [],
  Card: [], // legacy Phase 1.1/1.2 alias
  FeatureCards: [],
  CardGrid: [],
  ImageCard: [],
  CategoryCard: [],
  IconCard: [],
  ImageWithText: [],
  // Media
  Image: [],
  Gallery: [],
  Video: [],
  // Dynamic CMS content
  Articles: [],
  FeaturedArticles: [],
  RelatedArticles: [],
  Categories: [],
  SearchResults: [],
  // Interactive
  FAQ: [],
  Accordion: [],
  Tabs: [],
  Button: [],
  ButtonGroup: [],
  CTA: [],
  // Social proof
  Testimonials: [],
  Stats: [],
  Customers: [],
  LogoGrid: [],
  // Business
  Pricing: [],
  ContactUs: [],
  ContactForm: [],
  Benefits: [],
  HowItWorks: [],
  // Help Center
  HelpSearch: [],
  HelpTopicGrid: [],
  PopularArticles: [],
  SupportOptions: [],
  // Hosting Resources
  ResourceHero: [],
  ResourceTopics: [],
  FeaturedGuide: [],
  ResourceArticles: [],
  // Policies
  PolicyContent: ["contentSlot"],
  TableOfContents: [],
  PolicyNotice: [],
  EffectiveDate: [],
  RelatedPolicies: [],
  // Support
  Alert: [],
  InformationBox: [],
  SafetyNotice: [],
  ReportForm: [],
  ContactSupport: [],
  // Reusable & Global (Phase 1.8)
  GlobalSection: [],
};

export const LEGACY_COMPONENT_TYPES = new Set(["Text", "Columns", "Card"]);

export const REGISTERED_COMPONENT_COUNT = Object.keys(pageBuilderComponentSlots).filter(
  (key) => !LEGACY_COMPONENT_TYPES.has(key),
).length;
