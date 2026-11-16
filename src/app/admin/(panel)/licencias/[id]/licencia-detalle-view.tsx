"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { StatusPill } from "@/components/status-pill";
import {
  ErrorState,
  InlineNotice,
  LoadingState,
  Notice,
} from "@/components/states";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import { createAdminApiClient } from "@/lib/admin-api";
import {
  describeLicensePolicy,
  describeLicenseStatus,
  describeValidity,
  formatDateTime,
  formatNumber,
} from "@/lib/admin-ui";

import {
  availableLicenseActions,
  parseExtendForm,
  parsePolicyForm,
  suggestExtendedEnd,
} from "../licenses-contract";

/**
 * Detail of a single license.
 *
 * The panel shows the state reported by the API and sends every transition as
 * an explicit request: the server validates the transition, the version of
 * the license and the permissions of the administrator.
 */
export function LicenciaDetalleView({
  id,
  canWrite,
}: {
  id: string;
  canWrite: boolean;
}) {
  const api = useMemo(() => createAdminApiClient(), []);

  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [formError, setFormError] = useState<{
    scope: "policy" | "extend";
    message: string;
  } | null>(null);
  const pendingRef = useRef<(() => Promise<void>) | null>(null);

  const action = useAdminAction();

  const { data: license, error, loading, reload } = useAdminQuery(
    () => api.getLicense(id),
    [id],
  );

  const notice = action.notice;

  const actions = availableLicenseActions(license?.status);
  const canSuspend = actions.includes("suspend");
  const canReactivate = actions.includes("reactivate");
  const canExtend = actions.includes("extend");
  const canRevoke = actions.includes("revoke");

  async function suspend() {
    await action.run(async () => {
      await api.suspendLicense(id, { confirm: true });
      reload();
      return "Licencia suspendida. El acceso queda bloqueado hasta reactivarla.";
    });
  }

  async function reactivate() {
    await action.run(async () => {
      await api.reactivateLicense(id);
      reload();
      return "Licencia reactivada. El acceso vuelve a estar habilitado.";
    });
  }

  async function revoke() {
    await action.run(async () => {
      await api.revokeLicense(id);
      reload();
      return "Licencia revocada. El acceso queda bloqueado de forma permanente.";
    });
  }

  function requestSuspend() {
    setConfirm({
      title: "Suspender la licencia",
      description:
        "El acceso de la app quedará bloqueado hasta que la licencia se reactive. La acción queda registrada en la auditoría.",
      confirmLabel: "Suspender",
      tone: "warning",
    });
    pendingRef.current = () => suspend();
  }

  function requestRevoke() {
    setConfirm({
      title: "Revocar la licencia",
      description:
        "La licencia se revocará de forma permanente y el acceso no podrá restaurarse. La acción queda registrada en la auditoría.",
      confirmLabel: "Revocar",
      tone: "danger",
    });
    pendingRef.current = () => revoke();
  }

  async function confirmPending() {
    const runner = pendingRef.current;
    pendingRef.current = null;
    setConfirm(null);
    if (runner) await runner();
  }

  async function savePolicy(form: HTMLFormElement) {
    const data = new FormData(form);
    const parsed = parsePolicyForm(
      Object.fromEntries(data.entries()) as Record<string, string>,
    );

    if (!parsed.ok) {
      setFormError({ scope: "policy", message: parsed.error });
      return;
    }

    setFormError(null);
    await action.run(async () => {
      await api.updateLicensePolicy(id, parsed.value);
      reload();
      return "Política de dispositivos actualizada.";
    });
  }

  async function extend(form: HTMLFormElement) {
    const data = new FormData(form);
    const parsed = parseExtendForm(
      Object.fromEntries(data.entries()) as Record<string, string>,
      license?.endsAt ?? null,
    );

    if (!parsed.ok) {
      setFormError({ scope: "extend", message: parsed.error });
      return;
    }

    setFormError(null);
    await action.run(async () => {
      await api.extendLicense(id, parsed.value.endsAt);
      form.reset();
      reload();
      return "Vigencia de la licencia extendida.";
    });
  }

  if (loading) return <LoadingState label="Cargando la licencia…" />;

  if (error) {
    return (
      <ErrorState
        title="No se pudo cargar la licencia"
        message={error}
        action={
          <div className="dialog-actions">
            <Link className="btn btn--secondary" href="/admin/licencias">
              Volver a licencias
            </Link>
            <button type="button" className="btn btn--primary" onClick={reload}>
              Reintentar
            </button>
          </div>
        }
      />
    );
  }

  if (!license) return null;

  const status = describeLicenseStatus(license.status);
  const teacher = license.teacher;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Detalle de la licencia</h1>
          <p className="mono">{license.id}</p>
        </div>
        <div className="page-head-actions">
          <StatusPill status={status} />
          <Link className="btn btn--secondary" href="/admin/licencias">
            Volver a licencias
          </Link>
        </div>
      </div>

      <InlineNotice
        tone={notice?.tone ?? "ok"}
        message={notice?.message ?? null}
      />
      {notice?.tone === "error" ? (
        <Notice tone="error" message={notice.message} />
      ) : null}
      {formError ? <Notice tone="error" message={formError.message} /> : null}

      <div className="split">
        <section className="card" aria-labelledby="titulo-detalle">
          <div className="card-head">
            <div>
              <h2 id="titulo-detalle">Datos de la licencia</h2>
              <p>Estado, vigencia y política reportados por el servidor</p>
            </div>
          </div>

          <ul className="list">
            <Detail label="Docente">
              {teacher ? (
                <>
                  <div className="list-item-top">
                    <strong>{teacher.displayName}</strong>
                  </div>
                  <p>{teacher.email ?? "Sin correo registrado"}</p>
                  <p className="mono">{teacher.id}</p>
                </>
              ) : (
                <p>El docente de esta licencia ya no está registrado.</p>
              )}
            </Detail>

            <Detail label="Estado">
              <div className="list-item-top">
                <StatusPill status={status} />
              </div>
              <p>{status.hint}</p>
            </Detail>

            <Detail label="Vigencia">
              <p>
                {describeValidity(license.startsAt, license.endsAt)}
              </p>
              <p>
                Inicio {formatDateTime(license.startsAt)} · fin{" "}
                {formatDateTime(license.endsAt)}
              </p>
            </Detail>

            <Detail label="Versión">
              <p>{formatNumber(license.version)}</p>
              <p>
                Cada cambio de estado, vigencia o política incrementa la versión
                que recibe la app.
              </p>
            </Detail>

            <Detail label="Dispositivos y gracia offline">
              <p>
                {describeLicensePolicy(
                  license.maxDevices,
                  license.offlineGraceHours,
                )}
              </p>
              <p>
                {formatNumber(license.maxDevices)} dispositivo(s) como máximo ·{" "}
                {formatNumber(license.offlineGraceHours)} h de margen sin
                conexión.
              </p>
            </Detail>

            <Detail label="Registro">
              <p>
                Creada {formatDateTime(license.createdAt)} · actualizada{" "}
                {formatDateTime(license.updatedAt)}
              </p>
              {license.revokedAt ? (
                <p>Revocada el {formatDateTime(license.revokedAt)}</p>
              ) : null}
            </Detail>
          </ul>
        </section>

        <div className="rail">
          <section className="card" aria-labelledby="titulo-acciones">
            <div className="card-head">
              <div>
                <h2 id="titulo-acciones">Acciones</h2>
                <p>Transiciones auditadas sobre la licencia</p>
              </div>
            </div>

            {!canWrite ? (
              <InlineNotice
                tone="info"
                message="Tu rol permite consultar la licencia, pero no modificarla."
              />
            ) : null}

            {canWrite && actions.length === 0 ? (
              <InlineNotice
                tone="info"
                message="Una licencia revocada no admite más cambios."
              />
            ) : null}

            {canWrite && actions.length > 0 ? (
              <div className="row-actions">
                {canSuspend ? (
                  <button
                    type="button"
                    className="btn btn--warning"
                    onClick={requestSuspend}
                    disabled={action.pending}
                  >
                    Suspender
                  </button>
                ) : null}
                {canReactivate ? (
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => void reactivate()}
                    disabled={action.pending}
                    aria-busy={action.pending}
                  >
                    Reactivar
                  </button>
                ) : null}
                {canRevoke ? (
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={requestRevoke}
                    disabled={action.pending}
                  >
                    Revocar
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          {canWrite && canExtend ? (
            <section className="card" aria-labelledby="titulo-extender">
              <div className="card-head">
                <div>
                  <h2 id="titulo-extender">Extender vigencia</h2>
                  <p>Nueva fecha de fin de la licencia</p>
                </div>
              </div>

              <InlineNotice
                tone="error"
                message={
                  formError?.scope === "extend" ? formError.message : null
                }
              />

              <form
                className="toolbar"
                key={`extend-${license.version}`}
                onSubmit={(event) => {
                  event.preventDefault();
                  void extend(event.currentTarget);
                }}
                aria-busy={action.pending}
              >
                <div className="field">
                  <label htmlFor="extend-ends-at">Vence el</label>
                  <input
                    id="extend-ends-at"
                    name="endsAt"
                    type="date"
                    required
                    defaultValue={suggestExtendedEnd(license.endsAt)}
                  />
                  <p className="hint">
                    La nueva fecha de fin debe ser posterior a la vigencia
                    actual.
                  </p>
                </div>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={action.pending}
                  aria-busy={action.pending}
                >
                  {action.pending ? "Guardando…" : "Extender"}
                </button>
              </form>
            </section>
          ) : null}

          {canWrite && license.status !== "revoked" ? (
            <section className="card" aria-labelledby="titulo-politica">
              <div className="card-head">
                <div>
                  <h2 id="titulo-politica">Política de dispositivos</h2>
                  <p>Dispositivos simultáneos y margen sin conexión</p>
                </div>
              </div>

              <InlineNotice
                tone="error"
                message={
                  formError?.scope === "policy" ? formError.message : null
                }
              />

              <form
                className="toolbar"
                key={`policy-${license.version}`}
                onSubmit={(event) => {
                  event.preventDefault();
                  void savePolicy(event.currentTarget);
                }}
                aria-busy={action.pending}
              >
                <div className="field">
                  <label htmlFor="policy-max-devices">Dispositivos</label>
                  <input
                    id="policy-max-devices"
                    name="maxDevices"
                    type="number"
                    min={1}
                    max={1000}
                    step={1}
                    required
                    defaultValue={license.maxDevices}
                  />
                </div>
                <div className="field">
                  <label htmlFor="policy-offline-grace">Gracia offline (h)</label>
                  <input
                    id="policy-offline-grace"
                    name="offlineGraceHours"
                    type="number"
                    min={0}
                    max={8760}
                    step={1}
                    required
                    defaultValue={license.offlineGraceHours}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={action.pending}
                  aria-busy={action.pending}
                >
                  {action.pending ? "Guardando…" : "Guardar política"}
                </button>
              </form>
            </section>
          ) : null}
        </div>
      </div>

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

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="list-item">
      <div className="list-item-top">
        <strong>{label}</strong>
      </div>
      {children}
    </li>
  );
}
