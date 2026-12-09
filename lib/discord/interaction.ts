// Discord command definitions and request parsing for the CV bot. Pure
// functions only (no network, no env reads) so they can be unit-tested and
// shared with scripts/register-discord-commands.mts.

export const InteractionType = { PING: 1, APPLICATION_COMMAND: 2 } as const;
export const ResponseType = { PONG: 1, CHANNEL_MESSAGE: 4, DEFERRED_CHANNEL_MESSAGE: 5 } as const;
const EPHEMERAL = 1 << 6;

export const CV_COMMAND = "cv";
export const MESSAGE_COMMAND = "Generate tailored CV";

export const TEMPLATE_CHOICES = [
  { name: "Signal (ATS)", value: "signal-ats" },
  { name: "Clarity (ATS)", value: "clarity-ats" },
  { name: "Apex (ATS)", value: "apex-ats" },
  { name: "Default", value: "default" },
  { name: "Iconic", value: "iconic" },
  { name: "Ultra", value: "ultra" },
] as const;

export const LIMITS = { role: 120, company: 160, jobDescription: 12_000, commandJobDescription: 4_000 } as const;

// Guild (0) and bot DM (1) contexts, installed to a server (0).
const CONTEXTS = { contexts: [0, 1], integration_types: [0] };

export const COMMANDS = [
  {
    name: CV_COMMAND,
    type: 1,
    description: "Generate your CV as a PDF. Leave everything blank for a general-purpose CV.",
    ...CONTEXTS,
    options: [
      { type: 3, name: "role", description: "Target role / headline, e.g. Software Engineer", max_length: LIMITS.role },
      { type: 3, name: "company", description: "Company named in the closing declaration", max_length: LIMITS.company },
      {
        type: 3,
        name: "job_description",
        description: "Job post text used to pick the most relevant projects",
        max_length: LIMITS.commandJobDescription,
      },
      { type: 3, name: "template", description: "Template for this CV only (default: your saved one)", choices: TEMPLATE_CHOICES },
      { type: 5, name: "private", description: "Only you can see the reply" },
    ],
  },
  // Right-click a job post → Apps → "Generate tailored CV".
  { name: MESSAGE_COMMAND, type: 3, ...CONTEXTS },
];

export interface CvRequest {
  kind: "command" | "message";
  role: string;
  company: string;
  jobDescription: string;
  template: string;
  ephemeral: boolean;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Interaction = Record<string, any>;

function singleLine(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function multiLine(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim().slice(0, max) : "";
}

export function interactionUserId(interaction: Interaction): string {
  return String(interaction.member?.user?.id ?? interaction.user?.id ?? "");
}

/** Fails closed: with no allowlist configured, nobody may use the bot. */
export function isAllowedUser(userId: string, allowlist: string | undefined): boolean {
  if (!userId) return false;
  const allowed = String(allowlist || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return allowed.includes(userId);
}

// Text of the message a "Generate tailored CV" command targets, including
// embed text so shared job links (LinkedIn etc.) still carry the posting.
function targetMessageText(interaction: Interaction): string {
  const id = interaction.data?.target_id;
  const message = id ? interaction.data?.resolved?.messages?.[id] : undefined;
  if (!message) return "";
  const parts = [message.content];
  for (const embed of message.embeds || []) {
    parts.push(embed.title, embed.description, ...(embed.fields || []).map((f: any) => `${f.name}: ${f.value}`));
  }
  return parts.filter((part) => typeof part === "string" && part.trim()).join("\n");
}

export function parseCvRequest(interaction: Interaction): { ok: true; request: CvRequest } | { ok: false; error: string } {
  const data = interaction.data || {};
  if (data.name === CV_COMMAND && data.type === 1) {
    const options = Object.fromEntries((data.options || []).map((o: any) => [o.name, o.value]));
    const template = typeof options.template === "string" ? options.template : "";
    if (template && !TEMPLATE_CHOICES.some((choice) => choice.value === template)) {
      return { ok: false, error: "Unknown template." };
    }
    return {
      ok: true,
      request: {
        kind: "command",
        role: singleLine(options.role, LIMITS.role),
        company: singleLine(options.company, LIMITS.company),
        jobDescription: multiLine(options.job_description, LIMITS.jobDescription),
        template,
        ephemeral: options.private === true,
      },
    };
  }
  if (data.name === MESSAGE_COMMAND && data.type === 3) {
    const jobDescription = multiLine(targetMessageText(interaction), LIMITS.jobDescription);
    if (jobDescription.length < 20) {
      return { ok: false, error: "That message has no job post text to tailor the CV to." };
    }
    return { ok: true, request: { kind: "message", role: "", company: "", jobDescription, template: "", ephemeral: false } };
  }
  return { ok: false, error: "Unknown command." };
}

export function describeTarget({ role, company }: { role: string; company: string }): string {
  if (role && company) return `CV for ${role} at ${company}`;
  if (role) return `CV for ${role}`;
  if (company) return `CV for ${company}`;
  return "general-purpose CV";
}

export function ephemeralMessage(content: string) {
  return { type: ResponseType.CHANNEL_MESSAGE, data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } } };
}

export function deferredResponse(ephemeral: boolean) {
  return { type: ResponseType.DEFERRED_CHANNEL_MESSAGE, data: ephemeral ? { flags: EPHEMERAL } : {} };
}
