import type { DatabaseContext } from "@/db/client";
import { getDatabase } from "@/db/client";

import { ActivationService } from "./activation-service";
import {
  hashActivationCode,
  hashActivationToken,
  hashInstallationId,
} from "./code";
import { isLicensingError, LicensingError } from "./errors";
import {
  createEntitlementSignerFromEnvironment,
  type EntitlementSigner,
} from "./entitlement";
import {
  DEFAULT_MOBILE_RATE_LIMIT_POLICIES,
  InMemoryRateLimiter,
} from "./rate-limit";

export const HASH_SECRET_ENV_VAR = "SIDN_LICENSE_HASH_SECRET";

export interface MobileRuntime {
  context: DatabaseContext;
  hashSecret: string;
  signer: EntitlementSigner;
  limiter: InMemoryRateLimiter;
  now?: () => Date;
}

const MAX_MOBILE_BODY_BYTES = 16 * 1_024;

/** Body of a redemption request, once it was validated. */
interface RedeemBody {
  code: string;
  installationId: string;
  appVersion: string;
  deviceName: string;
}

export function createDefaultMobileRuntime(
  env: Readonly<Record<string, string | undefined>> = process.env,
): MobileRuntime {
  const hashSecret = env[HASH_SECRET_ENV_VAR]?.trim();
  if (!hashSecret) throw new Error(`${HASH_SECRET_ENV_VAR} is required.`);

  return {
    context: getDatabase(),
    hashSecret,
    signer: createEntitlementSignerFromEnvironment(env),
    limiter: getSharedRateLimiter(),
  };
}

export async function handleDefaultRedeem(request: Request): Promise<Response> {
  try {
    return await handleRedeem(request, createDefaultMobileRuntime());
  } catch {
    return serviceUnavailableResponse();
  }
}

/**
 * Recover the access of an installation that already holds a license.
 *
 * The route answers with a freshly signed entitlement and never creates an
 * activation, never consumes the code and never rotates the activation token.
 */
export async function handleDefaultRecover(request: Request): Promise<Response> {
  try {
    return await handleRecover(request, createDefaultMobileRuntime());
  } catch {
    return serviceUnavailableResponse();
  }
}

export async function handleRecover(
  request: Request,
  runtime: MobileRuntime,
): Promise<Response> {
  const now = runtime.now?.().getTime();

  const globalLimit = runtime.limiter.consume("recover-global", "global", now);
  if (!globalLimit.allowed) {
    return errorResponse(
      new LicensingError("RATE_LIMITED"),
      globalLimit.retryAfterSeconds,
    );
  }

  let body: RedeemBody;
  try {
    body = parseRedeemBody(await readBoundedJson(request));
  } catch (error) {
    if (isLicensingError(error)) return errorResponse(error);
    return internalErrorResponse();
  }

  const codeLimit = runtime.limiter.consume(
    "recover-code",
    hashActivationCode(body.code, runtime.hashSecret),
    now,
  );
  if (!codeLimit.allowed) {
    return errorResponse(
      new LicensingError("RATE_LIMITED"),
      codeLimit.retryAfterSeconds,
    );
  }

  const installationLimit = runtime.limiter.consume(
    "recover-installation",
    hashInstallationId(body.installationId, runtime.hashSecret),
    now,
  );
  if (!installationLimit.allowed) {
    return errorResponse(
      new LicensingError("RATE_LIMITED"),
      installationLimit.retryAfterSeconds,
    );
  }

  try {
    const service = new ActivationService(runtime.context, {
      hashSecret: runtime.hashSecret,
      signer: runtime.signer,
      ...(runtime.now ? { now: runtime.now } : {}),
    });
    const result = service.recover(body);
    return Response.json(
      result,
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    if (isLicensingError(error)) return errorResponse(error);
    return internalErrorResponse();
  }
}

export async function handleDefaultStatus(request: Request): Promise<Response> {
  try {
    return await handleStatus(request, createDefaultMobileRuntime());
  } catch {
    return serviceUnavailableResponse();
  }
}

export async function handleRedeem(
  request: Request,
  runtime: MobileRuntime,
): Promise<Response> {
  const now = runtime.now?.().getTime();

  // The global bucket bounds the total work of the endpoint. No rotation of
  // the identity of the caller can empty it.
  const globalLimit = runtime.limiter.consume("redeem-global", "global", now);
  if (!globalLimit.allowed) {
    return errorResponse(
      new LicensingError("RATE_LIMITED"),
      globalLimit.retryAfterSeconds,
    );
  }

  let body: RedeemBody;
  try {
    body = parseRedeemBody(await readBoundedJson(request));
  } catch (error) {
    if (isLicensingError(error)) return errorResponse(error);
    return internalErrorResponse();
  }

  // The identity of an attempt is the fingerprint of the code and the
  // fingerprint of the installation, both computed by the server with its own
  // secret. The client address is never used: it is spoofable through a
  // header and it would let an attacker rotate the bucket at will.
  const codeLimit = runtime.limiter.consume(
    "redeem-code",
    hashActivationCode(body.code, runtime.hashSecret),
    now,
  );
  if (!codeLimit.allowed) {
    return errorResponse(
      new LicensingError("RATE_LIMITED"),
      codeLimit.retryAfterSeconds,
    );
  }

  const installationLimit = runtime.limiter.consume(
    "redeem-installation",
    hashInstallationId(body.installationId, runtime.hashSecret),
    now,
  );
  if (!installationLimit.allowed) {
    return errorResponse(
      new LicensingError("RATE_LIMITED"),
      installationLimit.retryAfterSeconds,
    );
  }

  try {
    const service = new ActivationService(runtime.context, {
      hashSecret: runtime.hashSecret,
      signer: runtime.signer,
      ...(runtime.now ? { now: runtime.now } : {}),
    });
    const result = service.redeem(body);
    return Response.json(
      {
        activationToken: result.activationToken,
        entitlement: result.entitlement,
        teacher: result.teacher,
        license: result.license,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    if (isLicensingError(error)) return errorResponse(error);
    return internalErrorResponse();
  }
}

export async function handleStatus(
  request: Request,
  runtime: MobileRuntime,
): Promise<Response> {
  const now = runtime.now?.().getTime();
  // The global bucket bounds the total calls of the endpoint and the token
  // bucket bounds the calls of one activation. The client address is never
  // used as an identity: it is spoofable and it would let an attacker rotate
  // the bucket at will.
  const globalLimit = runtime.limiter.consume("status-global", "global", now);
  if (!globalLimit.allowed) {
    return errorResponse(
      new LicensingError("RATE_LIMITED"),
      globalLimit.retryAfterSeconds,
    );
  }

  const token = tryParseBearerToken(request.headers.get("authorization"));
  if (token) {
    const tokenLimit = runtime.limiter.consume(
      "status-token",
      hashActivationToken(token, runtime.hashSecret),
      now,
    );
    if (!tokenLimit.allowed) {
      return errorResponse(
        new LicensingError("RATE_LIMITED"),
        tokenLimit.retryAfterSeconds,
      );
    }
  }

  try {
    const service = new ActivationService(runtime.context, {
      hashSecret: runtime.hashSecret,
      signer: runtime.signer,
      ...(runtime.now ? { now: runtime.now } : {}),
    });
    if (!token) throw new LicensingError("ACTIVATION_NOT_FOUND");
    const result = service.getStatus(token);
    return Response.json(result, {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    if (isLicensingError(error)) return errorResponse(error);
    return internalErrorResponse();
  }
}

function parseRedeemBody(value: unknown): RedeemBody {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new LicensingError("INVALID_CODE");
  }

  const body = value as Record<string, unknown>;
  const allowedKeys = new Set([
    "code",
    "installationId",
    "appVersion",
    "deviceName",
  ]);
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    throw new LicensingError("INVALID_CODE");
  }
  if (
    typeof body.code !== "string" ||
    typeof body.installationId !== "string" ||
    typeof body.appVersion !== "string" ||
    typeof body.deviceName !== "string"
  ) {
    throw new LicensingError("INVALID_CODE");
  }

  return {
    code: body.code,
    installationId: body.installationId,
    appVersion: body.appVersion,
    deviceName: body.deviceName,
  };
}

async function readBoundedJson(request: Request): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const declaredBytes = Number(contentLength);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_MOBILE_BODY_BYTES) {
      throw new LicensingError("INVALID_CODE");
    }
  }

  if (!request.body) throw new LicensingError("INVALID_CODE");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_MOBILE_BODY_BYTES) {
        await reader.cancel();
        throw new LicensingError("INVALID_CODE");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (isLicensingError(error)) throw error;
    throw new LicensingError("INVALID_CODE");
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new LicensingError("INVALID_CODE");
  }
}

function tryParseBearerToken(value: string | null): string | null {
  return value?.match(/^Bearer\s+([^\s]+)$/i)?.[1] ?? null;
}

function errorResponse(error: LicensingError, retryAfterSeconds?: number): Response {
  const headers: Record<string, string> = { "cache-control": "no-store" };
  if (retryAfterSeconds !== undefined) {
    headers["retry-after"] = String(retryAfterSeconds);
  }
  return Response.json(
    { code: error.code },
    { status: error.httpStatus, headers },
  );
}

function internalErrorResponse(): Response {
  return Response.json(
    { error: "Internal server error" },
    { status: 500, headers: { "cache-control": "no-store" } },
  );
}

function serviceUnavailableResponse(): Response {
  return Response.json(
    { error: "Service unavailable" },
    { status: 503, headers: { "cache-control": "no-store" } },
  );
}

const globalRateLimiter = globalThis as typeof globalThis & {
  sidnMobileRateLimiter?: InMemoryRateLimiter;
};

function getSharedRateLimiter(): InMemoryRateLimiter {
  globalRateLimiter.sidnMobileRateLimiter ??= new InMemoryRateLimiter(
    DEFAULT_MOBILE_RATE_LIMIT_POLICIES,
  );
  return globalRateLimiter.sidnMobileRateLimiter;
}
