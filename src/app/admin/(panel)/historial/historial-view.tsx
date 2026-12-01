"use client";

import { useMemo, useState } from "react";

import { DataTable } from "@/components/data-table";
import { GeneracionPdfPreviewDialog } from "@/components/generacion-pdf-preview-dialog";
import { Pagination } from "@/components/pagination";
import { ErrorState, LoadingState } from "@/components/states";
import { useAdminQuery } from "@/components/use-admin-query";
import { readOffset, useListParams } from "@/components/use-list-params";
import {
  createCitacionesApiClient,
  type Generacion,
} from "@/lib/citaciones-api";
import { DEFAULT_PAGE_LIMIT, describeError, formatDateTime } from "@/lib/admin-ui";

export function HistorialView() {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const { params, setParams } = useListParams();
  const offset = readOffset(params);

  const { data, error, loading, reload } = useAdminQuery(
    () => api.listGeneraciones({ limit: DEFAULT_PAGE_LIMIT, offset }),
    [offset],
  );

  const items = data?.items ?? [];
  const page = data?.page;
  const [previewId, setPreviewId] = useState<string | null>(null);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Historial</h1>
          <p className="page-lead">
            Generaciones guardadas con plantilla, versión y descarga PDF.
          </p>
        </div>
      </div>

      <section className="card">
        {loading && !data ? (
          <LoadingState label="Cargando historial…" />
        ) : null}
        {error ? (
          <ErrorState
            message={describeError(error)}
            action={
              <button
                type="button"
                className="btn btn--secondary"
                onClick={reload}
              >
                Reintentar
              </button>
            }
          />
        ) : null}

        {data ? (
          <>
            <DataTable<Generacion>
              caption="Generaciones de citaciones"
              columns={[
                {
                  key: "nombre",
                  header: "Nombre",
                  render: (row) => row.nombre,
                },
                {
                  key: "plantilla",
                  header: "Plantilla",
                  render: (row) => row.plantilla.nombre,
                },
                {
                  key: "version",
                  header: "Versión",
                  render: (row) => String(row.plantillaVersion.numeroVersion),
                },
                {
                  key: "cantidad",
                  header: "Estudiantes",
                  render: (row) => String(row.cantidadEstudiantes),
                },
                {
                  key: "fecha",
                  header: "Creado",
                  render: (row) => formatDateTime(row.creadoEn),
                },
                {
                  key: "acciones",
                  header: "Descarga",
                  render: (row) => (
                    <span className="table-actions">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => setPreviewId(row.id)}
                      >
                        Vista previa
                      </button>
                      <a href={api.pdfGeneracionUrl(row.id)} className="link">
                        Descargar
                      </a>
                    </span>
                  ),
                },
              ]}
              rows={items}
              rowKey={(row) => row.id}
              empty={<p className="cell-muted">Todavía no hay generaciones.</p>}
            />
            {page ? (
              <Pagination
                state={{
                  limit: page.limit,
                  offset: page.offset,
                  hasMore: page.hasMore,
                  count: page.count,
                }}
                onChange={(nextOffset) => setParams({ offset: nextOffset })}
              />
            ) : null}
          </>
        ) : null}
      </section>

      {previewId ? (
        <GeneracionPdfPreviewDialog
          open={Boolean(previewId)}
          pdfPreviewUrl={api.pdfGeneracionUrl(previewId, true)}
          pdfDownloadUrl={api.pdfGeneracionUrl(previewId)}
          onClose={() => setPreviewId(null)}
        />
      ) : null}
    </>
  );
}
