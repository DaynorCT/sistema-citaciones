import { describe, expect, it } from "vitest";

import { createAdminApiClient } from "@/lib/admin-api";

function recorder(payload: unknown) {
  const calls: { method?: string; url?: string; body?: string }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({
      method: init?.method,
      url: String(input),
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { calls, fetchImpl };
}

describe("devices API contract", () => {
  it("lists devices with bounded filters", async () => {
    const { calls, fetchImpl } = recorder({ items: [], page: { limit: 25, offset: 0, count: 0, hasMore: false } });
    const api = createAdminApiClient({ fetchImpl });
    await api.listActivations({ limit: 25, offset: 50, status: "active", licenseId: "license-1" });
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("/api/v1/admin/activations?limit=25&offset=50&status=active&licenseId=license-1");
  });

  it("revokes and releases only with explicit confirmation", async () => {
    const { calls, fetchImpl } = recorder({ item: { id: "activation-1" } });
    const api = createAdminApiClient({ fetchImpl });
    await api.revokeActivation("activation-1");
    await api.releaseActivation("activation-1");
    expect(calls[0]?.url).toBe("/api/v1/admin/activations/activation-1/revoke");
    expect(calls[0]?.body).toBe('{"confirm":true}');
    expect(calls[1]?.url).toBe("/api/v1/admin/activations/activation-1/release");
    expect(calls[1]?.body).toBe('{"confirm":true}');
  });
});
