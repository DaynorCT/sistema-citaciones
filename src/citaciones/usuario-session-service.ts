import { EstadoRegistro, type SesionUsuario, type Usuario } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import {
  SESSION_TTL_MS,
  generateSessionToken,
  hashSessionToken,
} from "./session";

export type SessionRejectionReason =
  | "not_found"
  | "expired"
  | "revoked"
  | "usuario_inactivo";

export type SessionResolution =
  | { ok: true; session: SesionUsuario; usuario: Usuario }
  | { ok: false; reason: SessionRejectionReason };

export interface IssuedSession {
  session: SesionUsuario;
  token: string;
}

export class UsuarioSessionService {
  constructor(
    private readonly sessionSecret: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async issue(usuarioId: string): Promise<IssuedSession> {
    const token = generateSessionToken();
    const hashToken = hashSessionToken(token, this.sessionSecret);
    const expiraEn = new Date(this.now().getTime() + SESSION_TTL_MS);

    await prisma.sesionUsuario.updateMany({
      where: { usuarioId, estado: "activa" },
      data: { estado: "revocada", revocadaEn: this.now() },
    });

    const session = await prisma.sesionUsuario.create({
      data: {
        usuarioId,
        hashToken,
        expiraEn,
      },
    });

    return { session, token };
  }

  async resolve(token: string): Promise<SessionResolution> {
    if (!token || token.length > 512) {
      return { ok: false, reason: "not_found" };
    }

    const hashToken = hashSessionToken(token, this.sessionSecret);
    const session = await prisma.sesionUsuario.findUnique({
      where: { hashToken },
      include: { usuario: true },
    });

    if (!session) return { ok: false, reason: "not_found" };
    if (session.estado === "revocada") return { ok: false, reason: "revoked" };

    if (session.expiraEn.getTime() <= this.now().getTime()) {
      await prisma.sesionUsuario.update({
        where: { id: session.id },
        data: { estado: "expirada" },
      });
      return { ok: false, reason: "expired" };
    }

    const usuario = session.usuario;
    if (usuario.estado !== EstadoRegistro.ACTIVO) {
      return { ok: false, reason: "usuario_inactivo" };
    }

    return { ok: true, session, usuario };
  }

  async revoke(sessionId: string): Promise<void> {
    await prisma.sesionUsuario.updateMany({
      where: { id: sessionId, estado: "activa" },
      data: { estado: "revocada", revocadaEn: this.now() },
    });
  }
}
