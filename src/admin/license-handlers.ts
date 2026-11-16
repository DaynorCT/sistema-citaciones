import { adminError } from "@/http/errors";
import { requirePermission, requireSession } from "@/http/guard";
import { readOptionalJsonBody } from "@/http/json";
import { parseOptionalFilter, parsePagination } from "@/http/query";
import { jsonResponse, listResponse } from "@/http/responses";
import { LicenseService } from "@/licensing/license-service";
import { TeacherService } from "@/licensing/teacher-service";

import { runAdminRequest } from "./runner";
import type { AdminRuntime } from "./runtime";
import { serializeLicense } from "./serializers";
import {
  optionalDate,
  optionalInteger,
  requiredString,
  requireConfirmation,
} from "./validation";

const LICENSE_STATUSES = ["active", "suspended", "revoked", "expired"] as const;
const DEFAULT_VALIDITY_DAYS = 365;
const DAY_MS = 86_400_000;

export async function handleListLicenses(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "licenses:read");

    const url = new URL(request.url);
    const page = parsePagination(url);
    const status = parseOptionalFilter(url, "status", LICENSE_STATUSES);
    const teacherId = url.searchParams.get("teacherId")?.trim() || undefined;

    const rows = new LicenseService(runtime.context, {
      now: runtime.now,
    }).list({
      ...(status ? { status } : {}),
      ...(teacherId ? { teacherId } : {}),
      limit: page.limit + 1,
      offset: page.offset,
    });

    return listResponse(
      rows.slice(0, page.limit).map(serializeLicense),
      page,
      rows.length > page.limit,
    );
  });
}

export async function handleCreateLicense(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "licenses:write");

    const body = await readOptionalJsonBody(request);
    const teacherId = requiredString(body, "teacherId", { maxLength: 100 });

    const teacher = new TeacherService(runtime.context).get(teacherId);
    if (!teacher) throw adminError("TEACHER_NOT_FOUND");

    const now = runtime.now();
    const startsAt = optionalDate(body, "startsAt") ?? now;
    const endsAt =
      optionalDate(body, "endsAt") ??
      new Date(startsAt.getTime() + DEFAULT_VALIDITY_DAYS * DAY_MS);
    const maxDevices =
      optionalInteger(body, "maxDevices", { min: 1, max: 1_000 }) ?? 1;
    const offlineGraceHours =
      optionalInteger(body, "offlineGraceHours", { min: 0, max: 8_760 }) ?? 72;

    const license = new LicenseService(runtime.context, {
      now: runtime.now,
    }).create(
      { teacherId, startsAt, endsAt, maxDevices, offlineGraceHours },
      { type: "admin", id: auth.administrator.id },
    );

    return jsonResponse({ item: serializeLicense(license) }, { status: 201 });
  });
}

export async function handleGetLicense(
  request: Request,
  runtime: AdminRuntime,
  licenseId?: string,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "licenses:read");

    const id = licenseId ?? "";
    const licenses = new LicenseService(runtime.context, { now: runtime.now });
    const license = licenses.get(id);
    if (!license) throw adminError("LICENSE_NOT_FOUND");

    const teacher = new TeacherService(runtime.context).get(license.teacherId);

    return jsonResponse({
      item: {
        ...serializeLicense(license),
        teacher: teacher
          ? {
              id: teacher.id,
              displayName: teacher.displayName,
              email: teacher.email,
            }
          : null,
      },
    });
  });
}

export async function handlePatchLicense(
  request: Request,
  runtime: AdminRuntime,
  licenseId?: string,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "licenses:write");

    const body = await readOptionalJsonBody(request);
    const id = licenseId ?? "";

    const maxDevices = optionalInteger(body, "maxDevices", {
      min: 1,
      max: 1_000,
    });
    const offlineGraceHours = optionalInteger(body, "offlineGraceHours", {
      min: 0,
      max: 8_760,
    });

    if (maxDevices === undefined && offlineGraceHours === undefined) {
      throw adminError("VALIDATION_ERROR", { reason: "empty_patch" });
    }

    const license = new LicenseService(runtime.context, {
      now: runtime.now,
    }).updatePolicy(
      id,
      {
        ...(maxDevices !== undefined ? { maxDevices } : {}),
        ...(offlineGraceHours !== undefined ? { offlineGraceHours } : {}),
      },
      { type: "admin", id: auth.administrator.id },
    );

    return jsonResponse({ item: serializeLicense(license) });
  });
}

export async function handleSuspendLicense(
  request: Request,
  runtime: AdminRuntime,
  licenseId?: string,
): Promise<Response> {
  return transitionLicense(request, runtime, licenseId, "suspend");
}

export async function handleReactivateLicense(
  request: Request,
  runtime: AdminRuntime,
  licenseId?: string,
): Promise<Response> {
  return transitionLicense(request, runtime, licenseId, "reactivate");
}

export async function handleRevokeLicense(
  request: Request,
  runtime: AdminRuntime,
  licenseId?: string,
): Promise<Response> {
  return transitionLicense(request, runtime, licenseId, "revoke");
}

export async function handleExtendLicense(
  request: Request,
  runtime: AdminRuntime,
  licenseId?: string,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "licenses:write");

    const body = await readOptionalJsonBody(request);
    const id = licenseId ?? "";
    const endsAt = optionalDate(body, "endsAt");
    if (!endsAt) {
      throw adminError("VALIDATION_ERROR", { field: "endsAt" });
    }

    const license = new LicenseService(runtime.context, {
      now: runtime.now,
    }).extend(id, endsAt, { type: "admin", id: auth.administrator.id });

    return jsonResponse({ item: serializeLicense(license) });
  });
}

async function transitionLicense(
  request: Request,
  runtime: AdminRuntime,
  licenseId: string | undefined,
  transition: "suspend" | "reactivate" | "revoke",
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "licenses:write");

    const body = await readOptionalJsonBody(request);
    if (transition === "suspend" || transition === "revoke") {
      // A suspension blocks the access and a revocation is permanent: both
      // require an explicit confirmation.
      requireConfirmation(body);
    }

    const id = licenseId ?? "";
    const licenses = new LicenseService(runtime.context, { now: runtime.now });
    const actor = { type: "admin" as const, id: auth.administrator.id };

    const license =
      transition === "suspend"
        ? licenses.suspend(id, actor)
        : transition === "reactivate"
          ? licenses.reactivate(id, actor)
          : licenses.revoke(id, actor);

    return jsonResponse({ item: serializeLicense(license) });
  });
}
