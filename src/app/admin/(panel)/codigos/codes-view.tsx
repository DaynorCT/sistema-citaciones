"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";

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
  type ActivationCodeStatus,
} from "@/lib/admin-api";
import {
  CheckCircleIcon,
  ClockIcon,
  CodeIcon,
  GridIcon,
  XCircleIcon,
} from "@/components/icons";
import {
  describeCodeStatus,
  formatDate,
  formatDateTime,
} from "@/lib/admin-ui";

import { CodeCreateDialog, CodeCreatedDialog } from "./code-dialogs";
import {
  CODE_STATUS_FILTERS,
  buildCodeListQuery,
  loadLicenseDirectory,
  parseCodeStatusFilter,
  parseCreateCodeForm,
  parseLicenseIdFilter,
} from "./codes-contract";

const CODE_FILTER_ICON: Record<"" | ActivationCodeStatus, () => ReactNode> = {
  "": GridIcon,
  available: CodeIcon,
  redeemed: CheckCircleIcon,
  revoked: XCircleIcon,
  expired: ClockIcon,
};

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
        </div>
        <div className="page-head-actions">
          {canWrite ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setFormError(null);
                setCreating(true);
              }}
            >
              Generar código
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

      {canWrite ? (
        <CodeCreateDialog
          open={creating}
          pending={action.pending}
          directory={directory ?? undefined}
          directoryError={directoryError}
          directoryLoading={directoryLoading}
          formError={formError}
          onClose={() => {
            setCreating(false);
            setFormError(null);
          }}
          onReloadDirectory={reloadDirectory}
          onSubmit={createCode}
        />
      ) : null}

      <CodeCreatedDialog
        open={createdCode !== null}
        code={createdCode}
        copyNotice={copyNotice}
        onCopy={copyCreatedCode}
        onClose={() => {
          setCreatedCode(null);
          setCopyNotice(null);
        }}
      />

      <section className="card" aria-labelledby="titulo-codigos">
        <div className="toolbar">
          <div
            className="chips"
            role="group"
            aria-label="Filtrar códigos por estado"
          >
            {CODE_STATUS_FILTERS.map((filter) => {
              const Icon = CODE_FILTER_ICON[filter.value];
              return (
                <button
                  key={filter.value || "all"}
                  type="button"
                  className="chip"
                  aria-pressed={status === filter.value}
                  onClick={() =>
                    setParams({ status: filter.value, offset: undefined })
                  }
                >
                  <span className="chip-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  {filter.label}
                </button>
              );
            })}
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
              caption=""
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
                  key: "estado",
                  header: "Estado",
                  render: (code) => (
                    <StatusPill status={describeCodeStatus(code.status)} />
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
