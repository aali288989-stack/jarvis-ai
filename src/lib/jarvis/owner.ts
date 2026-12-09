import crypto from "node:crypto";

export type OwnerInfo = { id: string; source: "header" | "cookie" | "local" };

const HEADER = "x-jarvis-owner";

export function ownerFromRequest(req: Request): OwnerInfo {
  const header = String(req.headers.get(HEADER) || "").trim();
  if (/^[a-f0-9]{16,64}$/i.test(header)) return { id: header.toLowerCase(), source: "header" };

  const cookie = String(req.headers.get("cookie") || "");
  const match = cookie.match(/(?:^|;\s*)jarvis_uid=([a-f0-9]{16,64})/i);
  if (match) return { id: match[1].toLowerCase(), source: "cookie" };

  return { id: "local", source: "local" };
}

export function ownerToken(): string {
  return crypto.randomBytes(16).toString("hex");
}
