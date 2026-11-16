"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createAdminApiClient } from "@/lib/admin-api";
import { describeError } from "@/lib/admin-ui";

/**
 * Revokes the administrator session on the server and returns to the login
 * screen. The session token never reaches the browser: it lives only in the
 * HttpOnly cookie.
 */
export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setPending(true);
    setError(null);
    try {
      await createAdminApiClient().logout();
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
        className="btn btn--secondary btn--sm"
        onClick={logout}
        disabled={pending}
        aria-busy={pending}
      >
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
