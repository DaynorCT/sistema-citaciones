import type { DatabaseContext } from "@/db/client";

/**
 * Runs a write transaction with SQLite's write lock acquired up front.
 * This serializes concurrent code redemptions before they inspect state.
 */
export function inImmediateTransaction<T>(
  context: DatabaseContext,
  operation: () => T,
): T {
  if (context.sqlite.inTransaction) {
    throw new Error("A licensing transaction is already active.");
  }

  context.sqlite.exec("BEGIN IMMEDIATE");
  try {
    const result = operation();
    context.sqlite.exec("COMMIT");
    return result;
  } catch (error) {
    if (context.sqlite.inTransaction) {
      context.sqlite.exec("ROLLBACK");
    }
    throw error;
  }
}
