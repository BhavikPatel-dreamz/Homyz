import { AdminPageSkeleton } from "@/components/admin/cms/homepage-sections-skeleton";

/**
 * Keep the route-loading fallback identical to the client data-loading state.
 * Without this boundary, navigation first shows the generic Admin table
 * skeleton from the parent segment before the section-row skeleton mounts.
 */
export default function HomepageSectionsLoading() {
  return <AdminPageSkeleton />;
}
