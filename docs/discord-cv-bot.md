# Discord CV bot

<p align="center">
  <img src="https://raw.githubusercontent.com/ChamathDilshanC/DevResume-Automation-Pipeline/main/docs/assets/discord-cv-bot-preview.svg" alt="Discord CV bot preview" width="100%" />
</p>

Use this bot to generate your CV from your Discord server and get the PDF back as the bot's reply.

- `/cv` with no options gives the general-purpose CV for any job: no headline, no company name and no closing declaration. The role and company saved in resume-admin are **not** used unless you ask for them with `use_saved`.
- `/cv role:"Associate Software Engineer" company:"Acme" job_description:"…" template:Apex private:true` gives a CV tailored to that job, for this request only.
- Each option works on its own:

  | Option | Left blank | Set |
  |---|---|---|
  | `role` | No headline | The headline, and the declaration is shown |
  | `company` | Declaration says "…serve in your esteemed organization" | Declaration says "…serve at <company>" |
  | `declaration` | Shown with a role, hidden without | `Show` or `Hide`, whatever the role |
  | `use_saved` | Blanks mean none | A blank role or company is filled from resume-admin |
  | `job_description` | Projects in saved order | The projects and bullets most relevant to the post come first |
  | `template` | Your saved template | That template, for this CV only |
- To tailor to a posted job, right-click any job post in a channel and choose **Apps → Generate tailored CV**. The bot reads the post (including link previews), uses Gemini to extract the role and company, and tailors the CV to that post.

The request never changes `resume-data`, the Drive PDF, or the WhatsApp, Telegram or webhook deliveries.

## Architecture

```mermaid
flowchart TB
    U(["You in Discord"]) -->|"/cv … or<br/>Apps → Generate tailored CV"| I["Signed interaction"]
    I --> A{"resume-admin<br/>signature valid and<br/>user allowlisted?"}
    A -- no --> N["401 / ephemeral 'owner only'"]
    A -- yes --> T["Deferred reply: thinking… (under 3 s)"]
    T --> B["after(): message command → Gemini role + company"]
    B --> S["Seal: AES-256-GCM (DISCORD_RELAY_KEY)"]
    S -->|"workflow_dispatch<br/>(request_id, payload)"| W["resume-core: generate-discord-resume.yml"]
    D[("resume-data")] -->|checkout| W
    W --> V{"payload opens,<br/>not expired,<br/>run id matches?"}
    V -- no --> F["Run fails (nothing sent)"]
    V -- yes --> G["generate-pdf.js with role · company · post · template"]
    G -->|ok| P["PATCH reply + resume.pdf ✅"]
    G -->|error| E["PATCH reply: redacted reason + run link ❌"]

    style A fill:#f5f5f5,stroke:#111827,color:#111827
    style W fill:#eff6ff,stroke:#1d4ed8,color:#111827
    style D fill:#fef2f2,stroke:#dc2626,color:#111827
    style P fill:#dcfce7,stroke:#16a34a,color:#111827
    style E fill:#fff7ed,stroke:#ea580c,color:#111827
```

The same flow in detail:

```
Discord user
  │  /cv … or Apps → Generate tailored CV
  ▼
Discord ──POST (Ed25519-signed)──▶ resume-admin  /api/discord/interactions   (Vercel)
                                     1. verify signature (DISCORD_PUBLIC_KEY) → 401 if invalid
                                     2. PING → PONG
                                     3. caller in DISCORD_ALLOWED_USER_IDS? else ephemeral "owner only"
                                     4. reply type 5 "thinking…" (< 3 s)
                                     5. after(): message command → Gemini extracts role/company
                                                 edit reply "Queued your CV for …"
                                                 seal request (AES-256-GCM, DISCORD_RELAY_KEY)
                                                 workflow_dispatch generate-discord-resume.yml
                                                         │ inputs: request_id, payload (sealed)
                                                         ▼
                                   resume-core  GitHub Actions (public repo)
                                     checkout resume-core + resume-data (RESUME_DATA_PAT)
                                     scripts/discord-cv.js
                                       open + validate payload (expiry, run id, template allowlist)
                                       edit reply "Generating…"
                                       node generate-pdf.js  (TARGET_ROLE / TARGET_COMPANY /
                                                              JOB_DESCRIPTION / RESUME_TEMPLATE_OVERRIDE)
                                       PATCH webhooks/{app}/{token}/messages/@original + resume.pdf
                                                         │
Discord ◀────────────────────────────────────────────────┘  "✅ Your CV for … is ready" + PDF
```

- **Why it uses HTTP interactions and not a gateway bot:** resume-admin runs on Vercel, which has no long-running process. Interactions arrive as signed HTTP requests, so the bot needs no server of its own and no privileged intents. The context-menu command receives the target message's text without the Message Content intent.
- **Why the request is sealed:** resume-core is public, so anyone can read its workflow inputs and logs. The interaction token (valid for 15 minutes), role, company and job description therefore travel as a single AES-256-GCM value. Both repositories derive the key from `DISCORD_RELAY_KEY`. The worker throws away `generate-pdf.js`'s stdout, because it prints the display name and that name contains the role. Error text is redacted before it is logged.
- **No public artifact:** the PDF goes straight to Discord and is never uploaded as a workflow artifact.
- **Failure replies:** if generation fails, the worker edits the reply to show the error and a link to the run. If an earlier step fails (checkout, `npm ci` or fonts), a fallback step does the same, so the reply isn't stuck on "thinking…".
- **Time limit:** a run takes about 2–3 minutes. The sealed request expires after 14 minutes, just inside Discord's 15-minute token lifetime.

## One-time setup

1. **Create the application.** In the [Discord Developer Portal](https://discord.com/developers/applications), click **New Application** (for example "DevResume"). On **General Information**, copy the **Application ID** and the **Public Key**.
2. **Get a bot token.** On the **Bot** tab, click **Reset Token** and copy it. You need it only for step 5; it never goes into Vercel.
3. **Generate a relay key.** Run `openssl rand -base64 48`. The same value goes in both places below.
4. **Set the secrets.**
   - Vercel → resume-admin → Settings → Environment Variables:
     - `DISCORD_PUBLIC_KEY`: the public key from step 1.
     - `DISCORD_ALLOWED_USER_IDS`: your Discord user ID. Turn on Developer Mode in Discord, then right-click your name → Copy User ID. Separate several IDs with commas.
     - `DISCORD_RELAY_KEY`: the key from step 3.
     - `DISCORD_GITHUB_TOKEN`: a fine-grained token with **Actions: read and write** on `resume-core`. If you leave it out, the bot uses `JOBMAIL_GITHUB_TOKEN`.
     - `AI_API_KEY`: already set; the message command uses it.

     Redeploy afterwards.
   - GitHub → resume-core → Settings → Secrets and variables → Actions: add a new secret `DISCORD_RELAY_KEY` with the same value. `RESUME_DATA_PAT` already exists.
5. **Register the commands** from `resume-admin`:

   ```bash
   DISCORD_APPLICATION_ID=... DISCORD_BOT_TOKEN=... DISCORD_GUILD_ID=<your server id> npm run discord:register
   ```

   With `DISCORD_GUILD_ID`, the commands appear in that server immediately. Without it they're global and can take up to an hour.
6. **Point Discord at the endpoint.** In the portal, go to **General Information → Interactions Endpoint URL** and enter `https://resume-admin-woad.vercel.app/api/discord/interactions`. Discord sends a signed PING when you save, so the deployment from step 4 must already be live.
7. **Install the bot in your server.** Under **Installation → Guild Install**, add the scopes `applications.commands` and `bot`, open the install link and pick the "Resume Automation" server. The bot needs no permissions, because it only answers its own interactions.

To test it, run `/cv` in `#resume-updates`. A general-purpose PDF should arrive in about 2–3 minutes.

## Troubleshooting

| Symptom | Cause |
|---|---|
| The portal won't save the endpoint URL. | `DISCORD_PUBLIC_KEY` is missing or wrong, or the deployment with the variable isn't live yet. |
| A new option, such as `declaration`, is missing in Discord. | The commands were registered before the option existed. Run `npm run discord:register` again. |
| "This bot only generates CVs for its owner." | Your user ID isn't in `DISCORD_ALLOWED_USER_IDS`. |
| "The CV bot isn't configured yet." | `DISCORD_RELAY_KEY` or the GitHub token is missing in Vercel. |
| "Couldn't start generating your CV." | The workflow dispatch failed: check the token's Actions permission and the Vercel logs. |
| "Couldn't generate your CV: … Run: <link>" | Open the run. It shows only redacted errors. A "could not be decrypted" error means the two `DISCORD_RELAY_KEY` values differ. |
| The reply stays on "thinking…". | The run didn't start within 14 minutes (Actions outage or queue), so the interaction token expired. |
