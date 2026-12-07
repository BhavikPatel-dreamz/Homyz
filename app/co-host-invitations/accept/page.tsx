import { listingCoHostService } from "@/services/listing-cohost.service";
import { CoHostInvitationAcceptance } from "./co-host-invitation-acceptance";

export const metadata = {
  title: "Accept co-host invitation | Homyz",
  description: "Securely accept a Homyz listing co-host invitation.",
};

export default async function CoHostInvitationAcceptancePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const cleanToken = token?.trim() ?? "";
  const invitedContact = cleanToken
    ? await listingCoHostService.getInvitationAuthContext(cleanToken)
    : null;
  return <CoHostInvitationAcceptance token={cleanToken} invitedContact={invitedContact} />;
}
