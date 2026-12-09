import { deleteConnection, listConnections, listLogs, updateConnection } from "@/lib/jarvis/connectionsStore";
import { cleanBaseUrl, cleanKey, cleanModel, cleanName, cleanVoiceId } from "@/lib/jarvis/connectionValidation";
import { statusSummary, testConnection } from "@/lib/jarvis/failover";
import { fail, handleError, ok, readJson } from "@/lib/jarvis/http";
import { ownerFromRequest } from "@/lib/jarvis/owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const owner = ownerFromRequest(req).id;
    const { id } = await ctx.params;
    if (!/^[0-9a-fA-F-]{8,64}$/.test(id)) return fail("VALIDATION", "Invalid connection id.", 400);
    const body = await readJson(req);

    const existing = listConnections(owner).find((c) => c.id === id);
    if (!existing) return fail("NOT_FOUND", "No saved connection with that id.", 404);

    const patch: Parameters<typeof updateConnection>[2] = {};
    if (body.name !== undefined) patch.name = cleanName(body.name);
    if (body.model !== undefined) patch.model = cleanModel(existing.kind, existing.provider, body.model);
    if (body.baseUrl !== undefined) patch.baseUrl = cleanBaseUrl(existing.kind, existing.provider, body.baseUrl);
    if (body.voiceId !== undefined) patch.voiceId = cleanVoiceId(body.voiceId);
    if (body.key !== undefined && body.key !== "") patch.key = cleanKey(body.key);
    if (body.enabled !== undefined) {
      if (typeof body.enabled !== "boolean") return fail("VALIDATION", "enabled must be true or false.", 400);
      patch.enabled = body.enabled;
    }
    if (!Object.keys(patch).length) return fail("VALIDATION", "Nothing to update.", 400);

    const mustValidate = !!patch.key || body.model !== undefined || body.baseUrl !== undefined || patch.enabled === true;
    await updateConnection(owner, id, patch);

    let result = null;
    if (mustValidate) {
      const tested = await testConnection(owner, id);
      result = tested?.result || null;
    }

    return ok({
      connection: listConnections(owner).find((c) => c.id === id) || null,
      result,
      connections: listConnections(owner),
      status: statusSummary(owner),
      logs: listLogs(owner),
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const owner = ownerFromRequest(req).id;
    const { id } = await ctx.params;
    if (!/^[0-9a-fA-F-]{8,64}$/.test(id)) return fail("VALIDATION", "Invalid connection id.", 400);
    const removed = await deleteConnection(owner, id);
    if (!removed) return fail("NOT_FOUND", "No saved connection with that id.", 404);
    return ok({
      removed: true,
      connections: listConnections(owner),
      status: statusSummary(owner),
      logs: listLogs(owner),
    });
  } catch (err) {
    return handleError(err);
  }
}
