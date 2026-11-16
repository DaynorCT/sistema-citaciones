import { describe, expect, it } from "vitest";

import { isAdminApiError } from "@/http/errors";
import { MAX_ADMIN_BODY_BYTES, readOptionalJsonBody } from "@/http/json";

async function expectAdminError(
  request: Request,
  expectedCode: string,
): Promise<void> {
  try {
    await readOptionalJsonBody(request);
    throw new Error("The body should have been rejected.");
  } catch (error) {
    expect(isAdminApiError(error)).toBe(true);
    if (isAdminApiError(error)) {
      expect(error.code).toBe(expectedCode);
    }
  }
}

describe("admin request body", () => {
  it("reads a JSON object body", async () => {
    const request = new Request("http://localhost:3000/api/v1/admin/teachers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: "María" }),
    });

    expect(await readOptionalJsonBody(request)).toEqual({
      displayName: "María",
    });
  });

  it("accepts a charset suffix on the content type", async () => {
    const request = new Request("http://localhost:3000/api/v1/admin/teachers", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ displayName: "María" }),
    });

    expect(await readOptionalJsonBody(request)).toEqual({
      displayName: "María",
    });
  });

  it("treats an absent body as an empty object", async () => {
    const request = new Request("http://localhost:3000/api/v1/admin/teachers", {
      method: "POST",
    });

    expect(await readOptionalJsonBody(request)).toEqual({});
  });

  it("rejects a body that is not JSON", async () => {
    const request = new Request("http://localhost:3000/api/v1/admin/teachers", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "displayName=Maria",
    });

    await expectAdminError(request, "UNSUPPORTED_MEDIA_TYPE");
  });

  it("rejects a body without a declared JSON content type", async () => {
    const request = new Request("http://localhost:3000/api/v1/admin/teachers", {
      method: "POST",
      body: JSON.stringify({ displayName: "María" }),
    });

    await expectAdminError(request, "UNSUPPORTED_MEDIA_TYPE");
  });

  it("rejects an oversized body from the content-length header before reading it", async () => {
    let readerRequested = false;
    const request = {
      headers: new Headers({
        "content-type": "application/json",
        "content-length": String(MAX_ADMIN_BODY_BYTES + 1),
      }),
      body: {
        getReader() {
          readerRequested = true;
          throw new Error("The body must not be read.");
        },
      },
    } as unknown as Request;

    await expectAdminError(request, "PAYLOAD_TOO_LARGE");
    expect(readerRequested).toBe(false);
  });

  it("rejects an oversized streamed body without a content-length header", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode("x".repeat(MAX_ADMIN_BODY_BYTES + 1)),
        );
        controller.close();
      },
    });

    const request = new Request("http://localhost:3000/api/v1/admin/teachers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      duplex: "half",
    } as RequestInit & { duplex: "half" });

    await expectAdminError(request, "PAYLOAD_TOO_LARGE");
  });

  it("rejects a malformed or non object JSON body", async () => {
    const malformed = new Request("http://localhost:3000/api/v1/admin/teachers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    });
    await expectAdminError(malformed, "VALIDATION_ERROR");

    const array = new Request("http://localhost:3000/api/v1/admin/teachers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "[]",
    });
    await expectAdminError(array, "VALIDATION_ERROR");
  });
});
