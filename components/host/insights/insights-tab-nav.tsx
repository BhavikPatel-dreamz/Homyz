"use client";

import React from "react";
import type { InsightsTab } from "@/services/host-insights.service";
import { useLanguage } from "@/lib/i18n/language-context";

interface InsightsTabNavProps {
  activeTab: InsightsTab;
  onTabChange: (tab: InsightsTab) => void;
  reviewCount?: number;
  opportunitiesCount?: number;
}

const TABS: Array<{ id: InsightsTab; key: string; fallback: string }> = [
  { id: "reviews", key: "host_insights_tab_reviews", fallback: "Reviews" },
  { id: "stats", key: "host_insights_tab_stats", fallback: "Stats" },
  { id: "opportunities", key: "host_insights_tab_opportunities", fallback: "Opportunities" },
  { id: "superhost", key: "host_dash_superhost_title", fallback: "Superhost" },
];

export function InsightsTabNav({
  activeTab,
  onTabChange,
  reviewCount,
  opportunitiesCount,
}: InsightsTabNavProps) {
  const { t } = useLanguage();

  return (
    <nav
      aria-label={t("host_insights_tabs_aria", "Insights tabs")}
      className="scrollbar-none flex border-b border-[#E5E5E5] overflow-x-auto whitespace-nowrap"
    >
      <div className="flex min-w-max gap-6 sm:gap-8" role="tablist">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`group relative flex items-center gap-2 pb-4 pt-2 text-sm font-medium transition-colors focus:outline-none cursor-pointer ${
                isActive ? "text-[#1F1F1F]" : "text-[#727272] hover:text-[#1F1F1F]"
              }`}
            >
              <span>{t(tab.key, tab.fallback)}</span>
              {tab.id === "reviews" && reviewCount !== undefined && reviewCount > 0 && (
                <span className="rounded-full bg-[#e1e1e1] px-2 py-0.5 text-xs text-[#1F1F1F] font-medium">
                  {reviewCount}
                </span>
              )}
              {tab.id === "opportunities" &&
                opportunitiesCount !== undefined &&
                opportunitiesCount > 0 && (
                  <span className="rounded-full bg-[#FEF9EE] border border-[#FCDF9C] px-2 py-0.5 text-xs text-[#D97706] font-medium">
                    {opportunitiesCount}
                  </span>
                )}
              {/* Active Underline */}
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#1F1F1F] transition-all" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
