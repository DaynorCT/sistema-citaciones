"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { DataTable } from "@/components/data-table";
import { Pagination } from "@/components/pagination";
import { StatusPill } from "@/components/status-pill";
import {
  EmptyState,
  ErrorState,
  InlineNotice,
  LoadingState,
  Notice,
} from "@/components/states";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import { readOffset, useListParams } from "@/components/use-list-params";
import {
  createAdminApiClient,
  type ActivationCode,
} from "@/lib/admin-api";
import {
  describeCodeStatus,
  describeLicenseStatus,
  formatDate,
  formatDateTime,
} from "@/lib/admin-ui";

import {
  CODE_STATUS_FILTERS,
  buildCodeListQuery,
  loadLicenseDirectory,
  parseCodeStatusFilter,
  parseCreateCodeForm,
  parseLicenseIdFilter,
} from "./codes-contract";

/**
 * Activation-codes list of the panel.
 *
 * The screen only reads and writes through the admin API. The API is the
 * authority for permissions and state transitions; the panel merely avoids
 * showing controls that the current role cannot use.
 */
export function CodesView({ canWrite }: { canWrite: boolean }) {
  const api = useMemo(() => createAdminApiClient(), []);
  const { params, setParams } = useListParams();

  const status = parseCodeStatusFilter(params.get("status"));
  const licenseId = parseLicenseIdFilter(params.get("licenseId"));
  const offset = readOffset(params);

  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<{
    tone: "ok" | "error";
    message: string;
  } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const action = useAdminAction();
  const pendingRef = useRef<(() => Promise<void>) | null>(null);

  const { data, error, loading, reload } = useAdminQuery(
    () =>
      api.listCodes(
        buildCodeListQuery({
          status,
          licenseId,
          offset,
        }),
      ),
    [status, licenseId, offset],
  );

  const {
    data: directory,
    error: directoryError,
    loading: directoryLoading,
    reload: reloadDirectory,
  } = useAdminQuery(
    () => loadLicenseDirectory((query) => api.listLicenses(query)),
    [],
  );

  const licenses = directory?.licenses ?? [];
  const hasFilters = status !== "" || licenseId !== undefined;
  const notice = formError
    ? { tone: "error" as const, message: formError }
    : action.notice;

  async function createCode(form: HTMLFormElement) {
    const data = new FormData(form);
    const parsed = parseCreateCodeForm(
      Object.fromEntries(data.entries()) as Record<string, string>,
    );

    if (!parsed.ok) {
      action.clear();
      setFormError(parsed.error);
      return;
    }

    setFormError(null);
    await action.run(async () => {
      const result = await api.createCode(parsed.value);
      setCreatedCode(result.code);
      setCopyNotice(null);
      form.reset();
      setCreating(false);
      reload();
      return "Código generado. Copia el valor del aviso de un solo uso.";
    });
  }

  async function copyCreatedCode() {
    if (!createdCode) return;

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(createdCode);
      setCopyNotice({
        tone: "ok",
        message: "Código copiado al portapapeles.",
      });
    } catch {
      setCopyNotice({
        tone: "error",
        message:
          "No se pudo copiar automáticamente. Selecciona el código y cópialo manualmente.",
      });
    }
  }

  async function revokeCode(code: ActivationCode) {
    await action.run(async () => {
      await api.revokeCode(code.id);
      reload();
      return `Código ${code.id} revocado correctamente.`;
    });
  }

  function requestRevoke(code: ActivationCode) {
    setConfirm({
      title: "Revocar el código",
      description:
        `El código ${code.id} de la licencia ${code.licenseId} dejará de poder canjearse. Esta acción queda registrada en la auditoría.`,
      confirmLabel: "Revocar código",
      tone: "danger",
    });
    pendingRef.current = () => revokeCode(code);
  }

  async function confirmPending() {
    const runner = pendingRef.current;
    pendingRef.current = null;
    setConfirm(null);
    if (runner) await runner();
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Códigos de activación</h1>
          <p>
            Códigos de un solo uso por licencia · consulta su estado, expira
            su vigencia y revoca los que todavía no fueron canjeados.
          </p>
        </div>
        <div className="page-head-actions">
          {canWrite ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setCreating((value) => !value)}
              aria-expanded={creating}
              aria-controls="formulario-nuevo-codigo"
            >
              {creating ? "Cerrar formulario" : "Generar código"}
            </button>
          ) : null}
        </div>
      </div>

      {!canWrite ? (
        <InlineNotice
          tone="info"
          message="Tu rol permite consultar los códigos, pero no modificarlos. La autorización de cada operación la aplica la API."
        />
      ) : null}

      <InlineNotice
        tone={notice?.tone ?? "ok"}
        message={notice?.message ?? null}
      />
      {notice?.tone === "error" ? (
        <Notice tone="error" message={notice.message} />
      ) : null}

      {createdCode ? (
        <section className="card" aria-labelledby="titulo-codigo-nuevo">
          <div className="card-head">
            <div>
              <h2 id="titulo-codigo-nuevo">Código generado</h2>
              <p>Entrega este valor a la persona que canjeará el código</p>
            </div>
          </div>

          <div className="notice notice--info" role="status" aria-live="polite">
            <strong>Copia el código ahora.</strong> Este valor se muestra una
            sola vez. Después de cerrar este aviso, el panel no volverá a
            mostrarlo.
          </div>

          <div className="list-item">
            <div className="list-item-top">
              <code className="mono">{createdCode}</code>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => void copyCreatedCode()}
              >
                Copiar código
              </button>
            </div>
          </div>

          {copyNotice ? (
            <InlineNotice tone={copyNotice.tone} message={copyNotice.message} />
          ) : null}

          <div className="row-actions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setCreatedCode(null);
                setCopyNotice(null);
              }}
            >
              Ya lo copié; cerrar aviso
            </button>
          </div>
        </section>
      ) : null}

      {creating && canWrite ? (
        <section
          className="card"
          id="formulario-nuevo-codigo"
          aria-labelledby="titulo-nuevo-codigo"
        >
          <div className="card-head">
            <div>
              <h2 id="titulo-nuevo-codigo">Generar código</h2>
              <p>Selecciona la licencia que recibirá el código</p>
            </div>
          </div>

          {directoryError ? (
            <ErrorState
              title="No se pudieron cargar las licencias"
              message={directoryError}
              action={
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={reloadDirectory}
                >
                  Reintentar
                </button>
              }
            />
          ) : null}

          {directoryLoading ? (
            <LoadingState label="Cargando licencias disponibles…" />
          ) : null}

          {!directoryLoading && !directoryError && licenses.length === 0 ? (
            <InlineNotice
              tone="info"
              message="No hay licencias disponibles. Primero debes emitir una licencia."
            />
          ) : null}

          <form
            className="toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              void createCode(event.currentTarget);
            }}
            aria-busy={action.pending}
          >
            <div className="field">
              <label htmlFor="code-license">Licencia</label>
              <select
                id="code-license"
                name="licenseId"
                required
                disabled={
                  action.pending ||
                  directoryLoading ||
                  directoryError !== null ||
                  licenses.length === 0
                }
              >
                <option value="">Selecciona una licencia</option>
                {licenses.map((license) => (
                  <option key={license.id} value={license.id}>
                    {license.id} · {describeLicenseStatus(license.status).label}
                    {license.endsAt ? ` · vence ${formatDate(license.endsAt)}` : ""}
                  </option>
                ))}
              </select>
              {directory?.hasMore ? (
                <p className="hint">
                  Se muestran las primeras licencias del directorio. Revisa el
                  catálogo de licencias para identificar las restantes.
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="code-expires-at">Expira el (opcional)</label>
              <input id="code-expires-at" name="expiresAt" type="date" />
              <p className="hint">
                Si lo dejas vacío, el código vence dentro de 30 días.
              </p>
            </div>

            <button
              type="submit"
              className="btn btn--primary"
              disabled={
                action.pending ||
                directoryLoading ||
                directoryError !== null ||
                licenses.length === 0
              }
              aria-busy={action.pending}
            >
              {action.pending ? "Generando…" : "Generar código"}
            </button>
          </form>
        </section>
      ) : null}

      <section className="card" aria-labelledby="titulo-codigos">
        <div className="card-head">
          <div>
            <h2 id="titulo-codigos">Listado de códigos</h2>
            <p>Filtros por estado y licencia · el texto plano no se vuelve a listar</p>
          </div>
        </div>

        <div className="toolbar">
          <div
            className="chips"
            role="group"
            aria-label="Filtrar códigos por estado"
          >
            {CODE_STATUS_FILTERS.map((filter) => (
              <button
                key={filter.value || "all"}
                type="button"
                className="chip"
                aria-pressed={status === filter.value}
                onClick={() =>
                  setParams({ status: filter.value, offset: undefined })
                }
              >
                {filter.label}
              </button>
            ))}
          </div>

          <div className="field field--inline">
            <label htmlFor="filtro-licencia">Licencia</label>
            <select
              id="filtro-licencia"
              value={licenseId ?? ""}
              disabled={directoryLoading || directoryError !== null}
              onChange={(event) =>
                setParams({
                  licenseId: event.target.value || undefined,
                  offset: undefined,
                })
              }
            >
              <option value="">Todas las licencias</option>
              {licenseId &&
              !licenses.some((license) => license.id === licenseId) ? (
                <option value={licenseId}>Licencia {licenseId}</option>
              ) : null}
              {licenses.map((license) => (
                <option key={license.id} value={license.id}>
                  {license.id}
                </option>
              ))}
            </select>
          </div>

          {hasFilters ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() =>
                setParams({
                  status: undefined,
                  licenseId: undefined,
                  offset: undefined,
                })
              }
            >
              Limpiar filtros
            </button>
          ) : null}
        </div>

        {directoryError ? (
          <InlineNotice
            tone="error"
            message="No se pudo cargar el directorio de licencias. El filtro por licencia puede estar incompleto."
          />
        ) : null}

        {loading ? <LoadingState label="Cargando códigos…" /> : null}

        {error ? (
          <ErrorState
            title="No se pudieron cargar los códigos"
            message={error}
            action={
              <button type="button" className="btn btn--secondary" onClick={reload}>
                Reintentar
              </button>
            }
          />
        ) : null}

        {data ? (
          <>
            <DataTable
              caption="Códigos de activación con su licencia, estado y vigencia"
              rows={data.items}
              rowKey={(code) => code.id}
              empty={
                <div role="status" aria-live="polite">
                  <EmptyState
                    title="No hay códigos para mostrar"
                    message={
                      hasFilters
                        ? "Ningún código coincide con los filtros aplicados. Ajusta el estado o la licencia."
                        : "Todavía no hay códigos generados. Genera el primero para habilitar un dispositivo."
                    }
                    action={
                      canWrite && !hasFilters ? (
                        <button
                          type="button"
                          className="btn btn--primary"
                          onClick={() => setCreating(true)}
                        >
                          Generar código
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              }
              columns={[
                {
                  key: "identificador",
                  header: "Identificador",
                  render: (code) => <span className="mono">{code.id}</span>,
                },
                {
                  key: "licencia",
                  header: "Licencia",
                  render: (code) => (
                    <Link
                      href={`/admin/licencias/${encodeURIComponent(code.licenseId)}`}
                      className="mono"
                      aria-label={`Abrir la licencia ${code.licenseId}`}
                    >
                      {code.licenseId}
                    </Link>
                  ),
                },
                {
                  key: "estado",
                  header: "Estado",
                  render: (code) => (
                    <StatusPill status={describeCodeStatus(code.status)} />
                  ),
                },
                {
                  key: "expiracion",
                  header: "Expira",
                  render: (code) => (
                    <span className="cell-muted">{formatDate(code.expiresAt)}</span>
                  ),
                },
                {
                  key: "canje",
                  header: "Canjeado",
                  render: (code) => (
                    <span className="cell-muted">
                      {formatDateTime(code.redeemedAt)}
                    </span>
                  ),
                },
                {
                  key: "alta",
                  header: "Creado",
                  render: (code) => (
                    <span className="cell-muted">
                      {formatDateTime(code.createdAt)}
                    </span>
                  ),
                },
                {
                  key: "acciones",
                  header: "Acciones",
                  render: (code) =>
                    canWrite && code.status === "available" ? (
                      <button
                        type="button"
                        className="btn btn--danger btn--sm"
                        onClick={() => requestRevoke(code)}
                        disabled={action.pending}
                        aria-label={`Revocar el código ${code.id}`}
                      >
                        Revocar
                      </button>
                    ) : (
                      <span className="cell-muted">—</span>
                    ),
                },
              ]}
            />

            <Pagination
              state={{
                limit: data.page.limit,
                offset: data.page.offset,
                count: data.page.count,
                hasMore: data.page.hasMore,
              }}
              busy={loading}
              onChange={(next) => setParams({ offset: next })}
            />
          </>
        ) : null}
      </section>

      <ConfirmDialog
        request={confirm}
        pending={action.pending}
        onConfirm={() => void confirmPending()}
        onCancel={() => {
          setConfirm(null);
          pendingRef.current = null;
        }}
      />
    </>
  );
}
