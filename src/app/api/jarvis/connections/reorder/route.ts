import { listConnections, listLogs, reorderConnections } from "@/lib/jarvis/connectionsStore";
import { cleanIdList, cleanKind } from "@/lib/jarvis/connectionValidation";
import { statusSummary } from "@/lib/jarvis/failover";
import { handleError, ok, readJson } from "@/lib/jarvis/http";
import { ownerFromRequest } from "@/lib/jarvis/owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const owner = ownerFromRequest(req).id;
    const body = await readJson(req);
    const kind = cleanKind(body.kind);
    const ids = cleanIdList(body.ids);
    const ordered = await reorderConnections(owner, kind, ids);
    return ok({
      connections: ordered,
      all: listConnections(owner),
      status: statusSummary(owner),
      logs: listLogs(owner),
    });
  } catch (err) {
    return handleError(err);
  }
}
