import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SecretHash } from "./crypto";
import { sha256, uuid } from "./crypto";

export type StoredCredential = {
  id: string;
  publicKey: string; // base64url
  counter: number;
  transports: string[];
  label: string; // "Fingerprint", "Face", "Passkey"
  attachment: string; // "platform" | "cross-platform" | ""
  createdAt: string;
  lastUsedAt: string | null;
};

export type SessionRecord = {
  id: string; // sha256(token)
  accountId: string;
  created: number;
  lastSeen: number;
  expires: number;
  ip: string;
  ua: string;
  deviceId: string;
  revoked: boolean;
};

export type Notification = {
  id: string;
  accountId: string;
  ts: number;
  level: "info" | "warn";
  event: string;
  message: string;
  deviceId: string;
};

export type Account = {
  id: string;
  handle: string;
  handleNorm: string;
  displayName: string;
  password: SecretHash;
  recovery: SecretHash | null;
  recoveryCreatedAt: string | null;
  recoveryUsedAt: string | null;
  creds: StoredCredential[];
  devices: string[];
  attempts: { count: number; lockUntil: number | null; lastAt: number };
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
};

type StoreFile = {
  version: number;
  accounts: Account[];
  sessions: SessionRecord[];
  notifications: Notification[];
};

const DATA_DIR = path.join(process.cwd(), "jarvis-ai", "server", ".auth");
const STORE_FILE = path.join(DATA_DIR, "store.json");
const MAX_NOTIFICATIONS = 100;
const MAX_SESSIONS_PER_ACCOUNT = 20;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
}

const queue: { p: Promise<unknown> } = { p: Promise.resolve() };
function serial<T>(fn: () => Promise<T> | T): Promise<T> {
  const run = queue.p.then(fn, fn);
  queue.p = run.catch(() => undefined);
  return run;
}

function emptyStore(): StoreFile {
  return { version: 1, accounts: [], sessions: [], notifications: [] };
}

function read(): StoreFile {
  ensureDir();
  try {
    if (!fs.existsSync(STORE_FILE)) return emptyStore();
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
    if (!parsed || !Array.isArray(parsed.accounts)) return emptyStore();
    return {
      version: 1,
      accounts: parsed.accounts,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    };
  } catch {
    return emptyStore();
  }
}

function write(store: StoreFile) {
  ensureDir();
  const tmp = STORE_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, STORE_FILE);
  try {
    fs.chmodSync(STORE_FILE, 0o600);
  } catch {}
}

export function normalizeHandle(handle: string): string {
  return String(handle || "").trim().toLowerCase();
}

export function findAccountByHandle(handle: string): Account | null {
  const norm = normalizeHandle(handle);
  if (!norm) return null;
  return read().accounts.find((a) => a.handleNorm === norm) || null;
}

export function getAccountById(id: string): Account | null {
  return read().accounts.find((a) => a.id === id) || null;
}

export function accountCount(): number {
  return read().accounts.length;
}

export function publicAccount(account: Account) {
  return {
    id: account.id,
    handle: account.handle,
    displayName: account.displayName,
    createdAt: account.createdAt,
    lastLoginAt: account.lastLoginAt,
    biometricCount: account.creds.filter((c) => c.attachment === "platform").length,
    passkeyCount: account.creds.filter((c) => c.attachment !== "platform").length,
    credentials: account.creds.map((c) => ({
      id: c.id,
      label: c.label,
      attachment: c.attachment,
      createdAt: c.createdAt,
      lastUsedAt: c.lastUsedAt,
    })),
    hasRecovery: !!account.recovery,
    recoveryCreatedAt: account.recoveryCreatedAt,
    recoveryUsedAt: account.recoveryUsedAt,
    lockedUntil: account.attempts.lockUntil,
  };
}

export async function createAccount(input: {
  handle: string;
  displayName: string;
  password: SecretHash;
  recovery: SecretHash;
}): Promise<Account> {
  return serial(() => {
    const store = read();
    const handleNorm = normalizeHandle(input.handle);
    if (store.accounts.some((a) => a.handleNorm === handleNorm)) {
      throw { code: "EXISTS", message: "An account with this name already exists.", status: 409 };
    }
    const now = new Date().toISOString();
    const account: Account = {
      id: uuid(),
      handle: input.handle.trim(),
      handleNorm,
      displayName: input.displayName || input.handle.trim(),
      password: input.password,
      recovery: input.recovery,
      recoveryCreatedAt: now,
      recoveryUsedAt: null,
      creds: [],
      devices: [],
      attempts: { count: 0, lockUntil: null, lastAt: 0 },
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
    store.accounts.push(account);
    write(store);
    return account;
  });
}

export async function mutateAccount<T>(accountId: string, fn: (account: Account, store: StoreFile) => T): Promise<T> {
  return serial(() => {
    const store = read();
    const account = store.accounts.find((a) => a.id === accountId);
    if (!account) throw { code: "NOT_FOUND", message: "Account not found.", status: 404 };
    const result = fn(account, store);
    account.updatedAt = new Date().toISOString();
    write(store);
    return result;
  });
}

export async function createSession(input: {
  accountId: string;
  token: string;
  ip: string;
  ua: string;
  deviceId: string;
  ttlMs: number;
}): Promise<SessionRecord> {
  return serial(() => {
    const store = read();
    const now = Date.now();
    const record: SessionRecord = {
      id: sha256(input.token),
      accountId: input.accountId,
      created: now,
      lastSeen: now,
      expires: now + input.ttlMs,
      ip: input.ip,
      ua: input.ua.slice(0, 300),
      deviceId: input.deviceId,
      revoked: false,
    };
    store.sessions.push(record);
    const mine = store.sessions.filter((s) => s.accountId === input.accountId && !s.revoked);
    if (mine.length > MAX_SESSIONS_PER_ACCOUNT) {
      const drop = new Set(
        mine
          .sort((a, b) => a.lastSeen - b.lastSeen)
          .slice(0, mine.length - MAX_SESSIONS_PER_ACCOUNT)
          .map((s) => s.id),
      );
      store.sessions = store.sessions.filter((s) => !drop.has(s.id));
    }
    write(store);
    return record;
  });
}

export function findSessionByToken(token: string): SessionRecord | null {
  if (!token) return null;
  const id = sha256(token);
  const session = read().sessions.find((s) => s.id === id);
  if (!session) return null;
  if (session.revoked) return null;
  if (session.expires < Date.now()) return null;
  return session;
}

export async function touchSession(id: string): Promise<void> {
  await serial(() => {
    const store = read();
    const session = store.sessions.find((s) => s.id === id);
    if (session) {
      session.lastSeen = Date.now();
      write(store);
    }
  });
}

export async function revokeSession(id: string): Promise<void> {
  await serial(() => {
    const store = read();
    const session = store.sessions.find((s) => s.id === id);
    if (session) {
      session.revoked = true;
      write(store);
    }
  });
}

export async function revokeAllSessions(accountId: string): Promise<number> {
  return serial(() => {
    const store = read();
    let count = 0;
    for (const s of store.sessions) {
      if (s.accountId === accountId && !s.revoked) {
        s.revoked = true;
        count += 1;
      }
    }
    write(store);
    return count;
  });
}

export function listSessions(accountId: string): SessionRecord[] {
  const now = Date.now();
  return read()
    .sessions.filter((s) => s.accountId === accountId && !s.revoked && s.expires > now)
    .sort((a, b) => b.lastSeen - a.lastSeen);
}

export async function addNotification(input: {
  accountId: string;
  level: "info" | "warn";
  event: string;
  message: string;
  deviceId: string;
}): Promise<void> {
  await serial(() => {
    const store = read();
    store.notifications.unshift({
      id: uuid(),
      accountId: input.accountId,
      ts: Date.now(),
      level: input.level,
      event: input.event,
      message: input.message,
      deviceId: input.deviceId,
    });
    store.notifications = store.notifications.slice(0, MAX_NOTIFICATIONS);
    write(store);
  });
}

export function listNotifications(accountId: string): Notification[] {
  return read()
    .notifications.filter((n) => n.accountId === accountId)
    .slice(0, 50);
}

/* ---------------- short-lived in-memory flows ---------------- */

export type Flow = {
  id: string;
  kind: "webauthn-register" | "webauthn-login" | "webauthn-recovery" | "password-reset" | "recovery-progress";
  accountId: string;
  challenge?: string;
  purpose?: string;
  verified?: string[];
  createdAt: number;
};

const FLOWS = new Map<string, Flow>();
const FLOW_TTL = 10 * 60 * 1000;

function sweepFlows() {
  const now = Date.now();
  for (const [id, flow] of FLOWS) if (now - flow.createdAt > FLOW_TTL) FLOWS.delete(id);
}

export function putFlow(flow: Omit<Flow, "id" | "createdAt"> & { id?: string }): Flow {
  sweepFlows();
  const full: Flow = {
    ...flow,
    id: flow.id || uuid(),
    createdAt: Date.now(),
  };
  FLOWS.set(full.id, full);
  return full;
}

export function getFlow(id: string): Flow | null {
  sweepFlows();
  return FLOWS.get(id) || null;
}

export function updateFlow(id: string, patch: Partial<Flow>): Flow | null {
  const flow = FLOWS.get(id);
  if (!flow) return null;
  Object.assign(flow, patch);
  return flow;
}

export function deleteFlow(id: string): void {
  FLOWS.delete(id);
}

export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}
