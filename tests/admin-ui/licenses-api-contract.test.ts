import { describe, expect, it } from "vitest";

import { createAdminApiClient } from "@/lib/admin-api";

interface Recorded {
  url: string;
  method: string;
  body: unknown;
}

function recorder(payload: unknown) {
  const calls: Recorded[] = [];

  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      body:
        typeof init?.body === "string"
          ? (JSON.parse(init.body) as unknown)
          : undefined,
    });
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  return { calls, fetchImpl };
}

const EMPTY_PAGE = {
  items: [],
  page: { limit: 25, offset: 0, count: 0, hasMore: false },
};

const LICENSE = {
  id: "lic-1",
  teacherId: "doc-1",
  status: "active",
  version: 1,
  startsAt: "2026-11-13T00:00:00.000Z",
  endsAt: "2027-11-13T00:00:00.000Z",
  maxDevices: 1,
  offlineGraceHours: 72,
  revokedAt: null,
  createdAt: "2026-11-13T00:00:00.000Z",
  updatedAt: "2026-11-13T00:00:00.000Z",
};

describe("licenses API contract", () => {
  it("lists the licenses with the filters of the panel", async () => {
    const { calls, fetchImpl } = recorder(EMPTY_PAGE);
    const api = createAdminApiClient({ fetchImpl });

    await api.listLicenses({
      limit: 25,
      offset: 50,
      status: "active",
      teacherId: "doc-1",
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe(
      "/api/v1/admin/licenses?limit=25&offset=50&status=active&teacherId=doc-1",
    );
  });

  it("reads a license by its identifier", async () => {
    const { calls, fetchImpl } = recorder({ item: LICENSE });
    const api = createAdminApiClient({ fetchImpl });

    await api.getLicense("lic-1");

    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("/api/v1/admin/licenses/lic-1");
  });

  it("creates a license for a teacher", async () => {
    const { calls, fetchImpl } = recorder({ item: LICENSE });
    const api = createAdminApiClient({ fetchImpl });

    await api.createLicense({
      teacherId: "doc-1",
      startsAt: "2026-11-13T00:00:00.000Z",
      endsAt: "2027-11-13T00:00:00.000Z",
      maxDevices: 2,
      offlineGraceHours: 48,
    });

    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("/api/v1/admin/licenses");
    expect(calls[0]?.body).toEqual({
      teacherId: "doc-1",
      startsAt: "2026-11-13T00:00:00.000Z",
      endsAt: "2027-11-13T00:00:00.000Z",
      maxDevices: 2,
      offlineGraceHours: 48,
    });
  });

  it("updates the device policy with a patch", async () => {
    const { calls, fetchImpl } = recorder({ item: LICENSE });
    const api = createAdminApiClient({ fetchImpl });

    await api.updateLicensePolicy("lic-1", {
      maxDevices: 3,
      offlineGraceHours: 24,
    });

    expect(calls[0]?.method).toBe("PATCH");
    expect(calls[0]?.url).toBe("/api/v1/admin/licenses/lic-1");
    expect(calls[0]?.body).toEqual({
      maxDevices: 3,
      offlineGraceHours: 24,
    });
  });

  it("suspends and reactivates with an explicit transition", async () => {
    const { calls, fetchImpl } = recorder({ item: LICENSE });
    const api = createAdminApiClient({ fetchImpl });

    await api.suspendLicense("lic-1", { confirm: true });
    await api.reactivateLicense("lic-1");

    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("/api/v1/admin/licenses/lic-1/suspend");
    expect(calls[0]?.body).toEqual({ confirm: true });
    expect(calls[1]?.method).toBe("POST");
    expect(calls[1]?.url).toBe("/api/v1/admin/licenses/lic-1/reactivate");
  });

  it("revokes a license only with an explicit confirmation", async () => {
    const { calls, fetchImpl } = recorder({ item: LICENSE });
    const api = createAdminApiClient({ fetchImpl });

    await api.revokeLicense("lic-1");

    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("/api/v1/admin/licenses/lic-1/revoke");
    expect(calls[0]?.body).toEqual({ confirm: true });
  });

  it("extends the validity of a license", async () => {
    const { calls, fetchImpl } = recorder({ item: LICENSE });
    const api = createAdminApiClient({ fetchImpl });

    await api.extendLicense("lic-1", "2028-11-13T00:00:00.000Z");

    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("/api/v1/admin/licenses/lic-1/extend");
    expect(calls[0]?.body).toEqual({ endsAt: "2028-11-13T00:00:00.000Z" });
  });

  it("lists the teachers of the directory", async () => {
    const { calls, fetchImpl } = recorder(EMPTY_PAGE);
    const api = createAdminApiClient({ fetchImpl });

    await api.listTeachers({ limit: 100, offset: 0 });

    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("/api/v1/admin/teachers?limit=100&offset=0");
  });
});
