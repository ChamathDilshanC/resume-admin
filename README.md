<div align="center">

<img src="public/logo-wordmark.png" alt="DevResume" width="320" />

### A private, single-login dashboard for editing `resume.json` — no git commands required.

![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-blocks.so-000000?style=flat-square)
![NextAuth](https://img.shields.io/badge/NextAuth-GitHub_OAuth-24292F?style=flat-square&logo=github&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-animations-0055FF?style=flat-square&logo=framer&logoColor=white)

</div>

---

A private, single-user editor for `resume.json`, which lives in the private
[resume-data](https://github.com/ChamathDilshanC/resume-data) repo (kept out
of the public [resume-core](https://github.com/ChamathDilshanC/resume-core)
pipeline repo since it holds contact details and reference phone numbers).
Sign in with GitHub (locked to a single account), edit any section of the
resume in a full-width card dashboard, and save — it commits `resume.json`
straight to `resume-data` and triggers the existing Puppeteer pipeline in
`resume-core` to regenerate `resume.pdf`.

No database, no separate backend: reads/writes go directly through the GitHub
API using your own OAuth session, and PDF rendering reuses the
`generate-pdf.js` script and `regenerate-pdf.yml` workflow already in
`resume-core`.

## JobMail tailored-CV bridge

JobMail can connect to this dashboard and request a one-off CV tailored to the
current application. Its **Generate DevResume CV** button sends the target role,
company, and optional job description to the protected
`/api/integrations/jobmail/resume/generate` route. The route dispatches
`resume-core`'s `generate-jobmail-resume.yml`, polls the run, downloads the
short-lived PDF artifact, validates it, and returns it to JobMail for the
current email.

The tailored workflow renders a temporary copy of the private resume data. It
does not commit role-specific fields to `resume-data` or replace the canonical
Google Drive PDF. JobMail receives only the validated PDF bytes and request
status; browser code never receives the GitHub token or integration secret.
See [`docs/jobmail-tailored-cv.md`](docs/jobmail-tailored-cv.md) for the
endpoint contract, setup, and security boundaries.

## Discord CV bot

<p align="center">
  <img src="https://raw.githubusercontent.com/ChamathDilshanC/DevResume-Automation-Pipeline/main/docs/assets/discord-cv-bot-preview.svg" alt="Discord CV bot: /cv returns the PDF; right-click a job post, then Apps → Generate tailored CV" width="100%" />
</p>

You can generate a CV from Discord and get the PDF back as the bot's reply.

- `/cv` with no options gives the general-purpose CV for any job: no headline, no company and no declaration. Your saved role and company are only used with `use_saved:true`.
- `/cv role:… company:… job_description:… template:… declaration:Show|Hide` gives a CV tailored to that job. Each option is independent; for example, a role with no company gives the generic declaration wording.
- To tailor to a posted job, right-click a job post and choose **Apps → Generate tailored CV**. Gemini extracts the role and company from the post.

`/api/discord/interactions` verifies Discord's signature and only accepts the
Discord users listed in `DISCORD_ALLOWED_USER_IDS`. It replies "thinking…" at
once, then dispatches `resume-core`'s `generate-discord-resume.yml` with the
request encrypted, because that repository and its logs are public. The workflow
edits the reply with the PDF. Nothing is saved to `resume-data` or Drive. See
[`docs/discord-cv-bot.md`](docs/discord-cv-bot.md) for the architecture and
setup.

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant Discord
    participant Route as /api/discord/interactions
    participant Gemini
    participant Actions as resume-core Actions

    You->>Discord: /cv or Apps → Generate tailored CV
    Discord->>Route: signed interaction
    Route->>Route: Ed25519 signature + allowlist
    Route-->>Discord: "thinking…" (deferred, under 3 s)
    opt job post (message command)
        Route->>Gemini: post text
        Gemini-->>Route: role + company
    end
    Route->>Actions: workflow_dispatch (sealed with DISCORD_RELAY_KEY)
    Actions->>Discord: edit the reply with resume.pdf
```

## Features

**Editing surface**
- **Sidebar navigation** (shadcn `sidebar-01` block) with a live command
  palette (`⌘K`) search, per-section item counts, and the signed-in GitHub
  account in the footer
- **Responsive card grid** for every resume section — Work Experience and
  Projects as 2-column cards, Skills/Education/Certificates/References up to
  3 columns — instead of one long stacked form; click any card for a
  full-detail view
- **Add project → Import from GitHub** — reads the main repo's README files
  and recursively reads submodule READMEs at their pinned commits. AI combines
  this documentation with your contribution notes and target role to draft a
  concise description and 1–3 ATS-friendly highlights. Review the text, source
  links and any missing/truncated-source warnings before adding the project.
- **AI draft description & highlights** — existing GitHub-linked projects
  refresh their README sources on every draft. Blank projects use your own notes.
  Technical terminology comes from the READMEs; personal ownership and results
  must come from your evidence. Raw README text is not saved in your CV data.
- **Drag-and-drop photo upload** straight to `resume-core/assets/`, with a
  live preview proxied through a private, authenticated API route
  (`/api/asset`) so the private repo image never needs a public URL
- **Styled `ConfirmDialog`** in place of native `window.confirm()` for every
  destructive action (removing a section entry, deleting a Drive file)
- **Toast notifications** ([`goey-toast`](https://goey-toast.vercel.app)) for
  save success/failure and a live progress spinner while a Drive upload is
  in flight

**Templates** — a live, side-by-side gallery of every resume PDF layout
under `resume-core/templates/`, each thumbnail rendered from your *real,
current* resume data (not a static mock). Switch the active template with
one click; **Save & Regenerate PDF** re-renders `resume.pdf` through the same
Puppeteer pipeline `resume-core`'s workflows use.

**Project Drive** — a live gallery, one card per tracked project, reading
straight from each project's Google Drive folder (Mockups / Screenshots /
Assets) — no sync step, no waiting on a GitHub Actions run:
- **Upload** — drag or pick an image; runs under your own Google account
  (see [Google OAuth setup](#2-create-a-google-oauth-client-optional--only-for-uploading-via-project-drive)
  below) since a service account has no storage quota to own new files with
- **Rename / Delete (move to Bin)** — runs as the shared service account
  first; if that account isn't the file's owner (e.g. an image someone
  dragged straight into Drive rather than uploading through this app) it
  transparently retries as your own signed-in account instead of just
  surfacing a 403
- **Open Folder** / **Sync to Projects tab** — jump to the real Drive folder,
  or pull newly-added files into that project's `mockups[]` in `resume.json`
- Filter by category (Mockups / Screenshots / Assets / Animations) or project name
- Animations category accepts short MP4/WEBM/MOV demo clips (up to 100MB) in
  addition to images, played back in the preview lightbox

**Docs** — an in-app walkthrough of how a tracked GitHub repo becomes a
bullet point on the live resume: prerequisites, the `resume-project` /
`resume-ready` topic distinction, and what each GitHub Actions run does —
so onboarding a new project never requires reading `resume-core`'s README.

**Resume PDF** — one click to the always-current, live PDF on Google Drive
(same file every pipeline run overwrites in place, so the link never
changes).

## Screenshots

<table>
<tr>
<td width="50%"><img src=".github/screenshots/signin.png" alt="Sign in" /><br/><sub><b>Sign in</b> — single-account GitHub OAuth gate</sub></td>
<td width="50%"><img src=".github/screenshots/basics.png" alt="Basics tab" /><br/><sub><b>Basics</b> — Identity / Contact / Summary cards</sub></td>
</tr>
<tr>
<td width="50%"><img src=".github/screenshots/work-experience.png" alt="Work experience tab" /><br/><sub><b>Work Experience</b> — card grid with grid/list toggle</sub></td>
<td width="50%"><img src=".github/screenshots/projects.png" alt="Projects tab" /><br/><sub><b>Projects</b> — 13 tracked projects, click any card for full detail</sub></td>
</tr>
<tr>
<td width="50%"><img src=".github/screenshots/import-from-github.png" alt="Import from GitHub dialog" /><br/><sub><b>Add project → Import from GitHub</b> — pick a repo, AI drafts the bullets</sub></td>
<td width="50%"><img src=".github/screenshots/skills.png" alt="Skills tab" /><br/><sub><b>Skills</b> — grouped skill cards</sub></td>
</tr>
<tr>
<td width="50%"><img src=".github/screenshots/education.png" alt="Education tab" /><br/><sub><b>Education</b></sub></td>
<td width="50%"><img src=".github/screenshots/certificates.png" alt="Certificates tab" /><br/><sub><b>Certificates</b></sub></td>
</tr>
<tr>
<td width="50%"><img src=".github/screenshots/references.png" alt="References tab" /><br/><sub><b>References</b></sub></td>
<td width="50%"><img src=".github/screenshots/templates.png" alt="Templates tab" /><br/><sub><b>Templates</b> — live thumbnails rendered from real resume data, switch layout in one click</sub></td>
</tr>
<tr>
<td width="50%"><img src=".github/screenshots/project-drive.png" alt="Project Drive gallery" /><br/><sub><b>Project Drive</b> — one gallery for every project's Google Drive folder</sub></td>
<td width="50%"></td>
</tr>
</table>

## How it works

```mermaid
flowchart LR
    U(["You"]) -->|Sign in with GitHub| A["NextAuth<br/>signIn callback"]
    A -->|"login === ALLOWED_GITHUB_USERNAME?"| D{Allowed?}
    D -->|no| R["Rejected"]
    D -->|yes| DASH["/dashboard<br/>fetches resume.json via Octokit"]
    DASH --> EDIT["Edit in React state<br/>(nothing written yet)"]
    EDIT -->|Save| ACT["Server Action"]
    ACT -->|"PUT contents/resume.json"| DATA[("resume-data repo<br/>(private)")]
    ACT -->|"workflow_dispatch"| WF["regenerate-pdf.yml<br/>(resume-core)"]
    WF --> PDF(["resume.pdf updated"])

    style D fill:#fef9c3,stroke:#ca8a04,color:#111827
    style R fill:#fee2e2,stroke:#dc2626,color:#111827
    style PDF fill:#dcfce7,stroke:#16a34a,color:#111827
```

1. Sign in with GitHub. The `signIn` callback in `lib/auth.ts` only allows the
   account named in `ALLOWED_GITHUB_USERNAME` — everyone else is rejected.
2. The GitHub OAuth token (requested with `repo` + `workflow` scope) is kept
   in the encrypted session and used server-side (never sent to the browser)
   to call the GitHub REST API via Octokit.
3. `/dashboard` fetches `resume.json` from `resume-data` on page load.
4. Editing happens entirely client-side in React state — nothing is written
   until you click **Save**.
5. **Save** runs a Server Action (`app/dashboard/actions.ts`) that commits the
   updated JSON to `resume-data` via `PUT /repos/{owner}/resume-data/contents/resume.json`,
   then dispatches `resume-core`'s `regenerate-pdf.yml` workflow so
   `resume.pdf` updates too.

## One-time setup

### 1. Create a GitHub OAuth App

GitHub OAuth Apps can only be created through the browser (not the API), so
this step can't be automated:

1. Go to <https://github.com/settings/developers> → **OAuth Apps** → **New OAuth App**
2. **Application name:** `Resume Admin` (anything you like)
3. **Homepage URL:** your deployed URL (e.g. `https://resume-admin.vercel.app`) — use `http://localhost:3000` while testing locally
4. **Authorization callback URL:** `<homepage URL>/api/auth/callback/github`
5. Create the app, then **Generate a new client secret**
6. Copy the **Client ID** and **Client Secret** — you'll need both below

### 2. Create a Google OAuth Client (optional — only for uploading via "Project Drive")

Only needed if you want the "Project Drive" page's **Upload** button to
work. Browsing, renaming, and deleting files there use resume-core's
existing Drive service account and don't need this — but a service account
has zero storage quota on a normal (non-Workspace) Drive, so it can never
own a newly-created file. Uploads instead run as you, the real account
owner, via a one-time "Connect Google Drive" link.

This is deliberately **not** wired through NextAuth — an earlier version
added Google as a second NextAuth provider and linked it onto the existing
session's JWT, which packed a GitHub token *and* Google access+refresh
tokens into one cookie and occasionally pushed it past the browser's ~4KB
cookie limit, breaking login itself with an infinite `/signin` redirect
loop. The refresh token instead lives in its own small, separate,
encrypted cookie (`google_drive_refresh_token`), issued by
`/api/drive-auth/callback` — completely isolated from the login session
that `middleware.ts` checks on every `/dashboard` request.

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) →
   the **same project** that owns resume-core's service account →
   **Create Credentials → OAuth client ID**
2. If prompted, configure the **OAuth consent screen** first: User type
   **External**, fill in the required fields, and leave it in **Testing**
   mode — add your own Google account under **Test users**. (Publishing
   isn't needed since only you will ever use this.)
3. Application type: **Web application**
4. **Authorized redirect URIs:** `<your deployed URL>/api/drive-auth/callback`
   (and `http://localhost:3000/api/drive-auth/callback` for local dev) —
   note this is *not* `/api/auth/callback/google`, since this flow doesn't
   go through NextAuth
5. Create it, then copy the **Client ID** and **Client Secret**

### 3. Environment variables

Copy `.env.example` to `.env.local` (for local dev) and fill in:

- `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` — from step 1
- `NEXTAUTH_SECRET` — generate with `openssl rand -base64 32`
- `NEXTAUTH_URL` — `http://localhost:3000` locally, your real deployed URL in production
- `ALLOWED_GITHUB_USERNAME` — defaults to `ChamathDilshanC`
- `JOBMAIL_INTEGRATION_SECRET` — a server-only secret required by the JobMail
  latest-resume and tailored-generation endpoints. JobMail sends it in the
  server-to-server authentication header. Keep it identical in both services.
- `ALLOWED_GITHUB_USERNAME` — the stable account identifier accepted by the
  JobMail bridge (defaults to `ChamathDilshanC`).
- `JOBMAIL_GITHUB_TOKEN` — a server-only fine-grained GitHub token used by
  the JobMail tailored-CV bridge to dispatch `generate-jobmail-resume.yml`
  and download its short-lived artifact. Grant only the minimum Actions and
  contents access needed for `resume-core` and `resume-data`.
- `RESUME_REPO_OWNER` / `RESUME_REPO_NAME` — the pipeline repo, defaults to
  `ChamathDilshanC/resume-core`
- `RESUME_DATA_REPO_NAME` — the private repo `resume.json` itself lives in,
  defaults to `resume-data`
- `GDRIVE_CREDENTIALS` *(optional — only needed for the "Project Drive"
  page)* — the same Google Cloud service-account JSON key used as
  resume-core's `GDRIVE_CREDENTIALS` secret. Copy the exact same value; this
  app can browse/rename/delete files inside a project's Drive folder, but
  never creates the folder itself (still resume-core's job) and can't
  upload new files (see below).
- `GDRIVE_FILE_ID` — the stable Drive file ID used by resume-core for
  `resume.pdf`. This is server-only and is used by the JobMail integration.
- `GOOGLE_DRIVE_OAUTH_CLIENT_ID` / `GOOGLE_DRIVE_OAUTH_CLIENT_SECRET`
  *(optional — only needed to upload via "Project Drive")* — from step 2
- `ALLOWED_GOOGLE_EMAIL` *(required if the above two are set)* — the only
  Google account allowed to complete "Connect Google Drive"; every other
  Google sign-in attempt is rejected

### 4. Run locally

```bash
npm install
npm run dev
```

Visit `http://localhost:3000`, sign in with GitHub, and you should land on
the dashboard.

### 5. Deploy to Vercel

```bash
vercel
```

Or connect the GitHub repo in the Vercel dashboard. Either way, set the same
environment variables from step 3 in the Vercel project settings (with
`NEXTAUTH_URL` and both OAuth apps' callback URLs — GitHub's and, if
configured, Google's — updated to the real domain).

## Security notes

- Only one GitHub account can sign in — everyone else's login attempt is
  rejected in the NextAuth `signIn` callback.
- No separate write-access secret is stored on the server: the signed-in
  user's own OAuth token (with `repo` scope) is what performs the commit, so
  changes are always attributable to that account. That same token is what
  gives access to the private `resume-data` repo — no extra secret needed
  since the signed-in account owns it.
- The OAuth token lives only in the encrypted, httpOnly session cookie — it
  is never exposed to client-side JavaScript.
- `/api/asset` proxies private repo images (like the profile photo) through
  an authenticated server route so `<img>` tags never need a public URL or a
  client-exposed token.
- Google Drive delete/rename always tries the shared service account first
  and only ever falls back to your personal Drive token on a 403 from that
  account — it never uses your token as the default path, so a normal
  session never needs the broader Google scope unless the service account
  genuinely can't do the operation itself.
