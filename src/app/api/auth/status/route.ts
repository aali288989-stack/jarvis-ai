import { accountCount, listNotifications, publicAccount } from "@/lib/auth/store";
import { currentSession } from "@/lib/auth/session";
import { handleError, ok } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const count = accountCount();
    const ctx = currentSession(req);
    return ok({
      initialized: count > 0,
      accountCount: count,
      authenticated: !!ctx,
      account: ctx ? publicAccount(ctx.account) : null,
      notifications: ctx ? listNotifications(ctx.account.id) : [],
    });
  } catch (err) {
    return handleError(err);
  }
}
