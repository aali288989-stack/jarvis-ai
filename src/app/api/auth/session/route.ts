import { NextResponse } from "next/server";
import { listSessions, publicAccount, revokeSession } from "@/lib/auth/store";
import { currentSession, requireAuth } from "@/lib/auth/session";
import { fail, handleError, ok } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { account, session } = requireAuth(req);
    return ok({
      account: publicAccount(account),
      currentSessionId: session.id.slice(0, 8),
      sessions: listSessions(account.id).map((s) => ({
        id: s.id.slice(0, 8),
        created: s.created,
        lastSeen: s.lastSeen,
        deviceId: s.deviceId,
        ip: s.ip,
        current: s.id === session.id,
      })),
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = currentSession(req);
    if (ctx) await revokeSession(ctx.session.id);
    const res = NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
    res.cookies.set("jarvis_auth", "", { path: "/", httpOnly: true, maxAge: 0 });
    return res;
  } catch (err) {
    return handleError(err);
  }
}

export async function POST() {
  return fail("METHOD", "Use GET or DELETE.", 405);
}
