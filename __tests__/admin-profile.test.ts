import assert from "node:assert/strict";
import test from "node:test";
import {
  ADMIN_AVATAR_ALLOWED_MIME_TYPES,
  ADMIN_AVATAR_MAX_BYTES,
  updateAdminProfileSchema,
} from "../lib/validation/admin-profile";

test("updateAdminProfileSchema accepts valid editable fields and normalizes phone", () => {
  const parsed = updateAdminProfileSchema.parse({
    firstName: "  Nadia ",
    lastName: "  Al-Mansoor ",
    phone: "+966 50 123 4567",
    jobTitle: "  Platform Operations Lead ",
  });

  assert.deepEqual(parsed, {
    firstName: "Nadia",
    lastName: "Al-Mansoor",
    phone: "+966501234567",
    jobTitle: "Platform Operations Lead",
  });
});

test("updateAdminProfileSchema allows clearing optional phone and jobTitle", () => {
  const parsed = updateAdminProfileSchema.parse({
    firstName: "Nadia",
    lastName: "Al-Mansoor",
    phone: "   ",
    jobTitle: "",
  });

  assert.equal(parsed.phone, null);
  assert.equal(parsed.jobTitle, null);
});

test("updateAdminProfileSchema rejects restricted and unknown fields via strict()", () => {
  const restrictedPayloads = [
    { id: "other-admin-id" },
    { adminId: "other-admin-id" },
    { userId: "other-admin-id" },
    { role: "ADMIN" },
    { roles: ["ADMIN"] },
    { adminRoleId: "role_super" },
    { permissions: ["*"] },
    { status: "ACTIVE" },
    { email: "attacker@example.com" },
    { emailVerified: new Date().toISOString() },
    { passwordHash: "$2a$10$hack" },
    { tokenVersion: 99 },
    { image: "https://evil.example/a.png" },
  ];

  for (const extra of restrictedPayloads) {
    const result = updateAdminProfileSchema.safeParse({
      firstName: "Nadia",
      lastName: "Al-Mansoor",
      ...extra,
    });
    assert.equal(
      result.success,
      false,
      `Expected restricted payload ${JSON.stringify(extra)} to be rejected`,
    );
  }
});

test("updateAdminProfileSchema rejects invalid names, phone, and oversized jobTitle", () => {
  assert.equal(
    updateAdminProfileSchema.safeParse({ firstName: "", lastName: "Doe" }).success,
    false,
  );
  assert.equal(
    updateAdminProfileSchema.safeParse({ firstName: "Jane", lastName: "   " }).success,
    false,
  );
  assert.equal(
    updateAdminProfileSchema.safeParse({
      firstName: "A".repeat(61),
      lastName: "Doe",
    }).success,
    false,
  );
  assert.equal(
    updateAdminProfileSchema.safeParse({
      firstName: "Jane",
      lastName: "Doe",
      phone: "123",
    }).success,
    false,
  );
  assert.equal(
    updateAdminProfileSchema.safeParse({
      firstName: "Jane",
      lastName: "Doe",
      jobTitle: "X".repeat(101),
    }).success,
    false,
  );
});

test("avatar upload constants enforce JPG/PNG/WebP and 5 MB limit", () => {
  assert.equal(ADMIN_AVATAR_MAX_BYTES, 5 * 1024 * 1024);
  assert.deepEqual([...ADMIN_AVATAR_ALLOWED_MIME_TYPES], [
    "image/jpeg",
    "image/png",
    "image/webp",
  ]);
});

