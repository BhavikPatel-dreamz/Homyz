import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  randomInt,
} from "node:crypto";
import bcrypt from "bcryptjs";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";

const ENCRYPTION_VERSION = "v1";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const RECOVERY_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RECOVERY_CODE_COUNT = 10;
const RECOVERY_CODE_SALT_ROUNDS = 10;
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_ISSUER = "Homyz Admin";

function getEncryptionKey(): Buffer {
  const explicitKey = process.env.TWO_FACTOR_ENCRYPTION_KEY?.trim();
  if (explicitKey) {
    if (/^[0-9a-f]{64}$/i.test(explicitKey)) {
      return Buffer.from(explicitKey, "hex");
    }
    const base64Attempt = Buffer.from(explicitKey, "base64");
    if (base64Attempt.length === 32) {
      return base64Attempt;
    }
    return Buffer.from(
      hkdfSync("sha256", explicitKey, "homyz-2fa-salt", "homyz-totp-v1", 32),
    );
  }

  const fallbackSecret = process.env.NEXTAUTH_SECRET?.trim();
  if (!fallbackSecret) {
    throw new Error(
      "TWO_FACTOR_ENCRYPTION_KEY (or NEXTAUTH_SECRET) must be set to encrypt 2FA secrets.",
    );
  }
  return Buffer.from(
    hkdfSync("sha256", fallbackSecret, "homyz-2fa-salt", "homyz-totp-v1", 32),
  );
}

export function encryptTotpSecret(plaintextBase32: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });
  const ciphertext = Buffer.concat([
    cipher.update(plaintextBase32, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTION_VERSION}:${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

export function decryptTotpSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== ENCRYPTION_VERSION) {
    throw new Error("Invalid encrypted TOTP secret format.");
  }
  const [, ivHex, authTagHex, ciphertextHex] = parts;
  const key = getEncryptionKey();
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex"),
    { authTagLength: AUTH_TAG_LENGTH_BYTES },
  );
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function buildTotp(secretBase32: string, accountLabel: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: TOTP_ISSUER,
    label: accountLabel,
    algorithm: "SHA1",
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
}

export interface TotpSetupPayload {
  secretBase32: string;
  encryptedSecret: string;
  otpauthUri: string;
  qrCodeDataUrl: string;
  manualKey: string;
}

function formatManualKey(base32: string): string {
  return base32.match(/.{1,4}/g)?.join(" ") ?? base32;
}

export async function generateTotpSetup(accountLabel: string): Promise<TotpSetupPayload> {
  const secret = new OTPAuth.Secret({ size: 20 });
  const secretBase32 = secret.base32;
  const totp = buildTotp(secretBase32, accountLabel);
  const otpauthUri = totp.toString();
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#18181b",
      light: "#ffffff",
    },
  });

  return {
    secretBase32,
    encryptedSecret: encryptTotpSecret(secretBase32),
    otpauthUri,
    qrCodeDataUrl,
    manualKey: formatManualKey(secretBase32),
  };
}

export function currentTotpStep(timestampMs = Date.now()): number {
  return Math.floor(timestampMs / (TOTP_PERIOD_SECONDS * 1000));
}

export interface TotpVerifyResult {
  valid: boolean;
  replayed: boolean;
  matchedStep: number | null;
}

export function verifyTotpCode(
  encryptedSecret: string,
  code: string,
  accountLabel: string,
  lastUsedStep: number | null,
  timestampMs = Date.now(),
): TotpVerifyResult {
  const normalized = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, replayed: false, matchedStep: null };
  }

  let secretBase32: string;
  try {
    secretBase32 = decryptTotpSecret(encryptedSecret);
  } catch {
    return { valid: false, replayed: false, matchedStep: null };
  }

  const totp = buildTotp(secretBase32, accountLabel);
  const delta = totp.validate({
    token: normalized,
    window: 1,
    timestamp: timestampMs,
  });

  if (delta === null) {
    return { valid: false, replayed: false, matchedStep: null };
  }

  const matchedStep = currentTotpStep(timestampMs) + delta;
  if (lastUsedStep !== null && matchedStep <= lastUsedStep) {
    return { valid: false, replayed: true, matchedStep };
  }

  return { valid: true, replayed: false, matchedStep };
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    let raw = "";
    for (let i = 0; i < 8; i += 1) {
      raw += RECOVERY_CODE_ALPHABET[randomInt(RECOVERY_CODE_ALPHABET.length)];
    }
    codes.add(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return Array.from(codes);
}

export async function hashRecoveryCode(code: string): Promise<string> {
  return bcrypt.hash(normalizeRecoveryCode(code), RECOVERY_CODE_SALT_ROUNDS);
}

export async function verifyRecoveryCodeHash(code: string, hash: string): Promise<boolean> {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length < 6) return false;
  return bcrypt.compare(normalized, hash);
}

export function generateTotpTokenForSecret(
  secretBase32: string,
  accountLabel: string,
  timestampMs = Date.now(),
): string {
  return buildTotp(secretBase32, accountLabel).generate({ timestamp: timestampMs });
}

