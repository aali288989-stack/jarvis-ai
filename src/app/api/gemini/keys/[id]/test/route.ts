import { testGeminiKey } from "@/lib/jarvis/gemini";
import { getKeySecret, listKeys, setTestResult } from "@/lib/jarvis/geminiStore";
import { fail, handleError, ok, rateLimit } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    rateLimit(req, "gemini-test", 20, 60_000);
    const { id } = await ctx.params;
    if (!/^[0-9a-fA-F-]{8,64}$/.test(id)) return fail("VALIDATION", "Invalid key id.", 400);

    const saved = await getKeySecret(id);
    if (!saved) return fail("NOT_FOUND", "No saved key with that id.", 404);

    const result = await testGeminiKey(saved.key, saved.model);
    await setTestResult(id, {
      status: result.status,
      message: result.message,
      httpStatus: result.httpStatus,
      latencyMs: result.latencyMs,
    });

    return ok({
      result,
      name: saved.name,
      keys: await listKeys(),
    });
  } catch (err) {
    return handleError(err);
  }
}
