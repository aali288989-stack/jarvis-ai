import { NextResponse } from "next/server";
import { addNotification, revokeAllSessions } from "@/lib/auth/store";
import { requireAuth } from "@/lib/auth/session";
import { handleError, rateLimit } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(req, "auth-logout-all", 10, 60_000);
    const { account, session } = requireAuth(req);
    const count = await revokeAllSessions(account.id);
    await addNotification({
      accountId: account.id,
      level: "info",
      event: "sessions.revoked_all",
      message: `Signed out of all devices (${count} session(s)).`,
      deviceId: session.deviceId,
    });
    const res = NextResponse.json({ ok: true, revoked: count }, { headers: { "cache-control": "no-store" } });
    res.cookies.set("jarvis_auth", "", { path: "/", httpOnly: true, maxAge: 0 });
    return res;
  } catch (err) {
    return handleError(err);
  }
}
