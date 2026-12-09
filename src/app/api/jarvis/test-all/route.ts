import { listConnections, listLogs } from "@/lib/jarvis/connectionsStore";
import { cleanKind } from "@/lib/jarvis/connectionValidation";
import { statusSummary, testAll } from "@/lib/jarvis/failover";
import { handleError, ok, rateLimit, readJson } from "@/lib/jarvis/http";
import { ownerFromRequest } from "@/lib/jarvis/owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(req, "jarvis-test-all", 10, 60_000);
    const owner = ownerFromRequest(req).id;
    const body = await readJson(req);
    const kind = cleanKind(body.kind);
    const out = await testAll(owner, kind);
    return ok({
      ...out,
      connections: listConnections(owner),
      logs: listLogs(owner),
      status: statusSummary(owner),
    });
  } catch (err) {
    return handleError(err);
  }
}
