"use client";

import { useEffect, useId, useRef, useState } from "react";

import type { Administrator } from "@/lib/admin-api";
import { describeAdministratorStatus, describeRole } from "@/lib/admin-ui";

import {
  AdministratorsIcon,
  CheckCircleIcon,
  MailIcon,
  UserIcon,
} from "./icons";
import { LogoutButton } from "./logout-button";
import { StatusPill } from "./status-pill";

/**
 * Session menu in the top bar: account details and logout behind a user icon.
 */
export function AdminUserMenu({ administrator }: { administrator: Administrator }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const status = describeAdministratorStatus(administrator.status);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!rootRef.current?.contains(target)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="user-menu" ref={rootRef}>
      <button
        type="button"
        className="user-menu-trigger"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={panelId}
        title={`Cuenta: ${administrator.name}`}
        onClick={() => setOpen((value) => !value)}
      >
        <UserIcon />
        <span className="sr-only">Menú de la cuenta</span>
      </button>

      {open ? (
        <div
          id={panelId}
          className="user-menu-panel"
          role="menu"
          aria-label="Cuenta de administración"
        >
          <div className="user-menu-head">
            <div className="user-menu-avatar" aria-hidden>
              <UserIcon />
            </div>
            <div className="user-menu-ident">
              <strong>{administrator.name}</strong>
              <p className="user-menu-email">
                <span className="user-menu-row-icon" aria-hidden>
                  <MailIcon />
                </span>
                <span className="cell-muted">{administrator.email}</span>
              </p>
            </div>
          </div>

          <ul className="user-menu-rows" role="none">
            <li className="user-menu-row" role="none">
              <span className="user-menu-row-icon" aria-hidden>
                <AdministratorsIcon />
              </span>
              <span className="user-menu-row-label">Rol</span>
              <span className="user-menu-row-value">{describeRole(administrator.role)}</span>
            </li>
            <li className="user-menu-row" role="none">
              <span className="user-menu-row-icon" aria-hidden>
                <CheckCircleIcon />
              </span>
              <span className="user-menu-row-label">Estado</span>
              <span className="user-menu-row-value">
                <StatusPill status={status} />
              </span>
            </li>
          </ul>

          <div className="user-menu-actions" role="none">
            <LogoutButton withIcon onComplete={() => setOpen(false)} />
          </div>
        </div>
      ) : null}
    </div>
  );
}