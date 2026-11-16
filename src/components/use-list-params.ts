"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

/**
 * Reads and writes the filters of a list page.
 *
 * The filters live in the URL, so a filtered list can be shared, bookmarked
 * and restored with the browser history.
 */
export function useListParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const params = useMemo(
    () => new URLSearchParams(searchParams.toString()),
    [searchParams],
  );

  const setParams = useCallback(
    (changes: Record<string, string | number | undefined>) => {
      const merged = new URLSearchParams(searchParams.toString());
      for (const [name, value] of Object.entries(changes)) {
        if (value === undefined || value === "") merged.delete(name);
        else merged.set(name, String(value));
      }
      const query = merged.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  return { params, setParams };
}

/** Reads a numeric parameter with a safe fallback. */
export function readOffset(params: URLSearchParams): number {
  const raw = Number(params.get("offset") ?? 0);
  return Number.isInteger(raw) && raw > 0 ? raw : 0;
}
