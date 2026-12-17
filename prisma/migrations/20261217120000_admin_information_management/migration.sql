-- Additive placements for the existing database-owned information navigation.
-- Existing rows retain their original values; this migration does not touch
-- documents, categories, FAQs, or publication state.
ALTER TYPE "InformationNavigationPlacement" ADD VALUE IF NOT EXISTS 'SUPPORT';
ALTER TYPE "InformationNavigationPlacement" ADD VALUE IF NOT EXISTS 'FOOTER';
ALTER TYPE "InformationNavigationPlacement" ADD VALUE IF NOT EXISTS 'GUEST_NAVIGATION';
ALTER TYPE "InformationNavigationPlacement" ADD VALUE IF NOT EXISTS 'HOST_NAVIGATION';
