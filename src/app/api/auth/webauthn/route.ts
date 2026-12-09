import { NextResponse } from "next/server";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { verifySecret } from "@/lib/auth/crypto";
import {
  addNotification,
  createSession,
  deleteFlow,
  findAccountByHandle,
  getFlow,
  mutateAccount,
  publicAccount,
  putFlow,
  type StoredCredential,
} from "@/lib/auth/store";
import { cleanHandle } from "@/lib/auth/validate";
import {
  SESSION_TTL,
  clientIp,
  deviceIdFromRequest,
  isSecureRequest,
  requireAuth,
  rpFromRequest,
  userAgent,
} from "@/lib/auth/session";
import { fail, handleError, ok, rateLimit, readJson } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function transportsOf(value: unknown): AuthenticatorTransport[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is AuthenticatorTransport => typeof t === "string");
}

function setSessionCookie(res: NextResponse, req: Request, token: string) {
  res.cookies.set("jarvis_auth", token, {
    httpOnly: true,
    sameSite: isSecureRequest(req) ? "none" : "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: Math.floor(SESSION_TTL / 1000),
  });
}

export async function POST(req: Request) {
  try {
    rateLimit(req, "auth-webauthn", 40, 60_000);
    const body = await readJson(req);
    const action = String(body.action || "");
    const rp = rpFromRequest(req);

    if (action === "register-options") {
      const { account } = requireAuth(req);
      const label = typeof body.label === "string" ? body.label.slice(0, 40) : "Biometric";
      const platform = body.platform !== false;
      const options = await generateRegistrationOptions({
        rpName: rp.rpName,
        rpID: rp.rpID,
        userName: account.handle,
        userDisplayName: account.displayName,
        userID: new TextEncoder().encode(account.id),
        attestationType: "none",
        excludeCredentials: account.creds.map((c) => ({ id: c.id, transports: transportsOf(c.transports) })),
        authenticatorSelection: platform
          ? {
              authenticatorAttachment: "platform",
              residentKey: "preferred",
              userVerification: "required",
            }
          : { residentKey: "preferred", userVerification: "required" },
        timeout: 60_000,
      });
      const flow = putFlow({ kind: "webauthn-register", accountId: account.id, challenge: options.challenge, purpose: label });
      return ok({ options, flowId: flow.id });
    }

    if (action === "register-verify") {
      const { account } = requireAuth(req);
      const flow = getFlow(String(body.flowId || ""));
      if (!flow || flow.kind !== "webauthn-register" || flow.accountId !== account.id || !flow.challenge) {
        return fail("FLOW", "Registration challenge expired. Try again.", 400);
      }
      const response = body.response as RegistrationResponseJSON;
      let verification;
      try {
        verification = await verifyRegistrationResponse({
          response,
          expectedChallenge: flow.challenge,
          expectedOrigin: rp.expectedOrigin,
          expectedRPID: rp.rpID,
          requireUserVerification: true,
        });
      } catch {
        deleteFlow(flow.id);
        return fail("VERIFY", "Biometric enrollment could not be verified.", 400);
      }
      deleteFlow(flow.id);
      if (!verification.verified || !verification.registrationInfo) {
        return fail("VERIFY", "Biometric enrollment could not be verified.", 400);
      }
      const credential = verification.registrationInfo.credential;
      if (account.creds.some((c) => c.id === credential.id)) {
        return fail("DUPLICATE", "This authenticator is already enrolled.", 409);
      }
      const attachment = response.authenticatorAttachment || "platform";
      const stored: StoredCredential = {
        id: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString("base64url"),
        counter: credential.counter,
        transports: transportsOf(credential.transports),
        label: flow.purpose || "Biometric",
        attachment,
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
      };
      const updated = await mutateAccount(account.id, (acc) => {
        acc.creds.push(stored);
        return publicAccount(acc);
      });
      await addNotification({
        accountId: account.id,
        level: "info",
        event: "biometric.enrolled",
        message: `${stored.label} enrolled for this account.`,
        deviceId: deviceIdFromRequest(req),
      });
      return ok({ account: updated, credential: { id: stored.id, label: stored.label, attachment } });
    }

    if (action === "login-options") {
      const handle = cleanHandle(body.handle);
      const account = findAccountByHandle(handle);
      if (!account) return fail("INVALID_CREDENTIALS", "No account with that name.", 401);
      if (account.attempts.lockUntil && account.attempts.lockUntil > Date.now()) {
        return fail("LOCKED", "This account is temporarily locked. Try again later.", 423);
      }
      if (!account.creds.length) {
        return fail("NO_BIOMETRIC", "No biometric or passkey is enrolled for this account. Use password login.", 400);
      }
      const options = await generateAuthenticationOptions({
        rpID: rp.rpID,
        allowCredentials: account.creds.map((c) => ({ id: c.id, transports: transportsOf(c.transports) })),
        userVerification: "required",
        timeout: 60_000,
      });
      const flow = putFlow({ kind: "webauthn-login", accountId: account.id, challenge: options.challenge });
      return ok({ options, flowId: flow.id });
    }

    if (action === "login-verify") {
      const flow = getFlow(String(body.flowId || ""));
      if (!flow || flow.kind !== "webauthn-login" || !flow.challenge) {
        return fail("FLOW", "Login challenge expired. Try again.", 400);
      }
      const account = findAccountByHandle(String(body.handle || ""));
      if (!account || account.id !== flow.accountId) {
        return fail("INVALID_CREDENTIALS", "Incorrect account.", 401);
      }
      const response = body.response as AuthenticationResponseJSON;
      const credential = account.creds.find((c) => c.id === response.id);
      if (!credential) {
        deleteFlow(flow.id);
        return fail("UNKNOWN_CREDENTIAL", "That authenticator is not enrolled for this account.", 401);
      }
      let verification;
      try {
        verification = await verifyAuthenticationResponse({
          response,
          expectedChallenge: flow.challenge,
          expectedOrigin: rp.expectedOrigin,
          expectedRPID: rp.rpID,
          credential: {
            id: credential.id,
            publicKey: Buffer.from(credential.publicKey, "base64url"),
            counter: credential.counter,
            transports: transportsOf(credential.transports),
          },
          requireUserVerification: true,
        });
      } catch {
        deleteFlow(flow.id);
        return fail("VERIFY", "Biometric verification failed.", 401);
      }
      deleteFlow(flow.id);
      if (!verification.verified) {
        return fail("VERIFY", "Biometric verification failed.", 401);
      }
      const deviceId = deviceIdFromRequest(req);
      const isNewDevice = !account.devices.includes(deviceId);
      await mutateAccount(account.id, (acc) => {
        const c = acc.creds.find((x) => x.id === credential.id);
        if (c) {
          c.counter = verification.authenticationInfo.newCounter;
          c.lastUsedAt = new Date().toISOString();
        }
        acc.attempts.count = 0;
        acc.attempts.lockUntil = null;
        acc.lastLoginAt = new Date().toISOString();
        if (!acc.devices.includes(deviceId)) acc.devices.push(deviceId);
        return publicAccount(acc);
      });
      const token = (await import("@/lib/auth/crypto")).randomToken(32);
      await createSession({
        accountId: account.id,
        token,
        ip: clientIp(req),
        ua: userAgent(req),
        deviceId,
        ttlMs: SESSION_TTL,
      });
      if (isNewDevice) {
        await addNotification({
          accountId: account.id,
          level: "warn",
          event: "login.new_device",
          message: "New device signed in with biometrics.",
          deviceId,
        });
      }
      const fresh = await mutateAccount(account.id, (acc) => publicAccount(acc));
      const res = NextResponse.json({ ok: true, account: fresh, newDevice: isNewDevice, token }, { headers: { "cache-control": "no-store" } });
      setSessionCookie(res, req, token);
      return res;
    }

    if (action === "remove") {
      const { account } = requireAuth(req);
      const password = typeof body.password === "string" ? body.password : "";
      const credentialId = String(body.credentialId || "");
      const valid = await verifySecret(password, account.password);
      if (!valid) return fail("REAUTH", "Enter your current password to remove a credential.", 401);
      const updated = await mutateAccount(account.id, (acc) => {
        acc.creds = acc.creds.filter((c) => c.id !== credentialId);
        return publicAccount(acc);
      });
      await addNotification({
        accountId: account.id,
        level: "warn",
        event: "biometric.removed",
        message: "A biometric/passkey credential was removed.",
        deviceId: deviceIdFromRequest(req),
      });
      return ok({ account: updated });
    }

    return fail("ACTION", "Unknown action.", 400);
  } catch (err) {
    return handleError(err);
  }
}
