"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createCitacionesApiClient } from "@/lib/citaciones-api";
import { describeError } from "@/lib/admin-ui";

/**
 * Login form of the panel.
 *
 * The credentials are read from the form only when the request is sent: they
 * never enter the React state and they are never stored in the browser. The
 * session lives in the HttpOnly cookie that the API sets.
 */
export function LoginForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the visibility of the password is state: the value itself is read
  // from the form when the request is sent and never enters React.
  const [passwordVisible, setPasswordVisible] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    setPending(true);
    setError(null);

    try {
      await createCitacionesApiClient().login({ email, password });
      form.reset();
      router.replace("/admin");
      router.refresh();
    } catch (failure) {
      setError(describeError(failure));
      setPending(false);
    }
  }

  return (
    <form className="login-form" onSubmit={onSubmit} aria-busy={pending}>
      <div className="field">
        <label htmlFor="email">Correo electrónico</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          autoFocus
          defaultValue="admin@gmail.com"
          placeholder="admin@gmail.com"
          aria-describedby="ayuda-email"
        />
      </div>

      <div className="field">
        <label htmlFor="password">Contraseña</label>
        <div className="field--icon">
          <span className="field-icon-well" aria-hidden="true">
            <LockIcon />
          </span>
          <input
            id="password"
            name="password"
            type={passwordVisible ? "text" : "password"}
            defaultValue="admin123"
            autoComplete="current-password"
            required
            aria-describedby="ayuda-password"
          />
          <button
            type="button"
            className="field-toggle"
            onClick={() => setPasswordVisible((visible) => !visible)}
            aria-label={
              passwordVisible ? "Ocultar contraseña" : "Mostrar contraseña"
            }
          >
            <EyeIcon visible={passwordVisible} />
          </button>
        </div>
      </div>

      <div aria-live="assertive">
        {error ? (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        className="btn btn--primary btn--block"
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? "Iniciando sesión…" : "Iniciar sesión"}
      </button>
    </form>
  );
}

/**
 * Lock icon of the password field, mirroring the mobile app
 * (app/src/auth/AccesoDocente.tsx, `IconoCandado`).
 */
function LockIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 22 22"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M6 10.5V6a5 4.5 0 0 1 10 0v4.5"
        stroke="var(--primary-dark)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="4" y="11" width="14" height="10" rx="2" fill="var(--primary)" />
    </svg>
  );
}

/**
 * Eye icon of the password field, mirroring the mobile app
 * (app/src/auth/AccesoDocente.tsx, `IconoOjito`). The slash is only drawn
 * while the password is hidden.
 */
function EyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      width="22"
      height="16"
      viewBox="0 0 22 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse
        cx="11"
        cy="8"
        rx="10"
        ry="6"
        stroke="var(--primary-dark)"
        strokeWidth="2"
      />
      <circle cx="11" cy="8" r="2.5" fill="var(--primary)" />
      {visible ? null : (
        <rect
          x="0"
          y="7"
          width="22"
          height="2"
          rx="1"
          fill="var(--placeholder)"
          transform="rotate(-28 11 8)"
        />
      )}
    </svg>
  );
}
