import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  ACTIVATION_STATUS_FILTERS,
  buildDeviceListQuery,
  loadDeviceTeacherDirectory,
  parseActivationStatusFilter,
  parseIdFilter,
} from "@/app/admin/(panel)/dispositivos/devices-contract";

describe("devices contract", () => {
  it("parses supported status filters and ignores unknown values", () => {
    expect(ACTIVATION_STATUS_FILTERS.map((item) => item.value)).toEqual([
      "", "active", "revoked", "released", "expired",
    ]);
    expect(parseActivationStatusFilter("revoked")).toBe("revoked");
    expect(parseActivationStatusFilter("unknown")).toBe("");
    expect(parseActivationStatusFilter(null)).toBe("");
  });

  it("keeps only bounded identifier filters", () => {
    expect(parseIdFilter(" license-1 ")).toBe("license-1");
    expect(parseIdFilter("")).toBeUndefined();
    expect(parseIdFilter("x".repeat(101))).toBeUndefined();
  });

  it("builds the paginated activation query", () => {
    expect(buildDeviceListQuery({
      status: "active",
      licenseId: "license-1",
      teacherId: "teacher-1",
      offset: 50,
    })).toEqual({
      limit: 25,
      offset: 50,
      status: "active",
      licenseId: "license-1",
      teacherId: "teacher-1",
    });
  });

  it("keeps the device confirmation actionable until the mutation actually starts", () => {
    const source = readFileSync(
      new URL("../../src/app/admin/(panel)/dispositivos/devices-view.tsx", import.meta.url),
      "utf8",
    );

    expect(source).not.toContain("pending={action.pending || pendingId !== null}");
    expect(source).toContain("pending={action.pending}");
    expect(source).toMatch(/await action\.run\(async \(\) => \{/);
  });

  it("loads a bounded teacher directory and reports remaining pages", async () => {
    const calls: number[] = [];
    const directory = await loadDeviceTeacherDirectory(async (params) => {
      calls.push(params.offset);
      return {
        items: [{ id: `teacher-${params.offset}`, externalId: "e", displayName: "Docente", email: null, status: "active", createdAt: null, updatedAt: null }],
        page: { limit: 100, offset: params.offset, count: 1, hasMore: params.offset <= 200 },
      };
    }, 3);
    expect(calls).toEqual([0, 100, 200]);
    expect(directory.teachers).toHaveLength(3);
    expect(directory.hasMore).toBe(true);
  });
});
