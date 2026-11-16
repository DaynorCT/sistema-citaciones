import { adminError, toAdminApiError, type AdminApiError } from "@/http/errors";
import { assertSameOrigin } from "@/http/origin";
import { jsonResponse } from "@/http/responses";

import { createDefaultAdminRuntime, type AdminRuntime } from "./runtime";

export interface AdminErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

/**
 * Runs an admin API handler with the same-origin guard and the safe error
 * envelope. Unexpected failures never expose a stack trace, SQL text or any
 * secret value.
 */
export async function runAdminRequest(
  request: Request,
  runtime: AdminRuntime,
  handler: () => Promise<Response> | Response,
): Promise<Response> {
  try {
    assertSameOrigin(request, runtime.allowedOrigins, {
      allowLocalHostFallback: runtime.allowLocalHostFallback,
    });
    return await handler();
  } catch (error) {
    return errorResponse(toAdminApiError(error));
  }
}

export function errorResponse(error: AdminApiError): Response {
  const body: AdminErrorBody = {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    },
  };

  return jsonResponse(body, {
    status: error.status,
    ...(error.headers ? { headers: error.headers } : {}),
  });
}

/**
 * Entry point used by the Next.js route handlers. A deployment without the
 * required secrets answers with a safe 503 instead of an internal error.
 */
export async function withDefaultAdminRuntime(
  request: Request,
  handler: (
    request: Request,
    runtime: AdminRuntime,
  ) => Promise<Response> | Response,
): Promise<Response> {
  let runtime: AdminRuntime;
  try {
    runtime = createDefaultAdminRuntime();
  } catch {
    return errorResponse(adminError("SERVICE_UNAVAILABLE"));
  }

  return runAdminRequest(request, runtime, () => handler(request, runtime));
}
