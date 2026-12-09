import { addConnection, listConnections, listLogs } from "@/lib/jarvis/connectionsStore";
import { cleanBaseUrl, cleanKey, cleanKind, cleanModel, cleanName, cleanProvider, cleanVoiceId } from "@/lib/jarvis/connectionValidation";
import { statusSummary, testConnection } from "@/lib/jarvis/failover";
import { handleError, ok, rateLimit, readJson } from "@/lib/jarvis/http";
import { ownerFromRequest } from "@/lib/jarvis/owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const owner = ownerFromRequest(req).id;
    return ok({
      connections: listConnections(owner),
      status: statusSummary(owner),
      logs: listLogs(owner),
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    rateLimit(req, "jarvis-connection-add", 30, 60_000);
    const owner = ownerFromRequest(req).id;
    const body = await readJson(req);
    const kind = cleanKind(body.kind);
    const provider = cleanProvider(kind, body.provider);
    const name = cleanName(body.name);
    const model = cleanModel(kind, provider, body.model);
    const baseUrl = cleanBaseUrl(kind, provider, body.baseUrl);
    const voiceId = cleanVoiceId(body.voiceId);
    const key = cleanKey(body.key);

    const created = await addConnection(owner, { kind, provider, name, model, baseUrl, voiceId, key });

    let tested = null;
    let testError: string | null = null;
    try {
      tested = await testConnection(owner, created.id);
    } catch (err) {
      testError = (err as { message?: string })?.message || "Validation could not run.";
    }

    return ok({
      connection: tested?.connection || created,
      result: tested?.result || null,
      testError,
      connections: listConnections(owner),
      status: statusSummary(owner),
      logs: listLogs(owner),
    });
  } catch (err) {
    return handleError(err);
  }
}
