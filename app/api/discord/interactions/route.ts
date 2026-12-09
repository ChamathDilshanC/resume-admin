// Discord Interactions endpoint for the CV bot.
//
//   Discord ──POST──▶ this route ──(after reply)──▶ GitHub workflow_dispatch
//                         │                              │ generate-discord-resume.yml
//                         └─ "thinking…" (deferred)      └─▶ edits the reply with the PDF
//
// Discord needs an answer within 3 seconds, so the route verifies the
// signature, checks the caller is allowlisted, replies "deferred" at once and
// does the slow part (AI role extraction, sealing, dispatch) in after().
// See docs/discord-cv-bot.md.

import { randomUUID } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { extractJobTarget } from "@/lib/ai";
import { verifyDiscordSignature } from "@/lib/discord/verify";
import { RELAY_TTL_MS, sealRelayPayload, type RelayRequest } from "@/lib/discord/relay";
import { dispatchDiscordCv, discordGithubToken, editOriginalReply } from "@/lib/discord/dispatch";
import {
  InteractionType,
  ResponseType,
  deferredResponse,
  describeTarget,
  ephemeralMessage,
  interactionUserId,
  isAllowedUser,
  parseCvRequest,
  type CvRequest,
} from "@/lib/discord/interaction";

export const runtime = "nodejs";
export const maxDuration = 60;

async function startGeneration(interaction: { application_id: string; token: string }, request: CvRequest) {
  const { application_id: applicationId, token } = interaction;
  try {
    let { role, company } = request;
    if (request.kind === "message") {
      // Best effort: without a role the CV is still tailored by the job post.
      ({ role, company } = await extractJobTarget(request.jobDescription).catch(() => ({ role: "", company: "" })));
    }
    const target = describeTarget({ role, company, useSaved: request.useSaved });
    await editOriginalReply(applicationId, token, `🧾 Queued your ${target}…`);

    const requestId = randomUUID();
    const payload: RelayRequest = {
      requestId,
      applicationId,
      interactionToken: token,
      role,
      company,
      jobDescription: request.jobDescription,
      template: request.template,
      declaration: request.declaration,
      useSaved: request.useSaved,
      expiresAt: Date.now() + RELAY_TTL_MS,
    };
    await dispatchDiscordCv(requestId, sealRelayPayload(payload, process.env.DISCORD_RELAY_KEY || ""));
  } catch (error) {
    console.error("[discord] Could not start CV generation:", error instanceof Error ? error.message : error);
    await editOriginalReply(applicationId, token, "❌ DevResume couldn't start generating your CV. Try again in a minute.")
      .catch(() => undefined);
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const valid = verifyDiscordSignature(
    process.env.DISCORD_PUBLIC_KEY,
    req.headers.get("x-signature-ed25519"),
    req.headers.get("x-signature-timestamp"),
    rawBody
  );
  if (!valid) return NextResponse.json({ error: "Invalid request signature." }, { status: 401 });

  let interaction;
  try {
    interaction = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  if (interaction.type === InteractionType.PING) {
    return NextResponse.json({ type: ResponseType.PONG });
  }
  if (interaction.type !== InteractionType.APPLICATION_COMMAND) {
    return NextResponse.json({ error: "Unsupported interaction." }, { status: 400 });
  }

  if (!isAllowedUser(interactionUserId(interaction), process.env.DISCORD_ALLOWED_USER_IDS)) {
    return NextResponse.json(ephemeralMessage("🔒 This bot only generates CVs for its owner."));
  }
  if (!process.env.DISCORD_RELAY_KEY || !discordGithubToken()) {
    return NextResponse.json(ephemeralMessage("⚙️ The CV bot isn't configured yet (DISCORD_RELAY_KEY / DISCORD_GITHUB_TOKEN)."));
  }

  const parsed = parseCvRequest(interaction);
  if (!parsed.ok) return NextResponse.json(ephemeralMessage(`⚠️ ${parsed.error}`));

  after(() => startGeneration(interaction, parsed.request));
  return NextResponse.json(deferredResponse(parsed.request.ephemeral));
}
