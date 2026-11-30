import { adminError, toAdminApiError, type AdminApiError } from "@/http/errors";
import { assertSameOrigin } from "@/http/origin";
import { jsonResponse } from "@/http/responses";

import { createDefaultCitacionesRuntime, type CitacionesRuntime } from "./runtime";

export async function runCitacionesRequest(
  request: Request,
  runtime: CitacionesRuntime,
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

function errorResponse(error: AdminApiError): Response {
  return jsonResponse(
    {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    },
    {
      status: error.status,
      ...(error.headers ? { headers: error.headers } : {}),
    },
  );
}

export async function withCitacionesRuntime(
  request: Request,
  handler: (
    request: Request,
    runtime: CitacionesRuntime,
  ) => Promise<Response> | Response,
): Promise<Response> {
  let runtime: CitacionesRuntime;
  try {
    runtime = createDefaultCitacionesRuntime();
  } catch {
    return errorResponse(adminError("SERVICE_UNAVAILABLE"));
  }
  return runCitacionesRequest(request, runtime, () =>
    handler(request, runtime),
  );
}
