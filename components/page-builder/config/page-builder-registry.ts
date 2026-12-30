import { pageBuilderComponentSlots, LEGACY_COMPONENT_TYPES } from "../types/schema";

export type CategoryDefinition = {
  id: string;
  title: string;
  components: string[];
  defaultExpanded: boolean;
};

export const PAGE_BUILDER_CATEGORIES: CategoryDefinition[] = [
  { id: "homepage", title: "Homepage", components: ["HomepageSection"], defaultExpanded: true },
  {
    id: "navigation",
    title: "Navigation",
    components: ["Header", "Footer", "Breadcrumb", "Navigation Menu"],
    defaultExpanded: false,
  },
  {
    id: "introduction",
    title: "Introduction",
    components: ["Hero", "Search Hero", "Page Header", "Banner"],
    defaultExpanded: true,
  },
  {
    id: "basic",
    title: "Basic Content",
    components: ["Heading", "Rich Text", "Paragraph", "List", "Quote", "Divider", "Spacer"],
    defaultExpanded: true,
  },
  {
    id: "layout",
    title: "Layout",
    components: ["Container", "Section", "TwoColumn", "ThreeColumn", "Grid", "Flex", "Bento"],
    defaultExpanded: true,
  },
  {
    id: "cards",
    title: "Content & Cards",
    components: ["ArticleCard", "FeatureCards", "CardGrid", "ImageCard", "CategoryCard", "IconCard", "ImageWithText"],
    defaultExpanded: false,
  },
  {
    id: "media",
    title: "Media",
    components: ["Image", "Gallery", "Video"],
    defaultExpanded: false,
  },
  {
    id: "dynamic",
    title: "Dynamic CMS",
    components: ["Articles", "FeaturedArticles", "RelatedArticles", "Categories", "SearchResults"],
    defaultExpanded: false,
  },
  {
    id: "interactive",
    title: "Interactive",
    components: ["FAQ", "Accordion", "Tabs", "Button", "ButtonGroup", "CTA"],
    defaultExpanded: false,
  },
  {
    id: "social",
    title: "Social Proof",
    components: ["Testimonials", "Stats", "Customers", "LogoGrid"],
    defaultExpanded: false,
  },
  {
    id: "business",
    title: "Business",
    components: ["Pricing", "ContactUs", "ContactForm", "Benefits", "HowItWorks"],
    defaultExpanded: false,
  },
  {
    id: "help",
    title: "Help Center",
    components: ["HelpSearch", "HelpTopicGrid", "PopularArticles", "SupportOptions"],
    defaultExpanded: false,
  },
  {
    id: "resources",
    title: "Hosting Resources",
    components: ["ResourceHero", "ResourceTopics", "FeaturedGuide", "ResourceArticles"],
    defaultExpanded: false,
  },
  {
    id: "policies",
    title: "Policies",
    components: ["PolicyContent", "TableOfContents", "PolicyNotice", "EffectiveDate", "RelatedPolicies"],
    defaultExpanded: false,
  },
  {
    id: "support",
    title: "Support",
    components: ["Alert", "InformationBox", "SafetyNotice", "ReportForm", "ContactSupport"],
    defaultExpanded: false,
  },
  {
    id: "reusable",
    title: "Reusable & Global",
    components: ["GlobalSection"],
    defaultExpanded: false,
  },
];

export const ALL_ACTIVE_COMPONENT_IDS: string[] = PAGE_BUILDER_CATEGORIES.flatMap(
  (category) => category.components,
);

export const COMPONENT_CATEGORY_MAP: Record<string, string> = Object.fromEntries(
  PAGE_BUILDER_CATEGORIES.flatMap((category) =>
    category.components.map((componentId) => [componentId, category.title]),
  ),
);

export const COMPONENT_REGISTRY_META = Object.fromEntries(
  Object.entries(pageBuilderComponentSlots).map(([id, slots]) => [
    id,
    {
      id,
      version: LEGACY_COMPONENT_TYPES.has(id) ? 1 : 2,
      category: COMPONENT_CATEGORY_MAP[id] ?? "Legacy",
      legacy: LEGACY_COMPONENT_TYPES.has(id),
      slots,
    },
  ]),
);

