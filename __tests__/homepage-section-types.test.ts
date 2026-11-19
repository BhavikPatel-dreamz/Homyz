import assert from "node:assert/strict";
import {
  getSectionTypeConfig,
  parseHomepageSectionsConfiguration,
  SECTION_TEMPLATE_REGISTRY,
  validateHomepageSectionsConfiguration,
} from "../lib/cms/section-registry";

const baseQuery = {
  featuredOnly: false,
  manualListingIds: [],
  selectionMethod: "AUTOMATIC" as const,
  limit: 12,
  sortBy: "PRICE_ASC" as const,
  activeOnly: true,
};

assert.equal(getSectionTypeConfig("BUDGET_FRIENDLY_PROPERTIES").allowedSelectionMethods.includes("MANUAL"), false);
assert.equal(getSectionTypeConfig("TOP_RATED_STAYS").requiredFields.includes("minRating"), true);
assert.equal(getSectionTypeConfig("DESTINATION_SPECIFIC_PROPERTIES").requiredFields.includes("city"), true);
assert.equal(SECTION_TEMPLATE_REGISTRY.SEASONAL_PROMOTIONAL_COLLECTIONS.isAvailable, false);
assert.equal(SECTION_TEMPLATE_REGISTRY.NEARBY_PROPERTIES.isAvailable, false);

assert.throws(
  () => validateHomepageSectionsConfiguration({
    sections: [{
      id: "budget-row",
      templateId: "BUDGET_FRIENDLY_PROPERTIES",
      sectionKey: "budget-row",
      displayOrder: 0,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: baseQuery,
    }],
  }),
  /BUDGET_FRIENDLY_PROPERTIES requires maxPrice/,
);

const legacyCategoryDraft = parseHomepageSectionsConfiguration({
  sections: [{
    id: "legacy-category-row",
    templateId: "CATEGORY_BASED_STAYS",
    sectionKey: "legacy-category-row",
    displayOrder: 0,
    isVisible: true,
    placement: "HOMEPAGE_PROPERTY_ROWS",
    propertyQuery: baseQuery,
  }],
});
assert.equal(legacyCategoryDraft.sections[0].templateId, "CATEGORY_BASED_STAYS");

assert.throws(
  () => validateHomepageSectionsConfiguration({
    sections: [{
      id: "destination-row",
      templateId: "DESTINATION_SPECIFIC_PROPERTIES",
      sectionKey: "destination-row",
      displayOrder: 0,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: baseQuery,
    }],
  }),
  /DESTINATION_SPECIFIC_PROPERTIES requires city/,
);

const validBudget = validateHomepageSectionsConfiguration({
  sections: [{
    id: "budget-row",
    templateId: "BUDGET_FRIENDLY_PROPERTIES",
    sectionKey: "budget-row",
    displayOrder: 0,
    isVisible: true,
    placement: "HOMEPAGE_PROPERTY_ROWS",
    propertyQuery: { ...baseQuery, maxPrice: 15000 },
  }],
});
assert.equal(validBudget.sections[0].propertyQuery?.maxPrice, 15000);

console.log("Homepage section type registry tests passed");
