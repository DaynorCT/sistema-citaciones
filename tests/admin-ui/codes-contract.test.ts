import { describe, expect, it } from "vitest";

import {
  CODE_STATUS_FILTERS,
  buildCodeListQuery,
  loadLicenseDirectory,
  parseCodeStatusFilter,
  parseCreateCodeForm,
  parseLicenseIdFilter,
} from "@/app/admin/(panel)/codigos/codes-contract";
import type { License, ListResult } from "@/lib/admin-api";

function license(id: string, status: License["status"] = "active"): License {
  return {
    id,
    teacherId: `teacher-${id}`,
    status,
    version: 1,
    startsAt: "2026-11-13T00:00:00.000Z",
    endsAt: "2027-11-13T00:00:00.000Z",
    maxDevices: 1,
    offlineGraceHours: 72,
    revokedAt: null,
    createdAt: "2026-11-13T00:00:00.000Z",
    updatedAt: "2026-11-13T00:00:00.000Z",
  };
}

function page<T>(
  items: T[],
  options: { offset: number; hasMore: boolean },
): ListResult<T> {
  return {
    items,
    page: {
      limit: 100,
      offset: options.offset,
      count: items.length,
      hasMore: options.hasMore,
    },
  };
}

describe("codes status filter", () => {
  it("offers every status accepted by the admin API", () => {
    expect(CODE_STATUS_FILTERS.map((filter) => filter.value)).toEqual([
      "",
      "available",
      "redeemed",
      "revoked",
      "expired",
    ]);
  });

  it("keeps a known status and ignores an unknown one", () => {
    expect(parseCodeStatusFilter("available")).toBe("available");
    expect(parseCodeStatusFilter("redeemed")).toBe("redeemed");
    expect(parseCodeStatusFilter("inventado")).toBe("");
    expect(parseCodeStatusFilter(null)).toBe("");
    expect(parseCodeStatusFilter("")).toBe("");
  });
});

describe("codes license filter", () => {
  it("keeps a valid identifier and drops an empty or oversized one", () => {
    expect(parseLicenseIdFilter("lic-123")).toBe("lic-123");
    expect(parseLicenseIdFilter(" lic-123 ")).toBe("lic-123");
    expect(parseLicenseIdFilter("")).toBeUndefined();
    expect(parseLicenseIdFilter(null)).toBeUndefined();
    expect(parseLicenseIdFilter("x".repeat(101))).toBeUndefined();
  });
});

describe("codes list query", () => {
  it("omits filters that are not applied", () => {
    expect(buildCodeListQuery({ status: "", offset: 0 })).toEqual({
      limit: 25,
      offset: 0,
    });

    expect(
      buildCodeListQuery({
        status: "available",
        licenseId: "lic-1",
        offset: 50,
        limit: 10,
      }),
    ).toEqual({
      limit: 10,
      offset: 50,
      status: "available",
      licenseId: "lic-1",
    });
  });

  it("never sends a negative offset", () => {
    expect(buildCodeListQuery({ status: "", offset: -10 }).offset).toBe(0);
  });
});

describe("create code form", () => {
  const now = new Date("2026-11-13T12:00:00.000Z");

  it("requires an existing license", () => {
    const result = parseCreateCodeForm({ licenseId: "  " }, now);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("Selecciona la licencia del código.");
    }
  });

  it("uses the API default expiry when no date is provided", () => {
    expect(parseCreateCodeForm({ licenseId: "lic-1" }, now)).toEqual({
      ok: true,
      value: { licenseId: "lic-1" },
    });
  });

  it("reads the optional expiry as an ISO instant", () => {
    expect(
      parseCreateCodeForm(
        { licenseId: "lic-1", expiresAt: "2027-11-13" },
        now,
      ),
    ).toEqual({
      ok: true,
      value: {
        licenseId: "lic-1",
        expiresAt: "2027-11-13T00:00:00.000Z",
      },
    });
  });

  it("rejects an invalid or non-future expiry", () => {
    const invalid = parseCreateCodeForm(
      { licenseId: "lic-1", expiresAt: "13/11/2027" },
      now,
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error).toBe("La fecha de expiración no es válida.");
    }

    const past = parseCreateCodeForm(
      { licenseId: "lic-1", expiresAt: "2026-11-13" },
      now,
    );
    expect(past.ok).toBe(false);
    if (!past.ok) {
      expect(past.error).toBe(
        "La fecha de expiración debe ser posterior al momento actual.",
      );
    }
  });
});

describe("license directory", () => {
  it("loads the pages needed by the code form and license filter", async () => {
    const requested: { limit: number; offset: number }[] = [];
    const listLicenses = async (params: {
      limit: number;
      offset: number;
    }): Promise<ListResult<License>> => {
      requested.push(params);
      if (params.offset === 0) {
        return page([license("lic-1")], { offset: 0, hasMore: true });
      }
      return page([license("lic-2")], {
        offset: params.offset,
        hasMore: false,
      });
    };

    const directory = await loadLicenseDirectory(listLicenses);

    expect(requested).toEqual([
      { limit: 100, offset: 0 },
      { limit: 100, offset: 100 },
    ]);
    expect(directory.licenses.map((item) => item.id)).toEqual([
      "lic-1",
      "lic-2",
    ]);
    expect(directory.hasMore).toBe(false);
  });

  it("bounds the number of license pages", async () => {
    let calls = 0;
    const listLicenses = async (params: {
      limit: number;
      offset: number;
    }): Promise<ListResult<License>> => {
      calls += 1;
      return page([license(`lic-${params.offset}`)], {
        offset: params.offset,
        hasMore: true,
      });
    };

    const directory = await loadLicenseDirectory(listLicenses, 2);

    expect(calls).toBe(2);
    expect(directory.licenses).toHaveLength(2);
    expect(directory.hasMore).toBe(true);
  });
});
