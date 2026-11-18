"use client";

import { FormDialog } from "@/components/form-dialog";
import { Notice } from "@/components/states";
import type { Administrator } from "@/lib/admin-api";

import { ADMIN_ROLE_OPTIONS } from "./admins-contract";

export function AdminCreateDialog({
  open,
  pending,
  formError,
  onClose,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  formError: string | null;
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
      title="Nuevo administrador"
      description=""
      onClose={tryClose}
      busy={pending}
    >
      {formError ? <Notice tone="error" message={formError} /> : null}
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit(event.currentTarget);
        }}
        aria-busy={pending}
      >
        <div className="field">
          <label htmlFor="new-admin-email">Correo</label>
          <input
            id="new-admin-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            disabled={pending}
          />
        </div>
        <div className="field">
          <label htmlFor="new-admin-name">Nombre</label>
          <input
            id="new-admin-name"
            name="name"
            required
            maxLength={200}
            disabled={pending}
          />
        </div>
        <div className="field">
          <label htmlFor="new-admin-role">Rol</label>
          <select id="new-admin-role" name="role" defaultValue="admin" disabled={pending}>
            {ADMIN_ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="new-admin-password">Contraseña</label>
          <input
            id="new-admin-password"
            name="password"
            type="password"
            minLength={12}
            required
            autoComplete="new-password"
            disabled={pending}
          />
          <p className="hint">Mínimo 12 caracteres.</p>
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
            {pending ? "Guardando…" : "Crear"}
          </button>
        </div>
      </form>
    </FormDialog>
  );
}

export function AdminEditDialog({
  administrator,
  pending,
  formError,
  onClose,
  onSubmit,
}: {
  administrator: Administrator | null;
  pending: boolean;
  formError: string | null;
  onClose: () => void;
  onSubmit: (form: HTMLFormElement, administrator: Administrator) => void | Promise<void>;
}) {
  function tryClose() {
    if (pending) return;
    onClose();
  }

  return (
    <FormDialog
      open={administrator !== null}
      title={administrator ? `Editar ${administrator.name}` : "Editar administrador"}
      description="El correo no se puede cambiar desde el panel."
      onClose={tryClose}
      busy={pending}
    >
      {formError ? <Notice tone="error" message={formError} /> : null}
      {administrator ? (
        <form
          key={administrator.id}
          className="dialog-form"
          onSubmit={(event) => {
            event.preventDefault();
            void onSubmit(event.currentTarget, administrator);
          }}
          aria-busy={pending}
        >
          <div className="field">
            <label htmlFor="edit-admin-email">Correo</label>
            <input
              id="edit-admin-email"
              type="email"
              value={administrator.email}
              readOnly
              disabled
              aria-readonly
            />
          </div>
          <div className="field">
            <label htmlFor="edit-admin-name">Nombre</label>
            <input
              id="edit-admin-name"
              name="name"
              required
              maxLength={200}
              defaultValue={administrator.name}
              disabled={pending}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-admin-role">Rol</label>
            <select
              id="edit-admin-role"
              name="role"
              defaultValue={administrator.role}
              disabled={pending}
            >
              {ADMIN_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="edit-admin-password">Nueva contraseña (opcional)</label>
            <input
              id="edit-admin-password"
              name="password"
              type="password"
              minLength={12}
              autoComplete="new-password"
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
      ) : null}
    </FormDialog>
  );
}