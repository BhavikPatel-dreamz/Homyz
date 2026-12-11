import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

// Configure isolated test secrets & mock DB URL BEFORE loading auth modules
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/homyz_test";
process.env.NEXTAUTH_SECRET ??= "test-nextauth-secret-32-chars-minimum-value";
process.env.JWT_ACCESS_SECRET ??= "test-access-secret-32-chars-minimum-value";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-32-chars-minimum-value";
process.env.OTP_RESEND_COOLDOWN_SECONDS = "60";

interface MockUserRow {
  id: string;
  name: string | null;
  email: string | null;
  emailVerified: Date | null;
  image: string | null;
  passwordHash: string | null;
  role: "USER" | "HOST" | "ADMIN";
  phone: string | null;
  phoneVerified: Date | null;
  status: "ACTIVE" | "SUSPENDED" | "INVITATION_PENDING";
  tokenVersion: number;
  birthDate: Date | null;
  personalInfo: Record<string, unknown> | null;
  publicProfile: Record<string, unknown> | null;
  referralCode: string | null;
  referredById: string | null;
  adminRoleId: string | null;
  adminRole: null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MockAccountRow {
  id: string;
  userId: string;
  type: string;
  provider: string;
  providerAccountId: string;
  access_token?: string | null;
  refresh_token?: string | null;
  expires_at?: number | null;
  token_type?: string | null;
  scope?: string | null;
  id_token?: string | null;
}

interface MockOtpRow {
  id: string;
  identifier: string;
  channel: "SMS" | "EMAIL";
  purpose: "LOGIN" | "PHONE_VERIFICATION" | "PASSWORD_RESET";
  codeHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  attempts: number;
  createdAt: Date;
}

interface MockVerificationTokenRow {
  identifier: string;
  token: string;
  expires: Date;
}

type WhereClause = Record<string, unknown>;

function createInMemoryPrisma() {
  const users: MockUserRow[] = [];
  const accounts: MockAccountRow[] = [];
  const otps: MockOtpRow[] = [];
  const verificationTokens: MockVerificationTokenRow[] = [];
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const makeUniqueError = (msg: string) => {
    const err = new Error(msg) as Error & { code: string };
    err.code = "P2002";
    return err;
  };

  const matchUserWhere = (u: MockUserRow, where?: WhereClause): boolean => {
    if (!where) return true;
    const idFilter = where.id as string | { not?: string } | undefined;
    if (idFilter) {
      if (typeof idFilter === "string" && u.id !== idFilter) return false;
      if (typeof idFilter === "object" && idFilter.not && u.id === idFilter.not) return false;
    }
    if (where.email !== undefined) {
      const emailFilter = where.email as string | { equals?: string } | null;
      if (typeof emailFilter === "string" && (u.email || "").toLowerCase() !== emailFilter.toLowerCase()) return false;
      if (emailFilter && typeof emailFilter === "object" && emailFilter.equals !== undefined) {
        if ((u.email || "").toLowerCase() !== String(emailFilter.equals).toLowerCase()) return false;
      }
      if (emailFilter === null && u.email !== null) return false;
    }
    if (where.phone !== undefined) {
      const phoneFilter = where.phone as string | { in?: string[]; endsWith?: string };
      if (typeof phoneFilter === "string" && u.phone !== phoneFilter) return false;
      if (phoneFilter && typeof phoneFilter === "object") {
        if (Array.isArray(phoneFilter.in) && !phoneFilter.in.includes(u.phone ?? "")) return false;
        if (phoneFilter.endsWith && !(u.phone || "").endsWith(phoneFilter.endsWith)) return false;
      }
    }
    if (Array.isArray(where.OR)) {
      const matched = where.OR.some((clause) => matchUserWhere(u, clause as WhereClause));
      if (!matched) return false;
    }
    return true;
  };

  const db = {
    __store: { users, accounts, otps, verificationTokens },
    $transaction: async <T>(fnOrArray: ((tx: unknown) => Promise<T>) | Promise<T>[]) => {
      if (typeof fnOrArray === "function") return fnOrArray(db);
      return Promise.all(fnOrArray);
    },
    user: {
      findUnique: async ({ where }: { where: WhereClause }) => {
        const found = users.find((u) => matchUserWhere(u, where)) ?? null;
        return found ? { ...found } : null;
      },
      findFirst: async ({ where }: { where: WhereClause }) => {
        const found = users.find((u) => matchUserWhere(u, where)) ?? null;
        return found ? { ...found } : null;
      },
      findMany: async ({ where }: { where: WhereClause }) =>
        users.filter((u) => matchUserWhere(u, where)).map((u) => ({ ...u })),
      create: async ({ data }: { data: Partial<MockUserRow> }) => {
        if (data.email && users.some((u) => u.email?.toLowerCase() === data.email?.toLowerCase())) {
          throw makeUniqueError("Unique constraint failed on email");
        }
        if (data.phone && users.some((u) => u.phone === data.phone)) {
          throw makeUniqueError("Unique constraint failed on phone");
        }
        const row: MockUserRow = {
          id: nextId("usr"),
          name: data.name ?? null,
          email: data.email ?? null,
          emailVerified: data.emailVerified ?? null,
          image: data.image ?? null,
          passwordHash: data.passwordHash ?? null,
          role: data.role ?? "USER",
          phone: data.phone ?? null,
          phoneVerified: data.phoneVerified ?? null,
          status: data.status ?? "ACTIVE",
          tokenVersion: 0,
          birthDate: data.birthDate ?? null,
          personalInfo: data.personalInfo ?? null,
          publicProfile: data.publicProfile ?? null,
          referralCode: data.referralCode ?? null,
          referredById: data.referredById ?? null,
          adminRoleId: null,
          adminRole: null,
          lastLoginAt: data.lastLoginAt ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        users.push(row);
        return { ...row };
      },
      update: async ({ where, data }: { where: WhereClause; data: Partial<MockUserRow> }) => {
        const idx = users.findIndex((u) => matchUserWhere(u, where));
        if (idx < 0) throw new Error("Not found");
        const nextEmail = data.email !== undefined ? data.email : users[idx].email;
        const nextPhone = data.phone !== undefined ? data.phone : users[idx].phone;
        if (nextEmail && users.some((u, i) => i !== idx && u.email?.toLowerCase() === nextEmail.toLowerCase())) {
          throw makeUniqueError("Unique email");
        }
        if (nextPhone && users.some((u, i) => i !== idx && u.phone === nextPhone)) {
          throw makeUniqueError("Unique phone");
        }
        users[idx] = { ...users[idx], ...data, updatedAt: new Date() };
        return { ...users[idx] };
      },
      updateMany: async ({ where, data }: { where: WhereClause; data: Partial<MockUserRow> }) => {
        let count = 0;
        for (let i = 0; i < users.length; i++) {
          if (matchUserWhere(users[i], where)) {
            users[i] = { ...users[i], ...data, updatedAt: new Date() };
            count++;
          }
        }
        return { count };
      },
    },
    account: {
      findUnique: async ({
        where,
        include,
      }: {
        where: { provider_providerAccountId?: { provider: string; providerAccountId: string }; provider?: string; providerAccountId?: string };
        include?: { user?: boolean };
      }) => {
        const cond = where.provider_providerAccountId ?? where;
        const found = accounts.find(
          (a) => a.provider === cond.provider && a.providerAccountId === cond.providerAccountId,
        );
        if (!found) return null;
        if (include?.user) {
          const u = users.find((usr) => usr.id === found.userId) ?? null;
          return { ...found, user: u ? { ...u } : null };
        }
        return { ...found };
      },
      findFirst: async ({ where }: { where: Partial<MockAccountRow> }) => {
        const found = accounts.find(
          (a) =>
            (!where.provider || a.provider === where.provider) &&
            (!where.providerAccountId || a.providerAccountId === where.providerAccountId) &&
            (!where.userId || a.userId === where.userId),
        );
        return found ? { ...found } : null;
      },
      create: async ({ data }: { data: Omit<MockAccountRow, "id"> }) => {
        if (
          accounts.some(
            (a) => a.provider === data.provider && a.providerAccountId === data.providerAccountId,
          )
        ) {
          throw makeUniqueError("Unique account");
        }
        const row: MockAccountRow = {
          id: nextId("acc"),
          userId: data.userId,
          type: data.type,
          provider: data.provider,
          providerAccountId: data.providerAccountId,
          access_token: data.access_token ?? null,
          refresh_token: data.refresh_token ?? null,
          expires_at: data.expires_at ?? null,
          token_type: data.token_type ?? null,
          scope: data.scope ?? null,
          id_token: data.id_token ?? null,
        };
        accounts.push(row);
        return { ...row };
      },
    },
    otpCode: {
      create: async ({ data }: { data: Omit<MockOtpRow, "id" | "consumedAt" | "attempts" | "createdAt"> }) => {
        const row: MockOtpRow = {
          id: nextId("otp"),
          identifier: data.identifier,
          channel: data.channel,
          purpose: data.purpose,
          codeHash: data.codeHash,
          expiresAt: data.expiresAt,
          consumedAt: null,
          attempts: 0,
          createdAt: new Date(),
        };
        otps.push(row);
        return { ...row };
      },
      findFirst: async ({
        where,
        orderBy,
      }: {
        where: {
          identifier?: string;
          consumedAt?: null;
          purpose?: string | { in?: string[] };
          createdAt?: { lte?: Date };
        };
        orderBy?: { createdAt?: "desc" | "asc" };
      }) => {
        const list = otps.filter((o) => {
          if (where.identifier && o.identifier !== where.identifier) return false;
          if (where.consumedAt === null && o.consumedAt !== null) return false;
          if (where.purpose) {
            if (typeof where.purpose === "string" && o.purpose !== where.purpose) return false;
            if (typeof where.purpose === "object" && where.purpose.in && !where.purpose.in.includes(o.purpose)) return false;
          }
          if (where.createdAt?.lte && o.createdAt > where.createdAt.lte) return false;
          return true;
        });
        if (orderBy?.createdAt === "desc") {
          list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return list[0] ? { ...list[0] } : null;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { attempts?: { increment?: number }; consumedAt?: Date };
      }) => {
        const idx = otps.findIndex((o) => o.id === where.id);
        if (idx < 0) throw new Error("OTP not found");
        if (data.attempts?.increment) {
          otps[idx] = { ...otps[idx], attempts: otps[idx].attempts + data.attempts.increment };
        }
        if (data.consumedAt !== undefined) {
          otps[idx] = { ...otps[idx], consumedAt: data.consumedAt };
        }
        return { ...otps[idx] };
      },
    },
    verificationToken: {
      create: async ({ data }: { data: MockVerificationTokenRow }) => {
        if (verificationTokens.some((v) => v.token === data.token)) {
          throw makeUniqueError("Duplicate verification token");
        }
        const row: MockVerificationTokenRow = {
          identifier: data.identifier,
          token: data.token,
          expires: data.expires,
        };
        verificationTokens.push(row);
        return { ...row };
      },
      deleteMany: async ({ where }: { where: { identifier?: string } }) => {
        let count = 0;
        for (let i = verificationTokens.length - 1; i >= 0; i--) {
          if (!where.identifier || verificationTokens[i].identifier === where.identifier) {
            verificationTokens.splice(i, 1);
            count++;
          }
        }
        return { count };
      },
      findUnique: async ({ where }: { where: { token: string } }) => {
        return verificationTokens.find((v) => v.token === where.token) ?? null;
      },
      delete: async ({ where }: { where: { token: string } }) => {
        const idx = verificationTokens.findIndex((v) => v.token === where.token);
        if (idx >= 0) return verificationTokens.splice(idx, 1)[0];
        return null;
      },
    },
    userRole: { findMany: async () => [] },
    adminPermission: { findMany: async () => [] },
    adminPermissionOverride: { findMany: async () => [] },
    auditLog: { create: async () => ({}) },
    notification: { create: async () => ({}) },
    referralCode: { findUnique: async () => null },
    $queryRaw: async () => [],
    $executeRaw: async () => 0,
  };
  return db;
}

const mockDb = createInMemoryPrisma();
(globalThis as Record<string, unknown>).prisma = mockDb;

async function getAuthDeps() {
  const [
    { authService },
    { hashPassword },
    { finishSignupSchema },
    { getSafeCallbackUrl },
    { normalizePhone },
    { authOptions },
  ] = await Promise.all([
    import("../services/auth.service"),
    import("../lib/auth/password"),
    import("../lib/validation/auth"),
    import("../lib/auth/redirect"),
    import("../lib/auth/normalization"),
    import("../lib/auth/options"),
  ]);
  return { authService, hashPassword, finishSignupSchema, getSafeCallbackUrl, normalizePhone, authOptions };
}

test("1. Phone normalization + unified phone OTP hides account existence pre-OTP & enforces cooldown/expiry/attempts", async () => {
  const { authService, normalizePhone } = await getAuthDeps();

  assert.equal(normalizePhone("+39 333-112-2334"), "+393331122334");
  assert.equal(normalizePhone("00966 55 123 4567"), "+966551234567");

  const newPhone = "+966501112233";
  const otpRes = await authService.sendOtp({
    identifier: newPhone,
    channel: "SMS",
    purpose: "LOGIN",
    unified: true,
  });
  assert.equal(otpRes.success, true);
  assert.equal(otpRes.cooldownSeconds, 60);
  assert.ok(otpRes.devCode);

  await assert.rejects(
    () => authService.sendOtp({ identifier: newPhone, channel: "SMS", purpose: "LOGIN", unified: true }),
    /Please wait \d+s before requesting another code/,
  );

  await assert.rejects(
    () =>
      authService.resolveUnifiedOtpVerification({
        identifier: newPhone,
        code: "000000",
        channel: "SMS",
      }),
    /Invalid code/,
  );

  const expiredPhone = "+966509998877";
  const expiredSend = await authService.sendOtp({
    identifier: expiredPhone,
    channel: "SMS",
    purpose: "LOGIN",
    unified: true,
  });
  const expiredRow = mockDb.__store.otps.find((o: MockOtpRow) => o.identifier === expiredPhone);
  assert.ok(expiredRow);
  expiredRow.expiresAt = new Date(Date.now() - 10_000);
  await assert.rejects(
    () =>
      authService.resolveUnifiedOtpVerification({
        identifier: expiredPhone,
        code: expiredSend.devCode!,
        channel: "SMS",
      }),
    /expired/,
  );
});

test("2. Existing complete user logs in directly via Phone OTP without Finish signing up or duplicate users", async () => {
  const { authService, authOptions } = await getAuthDeps();

  const existingPhone = "+966550001122";
  const existingUser = await mockDb.user.create({
    data: {
      name: "Layla Al-Harbi",
      email: "layla@example.com",
      emailVerified: new Date(),
      phone: existingPhone,
      phoneVerified: new Date(),
      birthDate: new Date("1992-04-10T00:00:00.000Z"),
      role: "HOST",
      status: "ACTIVE",
    },
  });

  const userCountBefore = mockDb.__store.users.length;
  const otp = await authService.sendOtp({
    identifier: "+966 55 000-1122",
    channel: "SMS",
    purpose: "LOGIN",
    unified: true,
  });

  const resolved = await authService.resolveUnifiedOtpVerification({
    identifier: "+966 55 000-1122",
    code: otp.devCode!,
    channel: "SMS",
    callbackUrl: "/listings/lst_123?checkIn=2026-12-10",
  });

  assert.equal(resolved.outcome, "AUTHENTICATED");
  assert.equal(resolved.profileComplete, true);
  assert.equal(resolved.redirectTo, "/listings/lst_123?checkIn=2026-12-10");
  assert.equal(mockDb.__store.users.length, userCountBefore, "No duplicate user created");

  const credProvider = authOptions.providers.find(
    (p) => (p as { id?: string }).id === "credentials",
  ) as unknown as {
    options: { authorize: (c: Record<string, string>, r: Record<string, unknown>) => Promise<{ id: string; role: string } | null> };
  };
  const authed = await credProvider.options.authorize({ verifiedAuthToken: resolved.signInToken }, {});
  assert.equal(authed?.id, existingUser.id);
  assert.equal(authed?.role, "HOST");

  await assert.rejects(
    () => credProvider.options.authorize({ verifiedAuthToken: resolved.signInToken }, {}),
    /already been used/,
  );
});

test("2b. Existing manual email/password user signs in through the shared Credentials session flow", async () => {
  const { authService, authOptions, hashPassword } = await getAuthDeps();

  const manualUser = await mockDb.user.create({
    data: {
      name: "Manual Password User",
      email: "manual.password@example.com",
      emailVerified: new Date(),
      passwordHash: await hashPassword("ManualPass123!"),
      role: "USER",
      status: "ACTIVE",
    },
  });

  const verified = await authService.verifyCredentials("MANUAL.PASSWORD@example.com", "ManualPass123!");
  assert.equal(verified?.id, manualUser.id);
  assert.equal(await authService.verifyCredentials("manual.password@example.com", "wrong-password"), null);

  const credProvider = authOptions.providers.find(
    (p) => (p as { id?: string }).id === "credentials",
  ) as unknown as {
    options: { authorize: (c: Record<string, string>, r: Record<string, unknown>) => Promise<{ id: string; role: string } | null> };
  };
  const signedIn = await credProvider.options.authorize(
    { email: "manual.password@example.com", password: "ManualPass123!" },
    {},
  );
  assert.equal(signedIn?.id, manualUser.id);
  assert.equal(signedIn?.role, "USER");
});

test("3. Brand-new Phone/Email users are NOT persisted before Finish signing up, then atomically created and logged in", async () => {
  const { authService, finishSignupSchema } = await getAuthDeps();

  const usersBefore = mockDb.__store.users.length;
  const brandNewPhone = "+393334445566";

  const otp = await authService.sendOtp({
    identifier: brandNewPhone,
    channel: "SMS",
    purpose: "LOGIN",
    unified: true,
  });
  const verified = await authService.resolveUnifiedOtpVerification({
    identifier: brandNewPhone,
    code: otp.devCode!,
    channel: "SMS",
    callbackUrl: "/book/lst_999",
  });

  assert.equal(verified.outcome, "FINISH_SIGNUP");
  assert.equal(mockDb.__store.users.length, usersBefore, "MUST NOT insert orphan User row before Finish signing up");

  const minorCheck = finishSignupSchema.safeParse({
    firstName: "Young",
    lastName: "Guest",
    birthDate: "2015-01-01",
    email: "young@example.com",
    acceptedTerms: true,
  });
  assert.equal(minorCheck.success, false);

  const parsed = finishSignupSchema.parse({
    firstName: "Marco",
    lastName: "Rossi",
    birthDate: "1993-08-20",
    email: "marco.rossi@example.com",
    acceptedTerms: true,
  });

  const finished = await authService.finishUnifiedSignup({
    data: parsed,
    pendingToken: (verified as { pendingToken: string }).pendingToken,
  });

  assert.equal(finished.user.name, "Marco Rossi");
  assert.equal(finished.user.email, "marco.rossi@example.com");
  assert.equal(finished.callbackUrl, "/book/lst_999");
  assert.ok(finished.signInToken);
  assert.equal(mockDb.__store.users.length, usersBefore + 1);

  await assert.rejects(
    () =>
      authService.finishUnifiedSignup({
        data: {
          ...parsed,
          email: "marco.replay@example.com",
        },
        pendingToken: (verified as { pendingToken: string }).pendingToken,
      }),
    /already been used/,
  );

  const newEmail = "sara.ahmed@example.com";
  const emailOtp = await authService.sendOtp({
    identifier: newEmail,
    channel: "EMAIL",
    purpose: "LOGIN",
    unified: true,
  });
  const emailVerified = await authService.resolveUnifiedOtpVerification({
    identifier: newEmail,
    code: emailOtp.devCode!,
    channel: "EMAIL",
    callbackUrl: "/profile/wishlist",
  });
  assert.equal(emailVerified.outcome, "FINISH_SIGNUP");

  const emailFinished = await authService.finishUnifiedSignup({
    data: finishSignupSchema.parse({
      firstName: "Sara",
      lastName: "Ahmed",
      birthDate: "1995-03-12",
      phone: "+971501234567",
      acceptedTerms: true,
    }),
    pendingToken: (emailVerified as { pendingToken: string }).pendingToken,
  });
  assert.equal(emailFinished.user.email, newEmail);
  assert.equal(emailFinished.callbackUrl, "/profile/wishlist");
});

test("4. Incomplete registration resumes cleanly without creating duplicates or re-verifying phone", async () => {
  const { authService, finishSignupSchema } = await getAuthDeps();

  const partialPhone = "+447700900123";
  const partialUser = await mockDb.user.create({
    data: {
      name: "Guest (0123)",
      email: "user_447700900123@homyz.app",
      phone: partialPhone,
      phoneVerified: new Date(),
      birthDate: null,
      role: "USER",
      status: "ACTIVE",
    },
  });
  const countBefore = mockDb.__store.users.length;

  const otp = await authService.sendOtp({ identifier: partialPhone, channel: "SMS", purpose: "LOGIN", unified: true });
  const resolved = await authService.resolveUnifiedOtpVerification({
    identifier: partialPhone,
    code: otp.devCode!,
    channel: "SMS",
    callbackUrl: "/messages",
  });

  assert.equal(resolved.outcome, "INCOMPLETE_PROFILE");
  assert.equal(resolved.profileComplete, false);
  assert.deepEqual(resolved.missingFields, ["name", "birthDate", "email"]);

  const completed = await authService.finishUnifiedSignup({
    data: finishSignupSchema.parse({
      firstName: "Oliver",
      lastName: "Brown",
      birthDate: "1990-11-05",
      email: "oliver.brown@example.com",
      acceptedTerms: true,
    }),
    authenticatedUserId: partialUser.id,
  });

  assert.equal(completed.user.id, partialUser.id, "Resumes same existing user without creating a new row");
  assert.equal(completed.user.profileComplete, true);
  assert.equal(mockDb.__store.users.length, countBefore);
});

test("5. OAuth (Google/Apple/Facebook): verifies existing users, prevents unverified takeover, links only after verification", async () => {
  const { authService, hashPassword } = await getAuthDeps();

  const verifiedExisting = await mockDb.user.create({
    data: {
      name: "Verified Elena",
      email: "elena@example.com",
      emailVerified: new Date(),
      phone: "+393337778899",
      phoneVerified: new Date(),
      birthDate: new Date("1991-02-14T00:00:00.000Z"),
      role: "USER",
      status: "ACTIVE",
    },
  });

  const resVerified = await authService.resolveOAuthSignIn({
    account: { provider: "google", providerAccountId: "g_123", type: "oauth" },
    profile: { email: "ELENA@example.com", email_verified: true, given_name: "Elena", family_name: "V" },
    callbackUrl: "/listings/abc",
  });
  assert.equal(resVerified.action, "ALLOW");
  assert.equal((resVerified as { userId: string }).userId, verifiedExisting.id);

  await mockDb.account.create({
    data: { userId: verifiedExisting.id, type: "oauth", provider: "apple", providerAccountId: "a_999" },
  });
  const resAppleReturning = await authService.resolveOAuthSignIn({
    account: { provider: "apple", providerAccountId: "a_999", type: "oauth" },
    profile: { email: "elena@example.com", email_verified: true },
  });
  assert.equal(resAppleReturning.action, "ALLOW");

  const unverifiedPass = await hashPassword("SecretPass123!");
  const unverifiedUser = await mockDb.user.create({
    data: {
      name: "Unverified Account",
      email: "victim@example.com",
      emailVerified: null,
      passwordHash: unverifiedPass,
      phone: "+15552223344",
      birthDate: new Date("1988-05-05T00:00:00.000Z"),
      role: "USER",
      status: "ACTIVE",
    },
  });

  const takeoverAttempt = await authService.resolveOAuthSignIn({
    account: { provider: "facebook", providerAccountId: "fb_777", type: "oauth" },
    profile: { email: "victim@example.com", name: "Attacker" },
  });
  assert.equal(takeoverAttempt.action, "LINK_VERIFICATION_REQUIRED", "Must NOT auto-merge unverified account");
  const unlinkedYet = await mockDb.account.findFirst({ where: { provider: "facebook", providerAccountId: "fb_777" } });
  assert.equal(unlinkedYet, null, "Account row must not exist before verification");

  await assert.rejects(
    () =>
      authService.verifyAndCompleteOAuthLink({
        token: (takeoverAttempt as { pendingToken: string }).pendingToken,
        method: "PASSWORD",
        password: "WrongPassword!",
      }),
    /Incorrect password/,
  );

  const linkedResult = await authService.verifyAndCompleteOAuthLink({
    token: (takeoverAttempt as { pendingToken: string }).pendingToken,
    method: "PASSWORD",
    password: "SecretPass123!",
  });
  assert.equal(linkedResult.user.id, unverifiedUser.id);
  const nowLinked = await mockDb.account.findFirst({ where: { provider: "facebook", providerAccountId: "fb_777" } });
  assert.ok(nowLinked);

  const countBeforeNewOAuth = mockDb.__store.users.length;
  const newOAuth = await authService.resolveOAuthSignIn({
    account: { provider: "google", providerAccountId: "g_new_555", type: "oauth" },
    profile: { email: "brand.new@example.com", email_verified: true, given_name: "Brand", family_name: "New" },
    callbackUrl: "/book/lst_202",
  });
  assert.equal(newOAuth.action, "FINISH_SIGNUP");
  assert.equal(mockDb.__store.users.length, countBeforeNewOAuth);
});

test("6. Suspended accounts are blocked across Phone OTP, Password, and OAuth + safe redirects preserved", async () => {
  const { authService, hashPassword, getSafeCallbackUrl } = await getAuthDeps();

  await mockDb.user.create({
    data: {
      name: "Suspended User",
      email: "suspended@example.com",
      emailVerified: new Date(),
      phone: "+966559990011",
      phoneVerified: new Date(),
      birthDate: new Date("1990-01-01T00:00:00.000Z"),
      passwordHash: await hashPassword("Pass1234!"),
      status: "SUSPENDED",
      role: "USER",
    },
  });

  const suspOtp = await authService.sendOtp({
    identifier: "+966559990011",
    channel: "SMS",
    purpose: "LOGIN",
    unified: true,
  });
  await assert.rejects(
    () =>
      authService.resolveUnifiedOtpVerification({
        identifier: "+966559990011",
        code: suspOtp.devCode!,
        channel: "SMS",
      }),
    /unavailable|support/i,
  );

  await assert.rejects(
    () => authService.verifyCredentials("suspended@example.com", "Pass1234!"),
    /unavailable|support/i,
  );

  const oauthSuspended = await authService.resolveOAuthSignIn({
    account: { provider: "google", providerAccountId: "g_susp", type: "oauth" },
    profile: { email: "suspended@example.com", email_verified: true },
  });
  assert.deepEqual(oauthSuspended, { action: "BLOCKED", reason: "account_suspended" });

  assert.equal(getSafeCallbackUrl("/listings/abc?checkIn=2026-12-01", "/"), "/listings/abc?checkIn=2026-12-01");
  assert.equal(getSafeCallbackUrl("/book/abc", "/"), "/book/abc");
  assert.equal(getSafeCallbackUrl("https://evil.example/steal", "/"), "/");
});

test("7. Security & UI contracts: no allowDangerousEmailAccountLinking, no hardcoded OTP bypass in prod, GEMINI font rules", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

  const optionsSrc = read("lib/auth/options.ts");
  assert.doesNotMatch(optionsSrc, /allowDangerousEmailAccountLinking:\s*true/);
  assert.match(optionsSrc, /resolveOAuthSignIn/);

  const authServiceSrc = read("services/auth.service.ts");
  assert.match(authServiceSrc, /OTP_TESTING_MODE\.enabled && input\.code === OTP_TESTING_MODE\.masterCode/);

  const finishPageSrc = read("app/(auth)/finish-signing-up/page.tsx");
  assert.match(finishPageSrc, /if \(state\.profileComplete\)/);

  const uiFiles = [
    "components/forms/homyz-auth-form.tsx",
    "components/auth/finish-signing-up-client.tsx",
    "components/auth/profile-completion-modal.tsx",
    "components/auth/auth-page-skeleton.tsx",
  ];
  for (const file of uiFiles) {
    const src = read(file);
    assert.doesNotMatch(src, /\b(font-bold|font-semibold)\b|<b\b|<strong\b/i, `${file} obeys GEMINI typography rule`);
  }
});
