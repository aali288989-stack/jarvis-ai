import { NextResponse } from "next/server";
import { generateRecoveryCode, hashSecret, normalizeRecoveryCode, randomToken } from "@/lib/auth/crypto";
import { addNotification, createAccount, createSession, publicAccount } from "@/lib/auth/store";
import { cleanDisplayName, cleanHandle, cleanPassword } from "@/lib/auth/validate";
import { SESSION_TTL, clientIp, deviceIdFromRequest, isSecureRequest, userAgent } from "@/lib/auth/session";
import { handleError, rateLimit, readJson } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(req, "auth-register", 10, 60_000);
    const body = await readJson(req);
    const handle = cleanHandle(body.handle);
    const password = cleanPassword(body.password);
    const displayName = cleanDisplayName(body.displayName, handle);

    const passwordHash = await hashSecret(password);
    const recoveryCode = generateRecoveryCode();
    const recoveryHash = await hashSecret(normalizeRecoveryCode(recoveryCode));

    const account = await createAccount({ handle, displayName, password: passwordHash, recovery: recoveryHash });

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
      level: "info",
      event: "account.created",
      message: "Account created and this device was enrolled.",
      deviceId,
    });

    const res = NextResponse.json(
      {
        ok: true,
        account: publicAccount(account),
        token,
        // The complete recovery code is shown exactly once, here.
        recoveryCode,
      },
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
