import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt) as (
  password: crypto.BinaryLike,
  salt: crypto.BinaryLike,
  keylen: number,
  options: crypto.ScryptOptions,
) => Promise<Buffer>;

/**
 * Password hashing parameters. scrypt is a memory-hard KDF built into Node's
 * crypto module (no extra native dependency). N=2^15 with r=8 uses ~32 MB and
 * is an appropriate, deliberately slow configuration for password storage.
 */
export const SCRYPT_PARAMS = { N: 1 << 15, r: 8, p: 1 } as const;
const KEYLEN = 64;
const MAXMEM = 128 * 1024 * 1024;

export type SecretHash = {
  algo: "scrypt";
  N: number;
  r: number;
  p: number;
  salt: string;
  hash: string;
};

export async function hashSecret(secret: string): Promise<SecretHash> {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(secret.normalize("NFKC"), salt, KEYLEN, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: MAXMEM,
  });
  return {
    algo: "scrypt",
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    salt: salt.toString("base64"),
    hash: derived.toString("base64"),
  };
}

export async function verifySecret(secret: string, record: SecretHash | null | undefined): Promise<boolean> {
  if (!record || record.algo !== "scrypt") return false;
  try {
    const salt = Buffer.from(record.salt, "base64");
    const expected = Buffer.from(record.hash, "base64");
    const derived = await scrypt(secret.normalize("NFKC"), salt, expected.length, {
      N: record.N,
      r: record.r,
      p: record.p,
      maxmem: MAXMEM,
    });
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function uuid(): string {
  return crypto.randomUUID();
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/**
 * A long, high-entropy recovery credential that looks like an API key.
 * 32 characters from a 57-symbol alphabet ≈ 185 bits of entropy.
 * This is a recovery credential only — never used as a provider API key.
 */
export function generateRecoveryCode(): string {
  const bytes = crypto.randomBytes(64);
  let out = "";
  for (let i = 0; i < 32; i += 1) out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  return `JARVIS-${out.slice(0, 8)}-${out.slice(8, 16)}-${out.slice(16, 24)}-${out.slice(24, 32)}`;
}

export function normalizeRecoveryCode(code: string): string {
  return String(code || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function constantTimeEquals(a: string, b: string): boolean {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}
