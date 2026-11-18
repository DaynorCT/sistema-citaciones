"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import {
  AuditIcon,
  ClockIcon,
  DeviceIcon,
  LicenseIcon,
  MailIcon,
  PauseIcon,
  PlayIcon,
  TeachersIcon,
  XCircleIcon,
} from "@/components/icons";
import { StatusPill } from "@/components/status-pill";
import {
  ErrorState,
  InlineNotice,
  LoadingState,
  Notice,
} from "@/components/states";
import { useAdminAction } from "@/components/use-admin-action";
import { useAdminQuery } from "@/components/use-admin-query";
import { createAdminApiClient, type LicenseDetail } from "@/lib/admin-api";
import type { StatusDescriptor } from "@/lib/admin-ui";
import {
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
} from "./licenses-contract";

function DetailDt({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <dt>
      <span className="license-detail-dt">
        <span className="license-detail-dt__icon" aria-hidden>
          {icon}
        </span>
        {children}
      </span>
    </dt>
  );
}

function RailTitle({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <span className="license-rail-head">
      <span className="license-rail-head__icon" aria-hidden>
        {icon}
      </span>
      {children}
    </span>
  );
}

function LicenseDataPanel({
  license,
  status,
  fieldPrefix,
  variant,
}: {
  license: LicenseDetail;
  status: StatusDescriptor;
  fieldPrefix: string;
  variant: "page" | "dialog";
}) {
  const teacher = license.teacher;

  return (
    <section
      className={
        variant === "dialog" ? "license-data-card--dialog" : "card license-detail-data"
      }
      aria-labelledby={
        variant === "page" ? `titulo-detalle-${fieldPrefix}` : undefined
      }
    >
      <div
        className={`license-data-box${
          variant === "dialog" ? " license-data-box--flat" : ""
        }`}
      >
        <div className="license-data-box__head">
          <div className="license-data-box__intro">
            {variant === "page" ? (
              <h2 id={`titulo-detalle-${fieldPrefix}`} className="sr-only">
                Datos de la licencia
              </h2>
            ) : null}
            <p className="license-detail-eyebrow">
              <span className="license-detail-eyebrow__icon" aria-hidden>
                <TeachersIcon />
              </span>
              Docente
            </p>
            <h3 className="license-detail-title">
              {teacher?.displayName ?? "Docente no registrado"}
            </h3>
            <p className="license-detail-validity">
              <span className="license-detail-validity__icon" aria-hidden>
                <ClockIcon />
              </span>
              {describeValidity(license.startsAt, license.endsAt)}
            </p>
          </div>
          <StatusPill status={status} />
        </div>

        <dl className="license-detail-dl">
          <DetailDt icon={<LicenseIcon />}>Identificador</DetailDt>
          <dd className="mono license-detail-dd--id">{license.id}</dd>
          {teacher ? (
            <>
              <DetailDt icon={<MailIcon />}>Correo</DetailDt>
              <dd>{teacher.email ?? "Sin correo"}</dd>
              <DetailDt icon={<TeachersIcon />}>Id. docente</DetailDt>
              <dd className="mono">{teacher.id}</dd>
            </>
          ) : null}
          <DetailDt icon={<ClockIcon />}>Vigencia</DetailDt>
          <dd className="license-detail-dd-inline">
            {formatDateTime(license.startsAt)}
            <span className="license-detail-sep" aria-hidden>
              →
            </span>
            {formatDateTime(license.endsAt)}
          </dd>
          <DetailDt icon={<DeviceIcon />}>Dispositivos</DetailDt>
          <dd>{formatNumber(license.maxDevices)} máximo</dd>
          <DetailDt icon={<ClockIcon />}>Gracia offline</DetailDt>
          <dd>{formatNumber(license.offlineGraceHours)} h</dd>
          <DetailDt icon={<LicenseIcon />}>Versión</DetailDt>
          <dd>{formatNumber(license.version)}</dd>
          <DetailDt icon={<AuditIcon />}>Registro</DetailDt>
          <dd>
            <span className="license-detail-dd-stack">
              <span>Alta {formatDateTime(license.createdAt)}</span>
              <span>Actualización {formatDateTime(license.updatedAt)}</span>
              {license.revokedAt ? (
                <span className="license-detail-revoked">
                  Revocada {formatDateTime(license.revokedAt)}
                </span>
              ) : null}
            </span>
          </dd>
        </dl>
      </div>
    </section>
  );
}

export function LicenseDetailBody({
  licenseId,
  canWrite,
  variant,
  onAfterMutation,
  onBusyChange,
  onClose,
}: {
  licenseId: string;
  canWrite: boolean;
  variant: "page" | "dialog";
  onAfterMutation?: () => void;
  onBusyChange?: (busy: boolean) => void;
  onClose?: () => void;
}) {
  const api = useMemo(() => createAdminApiClient(), []);
  const fieldPrefix = variant === "dialog" ? "dlg" : "page";

  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [formError, setFormError] = useState<{
    scope: "policy" | "extend";
    message: string;
  } | null>(null);
  const pendingRef = useRef<(() => Promise<void>) | null>(null);

  const action = useAdminAction();

  useEffect(() => {
    onBusyChange?.(action.pending);
  }, [action.pending, onBusyChange]);

  const { data: license, error, loading, reload } = useAdminQuery(
    () => api.getLicense(licenseId),
    [licenseId],
  );

  const notice = action.notice;

  const actions = availableLicenseActions(license?.status);
  const canSuspend = actions.includes("suspend");
  const canReactivate = actions.includes("reactivate");
  const canExtend = actions.includes("extend");
  const canRevoke = actions.includes("revoke");

  async function afterMutation() {
    reload();
    onAfterMutation?.();
  }

  async function suspend() {
    await action.run(async () => {
      await api.suspendLicense(licenseId, { confirm: true });
      await afterMutation();
      return "Licencia suspendida. El acceso queda bloqueado hasta reactivarla.";
    });
  }

  async function reactivate() {
    await action.run(async () => {
      await api.reactivateLicense(licenseId);
      await afterMutation();
      return "Licencia reactivada. El acceso vuelve a estar habilitado.";
    });
  }

  async function revoke() {
    await action.run(async () => {
      await api.revokeLicense(licenseId);
      await afterMutation();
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
      await api.updateLicensePolicy(licenseId, parsed.value);
      await afterMutation();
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
      await api.extendLicense(licenseId, parsed.value.endsAt);
      form.reset();
      await afterMutation();
      return "Vigencia de la licencia extendida.";
    });
  }

  if (loading) {
    return <LoadingState label="Cargando la licencia…" />;
  }

  if (error) {
    return (
      <ErrorState
        title="No se pudo cargar la licencia"
        message={error}
        action={
          variant === "page" ? (
            <div className="dialog-actions">
              <Link className="btn btn--secondary" href="/admin/licencias">
                Volver a licencias
              </Link>
              <button type="button" className="btn btn--primary" onClick={reload}>
                Reintentar
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn--secondary" onClick={reload}>
              Reintentar
            </button>
          )
        }
      />
    );
  }

  if (!license) return null;

  const status = describeLicenseStatus(license.status);
  const teacher = license.teacher;
  const formClass = variant === "dialog" ? "dialog-form" : "toolbar";

  return (
  <>
      {variant === "page" ? (
        <div className="page-head">
          <div>
            <h1>{teacher?.displayName ?? "Detalle de la licencia"}</h1>
            <p>{describeValidity(license.startsAt, license.endsAt)}</p>
          </div>
          <div className="page-head-actions">
            <StatusPill status={status} />
            <Link className="btn btn--secondary" href="/admin/licencias">
              Volver a licencias
            </Link>
          </div>
        </div>
      ) : null}

      <InlineNotice
        tone={notice?.tone ?? "ok"}
        message={notice?.message ?? null}
      />
      {notice?.tone === "error" ? (
        <Notice tone="error" message={notice.message} />
      ) : null}
      {formError ? <Notice tone="error" message={formError.message} /> : null}

      <div className={variant === "dialog" ? "split dialog-license-split" : "split"}>
        <LicenseDataPanel
          license={license}
          status={status}
          fieldPrefix={fieldPrefix}
          variant={variant}
        />

        <div className="rail license-detail-rail">
          <section
            className="card license-detail-rail-card"
            aria-labelledby={`titulo-acciones-${fieldPrefix}`}
          >
            <div className="card-head card-head--compact">
              <h2 id={`titulo-acciones-${fieldPrefix}`}>
                <RailTitle icon={<LicenseIcon />}>Acciones</RailTitle>
              </h2>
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
                    <span className="btn-icon" aria-hidden>
                      <PauseIcon />
                    </span>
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
                    <span className="btn-icon" aria-hidden>
                      <PlayIcon />
                    </span>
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
                    <span className="btn-icon" aria-hidden>
                      <XCircleIcon />
                    </span>
                    Revocar
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          {canWrite && canExtend ? (
            <section
              className="card license-detail-rail-card"
              aria-labelledby={`titulo-extender-${fieldPrefix}`}
            >
              <div className="card-head card-head--compact">
                <h2 id={`titulo-extender-${fieldPrefix}`}>
                  <RailTitle icon={<ClockIcon />}>Extender vigencia</RailTitle>
                </h2>
              </div>

              <InlineNotice
                tone="error"
                message={
                  formError?.scope === "extend" ? formError.message : null
                }
              />

              <form
                className={formClass}
                key={`extend-${license.version}`}
                onSubmit={(event) => {
                  event.preventDefault();
                  void extend(event.currentTarget);
                }}
                aria-busy={action.pending}
              >
                <div className="field">
                  <label htmlFor={`extend-ends-at-${fieldPrefix}`}>Vence el</label>
                  <input
                    id={`extend-ends-at-${fieldPrefix}`}
                    name="endsAt"
                    type="date"
                    required
                    defaultValue={suggestExtendedEnd(license.endsAt)}
                    disabled={action.pending}
                  />
                  <p className="hint">
                    La nueva fecha de fin debe ser posterior a la vigencia
                    actual.
                  </p>
                </div>
                {variant === "dialog" ? (
                  <div className="dialog-actions">
                    <button
                      type="submit"
                      className="btn btn--primary"
                      disabled={action.pending}
                      aria-busy={action.pending}
                    >
                      {action.pending ? "Guardando…" : "Guardar"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={action.pending}
                    aria-busy={action.pending}
                  >
                    {action.pending ? "Guardando…" : "Extender"}
                  </button>
                )}
              </form>
            </section>
          ) : null}

          {canWrite && license.status !== "revoked" ? (
            <section
              className="card license-detail-rail-card"
              aria-labelledby={`titulo-politica-${fieldPrefix}`}
            >
              <div className="card-head card-head--compact">
                <h2 id={`titulo-politica-${fieldPrefix}`}>
                  <RailTitle icon={<DeviceIcon />}>Política</RailTitle>
                </h2>
              </div>

              <InlineNotice
                tone="error"
                message={
                  formError?.scope === "policy" ? formError.message : null
                }
              />

              <form
                className={
                  variant === "dialog"
                    ? "dialog-form dialog-form-grid"
                    : "toolbar"
                }
                key={`policy-${license.version}`}
                onSubmit={(event) => {
                  event.preventDefault();
                  void savePolicy(event.currentTarget);
                }}
                aria-busy={action.pending}
              >
                <div className="field">
                  <label htmlFor={`policy-max-devices-${fieldPrefix}`}>
                    Dispositivos
                  </label>
                  <input
                    id={`policy-max-devices-${fieldPrefix}`}
                    name="maxDevices"
                    type="number"
                    min={1}
                    max={1000}
                    step={1}
                    required
                    defaultValue={license.maxDevices}
                    disabled={action.pending}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`policy-offline-grace-${fieldPrefix}`}>
                    Gracia offline (h)
                  </label>
                  <input
                    id={`policy-offline-grace-${fieldPrefix}`}
                    name="offlineGraceHours"
                    type="number"
                    min={0}
                    max={8760}
                    step={1}
                    required
                    defaultValue={license.offlineGraceHours}
                    disabled={action.pending}
                  />
                </div>
                {variant === "dialog" ? (
                  <div
                    className="dialog-actions"
                    style={{ gridColumn: "1 / -1" }}
                  >
                    <button
                      type="submit"
                      className="btn btn--primary"
                      disabled={action.pending}
                      aria-busy={action.pending}
                    >
                      {action.pending ? "Guardando…" : "Guardar"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={action.pending}
                    aria-busy={action.pending}
                  >
                    {action.pending ? "Guardando…" : "Guardar política"}
                  </button>
                )}
              </form>
            </section>
          ) : null}
        </div>
      </div>

      {variant === "dialog" && onClose ? (
        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={action.pending}
          >
            Cerrar
          </button>
        </div>
      ) : null}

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