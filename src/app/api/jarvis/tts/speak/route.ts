import { runTtsFailover, statusSummary } from "@/lib/jarvis/failover";
import { fail, handleError, ok, rateLimit, readJson } from "@/lib/jarvis/http";
import { ownerFromRequest } from "@/lib/jarvis/owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(req, "jarvis-tts", 30, 60_000);
    const owner = ownerFromRequest(req).id;
    const body = await readJson(req);
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) return fail("VALIDATION", "text is required.", 400);
    if (text.length > 2000) return fail("VALIDATION", "text must be 2000 characters or fewer.", 400);

    const result = await runTtsFailover(owner, text);
    return ok({ result, status: statusSummary(owner) });
  } catch (err) {
    return handleError(err);
  }
}
