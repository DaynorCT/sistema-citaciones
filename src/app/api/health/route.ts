import { getDatabase } from "@/db/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(): Response {
  try {
    const database = getDatabase();
    const foundation = database.sqlite
      .prepare(
        "SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = 'administrators'",
      )
      .get();

    if (!foundation) {
      throw new Error("Database migrations are not applied.");
    }

    return Response.json(
      { status: "ok" },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return Response.json(
      { status: "unhealthy" },
      {
        status: 503,
        headers: { "cache-control": "no-store" },
      },
    );
  }
}
