import { requirePermission, requireSession } from "@/http/guard";
import { readOptionalJsonBody } from "@/http/json";
import { parseOptionalFilter, parsePagination } from "@/http/query";
import { jsonResponse, listResponse } from "@/http/responses";
import { ActivationService } from "@/licensing/activation-service";

import { AdminQueryService } from "./queries";
import { runAdminRequest } from "./runner";
import { INERT_ENTITLEMENT_SIGNER, type AdminRuntime } from "./runtime";
import { serializeActivation } from "./serializers";
import { requireConfirmation } from "./validation";

const ACTIVATION_STATUSES = ["active", "revoked", "released", "expired"] as const;

export async function handleListActivations(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "activations:read");

    const url = new URL(request.url);
    const page = parsePagination(url);
    const status = parseOptionalFilter(url, "status", ACTIVATION_STATUSES);
    const licenseId = url.searchParams.get("licenseId")?.trim() || undefined;
    const teacherId = url.searchParams.get("teacherId")?.trim() || undefined;

    const result = new AdminQueryService(runtime.context).listActivations({
      limit: page.limit,
      offset: page.offset,
      ...(status ? { status } : {}),
      ...(licenseId ? { licenseId } : {}),
      ...(teacherId ? { teacherId } : {}),
    });

    return listResponse(
      result.items.map(serializeActivation),
      page,
      result.hasMore,
    );
  });
}

export async function handleRevokeActivation(
  request: Request,
  runtime: AdminRuntime,
  activationId?: string,
): Promise<Response> {
  return transitionActivation(request, runtime, activationId, "revoke");
}

export async function handleReleaseActivation(
  request: Request,
  runtime: AdminRuntime,
  activationId?: string,
): Promise<Response> {
  return transitionActivation(request, runtime, activationId, "release");
}

async function transitionActivation(
  request: Request,
  runtime: AdminRuntime,
  activationId: string | undefined,
  transition: "revoke" | "release",
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "activations:write");

    const body = await readOptionalJsonBody(request);
    requireConfirmation(body);

    const activations = new ActivationService(runtime.context, {
      hashSecret: runtime.hashSecret,
      signer: INERT_ENTITLEMENT_SIGNER,
      now: runtime.now,
    });
    const actor = { type: "admin" as const, id: auth.administrator.id };

    const activation =
      transition === "revoke"
        ? activations.revoke(activationId ?? "", actor)
        : activations.release(activationId ?? "", actor);

    return jsonResponse({ item: serializeActivation(activation) });
  });
}
