import { describe, expect, it } from "vitest";

import {
  fechaCalendarioBolivia,
  horaActualBolivia,
} from "@/lib/bolivia-fecha";

describe("bolivia-fecha", () => {
  it("usa calendario de Bolivia, no UTC (30 nov 23:47 BOT)", () => {
    // 1 dic 2026 03:47 UTC = 30 nov 2026 23:47 en La Paz
    const instante = new Date(Date.UTC(2026, 11, 1, 3, 47, 0));
    expect(fechaCalendarioBolivia(instante)).toBe("2026-11-30");
    expect(horaActualBolivia(instante)).toBe("23:47");
  });
});