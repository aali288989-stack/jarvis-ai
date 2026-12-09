import { GEMINI_MODELS } from "@/lib/jarvis/gemini";
import { addKey, listKeys } from "@/lib/jarvis/geminiStore";
import { cleanKey, cleanModel, cleanName, handleError, ok, readJson } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const keys = await listKeys();
    return ok({ keys, models: GEMINI_MODELS, count: keys.length });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const name = cleanName(body.name);
    const model = cleanModel(body.model);
    const key = cleanKey(body.key);
    const entry = await addKey({ name, model, key });
    return ok({ entry, count: (await listKeys()).length });
  } catch (err) {
    return handleError(err);
  }
}
