/**
 * Navegación y textos del panel de citaciones.
 * Las rutas legacy de licencias SIDN se retiran del menú en la refactorización.
 */

import type { NavItem } from "@/lib/admin-ui";

export const CITACIONES_NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/admin",
    label: "Dashboard",
    description: "Resumen de generaciones, plantillas y accesos rápidos.",
  },
  {
    href: "/admin/nueva-citacion",
    label: "Nueva citación",
    description: "Elegir plantilla, completar datos y generar documentos.",
  },
  {
    href: "/admin/historial",
    label: "Historial",
    description: "Generaciones anteriores y descarga de PDF.",
  },
  {
    href: "/admin/plantillas",
    label: "Plantillas",
    description: "Diseñar y administrar plantillas de citación.",
  },
  {
    href: "/admin/configuracion",
    label: "Configuración",
    description: "Datos institucionales y preferencias de impresión.",
  },
];

export function visibleCitacionesNavItems(): NavItem[] {
  return [...CITACIONES_NAV_ITEMS];
}
