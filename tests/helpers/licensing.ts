import { generateKeyPairSync, type KeyObject } from "node:crypto";

import { runMigrations } from "@/db/migrations";
import { ActivationService } from "@/licensing/activation-service";
import { AuditService } from "@/licensing/audit-service";
import {
  Ed25519EntitlementSigner,
  type EntitlementSigner,
} from "@/licensing/entitlement";
import { LicenseService } from "@/licensing/license-service";
import { ActivationCodeService } from "@/licensing/activation-code-service";
import { TeacherService } from "@/licensing/teacher-service";
import { createTestDatabase, type TestDatabase } from "./database";

export const TEST_NOW = new Date("2026-11-13T12:00:00.000Z");
export const TEST_HASH_SECRET =
  "sidn-test-only-hmac-secret-32-bytes-minimum-value";
export const TEST_INSTALLATION_ID = "11111111-1111-4111-8111-111111111111";
export const OTHER_INSTALLATION_ID = "22222222-2222-4222-8222-222222222222";
export const TEST_ACTOR = { type: "admin", id: "admin-1" } as const;

export interface LicensingFixture {
  database: TestDatabase;
  hashSecret: string;
  signer: Ed25519EntitlementSigner;
  publicKey: KeyObject;
  privateKeyPem: string;
  teacherService: TeacherService;
  licenseService: LicenseService;
  codeService: ActivationCodeService;
  activationService: ActivationService;
  auditService: AuditService;
  teacherId: string;
  licenseId: string;
  cleanup(): void;
}

export interface LicensingFixtureOptions {
  now?: () => Date;
  startsAt?: Date;
  endsAt?: Date;
  maxDevices?: number;
}

export function createLicensingFixture(
  options: LicensingFixtureOptions = {},
): LicensingFixture {
  const database = createTestDatabase();
  runMigrations(database.context.sqlite);

  const now = options.now ?? (() => TEST_NOW);
  const keyPair = generateKeyPairSync("ed25519");
  const privateKeyPem = keyPair.privateKey
    .export({ format: "pem", type: "pkcs8" })
    .toString();
  const signer = new Ed25519EntitlementSigner(privateKeyPem);

  const teacherService = new TeacherService(database.context);
  const licenseService = new LicenseService(database.context, { now });
  const codeService = new ActivationCodeService(database.context, {
    hashSecret: TEST_HASH_SECRET,
    now,
  });
  const activationService = new ActivationService(database.context, {
    hashSecret: TEST_HASH_SECRET,
    signer,
    now,
  });
  const auditService = new AuditService(database.context);

  const teacher = teacherService.create(
    {
      externalId: "teacher-external-1",
      email: "maria@example.com",
      displayName: "María López",
    },
    TEST_ACTOR,
  );
  const license = licenseService.create(
    {
      teacherId: teacher.id,
      startsAt: options.startsAt ?? new Date("2026-01-01T00:00:00.000Z"),
      endsAt: options.endsAt ?? new Date("2027-11-13T00:00:00.000Z"),
      maxDevices: options.maxDevices ?? 1,
      offlineGraceHours: 72,
    },
    TEST_ACTOR,
  );

  return {
    database,
    hashSecret: TEST_HASH_SECRET,
    signer,
    publicKey: keyPair.publicKey,
    privateKeyPem,
    teacherService,
    licenseService,
    codeService,
    activationService,
    auditService,
    teacherId: teacher.id,
    licenseId: license.id,
    cleanup: database.cleanup,
  };
}

export function createSigner(
  privateKeyPem: string,
): EntitlementSigner {
  return new Ed25519EntitlementSigner(privateKeyPem);
}
