import type { PageBuilderData } from "@/components/page-builder/types/data";

export const HOMEPAGE_PUCK_DOCUMENT_ID = "homepage";
export const HOMEPAGE_PUCK_SECTIONS = ["LISTINGS", "CAMPAIGNS", "MARKETING", "DESTINATIONS"] as const;
export type HomepagePuckSection = typeof HOMEPAGE_PUCK_SECTIONS[number];
export type HomepagePuckCompositionItem = {
  section: HomepagePuckSection;
  heading: string;
  visible: boolean;
  spacing: "COMPACT" | "STANDARD" | "SPACIOUS";
};

export function createHomepagePuckData(): PageBuilderData {
  const labels: Record<HomepagePuckSection, string> = {
    LISTINGS: "Property listings",
    CAMPAIGNS: "Campaigns",
    MARKETING: "Marketing sections",
    DESTINATIONS: "Trending destinations",
  };
  return {
    root: { props: { title: "Home", description: "Homyz homepage", background: "white", slug: "home", pageType: "LANDING", headerVisible: true, footerVisible: true } },
    content: HOMEPAGE_PUCK_SECTIONS.map((section) => ({
      type: "HomepageSection",
      props: { id: `home-${section.toLowerCase()}`, section, heading: labels[section], visible: true, spacing: "STANDARD" },
    })) as PageBuilderData["content"],
  };
}

export function readHomepagePuckComposition(data: PageBuilderData): HomepagePuckCompositionItem[] {
  const items = data.content.flatMap((node) => {
    if (node.type !== "HomepageSection") return [];
    const props = node.props as unknown as Partial<HomepagePuckCompositionItem>;
    if (!HOMEPAGE_PUCK_SECTIONS.includes(props.section as HomepagePuckSection)) return [];
    const spacing: HomepagePuckCompositionItem["spacing"] = props.spacing === "COMPACT" || props.spacing === "SPACIOUS" ? props.spacing : "STANDARD";
    return [{
      section: props.section as HomepagePuckSection,
      heading: typeof props.heading === "string" && props.heading.trim() ? props.heading : props.section as string,
      visible: props.visible !== false,
      spacing,
    }];
  });
  return items;
}
