import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "./login-form";
import { resolveServerSession } from "../session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Iniciar sesión",
};

export default async function AdminLoginPage() {
  const session = await resolveServerSession();
  if (session) redirect("/admin");

  return (
    <div className="login-shell">
      <div className="login-card">
        <header className="brand">
          <img src="/logo-sidn.png" alt="SIDN" className="brand-logo" />
        </header>

        <div>
          <h1>Iniciar sesión</h1>
        </div>

        <LoginForm />
      </div>
    </div>
  );
}
