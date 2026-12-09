import { testGeminiKey } from "@/lib/jarvis/gemini";
import { getKeySecret } from "@/lib/jarvis/geminiStore";
import { cleanModel, fail, handleError, ok, rateLimit, readJson } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(req, "gemini-test-unsaved", 15, 60_000);
    const body = await readJson(req);
    const model = cleanModel(body.model);

    let key = typeof body.key === "string" ? body.key.trim() : "";
    if (!key && typeof body.id === "string") {
      const saved = await getKeySecret(body.id);
      if (!saved) return fail("NOT_FOUND", "No saved key with that id.", 404);
      key = saved.key;
    }
    if (!key || key.length < 8 || key.length > 400 || /\s/.test(key)) {
      return fail("VALIDATION", "Provide a saved key id or a valid API Key to test.", 400);
    }

    const result = await testGeminiKey(key, model);
    return ok({ result });
  } catch (err) {
    return handleError(err);
  }
}
