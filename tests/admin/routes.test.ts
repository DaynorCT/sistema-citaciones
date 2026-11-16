import { afterEach, describe, expect, it, vi } from "vitest";

import { POST as loginRoute } from "@/app/api/v1/admin/auth/login/route";
import { GET as meRoute } from "@/app/api/v1/admin/auth/me/route";
import { GET as teachersRoute } from "@/app/api/v1/admin/teachers/route";
import { POST as createTeacherRoute } from "@/app/api/v1/admin/teachers/route";

describe("admin route modules", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("exposes the documented HTTP methods", () => {
    expect(typeof loginRoute).toBe("function");
    expect(typeof meRoute).toBe("function");
    expect(typeof teachersRoute).toBe("function");
    expect(typeof createTeacherRoute).toBe("function");
  });

  it("answers with a safe 503 when the deployment secrets are missing", async () => {
    vi.stubEnv("SIDN_ADMIN_SESSION_SECRET", "");
    vi.stubEnv("SIDN_LICENSE_HASH_SECRET", "");

    const response = await loginRoute(
      new Request("http://localhost:3000/api/v1/admin/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "admin@example.com",
          password: "A strong admin password 2025!",
        }),
      }),
    );
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(503);
    expect((body.error as { code: string }).code).toBe("SERVICE_UNAVAILABLE");
    expect(JSON.stringify(body)).not.toContain("SIDN_ADMIN_SESSION_SECRET");
    expect(JSON.stringify(body)).not.toContain("SIDN_LICENSE_HASH_SECRET");
    expect(JSON.stringify(body)).not.toContain("required");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("answers with a safe 503 on a read route without secrets", async () => {
    vi.stubEnv("SIDN_ADMIN_SESSION_SECRET", "");
    vi.stubEnv("SIDN_LICENSE_HASH_SECRET", "");

    const response = await teachersRoute(
      new Request("http://localhost:3000/api/v1/admin/teachers"),
    );

    expect(response.status).toBe(503);
  });
});
