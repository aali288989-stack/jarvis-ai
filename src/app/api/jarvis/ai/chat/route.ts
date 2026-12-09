import { runAiFailover, statusSummary } from "@/lib/jarvis/failover";
import { fail, handleError, ok, rateLimit, readJson } from "@/lib/jarvis/http";
import { ownerFromRequest } from "@/lib/jarvis/owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Msg = { role: "user" | "assistant"; text: string };

function cleanMessages(value: unknown): Msg[] {
  if (!Array.isArray(value) || !value.length) {
    throw { code: "VALIDATION", message: "messages must be a non-empty array.", status: 400 };
  }
  if (value.length > 20) {
    throw { code: "VALIDATION", message: "Too many messages (max 20).", status: 400 };
  }
  const out: Msg[] = [];
  let total = 0;
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;
    const role = rec.role === "assistant" ? "assistant" : "user";
    const text = typeof rec.text === "string" ? rec.text.trim() : "";
    if (!text) continue;
    if (text.length > 4000) {
      throw { code: "VALIDATION", message: "Each message must be 4000 characters or fewer.", status: 400 };
    }
    total += text.length;
    out.push({ role, text });
  }
  if (!out.length) throw { code: "VALIDATION", message: "No usable messages were provided.", status: 400 };
  if (total > 12000) throw { code: "VALIDATION", message: "Conversation is too long (max 12000 characters).", status: 400 };
  return out;
}

export async function POST(req: Request) {
  try {
    rateLimit(req, "jarvis-ai-chat", 30, 60_000);
    const owner = ownerFromRequest(req).id;
    const body = await readJson(req);
    const messages = cleanMessages(body.messages);
    const system = typeof body.system === "string" ? body.system.slice(0, 2000) : undefined;

    const result = await runAiFailover(owner, messages, system);
    if (!result.ok && !result.attempts.length) {
      return fail("NO_PROVIDER", result.error || "No AI connection is configured.", 503);
    }
    return ok({ result, status: statusSummary(owner) });
  } catch (err) {
    return handleError(err);
  }
}
