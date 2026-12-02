import { EstadoRegistro, type Usuario } from "@prisma/client";

import { verifyPassword } from "@/auth/password";
import { adminError } from "@/http/errors";
import { prisma } from "@/lib/prisma";

import { UsuarioSessionService } from "./usuario-session-service";

const TIMING_EQUALIZATION_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$f/MSuPOFKNuefjsVKjFrNQ$PBd7IEn65URJC0zqnuuwQ6XO3ZScSzQrACkyC3Wikmk";

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  usuario: Usuario;
  sessionId: string;
  token: string;
  expiresAt: Date;
}

export class UsuarioAuthService {
  readonly #sessions: UsuarioSessionService;
  readonly #now: () => Date;

  constructor(options: { sessionSecret: string; now?: () => Date }) {
    this.#now = options.now ?? (() => new Date());
    this.#sessions = new UsuarioSessionService(
      options.sessionSecret,
      this.#now,
    );
  }

  async login(input: LoginInput): Promise<LoginResult> {
    const email = input.email.trim().toLowerCase();
    const usuario = await prisma.usuario.findUnique({ where: { email } });

    if (!usuario) {
      await equalizeTiming(input.password);
      throw adminError("INVALID_CREDENTIALS");
    }

    const valid = await verifyPassword(usuario.hashContrasena, input.password);
    if (!valid) throw adminError("INVALID_CREDENTIALS");
    if (usuario.estado !== EstadoRegistro.ACTIVO) throw adminError("INVALID_CREDENTIALS");

    const issued = await this.#sessions.issue(usuario.id);

    return {
      usuario,
      sessionId: issued.session.id,
      token: issued.token,
      expiresAt: issued.session.expiraEn,
    };
  }

  async logout(sessionId: string): Promise<void> {
    await this.#sessions.revoke(sessionId);
  }
}

async function equalizeTiming(password: string): Promise<void> {
  try {
    await verifyPassword(TIMING_EQUALIZATION_HASH, password);
  } catch {
    /* timing only */
  }
}
