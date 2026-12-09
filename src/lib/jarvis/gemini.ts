import type { TestStatus } from "./geminiStore";

export const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.5-pro",
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-1.5-flash",
  "gemini-1.5-pro",
] as const;

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export type GeminiTestResult = {
  status: TestStatus;
  httpStatus: number | null;
  message: string | null;
  latencyMs: number | null;
  model: string;
  sample: string | null;
};

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const TIMEOUT_MS = 20000;

type ApiError = {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: { reason?: string; "@type"?: string }[];
  };
};

function classify(httpStatus: number, body: ApiError): { status: TestStatus; message: string } {
  const err = body?.error || {};
  const reason = (err.details || []).map((d) => d?.reason || "").join(",");
  const raw = String(err.message || "").trim();
  const msg = raw.length > 300 ? raw.slice(0, 300) + "…" : raw;

  if (httpStatus === 200) return { status: "Connected", message: "" };

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    /API_KEY_INVALID|API key not valid|ACCESS_TOKEN_TYPE_UNSUPPORTED|CREDENTIALS_MISSING|UNAUTHENTICATED/i.test(
      `${reason} ${raw} ${err.status || ""}`,
    )
  ) {
    return { status: "Invalid API Key", message: msg || "Google rejected this key." };
  }

  if (httpStatus === 404 || /NOT_FOUND|is not found|not supported/i.test(`${reason} ${raw}`)) {
    return { status: "Model Not Available", message: msg || "The selected model is not available for this key." };
  }

  if (httpStatus === 429 || /RESOURCE_EXHAUSTED|quota/i.test(`${reason} ${raw}`)) {
    return { status: "Quota Exceeded", message: msg || "The key's quota or rate limit is exhausted." };
  }

  return { status: "Connection Failed", message: msg || `Google returned HTTP ${httpStatus}.` };
}

export async function testGeminiKey(key: string, model: string): Promise<GeminiTestResult> {
  const started = Date.now();
  const url = `${BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Reply with the single word: OK" }] }],
        generationConfig: { maxOutputTokens: 16, temperature: 0 },
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    const latencyMs = Date.now() - started;
    const text = await res.text();
    let json: ApiError & { candidates?: { content?: { parts?: { text?: string }[] } }[] } = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = {};
    }

    if (!res.ok) {
      const verdict = classify(res.status, json);
      return {
        status: verdict.status,
        httpStatus: res.status,
        message: verdict.message,
        latencyMs,
        model,
        sample: null,
      };
    }

    const sample =
      json?.candidates?.[0]?.content?.parts?.map((p) => p?.text || "").join("").trim() || null;
    return {
      status: "Connected",
      httpStatus: res.status,
      message: null,
      latencyMs,
      model,
      sample,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const aborted = (err as { name?: string })?.name === "AbortError";
    return {
      status: aborted ? "Network Error" : "Connection Failed",
      httpStatus: null,
      message: aborted
        ? `Google did not answer within ${Math.round(TIMEOUT_MS / 1000)} seconds.`
        : "Could not reach Google's Gemini API from this server.",
      latencyMs,
      model,
      sample: null,
    };
  } finally {
    clearTimeout(timer);
  }
}
