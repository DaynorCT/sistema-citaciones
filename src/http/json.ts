import { adminError, isAdminApiError } from "./errors";

/** Maximum accepted body size for an admin API request. */
export const MAX_ADMIN_BODY_BYTES = 16 * 1_024;

/**
 * Reads the JSON body of a request.
 *
 * The body must be JSON when present, must not exceed the size limit and must
 * decode to a JSON object. An absent body is treated as an empty object so
 * that endpoints without mandatory fields stay simple.
 */
export async function readOptionalJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  const contentType = request.headers.get("content-type");
  if (contentType !== null && !isJsonContentType(contentType)) {
    throw adminError("UNSUPPORTED_MEDIA_TYPE");
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const bytes = Number(declaredLength);
    if (!Number.isFinite(bytes) || bytes < 0) {
      throw adminError("VALIDATION_ERROR", { field: "content-length" });
    }
    if (bytes > MAX_ADMIN_BODY_BYTES) {
      throw adminError("PAYLOAD_TOO_LARGE");
    }
  }

  const raw = await readBoundedBytes(request);
  if (raw.byteLength === 0) return {};

  if (contentType === null) {
    throw adminError("UNSUPPORTED_MEDIA_TYPE");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    throw adminError("VALIDATION_ERROR", { reason: "invalid_json" });
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw adminError("VALIDATION_ERROR", { reason: "invalid_json" });
  }

  return parsed as Record<string, unknown>;
}

export function isJsonContentType(contentType: string): boolean {
  return (
    contentType.split(";")[0]?.trim().toLowerCase() === "application/json"
  );
}

async function readBoundedBytes(request: Request): Promise<Uint8Array> {
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_ADMIN_BODY_BYTES) {
        await reader.cancel();
        throw adminError("PAYLOAD_TOO_LARGE");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (isAdminApiError(error)) throw error;
    throw adminError("VALIDATION_ERROR", { reason: "unreadable_body" });
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body;
}
