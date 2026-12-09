// Discord signs every interaction request with the application's Ed25519
// key. Requests that fail this check must get a 401, or Discord refuses to
// save the Interactions Endpoint URL.

import { createPublicKey, verify } from "node:crypto";

// DER prefix that turns a raw 32-byte Ed25519 public key into an SPKI key.
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const HEX_32_BYTES = /^[0-9a-f]{64}$/i;
const HEX_64_BYTES = /^[0-9a-f]{128}$/i;

export function verifyDiscordSignature(
  publicKeyHex: string | undefined,
  signatureHex: string | null,
  timestamp: string | null,
  rawBody: string
): boolean {
  if (!publicKeyHex || !HEX_32_BYTES.test(publicKeyHex)) return false;
  if (!signatureHex || !HEX_64_BYTES.test(signatureHex) || !timestamp) return false;
  try {
    const key = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(publicKeyHex, "hex")]),
      format: "der",
      type: "spki",
    });
    return verify(null, Buffer.from(timestamp + rawBody, "utf8"), key, Buffer.from(signatureHex, "hex"));
  } catch {
    return false;
  }
}
