import { listNotifications } from "@/lib/auth/store";
import { requireAuth } from "@/lib/auth/session";
import { handleError, ok } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { account } = requireAuth(req);
    return ok({ notifications: listNotifications(account.id) });
  } catch (err) {
    return handleError(err);
  }
}
