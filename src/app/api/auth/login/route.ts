import { NextResponse } from "next/server";
import { verifySecret } from "@/lib/auth/crypto";
import {
  addNotification,
  createSession,
  findAccountByHandle,
  mutateAccount,
  publicAccount,
} from "@/lib/auth/store";
import { cleanHandle, cleanPassword } from "@/lib/auth/validate";
import {
  SESSION_TTL,
  clientIp,
  deviceIdFromRequest,
  isSecureRequest,
  userAgent,
} from "@/lib/auth/session";
import { fail, handleError, rateLimit, readJson } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;

export async function POST(req: Request) {
  try {
    rateLimit(req, "auth-login", 20, 60_000);
    const body = await readJson(req);
    const handle = cleanHandle(body.handle);
    const password = cleanPassword(body.password);

    const account = findAccountByHandle(handle);
    if (!account) {
      return fail("INVALID_CREDENTIALS", "Incorrect account name or password.", 401);
    }

    const now = Date.now();
    if (account.attempts.lockUntil && account.attempts.lockUntil > now) {
      const retry = Math.ceil((account.attempts.lockUntil - now) / 1000);
      return fail("LOCKED", `Too many failed attempts. Try again in ${retry}s.`, 423);
    }

    const okPassword = await verifySecret(password, account.password);
    if (!okPassword) {
      const remaining = await mutateAccount(account.id, (acc) => {
        acc.attempts.count += 1;
        acc.attempts.lastAt = now;
        if (acc.attempts.count >= MAX_ATTEMPTS) {
          acc.attempts.lockUntil = now + LOCK_MS;
          acc.attempts.count = 0;
        }
        return Math.max(0, MAX_ATTEMPTS - acc.attempts.count);
      });
      if (remaining === 0) {
        return fail("LOCKED", "Too many failed attempts. This account is temporarily locked for 15 minutes.", 423);
      }
      return fail("INVALID_CREDENTIALS", `Incorrect account name or password. ${remaining} attempt(s) left.`, 401);
    }

    const deviceId = deviceIdFromRequest(req);
    const isNewDevice = !account.devices.includes(deviceId);
    await mutateAccount(account.id, (acc) => {
      acc.attempts.count = 0;
      acc.attempts.lockUntil = null;
      acc.lastLoginAt = new Date().toISOString();
      if (!acc.devices.includes(deviceId)) acc.devices.push(deviceId);
    });

    const token = (await import("@/lib/auth/crypto")).randomToken(32);
    await createSession({
      accountId: account.id,
      token,
      ip: clientIp(req),
      ua: userAgent(req),
      deviceId,
      ttlMs: SESSION_TTL,
    });
    if (isNewDevice) {
      await addNotification({
        accountId: account.id,
        level: "warn",
        event: "login.new_device",
        message: "New device signed in to your account.",
        deviceId,
      });
    }

    const fresh = await mutateAccount(account.id, (acc) => publicAccount(acc));
    const res = NextResponse.json(
      { ok: true, account: fresh, newDevice: isNewDevice, token },
      { headers: { "cache-control": "no-store" } },
    );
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
