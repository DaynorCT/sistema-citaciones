"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createCitacionesApiClient } from "@/lib/citaciones-api";
import { describeError } from "@/lib/admin-ui";

import { LogOutIcon } from "./icons";

/**
 * Revokes the administrator session on the server and returns to the login
 * screen. The session token never reaches the browser: it lives only in the
 * HttpOnly cookie.
 */
export function LogoutButton({
  onComplete,
  withIcon = false,
}: { onComplete?: () => void; withIcon?: boolean } = {}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setPending(true);
    setError(null);
    try {
      await createCitacionesApiClient().logout();
      onComplete?.();
      router.replace("/admin/login");
      router.refresh();
    } catch (failure) {
      setError(describeError(failure));
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn btn--secondary user-menu-logout"
        role="menuitem"
        onClick={logout}
        disabled={pending}
        aria-busy={pending}
      >
        {withIcon && !pending ? (
          <span className="btn-icon" aria-hidden>
            <LogOutIcon />
          </span>
        ) : null}
        {pending ? "Cerrando…" : "Cerrar sesión"}
      </button>
      {error ? (
        <p className="cell-muted" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
