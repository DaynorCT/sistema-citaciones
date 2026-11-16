import { describe, expect, it } from "vitest";

import {
  AUDIT_ACTOR_FILTERS,
  buildAuditQuery,
  parseAuditActorType,
  parseAuditText,
} from "@/app/admin/(panel)/auditoria/audit-contract";

describe("audit contract", () => {
  it("parses only known actor types", () => {
    expect(AUDIT_ACTOR_FILTERS.map((item) => item.value)).toEqual([
      "", "admin", "system", "teacher", "activation",
    ]);
    expect(parseAuditActorType("admin")).toBe("admin");
    expect(parseAuditActorType("unknown")).toBe("");
  });

  it("bounds free-text filters", () => {
    expect(parseAuditText(" license.revoked ")).toBe("license.revoked");
    expect(parseAuditText("x".repeat(101))).toBeUndefined();
    expect(parseAuditText("")).toBeUndefined();
  });

  it("builds the bounded audit query", () => {
    expect(buildAuditQuery({
      actorType: "admin",
      action: "license.revoked",
      entityType: "license",
      entityId: "license-1",
      offset: 25,
    })).toEqual({
      limit: 25,
      offset: 25,
      actorType: "admin",
      action: "license.revoked",
      entityType: "license",
      entityId: "license-1",
    });
  });
});
