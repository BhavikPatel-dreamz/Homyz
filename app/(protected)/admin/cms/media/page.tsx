import { MediaLibraryClient } from "@/components/admin/cms/media-library-client";

export const metadata = {
  title: "CMS Media Library | Admin | Homyz",
  description: "Manage photography, marketing graphics, and responsive banners across Homyz.",
};

export default function CmsMediaLibraryPage() {
  return <MediaLibraryClient />;
}
