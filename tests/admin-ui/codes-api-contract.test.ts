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

const CODE = {
  id: "code-1",
  licenseId: "lic-1",
  status: "available",
  expiresAt: "2027-11-13T00:00:00.000Z",
  redeemedAt: null,
  createdAt: "2026-11-13T12:00:00.000Z",
  updatedAt: "2026-11-13T12:00:00.000Z",
};

describe("codes API contract", () => {
  it("lists the codes with the filters of the panel", async () => {
    const { calls, fetchImpl } = recorder(EMPTY_PAGE);
    const api = createAdminApiClient({ fetchImpl });

    await api.listCodes({
      limit: 25,
      offset: 50,
      status: "available",
      licenseId: "lic-1",
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe(
      "/api/v1/admin/codes?limit=25&offset=50&status=available&licenseId=lic-1",
    );
  });

  it("creates a code for a license and returns its one-time plaintext", async () => {
    const { calls, fetchImpl } = recorder({
      item: CODE,
      code: "SIDN-7K4M-9Q2X-P8RT",
    });
    const api = createAdminApiClient({ fetchImpl });

    const result = await api.createCode({
      licenseId: "lic-1",
      expiresAt: "2027-11-13T00:00:00.000Z",
    });

    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("/api/v1/admin/codes");
    expect(calls[0]?.body).toEqual({
      licenseId: "lic-1",
      expiresAt: "2027-11-13T00:00:00.000Z",
    });
    expect(result).toEqual({
      item: CODE,
      code: "SIDN-7K4M-9Q2X-P8RT",
    });
  });

  it("revokes an available code only with an explicit confirmation", async () => {
    const { calls, fetchImpl } = recorder({ item: { ...CODE, status: "revoked" } });
    const api = createAdminApiClient({ fetchImpl });

    await api.revokeCode("code-1");

    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("/api/v1/admin/codes/code-1/revoke");
    expect(calls[0]?.body).toEqual({ confirm: true });
  });
});
