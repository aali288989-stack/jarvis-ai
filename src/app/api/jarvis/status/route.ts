import { listConnections, listLogs } from "@/lib/jarvis/connectionsStore";
import { statusSummary } from "@/lib/jarvis/failover";
import { handleError, ok } from "@/lib/jarvis/http";
import { ownerFromRequest } from "@/lib/jarvis/owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const owner = ownerFromRequest(req).id;
    return ok({
      status: statusSummary(owner),
      connections: listConnections(owner),
      logs: listLogs(owner),
    });
  } catch (err) {
    return handleError(err);
  }
}
