import type { ConnectionKind, ProviderId } from "./connectionsStore";
import { PROVIDER_CATALOG, providerDef } from "./providerRuntime";
import type { ApiError } from "./http";

function bad(message: string): never {
  throw { code: "VALIDATION", message, status: 400 } as ApiError;
}

export function cleanKind(value: unknown): ConnectionKind {
  const kind = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (kind !== "ai" && kind !== "tts") bad("Connection kind must be 'ai' or 'tts'.");
  return kind as ConnectionKind;
}

export function cleanProvider(kind: ConnectionKind, value: unknown): ProviderId {
  const provider = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!providerDef(kind, provider)) {
    bad(`Provider must be one of: ${PROVIDER_CATALOG[kind].map((p) => p.id).join(", ")}.`);
  }
  return provider as ProviderId;
}

export function cleanName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length < 1 || name.length > 60) bad("Connection name must be 1–60 characters.");
  return name;
}

export function cleanModel(kind: ConnectionKind, provider: ProviderId, value: unknown): string {
  const def = providerDef(kind, provider);
  const fallback = def ? def.defaultModel : "";
  const model = typeof value === "string" ? value.trim() : "";
  if (!model) return fallback;
  if (model.length > 120 || /\s/.test(model)) bad("Model must be a single value up to 120 characters.");
  return model;
}

export function cleanBaseUrl(kind: ConnectionKind, provider: ProviderId, value: unknown): string {
  const def = providerDef(kind, provider);
  const fallback = def ? def.defaultBase : "";
  const base = typeof value === "string" ? value.trim().replace(/\/+$/, "") : "";
  if (!base) {
    if (def?.needsBase) bad("A Base URL is required for this provider (for example https://host/v1).");
    return fallback;
  }
  if (base.length > 300) bad("Base URL is too long (max 300 characters).");
  if (!/^https?:\/\/[^\s]+$/i.test(base)) bad("Base URL must start with http:// or https:// and contain no spaces.");
  return base;
}

export function cleanVoiceId(value: unknown): string {
  const voice = typeof value === "string" ? value.trim() : "";
  if (voice.length > 120 || /\s/.test(voice)) bad("Voice id must be a single value up to 120 characters.");
  return voice;
}

export function cleanKey(value: unknown): string {
  const key = typeof value === "string" ? value.trim() : "";
  if (key.length < 8 || key.length > 400 || /\s/.test(key)) {
    bad("API Key must be a single value between 8 and 400 characters with no spaces.");
  }
  return key;
}

export function cleanEnabled(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") bad("enabled must be true or false.");
  return value;
}

export function cleanIdList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 100) bad("ids must be an array of connection ids.");
  return value.filter((v): v is string => typeof v === "string" && /^[0-9a-fA-F-]{8,64}$/.test(v));
}
