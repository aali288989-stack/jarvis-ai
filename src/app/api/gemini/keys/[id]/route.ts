import { deleteKey, listKeys, updateKey } from "@/lib/jarvis/geminiStore";
import { cleanKey, cleanModel, cleanName, fail, handleError, ok, readJson } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function validId(id: string): boolean {
  return /^[0-9a-fA-F-]{8,64}$/.test(id);
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    if (!validId(id)) return fail("VALIDATION", "Invalid key id.", 400);
    const body = await readJson(req);
    const patch: { name?: string; model?: string; key?: string } = {};
    if (body.name !== undefined) patch.name = cleanName(body.name);
    if (body.model !== undefined) patch.model = cleanModel(body.model);
    if (body.key !== undefined && body.key !== "") patch.key = cleanKey(body.key);
    if (!Object.keys(patch).length) {
      return fail("VALIDATION", "Nothing to update. Send name, model or key.", 400);
    }
    const entry = await updateKey(id, patch);
    if (!entry) return fail("NOT_FOUND", "No saved key with that id.", 404);
    return ok({ entry, keys: await listKeys() });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    if (!validId(id)) return fail("VALIDATION", "Invalid key id.", 400);
    const removed = await deleteKey(id);
    if (!removed) return fail("NOT_FOUND", "No saved key with that id.", 404);
    return ok({ removed: true, keys: await listKeys() });
  } catch (err) {
    return handleError(err);
  }
}
