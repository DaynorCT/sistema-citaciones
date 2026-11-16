import type { ReactNode } from "react";

export interface TableColumn<T> {
  /** Stable key of the column. */
  key: string;
  /** Header of the column. Also used as the label of the narrow layout. */
  header: string;
  render: (row: T) => ReactNode;
}

/**
 * Dense data table.
 *
 * On wide screens the header stays visible while scrolling. On narrow screens
 * every row becomes a card: the `data-label` attribute carries the column
 * name so the value is never ambiguous.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
}: {
  caption: string;
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty?: ReactNode;
}) {
  if (rows.length === 0 && empty) return <>{empty}</>;

  return (
    <div className="table-scroll">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.key} data-label={column.header}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
