import { describe, expect, it } from "vitest";

import {
  ACTIVATION_CODE_PATTERN,
  generateActivationCode,
  generateActivationToken,
  hashActivationCode,
  hashActivationToken,
  isActivationCode,
  normalizeActivationCode,
} from "@/licensing/code";

const SECRET = "test-only-hmac-secret-with-at-least-32-bytes";

describe("activation code security", () => {
  it("generates human-readable high-entropy one-time codes", () => {
    const codes = Array.from({ length: 100 }, () => generateActivationCode());

    expect(new Set(codes)).toHaveLength(codes.length);
    for (const code of codes) {
      expect(code).toMatch(ACTIVATION_CODE_PATTERN);
      expect(code.slice(5)).not.toMatch(/[IO01]/);
      expect(isActivationCode(code)).toBe(true);
    }
  });

  it("normalizes case and whitespace consistently", () => {
    expect(normalizeActivationCode("  sidn-abcd-2345-6789-abcd\n")).toBe(
      "SIDN-ABCD-2345-6789-ABCD",
    );
  });

  it("stores only a keyed hash and never the plaintext code", () => {
    const code = "SIDN-ABCD-2345-6789-ABCD";
    const hash = hashActivationCode(code, SECRET);

    expect(hash).not.toContain(code);
    expect(hash).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashActivationCode(`  ${code.toLowerCase()} `, SECRET)).toBe(hash);
    expect(hashActivationCode(code, `${SECRET}-other`)).not.toBe(hash);
  });

  it("issues an opaque high-entropy bearer token and stores only its hash", () => {
    const token = generateActivationToken();
    const hash = hashActivationToken(token, SECRET);

    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(hash).not.toContain(token);
    expect(hashActivationToken(token, SECRET)).toBe(hash);
  });
});
