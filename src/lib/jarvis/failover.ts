import {
  type ConnectionKind,
  type ConnectionStatus,
  type PublicConnection,
  getConnectionSecret,
  listConnections,
  recordFailure,
  recordSuccess,
  recordTestResult,
} from "./connectionsStore";
import {
  PROVIDER_CATALOG,
  chatWithAiConnection,
  providerDef,
  synthesizeTts,
  testAiConnection,
  testTtsConnection,
  type TestResult,
} from "./providerRuntime";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function cooldownFor(status: ConnectionStatus, failures: number): number {
  if (status === "Invalid API Key") return 24 * HOUR;
  if (status === "Quota Exceeded") return 10 * MINUTE;
  if (status === "Rate Limited") return 2 * MINUTE;
  if (status === "Model Not Available") return 30 * MINUTE;
  const backoff = Math.min(10 * MINUTE, 30_000 * Math.pow(2, Math.min(failures, 4)));
  return backoff;
}

export function isCoolingDown(c: PublicConnection, now = Date.now()): boolean {
  return !!(c.cooldownUntil && c.cooldownUntil > now);
}

export type ActiveInfo = {
  id: string;
  name: string;
  provider: string;
  providerLabel: string;
} | null;

function activeInfo(owner: string, kind: ConnectionKind): ActiveInfo {
  const list = listConnections(owner, kind);
  const active = list.find((c) => c.enabled && c.status === "Connected") || list.find((c) => c.enabled);
  if (!active) return null;
  const def = providerDef(kind, active.provider);
  return { id: active.id, name: active.name, provider: active.provider, providerLabel: def ? def.label : active.provider };
}

export function statusSummary(owner: string) {
  const build = (kind: ConnectionKind) => {
    const list = listConnections(owner, kind);
    const enabled = list.filter((c) => c.enabled);
    const connected = enabled.filter((c) => c.status === "Connected");
    const cooling = enabled.filter((c) => isCoolingDown(c));
    const active = activeInfo(owner, kind);
    return {
      total: list.length,
      enabled: enabled.length,
      connected: connected.length,
      coolingDown: cooling.length,
      active,
      activeProvider: active ? active.providerLabel : null,
      lastError: enabled.find((c) => c.lastError)?.lastError || null,
      connections: list,
    };
  };
  return {
    ai: build("ai"),
    tts: build("tts"),
    providers: PROVIDER_CATALOG,
    checkedAt: new Date().toISOString(),
  };
}

export async function testConnection(
  owner: string,
  id: string,
  overrides?: { key?: string; model?: string; baseUrl?: string; voiceId?: string },
): Promise<{ result: TestResult; connection: PublicConnection | null } | null> {
  const found = getConnectionSecret(owner, id);
  if (!found) return null;
  const rec = found.connection;
  const key = overrides?.key || found.key;
  const model = overrides?.model ?? rec.model;
  const baseUrl = overrides?.baseUrl ?? rec.baseUrl;
  const result =
    rec.kind === "ai"
      ? await testAiConnection({ provider: rec.provider, key, model, baseUrl })
      : await testTtsConnection({ provider: rec.provider, key, baseUrl });
  const connection = await recordTestResult(owner, id, result, key);
  return { result, connection };
}

export async function testAll(owner: string, kind: ConnectionKind) {
  const list = listConnections(owner, kind);
  const results: { id: string; name: string; provider: string; result: TestResult | null; error?: string }[] = [];
  for (const c of list) {
    try {
      const out = await testConnection(owner, c.id);
      results.push({
        id: c.id,
        name: c.name,
        provider: providerDef(kind, c.provider)?.label || c.provider,
        result: out ? out.result : null,
      });
    } catch (err) {
      results.push({ id: c.id, name: c.name, provider: c.provider, result: null, error: String((err as { message?: string })?.message || "Test failed.") });
    }
  }
  return { kind, results, status: statusSummary(owner) };
}

export type AiFailoverResult = {
  ok: boolean;
  text?: string;
  provider?: string;
  providerLabel?: string;
  name?: string;
  connectionId?: string;
  model?: string;
  latencyMs?: number;
  attempts: { id: string; name: string; provider: string; outcome: string; status?: string; httpStatus?: number | null }[];
  error?: string;
};

export async function runAiFailover(
  owner: string,
  messages: { role: "user" | "assistant"; text: string }[],
  system?: string,
): Promise<AiFailoverResult> {
  const list = listConnections(owner, "ai");
  const attempts: AiFailoverResult["attempts"] = [];
  const enabled = list.filter((c) => c.enabled);
  if (!enabled.length) {
    return { ok: false, attempts, error: "No AI connection is enabled. Add and test an API key in Settings." };
  }
  for (const c of list) {
    if (!c.enabled) continue;
    if (isCoolingDown(c)) {
      attempts.push({ id: c.id, name: c.name, provider: c.provider, outcome: "skipped-cooldown", status: c.status, httpStatus: c.httpStatus });
      continue;
    }
    const found = getConnectionSecret(owner, c.id);
    if (!found) {
      attempts.push({ id: c.id, name: c.name, provider: c.provider, outcome: "skipped-unreadable" });
      continue;
    }
    try {
      const out = await chatWithAiConnection({
        provider: c.provider,
        key: found.key,
        model: c.model,
        baseUrl: c.baseUrl,
        messages,
        system,
      });
      await recordSuccess(owner, c.id, c.provider, c.name, "ai");
      return {
        ok: true,
        text: out.text,
        provider: c.provider,
        providerLabel: providerDef("ai", c.provider)?.label || c.provider,
        name: c.name,
        connectionId: c.id,
        model: out.model,
        latencyMs: out.latencyMs,
        attempts,
      };
    } catch (err) {
      const e = err as { status?: ConnectionStatus; message?: string; httpStatus?: number | null };
      const status: ConnectionStatus = e.status || "Connection Failed";
      const message = e.message || "Provider request failed.";
      const cooldownMs = cooldownFor(status, c.failures);
      await recordFailure(owner, c.id, { status, message, httpStatus: e.httpStatus ?? null, cooldownMs, secret: found.key });
      attempts.push({ id: c.id, name: c.name, provider: c.provider, outcome: "failed", status, httpStatus: e.httpStatus ?? null });
    }
  }
  const anyCooling = enabled.some((c) => isCoolingDown(c));
  return {
    ok: false,
    attempts,
    error: anyCooling
      ? "Every AI connection failed or is cooling down after an error. Try again after the cooldown."
      : "All enabled AI connections failed. Check the connection status and logs in Settings.",
  };
}

export type TtsFailoverResult = {
  ok: boolean;
  audioBase64?: string;
  mime?: string;
  provider?: string;
  providerLabel?: string;
  name?: string;
  connectionId?: string;
  attempts: { id: string; name: string; provider: string; outcome: string; status?: string }[];
  fallback?: "browser";
  error?: string;
};

export async function runTtsFailover(owner: string, text: string): Promise<TtsFailoverResult> {
  const list = listConnections(owner, "tts");
  const attempts: TtsFailoverResult["attempts"] = [];
  const enabled = list.filter((c) => c.enabled);
  if (!enabled.length) {
    return { ok: false, attempts, fallback: "browser", error: "No voice provider is enabled. Using browser speech synthesis." };
  }
  for (const c of list) {
    if (!c.enabled) continue;
    if (isCoolingDown(c)) {
      attempts.push({ id: c.id, name: c.name, provider: c.provider, outcome: "skipped-cooldown", status: c.status });
      continue;
    }
    const found = getConnectionSecret(owner, c.id);
    if (!found) {
      attempts.push({ id: c.id, name: c.name, provider: c.provider, outcome: "skipped-unreadable" });
      continue;
    }
    try {
      const out = await synthesizeTts({
        provider: c.provider,
        key: found.key,
        baseUrl: c.baseUrl,
        model: c.model,
        voiceId: c.voiceId,
        text,
      });
      await recordSuccess(owner, c.id, c.provider, c.name, "tts");
      return {
        ok: true,
        audioBase64: out.audioBase64,
        mime: out.mime,
        provider: c.provider,
        providerLabel: providerDef("tts", c.provider)?.label || c.provider,
        name: c.name,
        connectionId: c.id,
        attempts,
      };
    } catch (err) {
      const e = err as { status?: ConnectionStatus; message?: string; httpStatus?: number | null };
      const status: ConnectionStatus = e.status || "Connection Failed";
      const message = e.message || "Voice request failed.";
      await recordFailure(owner, c.id, { status, message, httpStatus: e.httpStatus ?? null, cooldownMs: cooldownFor(status, c.failures), secret: found.key });
      attempts.push({ id: c.id, name: c.name, provider: c.provider, outcome: "failed", status });
    }
  }
  return {
    ok: false,
    attempts,
    fallback: "browser",
    error: "All enabled voice providers failed. Falling back to the device voice.",
  };
}
