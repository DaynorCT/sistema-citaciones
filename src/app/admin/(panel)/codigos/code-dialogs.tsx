"use client";

import { FormDialog } from "@/components/form-dialog";
import { ErrorState, InlineNotice, LoadingState, Notice } from "@/components/states";
import { describeLicenseStatus, formatDate } from "@/lib/admin-ui";
import type { License } from "@/lib/admin-api";

import type { LicenseDirectory } from "./codes-contract";

export function CodeCreateDialog({
  open,
  pending,
  directory,
  directoryError,
  directoryLoading,
  formError,
  onClose,
  onReloadDirectory,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  directory: LicenseDirectory | undefined;
  directoryError: string | null;
  directoryLoading: boolean;
  formError: string | null;
  onClose: () => void;
  onReloadDirectory: () => void;
  onSubmit: (form: HTMLFormElement) => void | Promise<void>;
}) {
  const licenses = directory?.licenses ?? [];

  function tryClose() {
    if (pending) return;
    onClose();
  }

  return (
    <FormDialog
      open={open}
      title="Generar código"
      description="Selecciona la licencia que recibirá el código de un solo uso."
      onClose={tryClose}
      busy={pending}
    >
      {formError ? <Notice tone="error" message={formError} /> : null}

      {directoryError ? (
        <ErrorState
          title="No se pudieron cargar las licencias"
          message={directoryError}
          action={
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onReloadDirectory}
            >
              Reintentar
            </button>
          }
        />
      ) : directoryLoading ? (
        <LoadingState label="Cargando licencias disponibles…" />
      ) : licenses.length === 0 ? (
        <InlineNotice
          tone="info"
          message="No hay licencias disponibles. Primero debes emitir una licencia."
        />
      ) : (
        <form
          className="dialog-form"
          onSubmit={(event) => {
            event.preventDefault();
            void onSubmit(event.currentTarget);
          }}
          aria-busy={pending}
        >
          <div className="field">
            <label htmlFor="code-license">Licencia</label>
            <select
              id="code-license"
              name="licenseId"
              required
              disabled={pending}
            >
              <option value="">Selecciona una licencia</option>
              {licenses.map((license: License) => (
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
            <input
              id="code-expires-at"
              name="expiresAt"
              type="date"
              disabled={pending}
            />
            <p className="hint">
              Si lo dejas vacío, el código vence dentro de 30 días.
            </p>
          </div>

          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={tryClose}
              disabled={pending}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={pending}
              aria-busy={pending}
            >
              {pending ? "Generando…" : "Generar código"}
            </button>
          </div>
        </form>
      )}
    </FormDialog>
  );
}

export function CodeCreatedDialog({
  open,
  code,
  copyNotice,
  onCopy,
  onClose,
}: {
  open: boolean;
  code: string | null;
  copyNotice: { tone: "ok" | "error"; message: string } | null;
  onCopy: () => void | Promise<void>;
  onClose: () => void;
}) {
  if (!code) return null;

  return (
    <FormDialog
      open={open}
      title="Código generado"
      description="Entrega este valor a la persona que canjeará el código."
      onClose={onClose}
    >
      <div className="dialog-form">
        <div className="notice notice--info" role="status" aria-live="polite">
          <strong>Copia el código ahora.</strong> Este valor se muestra una sola
          vez. Después de cerrar este aviso, el panel no volverá a mostrarlo.
        </div>

        <div className="list-item">
          <div className="list-item-top">
            <code className="mono">{code}</code>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => void onCopy()}
            >
              Copiar código
            </button>
          </div>
        </div>

        {copyNotice ? (
          <InlineNotice tone={copyNotice.tone} message={copyNotice.message} />
        ) : null}

        <div className="dialog-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Ya lo copié; cerrar
          </button>
        </div>
      </div>
    </FormDialog>
  );
}