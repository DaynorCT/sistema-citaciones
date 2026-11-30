import {
  bootstrapUsuario,
  readBootstrapUsuarioInput,
} from "./bootstrap-usuario";

try {
  const input = readBootstrapUsuarioInput();
  const usuario = await bootstrapUsuario(input);
  console.log(`Usuario bootstrapped successfully: ${usuario.email}`);
} catch (error) {
  console.error(
    error instanceof Error
      ? `Usuario bootstrap failed: ${error.message}`
      : "Usuario bootstrap failed.",
  );
  process.exitCode = 1;
}
