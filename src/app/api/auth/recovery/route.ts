import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
} from "@simplewebauthn/server";
import { generateRecoveryCode, hashSecret, normalizeRecoveryCode, verifySecret } from "@/lib/auth/crypto";
import {
  addNotification,
  deleteFlow,
  findAccountByHandle,
  getAccountById,
  getFlow,
  mutateAccount,
  putFlow,
  publicAccount,
  revokeAllSessions,
  type StoredCredential,
} from "@/lib/auth/store";
import { cleanHandle, cleanPassword } from "@/lib/auth/validate";
import { deviceIdFromRequest, rpFromRequest } from "@/lib/auth/session";
import { fail, handleError, ok, rateLimit, readJson } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function transportsOf(value: unknown): AuthenticatorTransport[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is AuthenticatorTransport => typeof t === "string");
}

export async function POST(req: Request) {
  try {
    rateLimit(req, "auth-recovery", 15, 60_000);
    const body = await readJson(req);
    const action = String(body.action || "");
    const rp = rpFromRequest(req);

    if (action === "code-verify") {
      const handle = cleanHandle(body.handle);
      const code = String(body.code || "");
      const account = findAccountByHandle(handle);
      if (!account || !account.recovery) {
        return fail("INVALID_RECOVERY", "That recovery code could not be verified.", 401);
      }
      const valid = await verifySecret(normalizeRecoveryCode(code), account.recovery);
      if (!valid) {
        return fail("INVALID_RECOVERY", "That recovery code could not be verified.", 401);
      }
      const flow = putFlow({ kind: "password-reset", accountId: account.id, purpose: "recovery-code" });
      return ok({ resetToken: flow.id, method: "recovery-code" });
    }

    if (action === "reset") {
      const flow = getFlow(String(body.resetToken || ""));
      if (!flow || flow.kind !== "password-reset") {
        return fail("FLOW", "This reset link has expired. Start recovery again.", 400);
      }
      const newPassword = cleanPassword(body.newPassword);
      const passwordHash = await hashSecret(newPassword);
      const newRecoveryCode = generateRecoveryCode();
      const recoveryHash = await hashSecret(normalizeRecoveryCode(newRecoveryCode));

      await mutateAccount(flow.accountId, (acc) => {
        acc.password = passwordHash;
        acc.recovery = recoveryHash;
        acc.recoveryCreatedAt = new Date().toISOString();
        acc.recoveryUsedAt = new Date().toISOString();
        acc.attempts.count = 0;
        acc.attempts.lockUntil = null;
      });
      await revokeAllSessions(flow.accountId);
      deleteFlow(flow.id);
      await addNotification({
        accountId: flow.accountId,
        level: "warn",
        event: "account.recovered",
        message: `Account recovered via ${flow.purpose || "recovery"}. All sessions were revoked and the recovery code was rotated.`,
        deviceId: deviceIdFromRequest(req),
      });
      return ok({ reset: true, newRecoveryCode, method: flow.purpose || "recovery" });
    }

    if (action === "biometric-start") {
      const handle = cleanHandle(body.handle);
      const account = findAccountByHandle(handle);
      if (!account) return fail("INVALID_CREDENTIALS", "No account with that name.", 401);
      if (!account.creds.length) {
        return fail("NO_BIOMETRIC", "No biometric is enrolled for this account. Use your recovery code instead.", 400);
      }
      const flow = putFlow({
        kind: "recovery-progress",
        accountId: account.id,
        verified: [],
        purpose: "biometric",
      });
      return ok({ recoveryId: flow.id, total: account.creds.length });
    }

    if (action === "biometric-options") {
      const progress = getFlow(String(body.recoveryId || ""));
      if (!progress || progress.kind !== "recovery-progress") {
        return fail("FLOW", "Recovery session expired. Start again.", 400);
      }
      const account = await mutateAccount(progress.accountId, (acc) => publicAccount(acc));
      const verified = progress.verified || [];
      const remaining = account.credentials.filter((c) => !verified.includes(c.id));
      if (!remaining.length) return fail("DONE", "All biometrics already verified.", 400);
      const full = getAccountById(progress.accountId);
      const options = await generateAuthenticationOptions({
        rpID: rp.rpID,
        allowCredentials: remaining.map((c) => ({
          id: c.id,
          transports: transportsOf((full?.creds.find((x) => x.id === c.id) || ({} as StoredCredential)).transports),
        })),
        userVerification: "required",
        timeout: 60_000,
      });
      const flow = putFlow({
        kind: "webauthn-recovery",
        accountId: progress.accountId,
        challenge: options.challenge,
        purpose: progress.id,
      });
      return ok({ options, flowId: flow.id, remaining: remaining.length });
    }

    if (action === "biometric-verify") {
      const progress = getFlow(String(body.recoveryId || ""));
      const flow = getFlow(String(body.flowId || ""));
      if (!progress || progress.kind !== "recovery-progress" || !flow || flow.kind !== "webauthn-recovery" || !flow.challenge) {
        return fail("FLOW", "Recovery session expired. Start again.", 400);
      }
      if (flow.accountId !== progress.accountId) {
        return fail("FLOW", "Mismatched recovery session.", 400);
      }
      const account = getAccountById(progress.accountId);
      if (!account) return fail("NOT_FOUND", "Account not found.", 404);
      const response = body.response as AuthenticationResponseJSON;
      const credential = account.creds.find((c) => c.id === response.id);
      if (!credential) {
        deleteFlow(flow.id);
        return fail("UNKNOWN_CREDENTIAL", "That authenticator is not enrolled.", 401);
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
      const verified = Array.from(new Set([...(progress.verified || []), credential.id]));
      if (verified.length >= account.creds.length) {
        deleteFlow(progress.id);
        const resetFlow = putFlow({ kind: "password-reset", accountId: account.id, purpose: "biometric" });
        return ok({ done: true, verifiedCount: verified.length, total: account.creds.length, resetToken: resetFlow.id });
      }
      progress.verified = verified;
      return ok({ done: false, verifiedCount: verified.length, total: account.creds.length });
    }

    return fail("ACTION", "Unknown action.", 400);
  } catch (err) {
    return handleError(err);
  }
}
