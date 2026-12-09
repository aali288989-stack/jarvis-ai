import { listConnections, listLogs } from "@/lib/jarvis/connectionsStore";
import { statusSummary, testConnection } from "@/lib/jarvis/failover";
import { fail, handleError, ok, rateLimit } from "@/lib/jarvis/http";
import { ownerFromRequest } from "@/lib/jarvis/owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    rateLimit(req, "jarvis-connection-test", 40, 60_000);
    const owner = ownerFromRequest(req).id;
    const { id } = await ctx.params;
    if (!/^[0-9a-fA-F-]{8,64}$/.test(id)) return fail("VALIDATION", "Invalid connection id.", 400);

    const tested = await testConnection(owner, id);
    if (!tested) return fail("NOT_FOUND", "No saved connection with that id.", 404);

    return ok({
      result: tested.result,
      connection: tested.connection,
      connections: listConnections(owner),
      status: statusSummary(owner),
      logs: listLogs(owner),
    });
  } catch (err) {
    return handleError(err);
  }
}
