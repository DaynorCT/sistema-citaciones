import { describe, expect, it } from "vitest";

import {
  DEV_SEED_EMAIL,
  DEV_SEED_PASSWORD,
} from "@/citaciones/dev-seed-usuario";

describe("dev-seed-usuario", () => {
  it("expone credenciales de desarrollo documentadas", () => {
    expect(DEV_SEED_EMAIL).toBe("admin@gmail.com");
    expect(DEV_SEED_PASSWORD).toBe("admin123");
  });
});
