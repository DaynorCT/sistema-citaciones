import { pathToFileURL } from "node:url";

import {
  ED25519_PRIVATE_KEY_ENV_VAR,
} from "./entitlement";
import { deriveLicensePublicKey } from "./public-key";

export function runPublicKeyCli(
  env: Readonly<Record<string, string | undefined>> = process.env,
  write: (value: string) => void = console.log,
): void {
  const privateKey = env[ED25519_PRIVATE_KEY_ENV_VAR]?.trim();
  if (!privateKey) {
    throw new Error(`${ED25519_PRIVATE_KEY_ENV_VAR} is required.`);
  }
  write(deriveLicensePublicKey(privateKey));
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  try {
    runPublicKeyCli();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(message);
    process.exitCode = 1;
  }
}
