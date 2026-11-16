"use client";

import { nextOffset, pageSummary, previousOffset, type PageState } from "@/lib/admin-ui";

/** Pagination of a bounded list. */
export function Pagination({
  state,
  onChange,
  busy,
}: {
  state: PageState;
  onChange: (offset: number) => void;
  busy?: boolean;
}) {
  const previous = previousOffset(state.offset);
  const next = nextOffset(state);

  return (
    <nav className="pagination" aria-label="Paginación">
      <p className="cell-muted" role="status" aria-live="polite">
        {pageSummary(state)}
      </p>
      <button
        type="button"
        className="btn btn--secondary btn--sm"
        onClick={() => previous !== null && onChange(previous)}
        disabled={previous === null || busy}
      >
        Anterior
      </button>
      <button
        type="button"
        className="btn btn--secondary btn--sm"
        onClick={() => next !== null && onChange(next)}
        disabled={next === null || busy}
      >
        Siguiente
      </button>
    </nav>
  );
}
