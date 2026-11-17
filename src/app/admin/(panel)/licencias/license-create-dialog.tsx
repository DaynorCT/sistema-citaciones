"use client";

import { FormDialog } from "@/components/form-dialog";
import { ErrorState, Notice } from "@/components/states";

import {
  DEFAULT_MAX_DEVICES,
  DEFAULT_OFFLINE_GRACE_HOURS,
  type TeacherDirectory,
} from "./licenses-contract";

export function LicenseCreateDialog({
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
  directory: TeacherDirectory | undefined;
  directoryError: string | null;
  directoryLoading: boolean;
  formError: string | null;
  onClose: () => void;
  onReloadDirectory: () => void;
  onSubmit: (form: HTMLFormElement) => void | Promise<void>;
}) {
  function tryClose() {
    if (pending) return;
    onClose();
  }

  return (
    <FormDialog
      open={open}
      title="Emitir licencia"
      description="La licencia habilita el acceso de la app hasta su fecha de fin."
      onClose={tryClose}
      busy={pending}
    >
      {formError ? <Notice tone="error" message={formError} /> : null}

      {directoryError ? (
        <ErrorState
          title="No se pudo cargar el catálogo de docentes"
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
            <label htmlFor="license-teacher">Docente</label>
            <select
              id="license-teacher"
              name="teacherId"
              required
              disabled={pending || directoryLoading}
            >
              <option value="">Selecciona un docente</option>
              {directory?.teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.displayName}
                  {teacher.email ? ` · ${teacher.email}` : ""}
                </option>
              ))}
            </select>
            {directory?.hasMore ? (
              <p className="hint">
                Se listan los primeros docentes del directorio. Usa el
                identificador del docente para asignar una licencia a otro.
              </p>
            ) : null}
          </div>

          <div className="dialog-form-grid">
            <div className="field">
              <label htmlFor="license-starts">Inicio (opcional)</label>
              <input
                id="license-starts"
                name="startsAt"
                type="date"
                disabled={pending}
              />
            </div>

            <div className="field">
              <label htmlFor="license-ends">Fin (opcional)</label>
              <input
                id="license-ends"
                name="endsAt"
                type="date"
                disabled={pending}
              />
            </div>

            <div className="field">
              <label htmlFor="license-max-devices">Dispositivos</label>
              <input
                id="license-max-devices"
                name="maxDevices"
                type="number"
                min={1}
                max={1000}
                step={1}
                defaultValue={DEFAULT_MAX_DEVICES}
                disabled={pending}
              />
            </div>

            <div className="field">
              <label htmlFor="license-offline-grace">Gracia offline (h)</label>
              <input
                id="license-offline-grace"
                name="offlineGraceHours"
                type="number"
                min={0}
                max={8760}
                step={1}
                defaultValue={DEFAULT_OFFLINE_GRACE_HOURS}
                disabled={pending}
              />
            </div>
          </div>

          <p className="hint">
            Sin fechas de inicio y fin, la licencia empieza hoy y vence en 365
            días.
          </p>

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
              disabled={pending || directoryLoading}
              aria-busy={pending}
            >
              {pending ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      )}
    </FormDialog>
  );
}