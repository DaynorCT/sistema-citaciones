"use client";

import { useCallback, useState } from "react";

import { describeError } from "@/lib/admin-ui";

export interface AdminNotice {
  tone: "ok" | "error";
  message: string;
}

export interface AdminActionState {
  pending: boolean;
  notice: AdminNotice | null;
  /** Runs a mutation, reports the outcome and returns whether it succeeded. */
  run: (
    action: () => Promise<string>,
    onSuccess?: () => void,
  ) => Promise<boolean>;
  clear: () => void;
}

/** Pending state, error message and success message of a panel mutation. */
export function useAdminAction(): AdminActionState {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<AdminNotice | null>(null);

  const run = useCallback(
    async (action: () => Promise<string>, onSuccess?: () => void) => {
      setPending(true);
      setNotice(null);
      try {
        const message = await action();
        setNotice({ tone: "ok", message });
        onSuccess?.();
        return true;
      } catch (error) {
        setNotice({ tone: "error", message: describeError(error) });
        return false;
      } finally {
        setPending(false);
      }
    },
    [],
  );

  const clear = useCallback(() => setNotice(null), []);

  return { pending, notice, run, clear };
}
