import { getAccountById, findSessionByToken, touchSession, type Account, type SessionRecord } from "./store";

export const SESSION_COOKIE = "jarvis_auth";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.get("cookie") || "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

export function isSecureRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  const origin = req.headers.get("origin");
  if (origin) return origin.startsWith("https://");
  return false;
}

export function sessionCookie(req: Request, token: string): string {
  const secure = isSecureRequest(req);
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    "SameSite=" + (secure ? "None" : "Lax"),
  ];
  if (secure) attrs.push("Secure");
  return attrs.join("; ");
}

export function clearSessionCookie(req: Request): string {
  const secure = isSecureRequest(req);
  const attrs = [
    `${SESSION_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
    "SameSite=" + (secure ? "None" : "Lax"),
  ];
  if (secure) attrs.push("Secure");
  return attrs.join("; ");
}

export const SESSION_TTL = SESSION_TTL_MS;

export type AuthContext = { account: Account; session: SessionRecord };

export function currentSession(req: Request): AuthContext | null {
  // Prefer the HttpOnly cookie. Fall back to a Bearer token so authentication
  // keeps working when the app is embedded in a cross-origin preview iframe
  // where the browser blocks third-party cookies.
  const authz = req.headers.get("authorization") || "";
  let token = /^Bearer\s+/i.test(authz) ? authz.replace(/^Bearer\s+/i, "").trim() : "";
  if (!token) token = parseCookies(req)[SESSION_COOKIE] || "";
  if (!token) return null;
  const session = findSessionByToken(token);
  if (!session) return null;
  const account = getAccountById(session.accountId);
  if (!account) return null;
  void touchSession(session.id);
  return { account, session };
}

export function requireAuth(req: Request): AuthContext {
  const ctx = currentSession(req);
  if (!ctx) {
    throw { code: "UNAUTHENTICATED", message: "Sign in is required.", status: 401 };
  }
  return ctx;
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

export function userAgent(req: Request): string {
  return req.headers.get("user-agent") || "unknown";
}

const DEVICE_RE = /^[a-f0-9]{16,64}$/i;

export function deviceIdFromRequest(req: Request): string {
  const header = String(req.headers.get("x-jarvis-device") || "").trim();
  if (DEVICE_RE.test(header)) return header.toLowerCase();
  // Fall back to a stable-ish hash of the user agent so notifications still work.
  let hash = 0;
  const ua = userAgent(req);
  for (let i = 0; i < ua.length; i += 1) hash = (hash * 31 + ua.charCodeAt(i)) >>> 0;
  return "ua" + hash.toString(16).padStart(16, "0").slice(0, 16);
}

export type RpConfig = { rpID: string; expectedOrigin: string; rpName: string };

export function rpFromRequest(req: Request): RpConfig {
  const originHeader = req.headers.get("origin");
  const proto = (req.headers.get("x-forwarded-proto") || "https").split(",")[0].trim();
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost").split(",")[0].trim();
  const expectedOrigin = originHeader || `${proto}://${host}`;
  let rpID = host.split(":")[0];
  try {
    rpID = new URL(expectedOrigin).hostname;
  } catch {}
  return { rpID, expectedOrigin, rpName: "JARVIS AI" };
}
