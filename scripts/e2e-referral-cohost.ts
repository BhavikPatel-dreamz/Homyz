/*
 * Disposable local acceptance suite. It refuses every database other than the
 * Docker database created for this run, so it is safe to execute in a working
 * checkout with a production .env file present.
 */
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

import { prisma } from "@/lib/db/prisma";
import { Role, BookingStatus, ListingStatus, ListingCoHostStatus, HostReferralRewardStatus, CoHostPermissionLevel } from "@/generated/prisma/enums";
import type { AuthUser } from "@/lib/auth/types";
import { authService } from "@/services/auth.service";
import { hashPassword } from "@/lib/auth/password";
import { referralService } from "@/services/referral.service";
import { hostReferralService } from "@/services/host-referral.service";
import { listingCoHostService } from "@/services/listing-cohost.service";
import { coHostInvitationSchema } from "@/lib/validation/host-profile";
import { listingService } from "@/services/listing.service";
import { bookingService } from "@/services/booking.service";
import { assertCoHostCapability } from "@/lib/permissions/listing-cohost";

const PREFIX = "e2e-referral-cohost-";
const PASSWORD = "E2e-Only-Password-2026!";
const MAIL_FILE = "/tmp/homyz-e2e-mail.jsonl";
const results: Array<{ name: string; status: "PASS" | "FAIL"; detail?: string }> = [];

function checkDatabase() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(url.hostname, "127.0.0.1", "E2E tests require the local PostgreSQL host");
  assert.equal(url.port, "54329", "E2E tests require the reserved local port");
  assert.equal(url.pathname, "/homyz_e2e_test", "E2E tests require homyz_e2e_test");
}

function actor(user: { id: string; role: Role; email: string | null; name: string | null }): AuthUser {
  return { id: user.id, role: user.role, email: user.email, name: user.name };
}

async function expectFailure(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    throw new Error("unexpected success");
  } catch (error) {
    if ((error as Error).message === "unexpected success") throw error;
    results.push({ name, status: "PASS" });
  }
}

async function inviteToken(recipient: string): Promise<string> {
  const lines = (await readFile(MAIL_FILE, "utf8").catch(() => ""))
    .trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const email = [...lines].reverse().find((value) => JSON.stringify(value).includes(recipient));
  assert.ok(email, "expected local invitation email");
  const body = JSON.stringify(email);
  const encoded = body.match(/token%3D([a-f0-9]{64})/)?.[1];
  const raw = body.match(/token=([a-f0-9]{64})/)?.[1];
  const token = encoded ?? raw;
  assert.ok(token, "expected invitation token in local email");
  return token;
}

async function main() {
  checkDatabase();
  const priorListings = await prisma.listing.findMany({ where: { title: { startsWith: PREFIX } }, select: { id: true } });
  const priorUsers = await prisma.user.findMany({ where: { email: { startsWith: PREFIX } }, select: { id: true } });
  await prisma.referralReward.deleteMany({ where: { OR: [{ inviterId: { in: priorUsers.map((user) => user.id) } }, { referredUserId: { in: priorUsers.map((user) => user.id) } }] } });
  await prisma.hostReferral.deleteMany({ where: { OR: [{ inviterHostId: { in: priorUsers.map((user) => user.id) } }, { referredUserId: { in: priorUsers.map((user) => user.id) } }] } });
  await prisma.listingCoHost.deleteMany({ where: { listingId: { in: priorListings.map((listing) => listing.id) } } });
  await prisma.booking.deleteMany({ where: { listingId: { in: priorListings.map((listing) => listing.id) } } });
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });

  const passwordHash = await hashPassword(PASSWORD);
  const hostA = await prisma.user.create({ data: { email: `${PREFIX}owner@homyz.local`, name: "E2E Host A", role: Role.HOST, roles: [Role.HOST], passwordHash, referralCode: "HMY-E2EHOSTA12" } });
  const hostB = await prisma.user.create({ data: { email: `${PREFIX}cohost@homyz.local`, name: "E2E Host B", role: Role.HOST, roles: [Role.HOST], passwordHash } });
  const wrongRecipient = await prisma.user.create({ data: { email: `${PREFIX}wrong@homyz.local`, name: "E2E User D", role: Role.USER, passwordHash } });
  const unrelated = await prisma.user.create({ data: { email: `${PREFIX}unrelated@homyz.local`, name: "E2E User E", role: Role.HOST, roles: [Role.HOST], passwordHash } });
  const admin = await prisma.user.create({ data: { email: `${PREFIX}admin@homyz.local`, name: "E2E Admin", role: Role.ADMIN, roles: [Role.ADMIN], passwordHash } });
  const listing = await prisma.listing.create({ data: { hostId: hostA.id, title: `${PREFIX}published`, description: "A deterministic local acceptance listing.", price: 240, published: true, status: ListingStatus.ACTIVE, city: "Test City", country: "Test Country" } });
  const otherListing = await prisma.listing.create({ data: { hostId: unrelated.id, title: `${PREFIX}unrelated`, description: "A separate listing that must remain private.", price: 240, published: false, status: ListingStatus.DRAFT } });

  await prisma.appSettings.upsert({
    where: { key: "REFERRAL_PROGRAM_CONFIG" },
    update: { value: JSON.stringify({ enabled: true, inviterRewardPoints: 500, qualifyingCondition: "FIRST_COMPLETED_STAY" }) },
    create: { key: "REFERRAL_PROGRAM_CONFIG", value: JSON.stringify({ enabled: true, inviterRewardPoints: 500, qualifyingCondition: "FIRST_COMPLETED_STAY" }), dataType: "JSON", category: "LOYALTY", isPublic: false },
  });
  await prisma.appSettings.upsert({
    where: { key: "HOST_REFERRAL_PROGRAM_CONFIG" },
    update: { value: JSON.stringify({ enabled: true, rewardAmountCents: 20000, currency: "SAR", attributionDeadlineDays: 90, qualifyingCondition: "FIRST_COMPLETED_GUEST_STAY" }) },
    create: { key: "HOST_REFERRAL_PROGRAM_CONFIG", value: JSON.stringify({ enabled: true, rewardAmountCents: 20000, currency: "SAR", attributionDeadlineDays: 90, qualifyingCondition: "FIRST_COMPLETED_GUEST_STAY" }), dataType: "JSON", category: "HOSTING", isPublic: false },
  });

  // Registration uses the real service, including referral attribution and the
  // local captured verification mail delivery.
  const guestC = await authService.register({ email: `${PREFIX}referred@homyz.local`, name: "E2E User C", password: PASSWORD, role: "USER", referralCode: hostA.referralCode! });
  const registered = await prisma.user.findUniqueOrThrow({ where: { id: guestC.id } });
  assert.equal(registered.referredById, hostA.id);
  results.push({ name: "Referral registration persists attribution", status: "PASS" });
  await expectFailure("Duplicate referral registration is rejected", () => authService.register({ email: registered.email!, name: "Duplicate", password: PASSWORD, role: "USER", referralCode: hostA.referralCode! }));
  await expectFailure("Invalid referral code is rejected", () => authService.register({ email: `${PREFIX}invalid@homyz.local`, name: "Invalid", password: PASSWORD, role: "USER", referralCode: "HMY-INVALID000" }));

  await prisma.booking.create({ data: { userId: registered.id, listingId: listing.id, status: BookingStatus.CONFIRMED, startDate: new Date("2026-01-05"), endDate: new Date("2026-01-08"), totalPrice: 720 } });
  const firstDashboard = await referralService.getDashboard(hostA.id);
  const secondDashboard = await referralService.getDashboard(hostA.id);
  assert.equal(firstDashboard.totals.pendingPoints, secondDashboard.totals.pendingPoints);
  assert.equal(await prisma.referralReward.count({ where: { inviterId: hostA.id, referredUserId: registered.id } }), 1);
  results.push({ name: "Completed stay creates one pending referral reward", status: "PASS" });
  const approved = await prisma.referralReward.findFirstOrThrow({ where: { inviterId: hostA.id, referredUserId: registered.id } });
  await referralService.approveReward(actor(admin), approved.id);
  assert.equal((await referralService.getDashboard(hostA.id)).totals.creditedPoints, approved.points);
  results.push({ name: "Admin approval updates referral dashboard", status: "PASS" });

  const rejectGuest = await authService.register({ email: `${PREFIX}rejected@homyz.local`, name: "E2E Rejected", password: PASSWORD, role: "USER", referralCode: hostA.referralCode! });
  await prisma.booking.create({ data: { userId: rejectGuest.id, listingId: listing.id, status: BookingStatus.CONFIRMED, startDate: new Date("2026-01-10"), endDate: new Date("2026-01-12"), totalPrice: 480 } });
  await referralService.getDashboard(hostA.id);
  const pendingReject = await prisma.referralReward.findFirstOrThrow({ where: { referredUserId: rejectGuest.id } });
  await referralService.rejectReward(actor(admin), pendingReject.id, "E2E rejection path");
  assert.equal((await prisma.referralReward.findUniqueOrThrow({ where: { id: pendingReject.id } })).status, "REJECTED");
  results.push({ name: "Admin rejection persists", status: "PASS" });

  // Dedicated host referrals are separate from guest referrals. The referred
  // account starts as a normal user, begins hosting through the secure link,
  // publishes its own listing, then earns qualification only after a guest's
  // completed stay on that listing.
  const hostReferralDashboard = await hostReferralService.getDashboard(hostA.id);
  const hostReferralCode = hostReferralDashboard.referralCode;
  await expectFailure("Host self-referral is rejected", () => hostReferralService.attributeAndStartOnboarding(hostA.id, hostReferralCode));
  const hostC = await authService.register({ email: `${PREFIX}host-c@homyz.local`, name: "E2E Host C", password: PASSWORD, role: "USER", hostReferralCode });
  await hostReferralService.attributeAndStartOnboarding(hostC.id, hostReferralCode);
  await prisma.user.update({ where: { id: hostC.id }, data: { role: Role.HOST, roles: [Role.HOST] } });
  const hostCListing = await prisma.listing.create({ data: { hostId: hostC.id, title: `${PREFIX}host-c-published`, description: "A qualifying host referral listing.", price: 250, published: true, status: ListingStatus.ACTIVE, city: "Test City", country: "Test Country" } });
  const qualifyingGuest = await prisma.user.create({ data: { email: `${PREFIX}qualifying-guest@homyz.local`, name: "E2E qualifying guest", passwordHash } });
  const qualifyingStay = await prisma.booking.create({ data: { userId: qualifyingGuest.id, listingId: hostCListing.id, status: BookingStatus.CONFIRMED, startDate: new Date("2026-01-02"), endDate: new Date("2026-01-04"), totalPrice: 1000 } });
  await hostReferralService.refreshLifecycle(hostA.id);
  const hostReward = await prisma.hostReferral.findUniqueOrThrow({ where: { referredUserId: hostC.id } });
  assert.equal(hostReward.qualifyingBookingId, qualifyingStay.id);
  assert.equal(hostReward.rewardStatus, HostReferralRewardStatus.QUALIFIED);
  assert.equal(hostReward.rewardAmountCents, 20000);
  await hostReferralService.review(actor(admin), hostReward.id, "APPROVE");
  assert.equal((await prisma.hostReferral.findUniqueOrThrow({ where: { id: hostReward.id } })).rewardStatus, HostReferralRewardStatus.APPROVED);
  results.push({ name: "Dedicated host referral lifecycle qualifies and requires admin approval", status: "PASS" });

  assert.equal(coHostInvitationSchema.safeParse({ email: "not-an-email" }).success, false);
  results.push({ name: "Invalid co-host email is rejected by action schema", status: "PASS" });
  const pending = await listingCoHostService.invite(actor(hostA), listing.id, { email: hostB.email!, permissionLevel: CoHostPermissionLevel.CALENDAR_ONLY });
  assert.equal(pending.status, ListingCoHostStatus.PENDING);
  const token = await inviteToken(hostB.email!);
  await expectFailure("Wrong recipient cannot accept co-host invitation", () => listingCoHostService.accept(actor(wrongRecipient), token));
  await expectFailure("Duplicate pending invitation is rejected", () => listingCoHostService.invite(actor(hostA), listing.id, { email: hostB.email!, permissionLevel: CoHostPermissionLevel.CALENDAR_ONLY }));
  const accepted = await listingCoHostService.accept(actor(hostB), token);
  assert.equal(accepted.status, ListingCoHostStatus.ACCEPTED);
  results.push({ name: "Captured email invitation accepts for the intended co-host", status: "PASS" });
  await assertCoHostCapability(actor(hostB), listing.id, "calendar.view");
  await expectFailure("Calendar-only co-host cannot edit listing", () => assertCoHostCapability(actor(hostB), listing.id, "listing.manage"));
  const protectedReservation = await prisma.booking.create({
    data: {
      userId: wrongRecipient.id,
      listingId: listing.id,
      status: BookingStatus.CONFIRMED,
      startDate: new Date("2026-02-05"),
      endDate: new Date("2026-02-08"),
      totalPrice: 720,
    },
  });
  await expectFailure("Calendar-only co-host cannot cancel a reservation", () => bookingService.cancelBookingByHost(actor(hostB), protectedReservation.id, "E2E permission check"));
  await listingCoHostService.updatePermission(actor(hostA), listing.id, accepted.id, CoHostPermissionLevel.FULL_ACCESS);
  await assertCoHostCapability(actor(hostB), listing.id, "listing.manage");
  await bookingService.cancelBookingByHost(actor(hostB), protectedReservation.id, "E2E full-access cancellation");
  assert.equal((await prisma.booking.findUniqueOrThrow({ where: { id: protectedReservation.id } })).status, BookingStatus.CANCELLED);
  await listingCoHostService.designatePrimaryHost(actor(hostA), listing.id, accepted.id);
  assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).primaryHostCoHostId, accepted.id);
  results.push({ name: "Co-host permissions and primary-host designation persist", status: "PASS" });
  await expectFailure("Repeated acceptance is rejected", () => listingCoHostService.accept(actor(hostB), token));
  await expectFailure("Existing active co-host cannot be reinvited", () => listingCoHostService.invite(actor(hostA), listing.id, { email: hostB.email!, permissionLevel: CoHostPermissionLevel.CALENDAR_ONLY }));

  // This verifies the authorization primitive used by the listing editor.
  await listingService.getForOwner(actor(hostB), listing.id);
  await expectFailure("Co-host cannot access unrelated listing", () => listingService.getForOwner(actor(hostB), otherListing.id));
  await expectFailure("Unrelated host cannot access owner listing", () => listingService.getForOwner(actor(unrelated), listing.id));
  results.push({ name: "Accepted co-host listing access is scoped to the assignment", status: "PASS" });

  await listingCoHostService.revoke(actor(hostA), listing.id, accepted.id);
  assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).primaryHostCoHostId, null);
  await expectFailure("Revoked co-host loses listing access", () => listingService.getForOwner(actor(hostB), listing.id));
  const revokedReservation = await prisma.booking.create({
    data: { userId: wrongRecipient.id, listingId: listing.id, status: BookingStatus.CONFIRMED, startDate: new Date("2026-02-10"), endDate: new Date("2026-02-12"), totalPrice: 480 },
  });
  await expectFailure("Revoked co-host cannot cancel a reservation", () => bookingService.cancelBookingByHost(actor(hostB), revokedReservation.id, "E2E revoked permission check"));
  await expectFailure("Revoked token cannot be accepted", () => listingCoHostService.accept(actor(hostB), token));
  const reinvited = await listingCoHostService.invite(actor(hostA), listing.id, { email: hostB.email!, permissionLevel: CoHostPermissionLevel.CALENDAR_ONLY });
  const reToken = await inviteToken(hostB.email!);
  const concurrent = await Promise.allSettled([listingCoHostService.accept(actor(hostB), reToken), listingCoHostService.accept(actor(hostB), reToken)]);
  assert.equal(concurrent.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(concurrent.filter((item) => item.status === "rejected").length, 1);
  assert.equal(reinvited.status, ListingCoHostStatus.PENDING);
  results.push({ name: "Revocation, re-invitation and concurrent acceptance are safe", status: "PASS" });

  const declineInvite = await listingCoHostService.invite(actor(unrelated), otherListing.id, { email: wrongRecipient.email!, permissionLevel: CoHostPermissionLevel.CALENDAR_ONLY });
  const declineToken = await inviteToken(wrongRecipient.email!);
  const declined = await listingCoHostService.decline(actor(wrongRecipient), declineToken);
  assert.equal(declined.status, ListingCoHostStatus.DECLINED);
  assert.equal((await prisma.listingCoHost.findUniqueOrThrow({ where: { id: declineInvite.id } })).status, ListingCoHostStatus.DECLINED);
  await expectFailure("Declined invitation cannot be accepted", () => listingCoHostService.accept(actor(wrongRecipient), declineToken));
  assert.equal(await prisma.listingCoHostAudit.count({ where: { listingCoHostId: declineInvite.id, action: "DECLINED" } }), 1);
  results.push({ name: "Co-host decline is recipient-bound, final, and audited", status: "PASS" });

  const expiring = await listingCoHostService.invite(actor(unrelated), otherListing.id, { email: wrongRecipient.email!, permissionLevel: CoHostPermissionLevel.CALENDAR_ONLY });
  const expiringToken = await inviteToken(wrongRecipient.email!);
  await prisma.listingCoHost.update({ where: { id: expiring.id }, data: { expiresAt: new Date(Date.now() - 1_000) } });
  await expectFailure("Expired invitation cannot be accepted", () => listingCoHostService.accept(actor(wrongRecipient), expiringToken));
  await expectFailure("Invalid invitation token is rejected", () => listingCoHostService.accept(actor(hostB), "0".repeat(64)));

  process.stdout.write(`${JSON.stringify({ database: "homyz_e2e_test", results }, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
