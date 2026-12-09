import { NextResponse } from "next/server";
import { hashSecret, randomToken, verifySecret } from "@/lib/auth/crypto";
import { addNotification, createSession, mutateAccount, revokeAllSessions } from "@/lib/auth/store";
import { cleanPassword } from "@/lib/auth/validate";
import {
  SESSION_TTL,
  clientIp,
  deviceIdFromRequest,
  isSecureRequest,
  requireAuth,
  userAgent,
} from "@/lib/auth/session";
import { fail, handleError, rateLimit, readJson } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(req, "auth-password-change", 10, 60_000);
    const { account } = requireAuth(req);
    const body = await readJson(req);
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = cleanPassword(body.newPassword);

    const valid = await verifySecret(currentPassword, account.password);
    if (!valid) {
      return fail("REAUTH", "Your current password is incorrect.", 401);
    }
    const hash = await hashSecret(newPassword);
    await mutateAccount(account.id, (acc) => {
      acc.password = hash;
    });

    // Sensitive change: revoke every session, then issue a fresh one for this device.
    await revokeAllSessions(account.id);
    const token = randomToken(32);
    const deviceId = deviceIdFromRequest(req);
    await createSession({
      accountId: account.id,
      token,
      ip: clientIp(req),
      ua: userAgent(req),
      deviceId,
      ttlMs: SESSION_TTL,
    });
    await addNotification({
      accountId: account.id,
      level: "warn",
      event: "password.changed",
      message: "Password changed. All other sessions were signed out.",
      deviceId,
    });

    const res = NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
    res.cookies.set("jarvis_auth", token, {
      httpOnly: true,
      sameSite: isSecureRequest(req) ? "none" : "lax",
      secure: isSecureRequest(req),
      path: "/",
      maxAge: Math.floor(SESSION_TTL / 1000),
    });
    return res;
  } catch (err) {
    return handleError(err);
  }
}
