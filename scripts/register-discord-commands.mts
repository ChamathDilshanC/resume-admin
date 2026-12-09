// Registers the CV bot's commands with Discord. Run once after creating the
// application, and again whenever lib/discord/interaction.ts COMMANDS change:
//
//   DISCORD_APPLICATION_ID=... DISCORD_BOT_TOKEN=... DISCORD_GUILD_ID=... \
//     npm run discord:register
//
// With DISCORD_GUILD_ID the commands are registered to that server and show
// up immediately; without it they are global (can take up to an hour).
// DISCORD_BOT_TOKEN is only needed here, never by the deployed app.

import { COMMANDS } from "../lib/discord/interaction.ts";

const applicationId = process.env.DISCORD_APPLICATION_ID;
const botToken = process.env.DISCORD_BOT_TOKEN;
const guildId = process.env.DISCORD_GUILD_ID;

if (!applicationId || !botToken) {
  console.error("Set DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN (and optionally DISCORD_GUILD_ID).");
  process.exit(1);
}

const url = guildId
  ? `https://discord.com/api/v10/applications/${applicationId}/guilds/${guildId}/commands`
  : `https://discord.com/api/v10/applications/${applicationId}/commands`;

const response = await fetch(url, {
  method: "PUT",
  headers: { authorization: `Bot ${botToken}`, "content-type": "application/json" },
  body: JSON.stringify(COMMANDS),
});
const body = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error(`Discord rejected the commands (${response.status}):`, JSON.stringify(body));
  process.exit(1);
}
console.log(`Registered ${body.length} command(s) ${guildId ? `in guild ${guildId}` : "globally"}:`,
  body.map((command: { name: string }) => command.name).join(", "));
