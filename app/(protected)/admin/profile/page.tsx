import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { adminProfileService } from "@/services/admin-profile.service";
import { AdminProfileClient } from "@/components/admin/profile/admin-profile-client";

export const dynamic = "force-dynamic";

export default async function AdminProfilePage() {
  const actor = await requirePageRole([Role.ADMIN], "/admin/profile");
  const initialProfile = await adminProfileService.getSelfProfile(actor.id);

  return <AdminProfileClient initialProfile={initialProfile} />;
}

