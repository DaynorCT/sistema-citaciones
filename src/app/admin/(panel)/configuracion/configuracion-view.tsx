"use client";

import { useMemo } from "react";

import { ErrorState, InlineNotice, LoadingState } from "@/components/states";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import type { ConfigKey } from "@/citaciones/configuracion-schemas";
import {
  createCitacionesApiClient,
  type ConfiguracionItems,
} from "@/lib/citaciones-api";
import { describeError } from "@/lib/admin-ui";

const FIELD_LABELS: Record<ConfigKey, string> = {
  "institucion.nombre": "Nombre de la institución",
  "institucion.ciudad": "Ciudad",
  "institucion.datos": "Datos institucionales",
  "institucion.logo_url": "URL del logotipo (por defecto /logo-citacion.jpg)",
  "impresion.preferencias": "Preferencias de impresión (texto libre)",
  "citacion.titulo":
    "Título del PDF (si la plantilla no define uno en proyecto_grapes)",
  "citacion.texto_cierre":
    "Cierre del PDF (respaldo si la plantilla no lo define)",
};

export function ConfiguracionView({ canWrite }: { canWrite: boolean }) {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const action = useAdminAction();

  const { data, error, loading, reload } = useAdminQuery(
    () => api.getConfiguracion(),
    [],
  );

  async function onSubmit(form: HTMLFormElement) {
    const body = new FormData(form);
    const patch = {} as Partial<ConfiguracionItems>;
    for (const key of Object.keys(FIELD_LABELS) as ConfigKey[]) {
      patch[key] = String(body.get(key) ?? "");
    }
    await action.run(async () => {
      await api.updateConfiguracion(patch);
      reload();
      return "Configuración guardada.";
    });
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Configuración</h1>
          <p className="page-lead">
            Datos institucionales y preferencias usadas en citaciones e impresión.
          </p>
        </div>
      </div>

      {action.notice ? (
        <InlineNotice tone={action.notice.tone} message={action.notice.message} />
      ) : null}

      <section className="card">
        {loading && !data ? <LoadingState label="Cargando configuración…" /> : null}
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
          <form
            className="dialog-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canWrite) return;
              void onSubmit(event.currentTarget);
            }}
          >
            {(Object.keys(FIELD_LABELS) as ConfigKey[]).map((key) => (
              <div className="field" key={key}>
                <label htmlFor={key}>{FIELD_LABELS[key]}</label>
                {key === "institucion.datos" ||
                key === "impresion.preferencias" ? (
                  <textarea
                    id={key}
                    name={key}
                    rows={4}
                    defaultValue={data[key]}
                    disabled={!canWrite || action.pending}
                  />
                ) : (
                  <input
                    id={key}
                    name={key}
                    defaultValue={data[key]}
                    placeholder={
                      key === "institucion.logo_url"
                        ? "/logo-citacion.jpg"
                        : undefined
                    }
                    maxLength={key === "institucion.logo_url" ? 2000 : 500}
                    disabled={!canWrite || action.pending}
                  />
                )}
              </div>
            ))}
            {canWrite ? (
              <div className="dialog-actions">
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={action.pending}
                >
                  Guardar
                </button>
              </div>
            ) : (
              <p className="cell-muted">Solo lectura con tu rol actual.</p>
            )}
          </form>
        ) : null}
      </section>
    </>
  );
}
