import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type ConnectionKind = "ai" | "tts";

export type ProviderId =
  | "gemini"
  | "openrouter"
  | "oi"
  | "grok"
  | "custom"
  | "fish"
  | "elevenlabs";

export type ConnectionStatus =
  | "Connected"
  | "Invalid API Key"
  | "Quota Exceeded"
  | "Rate Limited"
  | "Model Not Available"
  | "Network Error"
  | "Connection Failed"
  | "Not tested"
  | "Disabled";

export type StoredConnection = {
  id: string;
  kind: ConnectionKind;
  provider: ProviderId;
  name: string;
  model: string;
  baseUrl: string;
  voiceId: string;
  enc: string;
  enabled: boolean;
  priority: number;
  status: ConnectionStatus;
  lastError: string | null;
  lastTestedAt: string | null;
  httpStatus: number | null;
  latencyMs: number | null;
  cooldownUntil: number | null;
  failures: number;
  createdAt: string;
  updatedAt: string;
};

export type PublicConnection = {
  id: string;
  kind: ConnectionKind;
  provider: ProviderId;
  name: string;
  model: string;
  baseUrl: string;
  voiceId: string;
  masked: string;
  enabled: boolean;
  priority: number;
  status: ConnectionStatus;
  lastError: string | null;
  lastTestedAt: string | null;
  httpStatus: number | null;
  latencyMs: number | null;
  cooldownUntil: number | null;
  failures: number;
  createdAt: string;
  updatedAt: string;
};

export type LogEntry = {
  id: string;
  ts: string;
  kind: ConnectionKind | "system";
  event: string;
  level: "info" | "warn" | "error";
  provider?: string;
  name?: string;
  connectionId?: string;
  status?: string;
  httpStatus?: number | null;
  message: string;
};

type StoreFile = {
  version: number;
  connections: StoredConnection[];
  active: { ai: string | null; tts: string | null };
  logs: LogEntry[];
};

const DATA_DIR = path.join(process.cwd(), "jarvis-ai", "server", ".data");
const KEY_FILE = path.join(DATA_DIR, ".storekey");
const MAX_PER_KIND = 50;
const MAX_LOGS = 120;

function ownerFile(owner: string): string {
  const digest = crypto.createHash("sha256").update(String(owner || "local")).digest("hex").slice(0, 32);
  return path.join(DATA_DIR, "connections-" + digest + ".json");
}

const queues = new Map<string, Promise<unknown>>();
function serial<T>(owner: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(owner) || Promise.resolve();
  const run = prev.then(fn, fn);
  queues.set(owner, run.catch(() => undefined));
  return run;
}

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
}

function secretKey(): Buffer {
  const fromEnv = process.env.JARVIS_STORE_KEY;
  if (fromEnv && /^[0-9a-f]{64}$/i.test(fromEnv)) return Buffer.from(fromEnv, "hex");
  ensureDir();
  if (fs.existsSync(KEY_FILE)) {
    const hex = fs.readFileSync(KEY_FILE, "utf8").trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) return Buffer.from(hex, "hex");
  }
  const fresh = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(KEY_FILE, fresh, { mode: 0o600 });
  return Buffer.from(fresh, "hex");
}

function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secretKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

function decrypt(payload: string): string {
  const [ivB64, tagB64, dataB64] = String(payload).split(":");
  if (!ivB64 || !tagB64 || !dataB64) throw new Error("Stored key is corrupt.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]).toString("utf8");
}

function readStore(owner: string): StoreFile {
  ensureDir();
  try {
    const file = ownerFile(owner);
    if (!fs.existsSync(file)) return { version: 1, connections: [], active: { ai: null, tts: null }, logs: [] };
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!parsed || !Array.isArray(parsed.connections)) {
      return { version: 1, connections: [], active: { ai: null, tts: null }, logs: [] };
    }
    return {
      version: 1,
      connections: parsed.connections.filter((c: unknown) => !!c && typeof c === "object"),
      active: {
        ai: parsed.active && typeof parsed.active.ai === "string" ? parsed.active.ai : null,
        tts: parsed.active && typeof parsed.active.tts === "string" ? parsed.active.tts : null,
      },
      logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, MAX_LOGS) : [],
    };
  } catch {
    return { version: 1, connections: [], active: { ai: null, tts: null }, logs: [] };
  }
}

function writeStore(owner: string, store: StoreFile) {
  ensureDir();
  const file = ownerFile(owner);
  const tmp = file + ".tmp";
  store.logs = store.logs.slice(0, MAX_LOGS);
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
  try {
    fs.chmodSync(file, 0o600);
  } catch {}
}

export function maskKey(key: string): string {
  const value = String(key || "");
  if (value.length <= 8) return "••••••••";
  return value.slice(0, 4) + "••••••••" + value.slice(-4);
}

function publicView(rec: StoredConnection): PublicConnection {
  let masked = "••••••••";
  try {
    masked = maskKey(decrypt(rec.enc));
  } catch {}
  return {
    id: rec.id,
    kind: rec.kind,
    provider: rec.provider,
    name: rec.name,
    model: rec.model,
    baseUrl: rec.baseUrl,
    voiceId: rec.voiceId,
    masked,
    enabled: rec.enabled,
    priority: rec.priority,
    status: rec.status,
    lastError: rec.lastError,
    lastTestedAt: rec.lastTestedAt,
    httpStatus: rec.httpStatus,
    latencyMs: rec.latencyMs,
    cooldownUntil: rec.cooldownUntil,
    failures: rec.failures,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

export function sanitizeMessage(message: unknown, secret?: string): string {
  let text = String(message == null ? "" : message).replace(/\s+/g, " ").trim();
  if (secret && secret.length >= 6) text = text.split(secret).join(maskKey(secret));
  text = text.replace(/\b(sk-[A-Za-z0-9_-]{6,}|AIza[A-Za-z0-9_-]{6,})\b/g, "••••••••");
  return text.slice(0, 300);
}

export function listConnections(owner: string, kind?: ConnectionKind): PublicConnection[] {
  const store = readStore(owner);
  return store.connections
    .filter((c) => (kind ? c.kind === kind : true))
    .sort((a, b) => a.priority - b.priority || a.createdAt.localeCompare(b.createdAt))
    .map(publicView);
}

export function listLogs(owner: string): LogEntry[] {
  return readStore(owner).logs.slice(0, MAX_LOGS);
}

export function getActive(owner: string): { ai: string | null; tts: string | null } {
  return readStore(owner).active;
}

export async function addConnection(
  owner: string,
  input: {
    kind: ConnectionKind;
    provider: ProviderId;
    name: string;
    model: string;
    baseUrl: string;
    voiceId: string;
    key: string;
  },
): Promise<PublicConnection> {
  return serial(owner, async () => {
    const store = readStore(owner);
    const sameKind = store.connections.filter((c) => c.kind === input.kind);
    if (sameKind.length >= MAX_PER_KIND) {
      throw {
        code: "LIMIT",
        message: `This account already has ${MAX_PER_KIND} ${input.kind === "ai" ? "AI" : "voice"} connections. Remove one first.`,
        status: 400,
      };
    }
    const now = new Date().toISOString();
    const rec: StoredConnection = {
      id: crypto.randomUUID(),
      kind: input.kind,
      provider: input.provider,
      name: input.name,
      model: input.model,
      baseUrl: input.baseUrl,
      voiceId: input.voiceId,
      enc: encrypt(input.key),
      enabled: false,
      priority: sameKind.length ? Math.max(...sameKind.map((c) => c.priority)) + 1 : 0,
      status: "Not tested",
      lastError: null,
      lastTestedAt: null,
      httpStatus: null,
      latencyMs: null,
      cooldownUntil: null,
      failures: 0,
      createdAt: now,
      updatedAt: now,
    };
    store.connections.push(rec);
    store.logs.unshift(logEntry({ kind: input.kind, event: "connection.added", level: "info", provider: input.provider, name: input.name, connectionId: rec.id, message: "Connection saved (not yet active)." }));
    writeStore(owner, store);
    return publicView(rec);
  });
}

export async function updateConnection(
  owner: string,
  id: string,
  patch: Partial<{
    name: string;
    model: string;
    baseUrl: string;
    voiceId: string;
    key: string;
    enabled: boolean;
    status: ConnectionStatus;
    lastError: string | null;
    lastTestedAt: string | null;
    httpStatus: number | null;
    latencyMs: number | null;
    cooldownUntil: number | null;
    failures: number;
  }>,
): Promise<PublicConnection | null> {
  return serial(owner, async () => {
    const store = readStore(owner);
    const rec = store.connections.find((c) => c.id === id);
    if (!rec) return null;
    if (patch.name !== undefined) rec.name = patch.name;
    if (patch.model !== undefined) rec.model = patch.model;
    if (patch.baseUrl !== undefined) rec.baseUrl = patch.baseUrl;
    if (patch.voiceId !== undefined) rec.voiceId = patch.voiceId;
    if (patch.key) rec.enc = encrypt(patch.key);
    if (patch.enabled !== undefined) rec.enabled = patch.enabled;
    if (patch.status !== undefined) rec.status = patch.status;
    if (patch.lastError !== undefined) rec.lastError = patch.lastError;
    if (patch.lastTestedAt !== undefined) rec.lastTestedAt = patch.lastTestedAt;
    if (patch.httpStatus !== undefined) rec.httpStatus = patch.httpStatus;
    if (patch.latencyMs !== undefined) rec.latencyMs = patch.latencyMs;
    if (patch.cooldownUntil !== undefined) rec.cooldownUntil = patch.cooldownUntil;
    if (patch.failures !== undefined) rec.failures = patch.failures;
    rec.updatedAt = new Date().toISOString();
    writeStore(owner, store);
    return publicView(rec);
  });
}

export async function deleteConnection(owner: string, id: string): Promise<boolean> {
  return serial(owner, async () => {
    const store = readStore(owner);
    const before = store.connections.length;
    const rec = store.connections.find((c) => c.id === id);
    store.connections = store.connections.filter((c) => c.id !== id);
    if (store.connections.length === before) return false;
    if (store.active.ai === id) store.active.ai = null;
    if (store.active.tts === id) store.active.tts = null;
    store.logs.unshift(logEntry({ kind: rec ? rec.kind : "system", event: "connection.deleted", level: "info", provider: rec?.provider, name: rec?.name, connectionId: id, message: "Connection removed." }));
    writeStore(owner, store);
    return true;
  });
}

export async function reorderConnections(owner: string, kind: ConnectionKind, ids: string[]): Promise<PublicConnection[]> {
  return serial(owner, async () => {
    const store = readStore(owner);
    const scoped = store.connections.filter((c) => c.kind === kind);
    const known = new Set(scoped.map((c) => c.id));
    const ordered = ids.filter((id) => known.has(id));
    for (const c of scoped) if (!ordered.includes(c.id)) ordered.push(c.id);
    ordered.forEach((id, index) => {
      const rec = store.connections.find((c) => c.id === id);
      if (rec) {
        rec.priority = index;
        rec.updatedAt = new Date().toISOString();
      }
    });
    writeStore(owner, store);
    return store.connections
      .filter((c) => c.kind === kind)
      .sort((a, b) => a.priority - b.priority)
      .map(publicView);
  });
}

export function getConnectionSecret(
  owner: string,
  id: string,
): { connection: StoredConnection; key: string } | null {
  const store = readStore(owner);
  const rec = store.connections.find((c) => c.id === id);
  if (!rec) return null;
  try {
    return { connection: rec, key: decrypt(rec.enc) };
  } catch {
    return null;
  }
}

export function getConnection(owner: string, id: string): StoredConnection | null {
  return readStore(owner).connections.find((c) => c.id === id) || null;
}

export function logEntry(input: Omit<LogEntry, "id" | "ts">): LogEntry {
  return {
    id: crypto.randomUUID(),
    ts: new Date().toISOString(),
    ...input,
    message: sanitizeMessage(input.message),
  };
}

export async function appendLog(owner: string, entry: LogEntry): Promise<void> {
  await serial(owner, async () => {
    const store = readStore(owner);
    store.logs.unshift(entry);
    writeStore(owner, store);
  });
}

export async function recordTestResult(
  owner: string,
  id: string,
  result: {
    status: ConnectionStatus;
    message: string | null;
    httpStatus: number | null;
    latencyMs: number | null;
  },
  secret?: string,
): Promise<PublicConnection | null> {
  return serial(owner, async () => {
    const store = readStore(owner);
    const rec = store.connections.find((c) => c.id === id);
    if (!rec) return null;
    const ok = result.status === "Connected";
    rec.status = result.status;
    rec.lastError = result.message ? sanitizeMessage(result.message, secret) : null;
    rec.lastTestedAt = new Date().toISOString();
    rec.httpStatus = result.httpStatus;
    rec.latencyMs = result.latencyMs;
    rec.enabled = ok;
    rec.cooldownUntil = ok ? null : rec.cooldownUntil;
    if (ok) {
      rec.failures = 0;
      store.active[rec.kind] = rec.id;
    }
    rec.updatedAt = new Date().toISOString();
    store.logs.unshift(
      logEntry({
        kind: rec.kind,
        event: ok ? "connection.test.passed" : "connection.test.failed",
        level: ok ? "info" : "warn",
        provider: rec.provider,
        name: rec.name,
        connectionId: rec.id,
        status: result.status,
        httpStatus: result.httpStatus,
        message: result.message || result.status,
      }),
    );
    writeStore(owner, store);
    return publicView(rec);
  });
}

export async function recordSuccess(owner: string, id: string, provider: string, name: string, kind: ConnectionKind): Promise<void> {
  await serial(owner, async () => {
    const store = readStore(owner);
    const rec = store.connections.find((c) => c.id === id);
    if (!rec) return;
    rec.status = "Connected";
    rec.lastError = null;
    rec.lastTestedAt = new Date().toISOString();
    rec.cooldownUntil = null;
    rec.failures = 0;
    rec.enabled = true;
    rec.updatedAt = new Date().toISOString();
    store.active[kind] = id;
    store.logs.unshift(logEntry({ kind, event: "failover.success", level: "info", provider, name, connectionId: id, status: "Connected", message: "Request succeeded through this connection." }));
    writeStore(owner, store);
  });
}

export async function recordFailure(
  owner: string,
  id: string,
  input: {
    status: ConnectionStatus;
    message: string;
    httpStatus?: number | null;
    cooldownMs: number;
    secret?: string;
  },
): Promise<void> {
  await serial(owner, async () => {
    const store = readStore(owner);
    const rec = store.connections.find((c) => c.id === id);
    if (!rec) return;
    rec.status = input.status;
    rec.lastError = sanitizeMessage(input.message, input.secret);
    rec.lastTestedAt = new Date().toISOString();
    rec.httpStatus = input.httpStatus ?? null;
    rec.failures = (rec.failures || 0) + 1;
    rec.cooldownUntil = input.cooldownMs > 0 ? Date.now() + input.cooldownMs : null;
    rec.updatedAt = new Date().toISOString();
    if (store.active[rec.kind] === id && (input.status === "Invalid API Key" || input.status === "Quota Exceeded")) {
      store.active[rec.kind] = null;
    }
    store.logs.unshift(
      logEntry({
        kind: rec.kind,
        event: "failover.failed",
        level: input.status === "Invalid API Key" ? "error" : "warn",
        provider: rec.provider,
        name: rec.name,
        connectionId: rec.id,
        status: input.status,
        httpStatus: input.httpStatus ?? null,
        message: input.message,
      }),
    );
    writeStore(owner, store);
  });
}

export async function setActive(owner: string, kind: ConnectionKind, id: string | null): Promise<void> {
  await serial(owner, async () => {
    const store = readStore(owner);
    store.active[kind] = id;
    writeStore(owner, store);
  });
}

export function priorityList(owner: string, kind: ConnectionKind): PublicConnection[] {
  return listConnections(owner, kind);
}
