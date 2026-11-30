import {
  DEV_SEED_EMAIL,
  DEV_SEED_PASSWORD,
  ensureDevSeedUsuario,
  seedDefaultUsuarioIfEmpty,
} from "./dev-seed-usuario";

try {
  const emptySeed = await seedDefaultUsuarioIfEmpty();
  const ensured = await ensureDevSeedUsuario();

  if (emptySeed || ensured === "created") {
    console.log(
      `Usuario de desarrollo: ${DEV_SEED_EMAIL} / ${DEV_SEED_PASSWORD}`,
    );
  } else if (ensured === "updated") {
    console.log(
      `Usuario actualizado: ${DEV_SEED_EMAIL} / ${DEV_SEED_PASSWORD}`,
    );
  } else {
    console.log(`Usuario dev ya existe: ${DEV_SEED_EMAIL}`);
  }
} catch (error) {
  console.error(
    error instanceof Error
      ? `Seed falló: ${error.message}`
      : "Seed falló.",
  );
  process.exitCode = 1;
}
