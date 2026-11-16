import { runBootstrapAdminCommand } from "./bootstrap-admin-command";

try {
  await runBootstrapAdminCommand();
} catch (error) {
  console.error(
    error instanceof Error
      ? `Administrator bootstrap failed: ${error.message}`
      : "Administrator bootstrap failed.",
  );
  process.exitCode = 1;
}
