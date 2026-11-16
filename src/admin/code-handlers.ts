import { adminError } from "@/http/errors";
import { requirePermission, requireSession } from "@/http/guard";
import { readOptionalJsonBody } from "@/http/json";
import { parseOptionalFilter, parsePagination } from "@/http/query";
import { jsonResponse, listResponse } from "@/http/responses";
import { ActivationCodeService } from "@/licensing/activation-code-service";
import { LicenseService } from "@/licensing/license-service";

import { AdminQueryService } from "./queries";
import { runAdminRequest } from "./runner";
import type { AdminRuntime } from "./runtime";
import { serializeActivationCode } from "./serializers";
import { optionalDate, requiredString, requireConfirmation } from "./validation";

const CODE_STATUSES = ["available", "redeemed", "revoked", "expired"] as const;

export async function handleListCodes(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "codes:read");

    const url = new URL(request.url);
    const page = parsePagination(url);
    const status = parseOptionalFilter(url, "status", CODE_STATUSES);
    const licenseId = url.searchParams.get("licenseId")?.trim() || undefined;

    const result = new AdminQueryService(runtime.context).listCodes({
      limit: page.limit,
      offset: page.offset,
      ...(status ? { status } : {}),
      ...(licenseId ? { licenseId } : {}),
    });

    return listResponse(
      result.items.map(serializeActivationCode),
      page,
      result.hasMore,
    );
  });
}

export async function handleCreateCode(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "codes:write");

    const body = await readOptionalJsonBody(request);
    const licenseId = requiredString(body, "licenseId", { maxLength: 100 });
    const expiresAt = optionalDate(body, "expiresAt");

    const license = new LicenseService(runtime.context, {
      now: runtime.now,
    }).get(licenseId);
    if (!license) throw adminError("LICENSE_NOT_FOUND");

    const codes = new ActivationCodeService(runtime.context, {
      hashSecret: runtime.hashSecret,
      now: runtime.now,
    });
    const created = codes.create(
      {
        licenseId,
        ...(expiresAt ? { expiresAt } : {}),
      },
      { type: "admin", id: auth.administrator.id },
    );

    const record = codes.get(created.id)!;

    // The plaintext code is shown exactly once, in this response.
    return jsonResponse(
      { item: serializeActivationCode(record), code: created.code },
      { status: 201 },
    );
  });
}

export async function handleRevokeCode(
  request: Request,
  runtime: AdminRuntime,
  codeId?: string,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "codes:write");

    const body = await readOptionalJsonBody(request);
    requireConfirmation(body);

    const record = new ActivationCodeService(runtime.context, {
      hashSecret: runtime.hashSecret,
      now: runtime.now,
    }).revoke(codeId ?? "", { type: "admin", id: auth.administrator.id });

    return jsonResponse({ item: serializeActivationCode(record) });
  });
}
