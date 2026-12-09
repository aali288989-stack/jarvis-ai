import type { ApiError } from "@/lib/jarvis/http";

const HANDLE_RE = /^[a-z0-9][a-z0-9._@+-]{2,63}$/;

export function cleanHandle(value: unknown): string {
  const handle = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!HANDLE_RE.test(handle)) {
    throw {
      code: "VALIDATION",
      message: "Account name must be 3–64 characters: letters, numbers and . _ @ + - only.",
      status: 400,
    } as ApiError;
  }
  return handle;
}

export function cleanPassword(value: unknown): string {
  const password = typeof value === "string" ? value : "";
  if (password.length < 12 || password.length > 256) {
    throw {
      code: "VALIDATION",
      message: "Password must be between 12 and 256 characters.",
      status: 400,
    } as ApiError;
  }
  return password;
}

export function cleanDisplayName(value: unknown, fallback: string): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) return fallback;
  return name.slice(0, 60);
}

export function cleanRecoveryCode(value: unknown): string {
  const code = typeof value === "string" ? value.trim() : "";
  if (code.length < 16 || code.length > 128) {
    throw { code: "VALIDATION", message: "Enter your recovery code.", status: 400 } as ApiError;
  }
  return code;
}
