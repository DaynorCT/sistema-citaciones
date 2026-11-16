import { describe, expect, it } from "vitest";

import {
  DEFAULT_MAX_DEVICES,
  DEFAULT_OFFLINE_GRACE_HOURS,
  LICENSE_STATUS_FILTERS,
  availableLicenseActions,
  buildLicenseListQuery,
  indexTeachers,
  loadTeacherDirectory,
  parseCreateLicenseForm,
  parseExtendForm,
  parseLicenseStatusFilter,
  parsePolicyForm,
  parseTeacherIdFilter,
  suggestExtendedEnd,
  toDateInputValue,
  toIsoDate,
} from "@/app/admin/(panel)/licencias/licenses-contract";
import type { ListResult, Teacher } from "@/lib/admin-api";

function teacher(id: string, displayName: string): Teacher {
  return {
    id,
    externalId: displayName,
    email: null,
    displayName,
    status: "active",
    createdAt: null,
    updatedAt: null,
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

describe("licenses status filter", () => {
  it("offers every status of the admin API", () => {
    expect(LICENSE_STATUS_FILTERS.map((filter) => filter.value)).toEqual([
      "",
      "active",
      "suspended",
      "revoked",
      "expired",
    ]);
  });

  it("keeps a known status and ignores an unknown one", () => {
    expect(parseLicenseStatusFilter("suspended")).toBe("suspended");
    expect(parseLicenseStatusFilter("active")).toBe("active");
    expect(parseLicenseStatusFilter("inventado")).toBe("");
    expect(parseLicenseStatusFilter(null)).toBe("");
    expect(parseLicenseStatusFilter("")).toBe("");
  });
});

describe("licenses teacher filter", () => {
  it("keeps a valid identifier and drops an empty or oversized one", () => {
    expect(parseTeacherIdFilter("abc-123")).toBe("abc-123");
    expect(parseTeacherIdFilter(" abc-123 ")).toBe("abc-123");
    expect(parseTeacherIdFilter("")).toBeUndefined();
    expect(parseTeacherIdFilter(null)).toBeUndefined();
    expect(parseTeacherIdFilter("x".repeat(101))).toBeUndefined();
  });
});

describe("licenses list query", () => {
  it("omits the filters that are not applied", () => {
    expect(
      buildLicenseListQuery({ status: "", offset: 0 }),
    ).toEqual({ limit: 25, offset: 0 });

    expect(
      buildLicenseListQuery({
        status: "active",
        teacherId: "doc-1",
        offset: 50,
        limit: 10,
      }),
    ).toEqual({
      limit: 10,
      offset: 50,
      status: "active",
      teacherId: "doc-1",
    });
  });

  it("never sends a negative offset", () => {
    expect(buildLicenseListQuery({ status: "", offset: -10 }).offset).toBe(0);
  });
});

describe("license dates", () => {
  it("converts a date field into an ISO instant", () => {
    expect(toIsoDate("2027-11-13")).toBe("2027-11-13T00:00:00.000Z");
    expect(toIsoDate("13/11/2027")).toBeNull();
    expect(toIsoDate("2027-02-31")).toBeNull();
    expect(toIsoDate("")).toBeNull();
    expect(toIsoDate(null)).toBeNull();
  });

  it("reads an ISO instant as the value of a date input", () => {
    expect(toDateInputValue("2027-11-13T00:00:00.000Z")).toBe("2027-11-13");
    expect(toDateInputValue(null)).toBe("");
    expect(toDateInputValue("no-es-fecha")).toBe("");
  });

  it("suggests the default validity after the current end", () => {
    // The API adds 365 days to the current end, so the suggestion does too.
    expect(suggestExtendedEnd("2027-11-13T00:00:00.000Z")).toBe("2028-11-12");
    expect(
      suggestExtendedEnd(null, new Date("2026-11-13T00:00:00.000Z")),
    ).toBe("2027-11-13");
  });
});

describe("create license form", () => {
  it("requires a teacher", () => {
    const result = parseCreateLicenseForm({ teacherId: "  " });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("Selecciona el docente de la licencia.");
    }
  });

  it("applies the defaults of the API", () => {
    const result = parseCreateLicenseForm({ teacherId: "doc-1" });
    expect(result).toEqual({
      ok: true,
      value: {
        teacherId: "doc-1",
        maxDevices: DEFAULT_MAX_DEVICES,
        offlineGraceHours: DEFAULT_OFFLINE_GRACE_HOURS,
      },
    });
  });

  it("reads the optional dates as ISO instants", () => {
    const result = parseCreateLicenseForm({
      teacherId: "doc-1",
      startsAt: "2026-11-13",
      endsAt: "2027-11-13",
      maxDevices: "3",
      offlineGraceHours: "24",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        teacherId: "doc-1",
        startsAt: "2026-11-13T00:00:00.000Z",
        endsAt: "2027-11-13T00:00:00.000Z",
        maxDevices: 3,
        offlineGraceHours: 24,
      },
    });
  });

  it("rejects an invalid date and an inverted range", () => {
    const invalid = parseCreateLicenseForm({
      teacherId: "doc-1",
      startsAt: "13-11-2026",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error).toBe("La fecha de inicio no es válida.");
    }

    const inverted = parseCreateLicenseForm({
      teacherId: "doc-1",
      startsAt: "2027-11-13",
      endsAt: "2026-11-13",
    });
    expect(inverted.ok).toBe(false);
    if (!inverted.ok) {
      expect(inverted.error).toBe(
        "La fecha de fin debe ser posterior a la fecha de inicio.",
      );
    }
  });

  it("rejects a device limit out of range", () => {
    for (const maxDevices of ["0", "1001", "2.5", "abc"]) {
      const result = parseCreateLicenseForm({
        teacherId: "doc-1",
        maxDevices,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBe(
          "El máximo de dispositivos debe ser un número entero entre 1 y 1000.",
        );
      }
    }
  });

  it("rejects an offline grace out of range", () => {
    for (const offlineGraceHours of ["-1", "8761", "1.5", "abc"]) {
      const result = parseCreateLicenseForm({
        teacherId: "doc-1",
        offlineGraceHours,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toBe(
          "Las horas de gracia offline deben ser un número entero entre 0 y 8760.",
        );
      }
    }
  });
});

describe("license policy form", () => {
  it("reads the policy of the license", () => {
    expect(
      parsePolicyForm({ maxDevices: "5", offlineGraceHours: "48" }),
    ).toEqual({
      ok: true,
      value: { maxDevices: 5, offlineGraceHours: 48 },
    });
  });

  it("rejects values out of the range of the API", () => {
    const devices = parsePolicyForm({
      maxDevices: "0",
      offlineGraceHours: "48",
    });
    expect(devices.ok).toBe(false);

    const grace = parsePolicyForm({
      maxDevices: "2",
      offlineGraceHours: "8761",
    });
    expect(grace.ok).toBe(false);
  });
});

describe("extend license form", () => {
  it("requires a new end date", () => {
    const result = parseExtendForm({}, "2027-11-13T00:00:00.000Z");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("Indica la nueva fecha de fin de la licencia.");
    }
  });

  it("rejects a date that is not later than the current one", () => {
    const result = parseExtendForm(
      { endsAt: "2027-11-13" },
      "2027-11-13T00:00:00.000Z",
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(
        "La nueva fecha de fin debe ser posterior a la vigencia actual.",
      );
    }
  });

  it("accepts a later date", () => {
    expect(
      parseExtendForm({ endsAt: "2028-01-01" }, "2027-11-13T00:00:00.000Z"),
    ).toEqual({ ok: true, value: { endsAt: "2028-01-01T00:00:00.000Z" } });
  });
});

describe("available license actions", () => {
  it("offers the transitions accepted by the API for each status", () => {
    expect(availableLicenseActions("active")).toEqual([
      "suspend",
      "extend",
      "revoke",
    ]);
    expect(availableLicenseActions("suspended")).toEqual([
      "reactivate",
      "extend",
      "revoke",
    ]);
    expect(availableLicenseActions("expired")).toEqual(["extend", "revoke"]);
  });

  it("does not offer any transition for a revoked license", () => {
    expect(availableLicenseActions("revoked")).toEqual([]);
    expect(availableLicenseActions(undefined)).toEqual([]);
  });
});

describe("teacher directory", () => {
  it("loads the pages until the directory is exhausted", async () => {
    const requested: { limit: number; offset: number }[] = [];
    const listTeachers = async (params: {
      limit: number;
      offset: number;
    }): Promise<ListResult<Teacher>> => {
      requested.push(params);
      if (params.offset === 0) {
        return page([teacher("t-1", "Ana")], {
          offset: 0,
          hasMore: true,
        });
      }
      return page([teacher("t-2", "Luis")], {
        offset: params.offset,
        hasMore: false,
      });
    };

    const directory = await loadTeacherDirectory(listTeachers);

    expect(requested).toEqual([
      { limit: 100, offset: 0 },
      { limit: 100, offset: 100 },
    ]);
    expect(directory.teachers.map((item) => item.id)).toEqual(["t-1", "t-2"]);
    expect(directory.hasMore).toBe(false);
  });

  it("stops at the bound of pages", async () => {
    let calls = 0;
    const listTeachers = async (params: {
      limit: number;
      offset: number;
    }): Promise<ListResult<Teacher>> => {
      calls += 1;
      return page([teacher(`t-${params.offset}`, "Docente")], {
        offset: params.offset,
        hasMore: true,
      });
    };

    const directory = await loadTeacherDirectory(listTeachers, 2);

    expect(calls).toBe(2);
    expect(directory.teachers).toHaveLength(2);
    expect(directory.hasMore).toBe(true);
  });

  it("indexes the teachers by identifier", () => {
    const index = indexTeachers([
      teacher("t-1", "Ana"),
      teacher("t-2", "Luis"),
    ]);
    expect(index.get("t-2")?.displayName).toBe("Luis");
    expect(index.get("t-9")).toBeUndefined();
  });
});
