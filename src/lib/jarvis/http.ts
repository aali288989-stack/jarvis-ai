import { GEMINI_MODELS } from "./gemini";

export type ApiError = { code: string; message: string; status?: number };

export function fail(code: string, message: string, status = 400) {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

export function ok(data: Record<string, unknown>) {
  return Response.json({ ok: true, ...data }, { headers: { "cache-control": "no-store" } });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("bad");
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw { code: "BAD_JSON", message: "Request body must be a JSON object.", status: 400 } as ApiError;
  }
}

export function cleanName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length < 1 || name.length > 60) {
    throw { code: "VALIDATION", message: "API Name must be 1–60 characters.", status: 400 } as ApiError;
  }
  return name;
}

export function cleanModel(value: unknown): string {
  const model = typeof value === "string" ? value.trim() : "";
  if (!(GEMINI_MODELS as readonly string[]).includes(model)) {
    throw {
      code: "VALIDATION",
      message: `Model must be one of: ${GEMINI_MODELS.join(", ")}.`,
      status: 400,
    } as ApiError;
  }
  return model;
}

export function cleanKey(value: unknown): string {
  const key = typeof value === "string" ? value.trim() : "";
  if (key.length < 8 || key.length > 400 || /\s/.test(key)) {
    throw {
      code: "VALIDATION",
      message: "API Key must be a single value between 8 and 400 characters with no spaces.",
      status: 400,
    } as ApiError;
  }
  return key;
}

const hits = new Map<string, { count: number; reset: number }>();

export function rateLimit(req: Request, bucket: string, max = 20, windowMs = 60_000): void {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "local";
  const now = Date.now();
  const id = `${bucket}:${ip}`;
  const entry = hits.get(id);
  if (!entry || entry.reset < now) {
    hits.set(id, { count: 1, reset: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count > max) {
    throw {
      code: "RATE_LIMIT",
      message: "Too many attempts. Wait a minute and try again.",
      status: 429,
    } as ApiError;
  }
}

export function handleError(err: unknown): Response {
  const e = err as ApiError;
  if (e && typeof e.code === "string" && typeof e.message === "string") {
    return fail(e.code, e.message, e.status && e.status >= 400 ? e.status : 400);
  }
  console.error("[jarvis-api]", e);
  return fail("INTERNAL", "Internal server error.", 500);
}
