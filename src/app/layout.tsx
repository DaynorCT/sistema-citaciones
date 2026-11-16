import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SIDN · Administración de licencias",
    template: "%s · SIDN",
  },
  description:
    "Panel administrativo de docentes, licencias, códigos de activación y dispositivos de SIDN.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
