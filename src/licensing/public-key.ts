import { createPrivateKey, createPublicKey } from "node:crypto";

/**
 * Derives the APK-safe public verification key from the server private key.
 * The returned value is raw Ed25519 public key bytes in base64url format.
 */
export function deriveLicensePublicKey(privateKeyPem: string): string {
  if (!privateKeyPem.trim()) {
    throw new Error("The Ed25519 private signing key is required.");
  }

  const privateKey = createPrivateKey(privateKeyPem);
  const publicKey = createPublicKey(privateKey);
  const jwk = publicKey.export({ format: "jwk" });
  if (!jwk.x) {
    throw new Error("The public signing key could not be derived.");
  }
  return jwk.x;
}
