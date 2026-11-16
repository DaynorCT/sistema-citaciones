"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import type { Administrator } from "@/lib/admin-api";
import { describeRole, visibleNavItems } from "@/lib/admin-ui";

import {
  AdministratorsIcon,
  AuditIcon,
  CodeIcon,
  DeviceIcon,
  GridIcon,
  LicenseIcon,
  TeachersIcon,
} from "./icons";
import { LogoutButton } from "./logout-button";

const NAV_ICONS: Record<string, () => ReactNode> = {
  "/admin": GridIcon,
  "/admin/docentes": TeachersIcon,
  "/admin/licencias": LicenseIcon,
  "/admin/codigos": CodeIcon,
  "/admin/dispositivos": DeviceIcon,
  "/admin/auditoria": AuditIcon,
  "/admin/administradores": AdministratorsIcon,
};

const SECTION_LABEL = "Operación";

function isCurrent(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Application shell of the panel: sidebar, top bar and content landmark.
 *
 * The navigation only shows the sections that the role can reach. The
 * authorization itself is enforced by the API, never by this component.
 */
export function AdminShell({
  administrator,
  children,
}: {
  administrator: Administrator;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "/admin";
  const items = visibleNavItems(administrator.role);
  const current = items.find((item) => isCurrent(pathname, item.href));

  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>

      <div className="shell">
        <aside className="sidebar" aria-label="Navegación del panel">
          <div className="brand">
            <img src="/logo-sidn.png" alt="SIDN" className="brand-logo" />
          </div>

          <nav aria-label="Secciones del panel">
            <ul className="nav-group">
              <li>
                <p className="nav-title">{SECTION_LABEL}</p>
              </li>
              {items.map((item) => {
                const Icon = NAV_ICONS[item.href];
                const active = isCurrent(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      className="nav-item"
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={item.description}
                    >
                      <span className="nav-icon">
                        {Icon ? <Icon /> : null}
                      </span>
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="sidebar-foot">
            <p>Sesión de administración</p>
            <strong>{administrator.name}</strong>
            <p>
              Rol: {describeRole(administrator.role)} · sesión activa
            </p>
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <p className="breadcrumb">
              SIDN / Administración /{" "}
              <strong>{current?.label ?? "Panel"}</strong>
            </p>
            <div className="topbar-spacer" />
            <p className="cell-muted">
              {administrator.email} · {describeRole(administrator.role)}
            </p>
            <LogoutButton />
          </header>

          <main className="content" id="contenido">
            {children}
          </main>

          <footer className="page-foot">
            SIDN · Panel administrativo de licencias · todas las acciones quedan
            registradas en la auditoría.
          </footer>
        </div>
      </div>
    </>
  );
}
