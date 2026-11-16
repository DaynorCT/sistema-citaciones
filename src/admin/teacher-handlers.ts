import { adminError } from "@/http/errors";
import { requirePermission, requireSession } from "@/http/guard";
import { readOptionalJsonBody } from "@/http/json";
import { parseOptionalFilter, parsePagination } from "@/http/query";
import { jsonResponse, listResponse } from "@/http/responses";
import { TeacherService } from "@/licensing/teacher-service";

import { runAdminRequest } from "./runner";
import type { AdminRuntime } from "./runtime";
import { serializeTeacher } from "./serializers";
import {
  optionalEmail,
  optionalEnum,
  optionalString,
  requireConfirmation,
  requiredString,
} from "./validation";

const TEACHER_STATUSES = ["active", "suspended"] as const;

export async function handleListTeachers(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "teachers:read");

    const url = new URL(request.url);
    const page = parsePagination(url);
    const status = parseOptionalFilter(url, "status", TEACHER_STATUSES);

    const rows = new TeacherService(runtime.context).list({
      ...(status ? { status } : {}),
      limit: page.limit + 1,
      offset: page.offset,
    });

    return listResponse(
      rows.slice(0, page.limit).map(serializeTeacher),
      page,
      rows.length > page.limit,
    );
  });
}

export async function handleCreateTeacher(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "teachers:write");

    const body = await readOptionalJsonBody(request);
    const externalId = requiredString(body, "externalId", { maxLength: 200 });
    const displayName = requiredString(body, "displayName", {
      maxLength: 200,
    });
    const email = optionalEmail(body, "email") ?? null;

    const teacher = new TeacherService(runtime.context).create(
      { externalId, displayName, email },
      { type: "admin", id: auth.administrator.id },
    );

    return jsonResponse(
      { item: serializeTeacher(teacher) },
      { status: 201 },
    );
  });
}

export async function handlePatchTeacher(
  request: Request,
  runtime: AdminRuntime,
  teacherId?: string,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "teachers:write");

    const body = await readOptionalJsonBody(request);
    const id = teacherId ?? requiredString(body, "id", { maxLength: 100 });

    const displayName = optionalString(body, "displayName", {
      maxLength: 200,
    });
    const email = optionalEmail(body, "email");
    const status = optionalEnum(body, "status", TEACHER_STATUSES);

    if (
      displayName === undefined &&
      email === undefined &&
      status === undefined
    ) {
      throw adminError("VALIDATION_ERROR", { reason: "empty_patch" });
    }

    const teachers = new TeacherService(runtime.context);
    const teacher = teachers.get(id);
    if (!teacher) throw adminError("TEACHER_NOT_FOUND");

    // A suspension blocks the access of the teacher, so it requires an
    // explicit confirmation. The reactivation and the ordinary edits do not.
    if (status === "suspended" && teacher.status !== "suspended") {
      requireConfirmation(body);
    }

    const updated = teachers.update(
      id,
      {
        ...(displayName !== undefined ? { displayName } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(status !== undefined ? { status } : {}),
      },
      { type: "admin", id: auth.administrator.id },
    );

    return jsonResponse({ item: serializeTeacher(updated) });
  });
}
