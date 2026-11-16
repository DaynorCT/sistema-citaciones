import { afterEach, describe, expect, it } from "vitest";

import {
  handleCreateTeacher,
  handleListTeachers,
  handlePatchTeacher,
} from "@/admin/teacher-handlers";
import { teachers } from "@/db/schema";

import {
  adminRequest,
  createAdminFixture,
  errorCodeOf,
  loginCookie,
  TEST_ORIGIN,
  type AdminFixture,
} from "./fixture";

const TEACHERS_URL = "http://localhost:3000/api/v1/admin/teachers";

describe("admin teachers API", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("creates, lists and patches a teacher", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const created = await handleCreateTeacher(
      adminRequest(TEACHERS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {
          externalId: "teacher-1",
          email: "maria@example.com",
          displayName: "María López",
        },
      }),
      fixture.runtime,
    );
    const createdBody = (await created.json()) as {
      item: { id: string; displayName: string; email: string };
    };

    expect(created.status).toBe(201);
    expect(createdBody.item.displayName).toBe("María López");
    expect(createdBody.item.email).toBe("maria@example.com");

    const patched = await handlePatchTeacher(
      adminRequest(`${TEACHERS_URL}/${createdBody.item.id}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: {
          displayName: "María López Soto",
          status: "suspended",
          confirm: true,
        },
      }),
      fixture.runtime,
      createdBody.item.id,
    );
    const patchedBody = (await patched.json()) as {
      item: { displayName: string; status: string };
    };

    expect(patched.status).toBe(200);
    expect(patchedBody.item.displayName).toBe("María López Soto");
    expect(patchedBody.item.status).toBe("suspended");

    const stored = fixture.database.context.db
      .select()
      .from(teachers)
      .get();
    expect(stored?.displayName).toBe("María López Soto");
    expect(stored?.status).toBe("suspended");
  });

  it("rejects an invalid teacher body", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleCreateTeacher(
      adminRequest(TEACHERS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { externalId: "teacher-1", displayName: "" },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(400);
    expect(await errorCodeOf(response)).toBe("VALIDATION_ERROR");
  });

  it("answers with a safe error for an unknown teacher", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handlePatchTeacher(
      adminRequest(`${TEACHERS_URL}/missing`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { displayName: "Nobody" },
      }),
      fixture.runtime,
      "missing",
    );

    expect(response.status).toBe(404);
    const body = await response.json();
    expect((body as { error: { code: string } }).error.code).toBe(
      "TEACHER_NOT_FOUND",
    );
    expect(JSON.stringify(body)).not.toContain("stack");
  });

  it("forbids writes to the auditor and allows reads", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.auditor.email);

    const forbidden = await handleCreateTeacher(
      adminRequest(TEACHERS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { externalId: "teacher-1", displayName: "María" },
      }),
      fixture.runtime,
    );

    expect(forbidden.status).toBe(403);
    expect(await errorCodeOf(forbidden)).toBe("FORBIDDEN");

    const allowed = await handleListTeachers(
      adminRequest(TEACHERS_URL, { cookie }),
      fixture.runtime,
    );

    expect(allowed.status).toBe(200);
  });

  it("requires an active session", async () => {
    fixture = await createAdminFixture();

    const response = await handleListTeachers(
      adminRequest(TEACHERS_URL),
      fixture.runtime,
    );

    expect(response.status).toBe(401);
    expect(await errorCodeOf(response)).toBe("UNAUTHENTICATED");
  });

  it("bounds the pagination of the list", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleListTeachers(
      adminRequest(`${TEACHERS_URL}?limit=1000&offset=0`, { cookie }),
      fixture.runtime,
    );
    const body = (await response.json()) as {
      items: unknown[];
      page: { limit: number; offset: number; count: number; hasMore: boolean };
    };

    expect(response.status).toBe(200);
    expect(body.page.limit).toBe(100);
    expect(body.page.count).toBe(body.items.length);
  });

  it("rejects an invalid pagination parameter", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleListTeachers(
      adminRequest(`${TEACHERS_URL}?limit=-1`, { cookie }),
      fixture.runtime,
    );

    expect(response.status).toBe(400);
    expect(await errorCodeOf(response)).toBe("VALIDATION_ERROR");
  });
});
