import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DomainError } from "@/licensing/errors";
import {
  createLicensingFixture,
  TEST_ACTOR,
  type LicensingFixture,
} from "../helpers/licensing";

describe("teacher service", () => {
  let fixture: LicensingFixture;

  beforeEach(() => {
    fixture = createLicensingFixture();
  });

  afterEach(() => {
    fixture.cleanup();
  });

  it("creates, lists, reads, and updates teacher identities without credentials", () => {
    const teacher = fixture.teacherService.create(
      {
        externalId: "teacher-external-2",
        email: " Teacher2@Example.COM ",
        displayName: " Teacher Two ",
      },
      TEST_ACTOR,
    );

    expect(teacher.externalId).toBe("teacher-external-2");
    expect(teacher.email).toBe("teacher2@example.com");
    expect(teacher.displayName).toBe("Teacher Two");
    expect(fixture.teacherService.get(teacher.id)).toEqual(teacher);
    expect(fixture.teacherService.list()).toHaveLength(2);
    expect(JSON.stringify(teacher)).not.toMatch(/password/i);

    const updated = fixture.teacherService.update(
      teacher.id,
      {
        displayName: "Updated Teacher",
        email: "updated@example.com",
        status: "suspended",
      },
      TEST_ACTOR,
    );

    expect(updated.displayName).toBe("Updated Teacher");
    expect(updated.email).toBe("updated@example.com");
    expect(updated.status).toBe("suspended");
    expect(
      fixture.auditService.list({ entityId: teacher.id, action: "teacher.updated" }),
    ).toHaveLength(1);
  });

  it("rejects invalid teacher data before changing stored records", () => {
    const before = fixture.teacherService.list();

    expect(() =>
      fixture.teacherService.create(
        { externalId: "", displayName: "Teacher" },
        TEST_ACTOR,
      ),
    ).toThrow(DomainError);
    expect(() =>
      fixture.teacherService.create(
        {
          externalId: "teacher-external-invalid",
          displayName: "Teacher",
          email: "not-an-email",
        },
        TEST_ACTOR,
      ),
    ).toThrow(/email/i);
    expect(fixture.teacherService.list()).toEqual(before);

    expect(() =>
      fixture.teacherService.update(
        fixture.teacherId,
        { email: "invalid" },
        TEST_ACTOR,
      ),
    ).toThrow(/email/i);
    expect(() =>
      fixture.teacherService.update(
        fixture.teacherId,
        { displayName: " " },
        TEST_ACTOR,
      ),
    ).toThrow(/displayName/i);
    expect(() =>
      fixture.teacherService.update(
        "missing-teacher",
        { displayName: "Missing" },
        TEST_ACTOR,
      ),
    ).toThrow(/not found/i);
    expect(fixture.teacherService.get(fixture.teacherId)).toEqual(before[0]);
  });
});
