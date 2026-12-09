// Server-side bridge from the Discord interactions endpoint to resume-core's
// generate-discord-resume workflow, plus the one Discord REST call the
// endpoint itself makes (editing its deferred reply).

import { Octokit } from "@octokit/rest";

const WORKFLOW_FILE = "generate-discord-resume.yml";
const DISCORD_API = "https://discord.com/api/v10";

export function discordGithubToken(): string | undefined {
  return process.env.DISCORD_GITHUB_TOKEN || process.env.JOBMAIL_GITHUB_TOKEN;
}

export async function dispatchDiscordCv(requestId: string, sealedPayload: string): Promise<void> {
  const token = discordGithubToken();
  if (!token) throw new Error("DISCORD_GITHUB_TOKEN is not configured.");
  await new Octokit({ auth: token }).actions.createWorkflowDispatch({
    owner: process.env.RESUME_REPO_OWNER || "ChamathDilshanC",
    repo: process.env.RESUME_REPO_NAME || "resume-core",
    workflow_id: WORKFLOW_FILE,
    ref: "main",
    inputs: { request_id: requestId, payload: sealedPayload },
  });
}

export async function editOriginalReply(applicationId: string, interactionToken: string, content: string): Promise<void> {
  const response = await fetch(
    `${DISCORD_API}/webhooks/${applicationId}/${interactionToken}/messages/@original`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: content.slice(0, 2000), allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!response.ok) throw new Error(`Discord rejected the reply update (${response.status}).`);
}
