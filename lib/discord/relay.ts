// Seals a Discord CV request for resume-core's public
// generate-discord-resume workflow. Inputs and logs of a public repository are
// readable by anyone, so the interaction token, role, company and job
// description travel as one AES-256-GCM value keyed by DISCORD_RELAY_KEY
// (held only here and in resume-core's Actions secrets).
//
// Format: "v1." + base64url(iv[12] || ciphertext || tag[16]).
// Keep in sync with resume-core/scripts/lib/discord-relay.js.

import { createCipheriv, createHash, randomBytes } from "node:crypto";

const VERSION = "v1";
const AAD = Buffer.from("devresume-discord-cv-v1", "utf8");

/** Discord interaction tokens last 15 minutes; leave a minute of slack. */
export const RELAY_TTL_MS = 14 * 60_000;

export interface RelayRequest {
  requestId: string;
  applicationId: string;
  interactionToken: string;
  role: string;
  company: string;
  jobDescription: string;
  template: string;
  declaration: "" | "show" | "hide";
  useSaved: boolean;
  expiresAt: number;
}

function relayKey(secret: string): Buffer {
  if (!secret || secret.length < 32) throw new Error("DISCORD_RELAY_KEY must be at least 32 characters.");
  return createHash("sha256").update(secret, "utf8").digest();
}

export function sealRelayPayload(payload: object, secret: string, iv: Buffer = randomBytes(12)): string {
  const cipher = createCipheriv("aes-256-gcm", relayKey(secret), iv);
  cipher.setAAD(AAD);
  const body = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return `${VERSION}.${Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url")}`;
}
