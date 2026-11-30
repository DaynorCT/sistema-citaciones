"use client";

import { FormDialog } from "@/components/form-dialog";

export function PlantillaCreateDialog({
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
      title="Nueva plantilla"
      description="Se crea la versión 1 vacía, lista para el diseñador GrapesJS."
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
          <label htmlFor="plantilla-nombre">Nombre</label>
          <input
            id="plantilla-nombre"
            name="nombre"
            required
            maxLength={200}
            disabled={pending}
          />
        </div>
        <div className="field">
          <label htmlFor="plantilla-descripcion">Descripción (opcional)</label>
          <textarea
            id="plantilla-descripcion"
            name="descripcion"
            rows={3}
            maxLength={2000}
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
          <button type="submit" className="btn btn--primary" disabled={pending}>
            Crear plantilla
          </button>
        </div>
      </form>
    </FormDialog>
  );
}
