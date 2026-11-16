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

const ITEM = { id: "item-1" };

describe("suspension API contract", () => {
  it("suspends a license with an explicit confirmation", async () => {
    const { calls, fetchImpl } = recorder({ item: ITEM });
    const api = createAdminApiClient({ fetchImpl });

    await api.suspendLicense("lic-1", { confirm: true });

    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("/api/v1/admin/licenses/lic-1/suspend");
    expect(calls[0]?.body).toEqual({ confirm: true });
  });

  it("reactivates a license without a confirmation", async () => {
    const { calls, fetchImpl } = recorder({ item: ITEM });
    const api = createAdminApiClient({ fetchImpl });

    await api.reactivateLicense("lic-1");

    expect(calls[0]?.url).toBe("/api/v1/admin/licenses/lic-1/reactivate");
    expect(calls[0]?.body).toEqual({});
  });

  it("suspends an administrator with an explicit confirmation", async () => {
    const { calls, fetchImpl } = recorder({ item: ITEM });
    const api = createAdminApiClient({ fetchImpl });

    await api.suspendAdministrator("adm-1", { confirm: true });

    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("/api/v1/admin/administrators/adm-1/suspend");
    expect(calls[0]?.body).toEqual({ confirm: true });
  });

  it("forwards the confirmation of a teacher suspension", async () => {
    const { calls, fetchImpl } = recorder({ item: ITEM });
    const api = createAdminApiClient({ fetchImpl });

    await api.updateTeacher("doc-1", {
      status: "suspended",
      confirm: true,
    });
    await api.updateTeacher("doc-2", { displayName: "María López" });

    expect(calls[0]?.method).toBe("PATCH");
    expect(calls[0]?.url).toBe("/api/v1/admin/teachers/doc-1");
    expect(calls[0]?.body).toEqual({ status: "suspended", confirm: true });
    expect(calls[1]?.body).toEqual({ displayName: "María López" });
  });

  it("always confirms a teacher suspension in the request body", async () => {
    const { calls, fetchImpl } = recorder({ item: ITEM });
    const api = createAdminApiClient({ fetchImpl });

    await api.updateTeacher("doc-1", { status: "suspended" });
    await api.updateTeacher("doc-2", { status: "active" });

    expect(calls[0]?.body).toEqual({ status: "suspended", confirm: true });
    // The reactivation and the ordinary edits never need a confirmation.
    expect(calls[1]?.body).toEqual({ status: "active" });
  });
});
