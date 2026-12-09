import type { ConnectionKind, ConnectionStatus, ProviderId } from "./connectionsStore";
import { maskKey, sanitizeMessage } from "./connectionsStore";

export type ProviderDef = {
  id: ProviderId;
  kind: ConnectionKind;
  label: string;
  defaultModel: string;
  defaultBase: string;
  needsBase?: boolean;
  keyHint: string;
  voiceHint?: string;
};

export const PROVIDER_CATALOG: Record<ConnectionKind, ProviderDef[]> = {
  ai: [
    { id: "gemini", kind: "ai", label: "Google Gemini", defaultModel: "gemini-2.5-flash", defaultBase: "https://generativelanguage.googleapis.com", keyHint: "AIza…" },
    { id: "openrouter", kind: "ai", label: "OpenRouter", defaultModel: "openai/gpt-4o-mini", defaultBase: "https://openrouter.ai/api/v1", keyHint: "sk-or-v1-…" },
    { id: "oi", kind: "ai", label: "[OI]", defaultModel: "gpt-4o-mini", defaultBase: "https://api.openai.com/v1", keyHint: "sk-…" },
    { id: "grok", kind: "ai", label: "Grok (xAI)", defaultModel: "grok-2-latest", defaultBase: "https://api.x.ai/v1", keyHint: "xai-…" },
    { id: "custom", kind: "ai", label: "Other compatible", defaultModel: "gpt-4o-mini", defaultBase: "", needsBase: true, keyHint: "API key" },
  ],
  tts: [
    { id: "fish", kind: "tts", label: "Fish Audio", defaultModel: "s3-pro-free", defaultBase: "https://api.fish.audio", keyHint: "Fish Audio key", voiceHint: "Reference / voice id (optional)" },
    { id: "elevenlabs", kind: "tts", label: "ElevenLabs", defaultModel: "eleven_multilingual_v2", defaultBase: "https://api.elevenlabs.io", keyHint: "xi-api-key", voiceHint: "Voice id (optional, default Rachel)" },
  ],
};

export function providerDef(kind: ConnectionKind, id: string): ProviderDef | null {
  return PROVIDER_CATALOG[kind].find((p) => p.id === id) || null;
}

export type TestResult = {
  status: ConnectionStatus;
  httpStatus: number | null;
  message: string | null;
  latencyMs: number | null;
  model: string | null;
  sample: string | null;
};

const DEFAULT_TIMEOUT = 20000;

function classify(httpStatus: number, raw: string, provider: string): { status: ConnectionStatus; message: string } {
  const text = String(raw || "").trim();
  const msg = text.length > 300 ? text.slice(0, 300) + "…" : text;
  if (httpStatus === 200) return { status: "Connected", message: "" };
  if (httpStatus === 401 || httpStatus === 403 || /invalid.*(api.?key|token)|(api.?key|key).{0,12}not valid|unauthorized|authentication|api_key_invalid|incorrect api key/i.test(text)) {
    return { status: "Invalid API Key", message: msg || `${provider} rejected this key.` };
  }
  if (httpStatus === 402 || httpStatus === 429 || /quota|insufficient|credit|billing|resource_exhausted/i.test(text)) {
    if (/rate.?limit|too many requests|try again/i.test(text) && !/quota|credit|billing/i.test(text)) {
      return { status: "Rate Limited", message: msg || "Rate limit reached." };
    }
    return { status: "Quota Exceeded", message: msg || "Quota or credit is exhausted." };
  }
  if (httpStatus === 404 || /model.*(not found|not available|does not exist|unsupported)|no such model/i.test(text)) {
    return { status: "Model Not Available", message: msg || "The selected model is not available for this key." };
  }
  return { status: "Connection Failed", message: msg || `${provider} returned HTTP ${httpStatus}.` };
}

function extractError(text: string): string {
  try {
    const json = JSON.parse(text);
    const e = json?.error;
    if (typeof e === "string") return e;
    if (e && typeof e.message === "string") return e.message;
    if (typeof json?.message === "string") return json.message;
    if (typeof json?.detail === "string") return json.detail;
  } catch {}
  return text;
}

async function requestText(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT,
): Promise<{ httpStatus: number; ok: boolean; text: string; latencyMs: number }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
    const text = await res.text();
    return { httpStatus: res.status, ok: res.ok, text, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

function networkResult(started: number, err: unknown): TestResult {
  const aborted = (err as { name?: string })?.name === "AbortError";
  return {
    status: aborted ? "Network Error" : "Connection Failed",
    httpStatus: null,
    message: aborted ? "The provider did not answer before the timeout." : "Could not reach the provider from this server.",
    latencyMs: Date.now() - started,
    model: null,
    sample: null,
  };
}

function openAiEndpoint(baseUrl: string, fallback: string): string {
  const base = String(baseUrl || fallback || "").trim().replace(/\/+$/, "");
  if (!base) throw new Error("A Base URL is required for this provider.");
  if (/\/chat\/completions$/i.test(base)) return base;
  return base + "/chat/completions";
}

function openAiHeaders(key: string): Record<string, string> {
  return {
    "content-type": "application/json",
    authorization: "Bearer " + key,
    "http-referer": "https://jarvis.local",
    "x-title": "JARVIS AI",
  };
}

export async function testAiConnection(input: {
  provider: ProviderId;
  key: string;
  model: string;
  baseUrl: string;
}): Promise<TestResult> {
  const def = providerDef("ai", input.provider);
  if (!def) return { status: "Connection Failed", httpStatus: null, message: "Unknown AI provider.", latencyMs: null, model: null, sample: null };
  const model = input.model || def.defaultModel;
  const started = Date.now();
  try {
    if (input.provider === "gemini") {
      const base = (input.baseUrl || def.defaultBase).replace(/\/+$/, "");
      const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const r = await requestText(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": input.key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: "Reply with the single word: OK" }] }],
          generationConfig: { maxOutputTokens: 16, temperature: 0 },
        }),
      });
      if (!r.ok) {
        const v = classify(r.httpStatus, extractError(r.text), def.label);
        return { status: v.status, httpStatus: r.httpStatus, message: sanitizeMessage(v.message, input.key), latencyMs: r.latencyMs, model, sample: null };
      }
      let sample: string | null = null;
      try {
        const json = JSON.parse(r.text);
        sample = (json?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p?.text || "").join("").trim() || null;
      } catch {}
      return { status: "Connected", httpStatus: r.httpStatus, message: null, latencyMs: r.latencyMs, model, sample };
    }

    const fallback = def.defaultBase;
    const url = openAiEndpoint(input.baseUrl, fallback);
    const r = await requestText(url, {
      method: "POST",
      headers: openAiHeaders(input.key),
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply with the single word: OK" }],
        temperature: 0,
        max_tokens: 8,
      }),
    });
    if (!r.ok) {
      const v = classify(r.httpStatus, extractError(r.text), def.label);
      return { status: v.status, httpStatus: r.httpStatus, message: sanitizeMessage(v.message, input.key), latencyMs: r.latencyMs, model, sample: null };
    }
    let sample: string | null = null;
    try {
      const json = JSON.parse(r.text);
      const content = json?.choices?.[0]?.message?.content;
      sample = typeof content === "string" ? content.trim().slice(0, 120) : null;
    } catch {}
    return { status: "Connected", httpStatus: r.httpStatus, message: null, latencyMs: r.latencyMs, model, sample };
  } catch (err) {
    const out = networkResult(started, err);
    return { ...out, message: sanitizeMessage(out.message, input.key), model };
  }
}

export async function chatWithAiConnection(input: {
  provider: ProviderId;
  key: string;
  model: string;
  baseUrl: string;
  messages: { role: "user" | "assistant"; text: string }[];
  system?: string;
  timeoutMs?: number;
}): Promise<{ text: string; model: string; httpStatus: number; latencyMs: number }> {
  const def = providerDef("ai", input.provider);
  if (!def) throw { status: "Connection Failed", message: "Unknown AI provider.", httpStatus: null };
  const model = input.model || def.defaultModel;
  const started = Date.now();
  try {
    if (input.provider === "gemini") {
      const base = (input.baseUrl || def.defaultBase).replace(/\/+$/, "");
      const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const contents = input.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text }] }));
      const body: Record<string, unknown> = { contents, generationConfig: { temperature: 0.4, maxOutputTokens: 1024 } };
      if (input.system) body.systemInstruction = { parts: [{ text: input.system }] };
      const r = await requestText(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": input.key },
        body: JSON.stringify(body),
      }, input.timeoutMs || DEFAULT_TIMEOUT);
      if (!r.ok) {
        const v = classify(r.httpStatus, extractError(r.text), def.label);
        throw { status: v.status, message: sanitizeMessage(v.message, input.key), httpStatus: r.httpStatus };
      }
      let text = "";
      try {
        const json = JSON.parse(r.text);
        text = (json?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p?.text || "").join("").trim();
      } catch {}
      if (!text) throw { status: "Connection Failed", message: "Gemini returned no text.", httpStatus: r.httpStatus };
      return { text, model, httpStatus: r.httpStatus, latencyMs: r.latencyMs };
    }

    const url = openAiEndpoint(input.baseUrl, def.defaultBase);
    const messages: { role: string; content: string }[] = [];
    if (input.system) messages.push({ role: "system", content: input.system });
    for (const m of input.messages) messages.push({ role: m.role, content: m.text });
    const r = await requestText(url, {
      method: "POST",
      headers: openAiHeaders(input.key),
      body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 1024 }),
    }, input.timeoutMs || DEFAULT_TIMEOUT);
    if (!r.ok) {
      const v = classify(r.httpStatus, extractError(r.text), def.label);
      throw { status: v.status, message: sanitizeMessage(v.message, input.key), httpStatus: r.httpStatus };
    }
    let text = "";
    try {
      const json = JSON.parse(r.text);
      const content = json?.choices?.[0]?.message?.content;
      text = typeof content === "string" ? content.trim() : "";
    } catch {}
    if (!text) throw { status: "Connection Failed", message: `${def.label} returned no text.`, httpStatus: r.httpStatus };
    return { text, model, httpStatus: r.httpStatus, latencyMs: r.latencyMs };
  } catch (err) {
    if (err && typeof err === "object" && "status" in err) throw err;
    const aborted = (err as { name?: string })?.name === "AbortError";
    throw {
      status: aborted ? "Network Error" : "Connection Failed",
      message: aborted ? "The provider did not answer before the timeout." : "Could not reach the provider.",
      httpStatus: null,
    };
  }
}

export async function testTtsConnection(input: {
  provider: ProviderId;
  key: string;
  baseUrl: string;
}): Promise<TestResult> {
  const def = providerDef("tts", input.provider);
  if (!def) return { status: "Connection Failed", httpStatus: null, message: "Unknown voice provider.", latencyMs: null, model: null, sample: null };
  const started = Date.now();
  try {
    const base = (input.baseUrl || def.defaultBase).replace(/\/+$/, "");
    const url = input.provider === "fish" ? `${base}/apikey/self` : `${base}/v1/user`;
    const headers: Record<string, string> = input.provider === "fish" ? { authorization: "Bearer " + input.key } : { "xi-api-key": input.key };
    const r = await requestText(url, { method: "GET", headers });
    if (!r.ok) {
      const v = classify(r.httpStatus, extractError(r.text), def.label);
      return { status: v.status, httpStatus: r.httpStatus, message: sanitizeMessage(v.message, input.key), latencyMs: r.latencyMs, model: null, sample: null };
    }
    return { status: "Connected", httpStatus: r.httpStatus, message: null, latencyMs: r.latencyMs, model: null, sample: null };
  } catch (err) {
    const out = networkResult(started, err);
    return { ...out, message: sanitizeMessage(out.message, input.key) };
  }
}

export async function synthesizeTts(input: {
  provider: ProviderId;
  key: string;
  baseUrl: string;
  model: string;
  voiceId: string;
  text: string;
}): Promise<{ audioBase64: string; mime: string; provider: string }> {
  const def = providerDef("tts", input.provider);
  if (!def) throw { status: "Connection Failed", message: "Unknown voice provider.", httpStatus: null };
  const base = (input.baseUrl || def.defaultBase).replace(/\/+$/, "");
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    let url: string;
    let headers: Record<string, string>;
    let body: Record<string, unknown>;
    if (input.provider === "fish") {
      url = `${base}/v1/tts`;
      headers = { "content-type": "application/json", authorization: "Bearer " + input.key, model: input.model || "s3-pro-free" };
      body = { text: input.text, format: "mp3", mp3_bitrate: 128 };
      if (input.voiceId) body.reference_id = input.voiceId;
    } else {
      const voice = input.voiceId || "21m00Tcm4TlvDq8ikWAM";
      url = `${base}/v1/text-to-speech/${encodeURIComponent(voice)}`;
      headers = { "content-type": "application/json", "xi-api-key": input.key, accept: "audio/mpeg" };
      body = { text: input.text, model_id: input.model || "eleven_multilingual_v2", voice_settings: { stability: 0.5, similarity_boost: 0.75 } };
    }
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal, cache: "no-store" });
    const type = res.headers.get("content-type") || "";
    if (!res.ok) {
      const raw = await res.text();
      const v = classify(res.status, extractError(raw), def.label);
      throw { status: v.status, message: sanitizeMessage(v.message, input.key), httpStatus: res.status };
    }
    if (/application\/json/i.test(type)) {
      const raw = await res.text();
      throw { status: "Connection Failed", message: sanitizeMessage(extractError(raw), input.key), httpStatus: res.status };
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    if (!buffer.length) throw { status: "Connection Failed", message: "The provider returned empty audio.", httpStatus: res.status };
    return { audioBase64: buffer.toString("base64"), mime: /audio\/(mpeg|mp3)/i.test(type) ? "audio/mpeg" : type || "audio/mpeg", provider: input.provider };
  } catch (err) {
    if (err && typeof err === "object" && "status" in err) throw err;
    const aborted = (err as { name?: string })?.name === "AbortError";
    throw {
      status: aborted ? "Network Error" : "Connection Failed",
      message: aborted ? "The voice provider did not answer before the timeout." : "Could not reach the voice provider.",
      httpStatus: null,
      latencyMs: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function maskSecret(key: string): string {
  return maskKey(key);
}
