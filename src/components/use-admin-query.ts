"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { describeError } from "@/lib/admin-ui";

export interface QueryState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Loads a resource from the admin API and exposes the loading, error and
 * empty states of the panel.
 */
export function useAdminQuery<T>(
  loader: () => Promise<T>,
  deps: React.DependencyList,
): QueryState<T> {
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{
    data: T | null;
    error: string | null;
    loading: boolean;
  }>({ data: null, error: null, loading: true });

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: null }));

    loaderRef.current().then(
      (data) => {
        if (cancelled) return;
        setState({ data, error: null, loading: false });
      },
      (error: unknown) => {
        if (cancelled) return;
        setState({ data: null, error: describeError(error), loading: false });
      },
    );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  return { ...state, reload };
}
