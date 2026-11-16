import {
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
  type KeyLike,
} from "node:crypto";

export const ENTITLEMENT_ALGORITHM = "EdDSA";
export const ED25519_PRIVATE_KEY_ENV_VAR = "SIDN_LICENSE_PRIVATE_KEY";

export interface EntitlementClaims {
  licenseId: string;
  activationId: string;
  version: number;
  exp: number;
  offlineGraceHours: number;
  status?: "ACTIVE" | "SUSPENDED" | "REVOKED" | "EXPIRED" | "DEVICE_REVOKED";
  teacherEmail?: string | null;
  installationId?: string | null;
}

export interface EntitlementSigner {
  sign(claims: EntitlementClaims): string;
}

export type EntitlementVerification =
  | { ok: true; claims: EntitlementClaims }
  | {
      ok: false;
      reason:
        | "malformed_token"
        | "unsupported_algorithm"
        | "invalid_signature"
        | "invalid_claims";
    };

/** Signs the compact entitlement consumed by the Expo application. */
export class Ed25519EntitlementSigner implements EntitlementSigner {
  readonly #privateKey: KeyLike;

  constructor(privateKeyPem: string) {
    if (!privateKeyPem.trim()) {
      throw new Error("The Ed25519 private signing key is required.");
    }

    this.#privateKey = createPrivateKey(privateKeyPem);
  }

  sign(claims: EntitlementClaims): string {
    assertClaims(claims);

    const header = encodeJson({ alg: ENTITLEMENT_ALGORITHM, typ: "JWT" });
    const payload = encodeJson({
      licenseId: claims.licenseId,
      activationId: claims.activationId,
      version: claims.version,
      exp: claims.exp,
      offlineGraceHours: claims.offlineGraceHours,
      ...(claims.status ? { status: claims.status } : {}),
      ...(claims.teacherEmail !== undefined
        ? { teacherEmail: claims.teacherEmail }
        : {}),
      ...(claims.installationId !== undefined
        ? { installationId: claims.installationId }
        : {}),
    });
    const signingInput = `${header}.${payload}`;
    const signature = sign(null, Buffer.from(signingInput, "utf8"), this.#privateKey);

    return `${signingInput}.${signature.toString("base64url")}`;
  }
}

export function createEntitlementSignerFromEnvironment(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Ed25519EntitlementSigner {
  const privateKey = env[ED25519_PRIVATE_KEY_ENV_VAR]?.trim();
  if (!privateKey) {
    throw new Error(`${ED25519_PRIVATE_KEY_ENV_VAR} is required.`);
  }

  return new Ed25519EntitlementSigner(privateKey);
}

/** Verifies a compact entitlement. Intended for diagnostics and tests. */
export function verifyEntitlement(
  token: string,
  publicKey: KeyLike,
): EntitlementVerification {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "malformed_token" };

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = decodeJson(encodedHeader);
  const payload = decodeJson(encodedPayload);
  const signature = decodeBase64Url(encodedSignature);

  if (!header || !payload || !signature || signature.length !== 64) {
    return { ok: false, reason: "malformed_token" };
  }
  if (header.alg !== ENTITLEMENT_ALGORITHM) {
    return { ok: false, reason: "unsupported_algorithm" };
  }

  const key = typeof publicKey === "string" ? createPublicKey(publicKey) : publicKey;
  const valid = verify(
    null,
    Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8"),
    key,
    signature,
  );
  if (!valid) return { ok: false, reason: "invalid_signature" };

  const claims = readClaims(payload);
  if (!claims) return { ok: false, reason: "invalid_claims" };
  return { ok: true, claims };
}

function assertClaims(claims: EntitlementClaims): void {
  if (!claims.licenseId.trim()) throw new Error("licenseId is required.");
  if (!claims.activationId.trim()) throw new Error("activationId is required.");
  if (!Number.isInteger(claims.version) || claims.version < 1) {
    throw new Error("version must be a positive integer.");
  }
  if (!Number.isInteger(claims.exp) || claims.exp <= 0) {
    throw new Error("exp must be a positive unix timestamp in seconds.");
  }
  if (
    !Number.isInteger(claims.offlineGraceHours) ||
    claims.offlineGraceHours < 0
  ) {
    throw new Error("offlineGraceHours must be a non-negative integer.");
  }
}

function readClaims(payload: Record<string, unknown>): EntitlementClaims | null {
  const licenseId = readIdentifier(payload.licenseId);
  const activationId = readIdentifier(payload.activationId);
  const version = payload.version;
  const exp = payload.exp;
  const offlineGraceHours = payload.offlineGraceHours;

  if (
    !licenseId ||
    !activationId ||
    !Number.isInteger(version) ||
    Number(version) < 1 ||
    !Number.isInteger(exp) ||
    Number(exp) <= 0 ||
    !Number.isInteger(offlineGraceHours) ||
    Number(offlineGraceHours) < 0
  ) {
    return null;
  }

  return {
    licenseId,
    activationId,
    version: Number(version),
    exp: Number(exp),
    offlineGraceHours: Number(offlineGraceHours),
    ...(typeof payload.status === "string"
      ? { status: payload.status as EntitlementClaims["status"] }
      : {}),
    ...(typeof payload.teacherEmail === "string"
      ? { teacherEmail: payload.teacherEmail }
      : {}),
    ...(typeof payload.installationId === "string"
      ? { installationId: payload.installationId }
      : {}),
  };
}

function encodeJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function decodeJson(value: string): Record<string, unknown> | null {
  const bytes = decodeBase64Url(value);
  if (!bytes) return null;

  try {
    const parsed: unknown = JSON.parse(bytes.toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function decodeBase64Url(value: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) {
    return null;
  }

  const decoded = Buffer.from(value, "base64url");
  return decoded.toString("base64url") === value ? decoded : null;
}

function readIdentifier(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
