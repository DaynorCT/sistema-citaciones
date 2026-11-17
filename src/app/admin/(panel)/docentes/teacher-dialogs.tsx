"use client";

import { FormDialog } from "@/components/form-dialog";
import type { Teacher } from "@/lib/admin-api";

export function TeacherCreateDialog({
  open,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: (form: HTMLFormElement) => void | Promise<void>;
}) {
  function tryClose() {
    if (pending) return;
    onClose();
  }

  return (
    <FormDialog
      open={open}
      title="Registrar docente"
      description="El identificador externo es el que usa la APK del docente."
      onClose={tryClose}
      busy={pending}
    >
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit(event.currentTarget);
        }}
        aria-busy={pending}
      >
        <div className="field">
          <label htmlFor="teacher-external-id">Identificador externo</label>
          <input
            id="teacher-external-id"
            name="externalId"
            required
            maxLength={200}
            placeholder="SDNI-0001"
            disabled={pending}
          />
        </div>
        <div className="field">
          <label htmlFor="teacher-display-name">Nombre visible</label>
          <input
            id="teacher-display-name"
            name="displayName"
            required
            maxLength={200}
            placeholder="María López"
            disabled={pending}
          />
        </div>
        <div className="field">
          <label htmlFor="teacher-email">Correo (opcional)</label>
          <input
            id="teacher-email"
            name="email"
            type="email"
            maxLength={254}
            placeholder="maria.lopez@educa.pe"
            disabled={pending}
          />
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
            {pending ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </FormDialog>
  );
}

export function TeacherEditDialog({
  teacher,
  pending,
  onClose,
  onSubmit,
}: {
  teacher: Teacher | null;
  pending: boolean;
  onClose: () => void;
  onSubmit: (form: HTMLFormElement, teacher: Teacher) => void | Promise<void>;
}) {
  function tryClose() {
    if (pending) return;
    onClose();
  }

  return (
    <FormDialog
      open={teacher !== null}
      title={teacher ? `Editar ${teacher.displayName}` : "Editar docente"}
      description="Nombre visible y correo del docente."
      onClose={tryClose}
      busy={pending}
    >
      {teacher ? (
        <form
          key={teacher.id}
          className="dialog-form"
          onSubmit={(event) => {
            event.preventDefault();
            void onSubmit(event.currentTarget, teacher);
          }}
          aria-busy={pending}
        >
          <div className="field">
            <label htmlFor="edit-display-name">Nombre visible</label>
            <input
              id="edit-display-name"
              name="displayName"
              required
              maxLength={200}
              defaultValue={teacher.displayName}
              disabled={pending}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-email">Correo</label>
            <input
              id="edit-email"
              name="email"
              type="email"
              maxLength={254}
              defaultValue={teacher.email ?? ""}
              disabled={pending}
            />
          </div>
          <p className="hint">
            El estado del docente se cambia con suspender y reactivar, que piden
            confirmación explícita.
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
              disabled={pending}
              aria-busy={pending}
            >
              {pending ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      ) : null}
    </FormDialog>
  );
}