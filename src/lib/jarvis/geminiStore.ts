import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type TestStatus =
  | "Connected"
  | "Invalid API Key"
  | "Model Not Available"
  | "Quota Exceeded"
  | "Network Error"
  | "Connection Failed";

export type StoredKey = {
  id: string;
  name: string;
  model: string;
  enc: string;
  createdAt: string;
  updatedAt: string;
  status: TestStatus | "Not tested";
  lastError: string | null;
  lastTestedAt: string | null;
  httpStatus: number | null;
  latencyMs: number | null;
};

export type PublicKey = {
  id: string;
  name: string;
  model: string;
  masked: string;
  status: TestStatus | "Not tested";
  lastError: string | null;
  lastTestedAt: string | null;
  httpStatus: number | null;
  latencyMs: number | null;
  createdAt: string;
  updatedAt: string;
};

type StoreFile = { version: number; keys: StoredKey[] };

const DATA_DIR = path.join(process.cwd(), "jarvis-ai", "server", ".data");
const STORE_FILE = path.join(DATA_DIR, "gemini-keys.json");
const KEY_FILE = path.join(DATA_DIR, ".storekey");
const MAX_KEYS = 50;

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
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
  return [
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    data.toString("base64"),
  ].join(":");
}

function decrypt(payload: string): string {
  const [ivB64, tagB64, dataB64] = String(payload).split(":");
  if (!ivB64 || !tagB64 || !dataB64) throw new Error("Stored key is corrupt.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]).toString("utf8");
}

function readStore(): StoreFile {
  ensureDir();
  try {
    if (!fs.existsSync(STORE_FILE)) return { version: 1, keys: [] };
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
    if (!parsed || !Array.isArray(parsed.keys)) return { version: 1, keys: [] };
    return { version: 1, keys: parsed.keys.filter((k: unknown) => !!k && typeof k === "object") };
  } catch {
    return { version: 1, keys: [] };
  }
}

function writeStore(store: StoreFile) {
  ensureDir();
  const tmp = STORE_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, STORE_FILE);
  try {
    fs.chmodSync(STORE_FILE, 0o600);
  } catch {}
}

export function maskKey(key: string): string {
  const value = String(key || "");
  if (value.length <= 8) return "••••••••";
  return value.slice(0, 4) + "••••••••" + value.slice(-4);
}

function publicView(rec: StoredKey): PublicKey {
  let masked = "••••••••";
  try {
    masked = maskKey(decrypt(rec.enc));
  } catch {
    masked = "(unreadable)";
  }
  return {
    id: rec.id,
    name: rec.name,
    model: rec.model,
    masked,
    status: rec.status || "Not tested",
    lastError: rec.lastError ?? null,
    lastTestedAt: rec.lastTestedAt ?? null,
    httpStatus: rec.httpStatus ?? null,
    latencyMs: rec.latencyMs ?? null,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

export function listKeys(): Promise<PublicKey[]> {
  return serial(async () => readStore().keys.map(publicView));
}

export function countKeys(): Promise<number> {
  return serial(async () => readStore().keys.length);
}

export function addKey(input: { name: string; model: string; key: string }): Promise<PublicKey> {
  return serial(async () => {
    const store = readStore();
    if (store.keys.length >= MAX_KEYS) {
      throw { status: 409, code: "LIMIT", message: `This prototype allows up to ${MAX_KEYS} Gemini keys.` };
    }
    const now = new Date().toISOString();
    const rec: StoredKey = {
      id: crypto.randomUUID(),
      name: input.name,
      model: input.model,
      enc: encrypt(input.key),
      createdAt: now,
      updatedAt: now,
      status: "Not tested",
      lastError: null,
      lastTestedAt: null,
      httpStatus: null,
      latencyMs: null,
    };
    store.keys.push(rec);
    writeStore(store);
    return publicView(rec);
  });
}

export function updateKey(
  id: string,
  patch: { name?: string; model?: string; key?: string },
): Promise<PublicKey | null> {
  return serial(async () => {
    const store = readStore();
    const rec = store.keys.find((k) => k.id === id);
    if (!rec) return null;
    if (patch.name !== undefined) rec.name = patch.name;
    if (patch.model !== undefined) rec.model = patch.model;
    if (patch.key !== undefined) {
      rec.enc = encrypt(patch.key);
      rec.status = "Not tested";
      rec.lastError = null;
      rec.lastTestedAt = null;
      rec.httpStatus = null;
      rec.latencyMs = null;
    }
    rec.updatedAt = new Date().toISOString();
    writeStore(store);
    return publicView(rec);
  });
}

export function deleteKey(id: string): Promise<boolean> {
  return serial(async () => {
    const store = readStore();
    const before = store.keys.length;
    store.keys = store.keys.filter((k) => k.id !== id);
    if (store.keys.length === before) return false;
    writeStore(store);
    return true;
  });
}

export function getKeySecret(id: string): Promise<{ name: string; model: string; key: string } | null> {
  return serial(async () => {
    const rec = readStore().keys.find((k) => k.id === id);
    if (!rec) return null;
    try {
      return { name: rec.name, model: rec.model, key: decrypt(rec.enc) };
    } catch {
      return null;
    }
  });
}

export function setTestResult(
  id: string,
  result: { status: TestStatus; message: string | null; httpStatus: number | null; latencyMs: number | null },
): Promise<void> {
  return serial(async () => {
    const store = readStore();
    const rec = store.keys.find((k) => k.id === id);
    if (!rec) return;
    rec.status = result.status;
    rec.lastError = result.message;
    rec.httpStatus = result.httpStatus;
    rec.latencyMs = result.latencyMs;
    rec.lastTestedAt = new Date().toISOString();
    writeStore(store);
  });
}
