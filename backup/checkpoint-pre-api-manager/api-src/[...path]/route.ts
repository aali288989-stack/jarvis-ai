import path from "node:path";
import { createRequire } from "node:module";

type Json = Record<string, unknown>;

type Core = {
  providerManager: {
    status: () => unknown;
    listProviders: () => unknown;
    test: (provider?: string) => Promise<unknown>;
  };
  memoryManager: {
    list: () => Promise<unknown>;
    remove: (id: string) => Promise<boolean>;
  };
  security: {
    authorize: (req: unknown, path: string) => boolean;
    checkRate: (ip: string) => unknown;
    clientIp: (req: unknown, trustProxy: boolean) => string;
    validateChatPayload: (body: unknown) => Json;
    validateMemoryPayload: (body: unknown) => Json;
    validateTestPayload: (body: unknown) => Json;
    limits: unknown;
    tokenRequired: boolean;
  };
  controller: {
    chat: (clean: Json) => Promise<unknown>;
    addMemory: (text: string) => Promise<unknown>;
    tools: () => unknown;
  };
};

const globalRef = globalThis as typeof globalThis & { __jarvisCore?: Core };

function getCore(): Core {
  if (globalRef.__jarvisCore) return globalRef.__jarvisCore;

  const nodeRequire = createRequire(path.join(process.cwd(), "index.js"));
  const { loadEnv } = nodeRequire("./jarvis-ai/server/lib/env.js");
  const { createLogger } = nodeRequire("./jarvis-ai/server/lib/logger.js");
  const { createSecurityManager } = nodeRequire(
    "./jarvis-ai/server/security/securityManager.js",
  );
  const { createProviderManager } = nodeRequire(
    "./jarvis-ai/server/ai/providerManager.js",
  );
  const { createMemoryManager } = nodeRequire(
    "./jarvis-ai/server/engine/memoryManager.js",
  );
  const { createAIController } = nodeRequire(
    "./jarvis-ai/server/engine/controller.js",
  );

  const env = loadEnv();
  const logger = createLogger({ sink: (line: string) => console.log(line) });
  const providerManager = createProviderManager({ env, logger });
  const memoryManager = createMemoryManager({
    file:
      env.JARVIS_MEMORY_FILE ||
      path.join(process.cwd(), "jarvis-ai", "server", ".data", "memory.json"),
  });
  const security = createSecurityManager(env);
  const controller = createAIController({
    providerManager,
    logger,
    memoryManager,
  });

  globalRef.__jarvisCore = {
    providerManager,
    memoryManager,
    security,
    controller,
  } as Core;
  return globalRef.__jarvisCore;
}

type ErrLike = { status?: number; code?: string; message?: string };

function errorResponse(err: ErrLike) {
  const status =
    err && Number.isInteger(err.status) ? (err.status as number) : 500;
  const code = (err && err.code) || "INTERNAL";
  const message =
    status >= 500 && code === "INTERNAL"
      ? "Internal server error."
      : (err && err.message) || "Request failed.";
  return Response.json({ ok: false, error: { code, message } }, { status });
}

async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw { code: "BAD_JSON", message: "Request body must be valid JSON.", status: 400 };
  }
}

async function handle(req: Request, pathname: string) {
  const core = getCore();
  const shim = {
    headers: Object.fromEntries(req.headers.entries()),
    socket: {
      remoteAddress:
        req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "127.0.0.1",
    },
  };

  core.security.authorize(shim, pathname);
  core.security.checkRate(core.security.clientIp(shim, true));

  if (pathname === "/api/health" && req.method === "GET") {
    return Response.json({
      ok: true,
      service: "jarvis-core",
      version: "stage2-v1",
      time: new Date().toISOString(),
    });
  }

  if (pathname === "/api/status" && req.method === "GET") {
    return Response.json({ ok: true, status: core.providerManager.status() });
  }

  if (pathname === "/api/providers" && req.method === "GET") {
    return Response.json({
      ok: true,
      providers: core.providerManager.listProviders(),
      security: {
        tokenRequired: core.security.tokenRequired,
        rateLimit: core.security.limits,
      },
    });
  }

  if (pathname === "/api/providers/test" && req.method === "POST") {
    const body = await readJson(req);
    const { provider } = core.security.validateTestPayload(body) as {
      provider?: string;
    };
    const out = (await core.providerManager.test(provider)) as Json;
    return Response.json({ ok: true, tested: out.results, status: out.status });
  }

  if (pathname === "/api/tools" && req.method === "GET") {
    return Response.json({ ok: true, tools: core.controller.tools() });
  }

  if (pathname === "/api/chat" && req.method === "POST") {
    const body = await readJson(req);
    const clean = core.security.validateChatPayload(body);
    const out = await core.controller.chat(clean);
    return Response.json({
      ok: true,
      response: out,
      providerStatus: core.providerManager.status(),
    });
  }

  if (pathname === "/api/memory" && req.method === "GET") {
    return Response.json({
      ok: true,
      memory: await core.memoryManager.list(),
    });
  }

  if (pathname === "/api/memory" && req.method === "POST") {
    const body = await readJson(req);
    const clean = core.security.validateMemoryPayload(body);
    const entry = await core.controller.addMemory(String(clean.text));
    return Response.json({ ok: true, entry });
  }

  if (pathname.startsWith("/api/memory/") && req.method === "DELETE") {
    const id = pathname.slice("/api/memory/".length);
    if (!/^[A-Za-z0-9-]{1,80}$/.test(id)) {
      throw { code: "VALIDATION", message: "Invalid memory id.", status: 400 };
    }
    const removed = await core.memoryManager.remove(id);
    return Response.json({ ok: removed, removed }, { status: removed ? 200 : 404 });
  }

  return Response.json(
    { ok: false, error: { code: "NOT_FOUND", message: "Unknown API route." } },
    { status: 404 },
  );
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return dispatch(req, ctx);
}
export async function POST(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return dispatch(req, ctx);
}
export async function DELETE(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return dispatch(req, ctx);
}
export async function OPTIONS(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return dispatch(req, ctx);
}

async function dispatch(
  req: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await ctx.params;
  const pathname = "/api/" + (segments || []).join("/");
  try {
    return await handle(req, pathname);
  } catch (err) {
    return errorResponse(err as ErrLike);
  }
}
