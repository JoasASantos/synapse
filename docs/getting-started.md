# Getting started

Install Synapse, sign in, connect a model and run your first workflow.

## Requirements

- Node.js 22.18 or newer. Synapse uses the built-in `node:sqlite` module and TypeScript type stripping. The setup scripts install Node for you if yours is older.
- macOS, Linux or Windows.
- Optional: Docker, for [project checks](runs.md#code-tab-and-checks) and the sandboxed `run_command` tool. Without Docker, nothing runs on the host in project mode; those features are simply unavailable.
- Optional: the command-line tools of the subscriptions you want to use (Claude Code, Codex, Gemini CLI, OpenCode and others).

## Install with the setup script

The setup script installs Node.js if needed, gets Synapse, installs the dependencies, builds the web app, and offers to start it.

### macOS and Linux

From anywhere:

```bash
curl -fsSL https://raw.githubusercontent.com/JoasASantos/synapse/main/setup.sh | bash
```

Or from a copy of the repository:

```bash
./setup.sh
```

What it does, in order:

1. **Node.js.** Uses yours if it is 22.18 or newer. Otherwise it installs the latest stable release: with Homebrew on macOS if you have it, else the official build from nodejs.org into `~/.synapse/node` (checksum verified, no sudo).
2. **Synapse.** When run outside a copy of Synapse, it clones the repository (or downloads the latest release archive) into `~/synapse`. If a copy is already there, it offers to update it with `git pull`.
3. **Dependencies and build.** Runs `npm ci` (or `npm install`) and `npm run build`.
4. **Checks and extras.** Reports whether Docker is running, and offers to install the Claude Code and Codex CLIs.
5. **Start.** Offers to start Synapse and opens `http://127.0.0.1:8787`.

Options:

| Option | Effect |
|---|---|
| `--dir <path>` | Where to put Synapse (default `~/synapse`). |
| `--yes`, `-y` | Answer every question with its default; no prompts. |
| `--start` | Start Synapse at the end. |
| `--with-clis` | Install the Claude Code and Codex CLIs. |
| `--no-node` | Never install Node.js. |
| `--force-node` | Install the latest Node.js even if yours is new enough. |
| `--help`, `-h` | Show the help text. |

Example, unattended and started at the end:

```bash
./setup.sh --yes --start
```

### Windows

Double-click `setup.bat`, or run it in a terminal. It passes its options to `setup.ps1`:

```bat
setup.bat -Yes -Start
```

| Option | Effect |
|---|---|
| `-Dir <path>` | Where to put Synapse (default `%USERPROFILE%\synapse`). |
| `-Yes` | No questions. |
| `-Start` | Start Synapse at the end. |
| `-WithClis` | Install the Claude Code and Codex CLIs. |
| `-NoNode` | Never install Node.js. |
| `-ForceNode` | Install the latest Node.js anyway. |

Node comes from winget when available, otherwise from the official nodejs.org build into `%LOCALAPPDATA%\Synapse\node`, with no admin rights needed.

## Install by hand

```bash
npm install
npm run dev          # API on :8787, web on http://localhost:5173
```

Open `http://localhost:5173`. In development mode the web app runs on port 5173 and talks to the API on 8787.

For production, build the web app once and let the API serve it:

```bash
npm run build
npm start            # everything on http://127.0.0.1:8787
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run typecheck` | Type-checks the server and the web app. |
| `npm test` | Runs the server tests (no API keys needed; they use the Sandbox provider). |
| `npm run reset-password -w server -- <email>` | Resets an account's password. |

## Run with Docker

```bash
docker compose up -d --build      # http://localhost:8787
docker compose logs synapse | grep -A3 "admin account created"
```

Everything Synapse keeps (the SQLite database, project code and memory, uploads and the encryption key) lives in the `synapse-data` volume, so it survives restarts and rebuilds. The image includes the Claude Code, Codex, OpenCode and Gemini CLIs (build with `--build-arg INSTALL_CLIS=false` to leave them out). Sign in to them inside the container:

```bash
docker compose exec -it synapse claude auth login
docker compose exec -it synapse codex login --device-auth
docker compose exec -it synapse opencode auth login
docker compose exec -it synapse gemini
```

Set `TZ` (for example `TZ=America/Sao_Paulo`) so schedules use your time zone. To reset a password inside the container:

```bash
docker compose exec synapse node server/src/admin.ts reset-password admin@synapse.local
```

## Ports and environment variables

| Port | Used for |
|---|---|
| `8787` | The API and, in production, the web app. Bound to `127.0.0.1` by default. |
| `5173` | The web app in development mode (`npm run dev`). |
| `8788` (default) | The remote-access port that tunnels forward to. It is `PORT + 1`, and moves to the next free port if that one is taken (for example to `8789` when Docker Desktop holds 8788). See [Remote access](remote-and-notifications.md#remote-access). |

| Variable | Default | Purpose |
|---|---|---|
| `PORT` / `HOST` | `8787` / `127.0.0.1` | API bind address. |
| `SYNAPSE_REMOTE_PORT` | `PORT + 1` | Port for tunnels. |
| `SYNAPSE_DATA_DIR` | `./data` | SQLite database and generated secret key. |
| `SYNAPSE_SECRET` | generated file | Derives the API-key encryption and session-signing keys. |
| `SYNAPSE_DISABLE_SIGNUP` | off | `1` disables self sign-up once an account exists. |
| `SYNAPSE_ADMIN_EMAIL` / `SYNAPSE_ADMIN_PASSWORD` | `admin@synapse.local` / random | The first-run admin account. |
| `SYNAPSE_PUBLIC_URL` | none | Base URL used in notification links. |
| `SYNAPSE_HOST_EXEC` | `owner` | Who may run programs on the host: `owner` (the first account), `all`, or `off`. See [Permissions](permissions-and-security.md#host-access). |

## First sign-in and accounts

On its first start Synapse creates an admin account and prints its email and a random password in the server log, under "Synapse admin account created". The password is shown only once.

1. Open Synapse and sign in with those credentials.
2. Go to **Settings → Profile & Password** and change the password.

Lost it? Run `npm run reset-password -w server -- admin@synapse.local`.

Other people can use **Create account** on the sign-in page unless `SYNAPSE_DISABLE_SIGNUP=1` is set. The first account is the instance owner: by default only the owner may use features that run programs on the host. See [Host access](permissions-and-security.md#host-access).

## Connect models

Open **Providers** ("Providers & models"). You do not need a key to explore: the built-in **Sandbox** provider simulates models and still runs the real tools.

### Subscriptions through their CLIs

The **Bring your own subscription** section lists the supported CLIs (Claude Code, Codex, Gemini CLI, Cursor Agent, GitHub Copilot CLI, OpenCode, Qwen Code, Grok CLI) and shows for each one:

- **CLI installed**, with the install command if it is missing.
- **Signed in with your account.** **Sign in** starts the CLI's own browser sign-in.
- **Connected to Synapse.** Press **Connect** and its models appear in every model picker.

**Re-scan** checks the machine again. Built-in CLI tools stay disabled or read-only; Synapse bridges its own tools in.

For Claude Code there is an extra switch, **Load my Claude Code settings and skills**. On, Claude Code runs with `--setting-sources user` and the Skill tool, so skills in `~/.claude/skills` are available to agents (your user settings, permissions and hooks apply too). Off, it runs clean and isolated.

### API providers

Pick one of the **Popular APIs** tiles, or **Add provider** for the full list of more than 35 presets (OpenAI, Anthropic, Gemini, xAI, OpenRouter, Azure OpenAI, Mistral, DeepSeek, Groq, local Ollama, LM Studio, vLLM and more). The **Custom provider** takes a URL and a key and detects the API style (OpenAI or Anthropic).

Keys are encrypted at rest (AES-256-GCM) and never sent back to the browser.

### Checking which models work

Each connected provider has **Test models**, which sends every model a one-line prompt. Models that answer are marked verified; models the account or plan cannot use are marked unavailable and hidden from pickers and from the planner. Synapse also learns this from real runs.

### Default models

In **Settings → Models**:

- **Default agent model**: used by any agent without an explicit model.
- **Chat planner model**: used to plan when no model is picked in the chat.
- **Default effort**: Low, Medium or High, for steps that do not set their own.
- **Fallback Models**: the order of models to switch to when a model runs out of usage. See [Usage limits](workflows.md#fallback-models-and-usage-limits).

## Tutorial: your first workflow

1. Open **Chat** and start a new chat.
2. In the model menu under the message box, pick one or more models. The first one plans; the planner gives each agent the best fit from the models you picked.
3. Leave the mode selector on **Build**.
4. Type a request, for example:

   ```text
   Build a landing page for a small coffee shop called Grão, with a menu section and opening hours.
   ```

5. Press Enter. The planner streams its reasoning, and the workflow appears on the canvas.
6. The run starts automatically. Watch each agent's tokens and tool calls on the canvas. Because the result is HTML, it renders live in the **Preview** tab.
7. When the output step shows **View result** (or **Open preview**), click it.
8. Ask for a change in the same chat, for example `Make the header dark and add a reservation form`. Synapse edits only the steps concerned and reruns only what changed. See [Follow-ups](chat.md#follow-ups-change-the-workflow-instead-of-rebuilding-it).

Next: read [The chat](chat.md) and [Workflows](workflows.md).
