# Synapse — multi-agent workflow orchestration

Describe what you want in a chat. Synapse designs a team of AI agents, wires them into a workflow on a live canvas, gives each agent the model that suits its job, and runs it: you watch every agent think, call tools and hand off, and see websites and apps render as they are written. The models can come from API keys or from the subscriptions you already pay for — Claude Code, Codex, OpenCode, Gemini CLI and more — mixed in the same workflow.

![A full-stack app built from one chat message by Claude, Codex and OpenCode working together](docs/media/synapse-fullstack.gif)

<sub>One prompt → a planned team of six agents across three subscriptions → 28 source files and a working app. [Watch the full video](docs/media/synapse-fullstack.mp4) (2 min; the 8½-minute run is sped up 16×).</sub>

## See it in action

### A full-stack app from one prompt, built by three subscriptions

<table><tr>
<td><a href="docs/media/synapse-fullstack.mp4"><img src="docs/media/thumbs/synapse-fullstack-preview.jpg" alt="The finished Tasko app running in the live preview"></a></td>
<td><a href="docs/media/synapse-fullstack.mp4"><img src="docs/media/thumbs/synapse-fullstack-code.jpg" alt="The generated project in the Code tab"></a></td>
</tr></table>

The request: *“Build Tasko, a task tracker for small teams, as a full-stack project: a PostgreSQL schema with migrations and seed data, a Node.js + Express REST API with validation and tests, and a polished frontend.”* Four models were picked in the chat's model menu; the first one plans, and the planner cast the rest by what each is best at:

| Agent | Model | Through |
|---|---|---|
| Product architect (domain model + API contract) | Claude Opus | Claude Code subscription |
| Database engineer (PostgreSQL migrations, seed data) | DeepSeek V4.1 Flash | OpenCode |
| Backend engineer (Express API + tests) | GPT-6.2-Sol | ChatGPT subscription via Codex |
| UX designer and code reviewer | Claude Sonnet | Claude Code subscription |
| Frontend lead (the app, with an in-browser mock API) | Claude Opus | Claude Code subscription |

Independent agents run in parallel, each one reads only what it needs from the steps before it, and every file they write lands in the **Code tab** (a VS Code-style editor) while the frontend renders in the **Preview**.

### Change what was built instead of rebuilding it

<table><tr>
<td width="50%"><a href="docs/media/synapse-patch.mp4"><img src="docs/media/thumbs/synapse-patch-diff.jpg" alt="The Code tab showing only the four files the patch changed, with a diff"></a></td>
<td width="50%"><a href="docs/media/synapse-patch.mp4"><img src="docs/media/previews/synapse-patch.gif" alt="The patched app with assignee avatars and the new filter"></a></td>
</tr></table>

Ask for a fix or a feature in the same chat — here, *“add a 'Due this week' quick filter: support ?due=week in GET /api/tasks with a test, add it to the frontend filters, and show each task's assignee as initials in a small avatar”* — and Synapse plans a **patch** instead of a rebuild: DeepSeek investigates how filters and assignees flow through the code, GPT-6.2-Sol (Codex) adds the API filter and its tests while Claude Opus updates the frontend, and Claude Sonnet reviews that both sides agree. [Watch it](docs/media/synapse-patch.mp4) (2 min; the 13-minute run is sped up 20×).

Patch agents read the existing project with `list_files`, `read_file` and `search_files` (CLI agents also get a working copy of it) and write back only the files they change. Of the project's 28 files, this run touched four. The Code tab marks added (**A**) and changed (**C**) files, filters to just the changes and shows a **diff** against the previous version, and the preview shows the patched app. Edits you make yourself in the Code tab carry over into the next patch.

### Big projects across many chats

<table><tr>
<td width="50%"><a href="docs/media/synapse-projects.mp4"><img src="docs/media/previews/synapse-projects.gif" alt="The Project page: chats, memory, timeline with diffs, code; then the theme toggle working and an @ reference"></a></td>
<td width="50%"><a href="docs/media/synapse-projects.mp4"><img src="docs/media/thumbs/synapse-project-memory.jpg" alt="Project memory notes written after each run"></a></td>
</tr></table>

A project folder in the chat sidebar is more than a folder: all its chats share **one codebase and one memory**. Split a large application into chats — *Architecture*, *Backend*, *Frontend*, *Payments* — and each one builds on what the others did:

- **Shared code.** Every run in any of the project's chats commits the files it added, changed or deleted to the project. A new chat starts from that code, so a request like *“add a light/dark theme toggle”* becomes a patch of the existing project, not a rebuild. Edits you make in a Code tab flow back too.
- **Memory.** After each run, a short note records what was decided and delivered (data model, API contract, conventions, open items). When notes pile up they are folded into one **project brief**, checked against the actual code (the code wins when a note contradicts it); superseded or wrong notes are archived. The planner and every agent read the brief, pinned notes and the newest notes, so a new chat knows the stack and the decisions without being told. You can pin, archive, edit or add notes, or consolidate on demand.
- **References with `@`.** Type `@` in the chat box to pull another chat's memory and latest result into this one: *“implement the screens from @Architecture”*.
- **Example** ([watch](docs/media/synapse-projects.mp4)): a second chat in the Tasko project asked for a light/dark theme toggle “following @Tasko — full-stack build”. The planner read the memory, saw that the first attempt had not delivered the toggle, and planned a patch of the shared `index.html`; the implementer made eight targeted `edit_file` changes to the 1,900-line file, and the memory gained a note of the decisions (the `tasko.theme.v1` key, a pre-paint script to avoid a flash, `[data-theme]` overrides).
- **Edits, not rewrites.** Patch agents change files with `edit_file` (replace an exact excerpt) and `write_file`, so even very large files are changed surgically; unnamed code snippets in an answer never become files. Any change can be reverted from the timeline.
- **Git.** Each project is a real git repository: every run, edit and revert becomes a commit. Push it to GitHub (or any HTTPS remote) on demand or automatically after every change — the token is stored encrypted and sent as a header, never in the URL — or import an existing repository and keep improving it from the chats.
- **The Project page** (open it from the folder or the chat header) shows the chats, the memory, the shared code in the editor, a **timeline** of every change with a side-by-side diff, and a *Download .zip* of the whole project.

### Schedule work

<a href="docs/media/thumbs/synapse-schedules.jpg"><img src="docs/media/thumbs/synapse-schedules.jpg" alt="The Schedules page" width="70%"></a>

Tell the chat *when* as well as *what* — *“every weekday at 8:00, check example.com's TLS certificate and security headers and give me a status note”*, *“tomorrow at 15:00…”*, *“on the 1st of every month…”* — and the workflow is built and armed instead of run on the spot; the reply says when it will first run. Schedules can run once at a date and time, every N minutes, hourly, daily, on weekdays, on chosen days of the week, or monthly. The **Schedules** page lists every scheduled workflow with its next run (and a countdown), its last result, a pause switch, an inline editor for the timing and the input of each run, *Run now*, and links to its chat and editor. Scheduled runs are posted back into the chat that created them.

### Bring your own subscription

<table><tr>
<td width="50%"><a href="docs/media/synapse-three-providers.mp4"><img src="docs/media/previews/synapse-three-providers.gif" alt="Three subscriptions working in parallel"></a><br><sub><b>Three subscriptions in parallel</b> — DeepSeek through OpenCode, GPT-6.2-Sol through Codex and Claude Sonnet through Claude Code, then Claude Opus builds the page.</sub></td>
<td width="50%"><a href="docs/media/synapse-claude-codex.mp4"><img src="docs/media/previews/synapse-claude-codex.gif" alt="Claude and Codex in one workflow"></a><br><sub><b>Claude + Codex</b> — the copywriter on Claude Sonnet and the art director on GPT-6.2-Sol at the same time, then Claude Opus builds from both.</sub></td>
</tr></table>

Synapse drives the official CLIs headlessly — `claude -p`, `codex exec`, `opencode run`, Gemini CLI, Cursor Agent, Copilot CLI, Qwen Code, Grok CLI — so a workflow can run on the plans you already have, next to any API key. The Providers page shows which CLIs are installed and signed in, and connects them in one click.

### A model per agent, and everything live

<table><tr>
<td width="50%"><a href="docs/media/synapse-demo.mp4"><img src="docs/media/previews/synapse-demo.gif" alt="A website rendering live while the agents write it"></a><br><sub><b>Chat → live website</b> — sign in, ask for a landing page, watch the planned workflow run and the site render as it is written; then inspect any agent and open the code.</sub></td>
<td width="50%"><a href="docs/media/synapse-multi-model.mp4"><img src="docs/media/previews/synapse-multi-model.gif" alt="Sonnet, Haiku and Opus in one workflow"></a><br><sub><b>Several models, one workflow</b> — Sonnet and Haiku work in parallel and Opus assembles the result, all through one Claude Code subscription.</sub></td>
</tr></table>

## Developing an existing project

In **Code**, use **Run checks** on saved files. If the check fails, **Fix errors** creates a separate run using the default model. Open **Review snapshot** to inspect the diff. In a linked project, **Apply file** publishes one reviewed file if the original has not changed. In **Timeline**, select an older entry and choose **Compare with current** to preview a complete version restore. The restore creates a new history entry.

Choose **Ask** to discuss a change without launching a workflow, **Plan** to review and edit a workflow before running it, or **Build** to start automatically. Schedules created in Plan stay paused. Mention a project file with `@src/app.ts`. Up to four exact paths are included, capped at 6,000 characters each.

**Checks** is optional for chat runs. Enable it only for trusted projects. It installs dependencies and runs project scripts in a temporary Docker container with network access. Synapse looks for npm scripts at the project root (typecheck, lint, test, build), Python files and pytest tests, a Go module a Cargo manifest or a static index.html with local scripts and stylesheets. A failing check can trigger up to two additional AI repair attempts. The Code explorer shows command output. Missing Docker, unsupported projects and unresolved failures block automatic publication to the shared workspace. Checks do not roll back external effects of workflow tools.

Failed runs keep their files for inspection. To retry, use **Redo from a step** and optionally add instructions for the selected agent. Parallel agents should own different files. If another chat edited a file in the meantime, start a fresh patch from the latest project. In **Project → Timeline**, revert a change or an individual file. A conflicting later edit blocks the restore.

## What you can do with it

- **Build software**: landing pages, dashboards, games and interactive apps that render live; full-stack projects (database, API, tests, frontend) delivered as a file tree you can edit, download and keep iterating on.
- **Run security reviews** of systems you are authorised to test: real DNS, TLS, port, header and subdomain checks feed agents that write a findings report, with a human approval step before anything is shared.
- **Research and report on a schedule**: a workflow that runs every Monday (or every weekday, or once tomorrow at 3pm), splits the research across parallel workers and sends you a brief.
- **Work from your files**: attach PDFs, spreadsheets, Word or PowerPoint files, ZIPs or code, and the agents get their contents (a menu page from a CSV, a summary of a contract, an analysis of a dataset).
- **Reuse your know-how**: save instructions as skills (`/brand-voice`, `/code-review`, `/pentest-report`…) and invoke them in the chat or attach them to agents.
- **Keep work organised**: projects group chat sessions and give the planner standing guidelines; every run, token and model is tracked on the Usage page.

## How it works

1. **Plan.** The first model you pick in the chat turns your request into a workflow: agents with roles, instructions, tools, skills and parallel workers, plus triggers, conditions, approvals and outputs. If you picked several models, it assigns each agent the best fit from that team.
2. **Run.** The executor walks the graph, running independent branches at the same time and passing each agent the outputs it depends on. Agents call tools in a loop; CLI subscriptions get the same tools through a text protocol.
3. **Watch and steer.** Tokens, tool calls and hand-offs stream onto the canvas. Click any node for its full task, answer and tool calls; approve gated steps; edit the workflow in the visual editor and run it again.
4. **Iterate or automate.** Follow-up messages change the workflow, or — when the session already produced a project — patch that project in place. Anything can be put on a schedule.

## Quick start

**One-step setup** — installs Node.js (latest stable, only if yours is older than 22.18), the dependencies and the build, then offers to start Synapse:

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/JoasASantos/synapse/main/setup.sh | bash
# or, in a copy of the repository
./setup.sh
```

```bat
:: Windows — double-click setup.bat, or in a terminal:
setup.bat
```

Node comes from Homebrew or winget when available, otherwise from the official nodejs.org build (checksum verified) into `~/.synapse/node` / `%LOCALAPPDATA%\Synapse\node` — no sudo or admin rights. Options: `--dir`, `--yes`, `--start`, `--with-clis` (Claude Code and Codex CLIs), `--no-node`, `--force-node` (Windows: `-Dir`, `-Yes`, `-Start`, `-WithClis`, `-NoNode`, `-ForceNode`).

**By hand:**

```bash
npm install
npm run dev          # API on :8787, web on http://localhost:5173
```

Open http://localhost:5173. On the first start Synapse creates an admin account and prints its email and a random password in the server log — sign in with them and change the password in Settings (lost it? `npm run reset-password -w server -- admin@synapse.local`). No API key is needed to explore: the built-in **Sandbox** provider simulates models (and still runs the real tools). Add real keys under **Providers**.

Production: `npm run build && npm start` (serves the built UI from the API on :8787).

Checks: `npm run typecheck` and `npm test` (Node's built-in test runner; no API keys needed — runs use the Sandbox provider). CI runs both, the production build and a Docker image build on every push.

| Env var | Default | |
|---|---|---|
| `PORT` / `HOST` | `8787` / `127.0.0.1` | API bind address |
| `SYNAPSE_DATA_DIR` | `./data` | SQLite DB + generated secret key |
| `SYNAPSE_SECRET` | auto-generated file | Derives the API-key encryption and session-signing keys |
| `SYNAPSE_DISABLE_SIGNUP` | off | `1` = no self sign-up once an account exists |
| `SYNAPSE_ADMIN_EMAIL` / `SYNAPSE_ADMIN_PASSWORD` | `admin@synapse.local` / random | First-run admin account (the password is printed in the log when generated) |
| `SYNAPSE_PUBLIC_URL` | — | Base URL used in notification links |
| `SYNAPSE_HOST_EXEC` | `owner` | Who may run programs on the host (stdio MCP servers, media pipeline): `owner` = the first account, `all`, or `off` |

Requires Node ≥ 22.18 (uses built-in `node:sqlite` and TypeScript type stripping; developed on Node 26).

## Run with Docker

```bash
docker compose up -d --build      # → http://localhost:8787
```

Then get the admin credentials created on first start:

```bash
docker compose logs synapse | grep -A3 "admin account created"
# lost them later?  docker compose exec synapse node server/src/admin.ts reset-password admin@synapse.local
```

One container serves the API and the web app. Everything Synapse keeps — the SQLite database (users, workflows, runs, chats), each project's shared code and memory, uploads and the encryption key — lives in the **`synapse-data` volume**, so it survives restarts, rebuilds and upgrades. SQLite is embedded (a file in that volume), so there is no separate database container to run.

**Subscriptions inside Docker.** The image includes the Claude Code, Codex, OpenCode and Gemini CLIs (build with `--build-arg INSTALL_CLIS=false` to leave them out). Sign in once; the sign-ins are kept in their own volumes:

```bash
docker compose exec -it synapse claude auth login   # open the link it prints, paste the code back
docker compose exec -it synapse codex login --device-auth   # sign in with a code, no browser in the container
docker compose exec -it synapse opencode auth login
docker compose exec -it synapse gemini
```

Then connect them on the Providers page as usual. API-key providers need nothing extra.

**Backups.** `docker compose exec synapse sh -c 'cd /data && tar czf - .' > synapse-backup.tgz` (restore by extracting into the volume). The port is bound to `127.0.0.1`; to expose Synapse on a network, change the port mapping and set `SYNAPSE_DISABLE_SIGNUP=1` once your account exists. Set `TZ` (e.g. `TZ=America/Sao_Paulo`) so schedules use your time zone.

## Features

- **Chat → workflow**: describe a goal; the planner model designs the graph (agents, workers, tools, approvals), the canvas animates it into existence, and the run starts automatically. Follow-up messages modify the same workflow. Each chat is a separate **session** with its own token totals.
- **Model team**: the chat's model menu takes several models. The first plans; the planner gives every agent and worker the best fit from the team (strongest for architecture, building and integration; faster ones for research, data and parallel work).
- **Schedules**: once (date + time), every N minutes, hourly, daily, weekdays, chosen days of the week, or monthly, in the server's local time. Ask in the chat or set it on the trigger; the Schedules page lists them with next/last run, pause, edit, run now and remove. Changing a schedule never triggers a catch-up run; after downtime a missed schedule runs once.
- **Patch mode**: once a session has produced files, a follow-up asking for a fix or a feature runs a short patch workflow against the existing project instead of rebuilding it. Agents read the project through `list_files` / `read_file` / `search_files` (CLI agents also get a working copy in their folder) and return only changed files; the Code tab shows A/C badges, a changed-files filter and a side-by-side diff.
- **Visual editor**: drag-and-drop palette, inspector, auto-layout, autosave, branch handles, per-agent **and per-worker** model selection.
- **Node types**: Trigger (manual / schedule / webhook), Agent (prompt, system prompt, output format, tools, workers in parallel or sequence), Tool, Condition (LLM judge / contains / regex), Approval (human in the loop), Output (preview / report / notification / webhook).
- **Live execution**: streamed tokens per agent and per worker, tool calls with arguments and results, glowing active edges, approval buttons on the node and in the panel, cancel.
- **Embedded browser**: HTML output renders as it streams (desktop/tablet/mobile, source view, open in new tab). Sandboxed iframe.
- **Tokens everywhere**: input/output per worker, node, run, session, day and model (**Usage** page).
- **Bring your own subscription**: drive the official CLIs you already pay for — Claude Code (`claude -p`), Codex (`codex exec`), Gemini CLI, Cursor Agent, GitHub Copilot CLI, OpenCode, Qwen Code, Grok CLI. The Providers page detects which are installed and signed in, can start the CLI's browser sign-in, and connects them in one click. Built-in CLI tools are disabled or read-only; Synapse's tools are bridged in through a `<tool_call>` text protocol, and token usage is read from each CLI's JSON stream.
- **Any API provider** (35+ presets with logos): OpenAI, Anthropic, Gemini, xAI, OpenRouter, Azure OpenAI, Mistral, DeepSeek, Groq, Cerebras, Together, Fireworks, Perplexity, Cohere, Moonshot, Z.ai, Qwen, MiniMax, Hugging Face, NVIDIA, DeepInfra, SambaNova, Novita, Hyperbolic, Venice, GitHub Models, Vercel AI Gateway, local Ollama / LM Studio / vLLM / llama.cpp / LiteLLM — plus one **Custom provider** where you paste a URL + key and the API style (OpenAI or Anthropic) is detected. Keys are AES-256-GCM encrypted at rest and never returned to the browser.
- **Notifications**: scheduled runs report to Slack, Discord, Telegram, ntfy or any webhook (Settings → Notifications; URLs and tokens encrypted, never sent to the browser). Each schedule chooses when: after every run, only on failure, or when the result changes (default).
- **Resilient runs**: agents retry failures that may not repeat (5 s, then 20 s; 0–3 attempts per agent), a step can be set to *continue on error* so later steps still run (and are told what failed), and runs interrupted by a server restart resume from the last finished step. A step cut off more than three times by automatic resumes stops the run instead of starting over again, and a run's time limit counts running time across automatic resumes (not time waiting for an approval); a manual **Resume** starts both afresh. When the model hits its usage limit, the step moves down the fallback list, skipping fallbacks that are not signed in or not on the plan. The Sandbox provider simulates failures with `#fail` / `#fail-once` in a task, for trying this without a real model.
- **Resume** keeps completed steps and gives the interrupted agent a summary of saved tool calls and existing artifacts, even after a model change. For the same step and worker, identical media scripts, FFmpeg jobs, image generation and MCP actions can reuse recorded successes. Check files or job status when an outcome is unknown. Changed arguments and commands run outside Synapse's tools can still repeat work. **Redo from a step** clears saved calls for the selected step and its dependents, so it can repeat paid actions.
- **Code execution sandbox**: in project runs, agents get a `run_command` tool that installs dependencies and runs tests or builds in a throwaway Docker container (2 CPUs, 2 GB, no capabilities, time-limited) over a copy of the project; nothing it creates flows back. Settings shows whether Docker is available; without it, nothing runs on the host.
- **Chat commands**: type `/` in the chat for Synapse's own commands next to your skills — `/help`, `/permissions`, `/mode`, `/stop` and `/resume` (the chat's run), `/new` and `/btw` (quick status); after a command with choices (e.g. `/mode `) the options appear with a description, ↑↓ and Enter runs one.
- **Auto mode** (`/mode auto`): approval steps in the chat's runs (and its workflow's schedule and webhooks) approve themselves, so runs keep going with nobody at the screen; turning it on also approves what is waiting right now. An amber *Auto mode* pill shows it; `/mode manual` asks again.
- **Sound and desktop alerts**: a chime when the run you are viewing asks for approval or ends, plus a desktop notification when the tab is in the background (Settings → Notifications, per browser).
- **Full machine access** (`/permissions`): by default agents stay in the project (sandboxed CLIs, commands in Docker). `/permissions full` — after an explicit confirmation — lets a chat's agents work on the whole host: Claude Code gets every built-in tool including Bash with permission prompts bypassed, Codex runs with `danger-full-access`, Gemini CLI with `yolo`, OpenCode with everything allowed, and `run_command` runs straight in the host shell (no Docker), starting in the folder the run works in. It is saved on the chat and its workflow (so schedules and webhooks get it too), re-read whenever a run starts or resumes, shown as a red *Full machine access* pill above the composer and logged at the start of every run. Only accounts allowed to run programs on the host can turn it on; `/permissions project` turns it off.
- **Subscriptions work on files natively**: in patch runs, Claude Code, Codex and OpenCode read and edit a per-agent working copy with their own tools, confined to that folder (no shell for Claude/OpenCode; Codex writes only there and has no network), instead of one CLI process per emulated tool call. Token counts show how much input came from the prompt cache.
- **Honest model pickers**: models are marked as verified when they answer and as *not on this plan* when a provider says the account can't use them (learned from runs, or with *Test models* on the Providers page, which sends each model a one-line prompt). Unavailable models are hidden from pickers and the planner; OpenCode calls are queued because its local database can't take parallel processes.
- **Guard rails**: per-run limits on fresh tokens (default 2M), minutes (default 45) and runs at once (default 3) in Settings → Run limits; over-limit runs stop and keep what they finished, extra runs wait for a free slot. Agent tools only reach public addresses (checked after DNS and on every redirect) unless you allow private networks, and web content is labelled as untrusted data.
- **Projects**: folders in the chat sidebar whose chats share one codebase and one memory. Runs commit their changes to the project's files; a note per run records decisions and deliverables for later planners and agents; `@chat` references pull in another chat's results; the Project page shows chats, memory, code, a timeline with diffs and a zip download. Optional guidelines apply to every chat inside.
- **Skills library**: named, reusable instructions (+ tools). Invoke with `/name` in the chat (autocomplete), attach to agents in the editor; the planner also knows your library. Five starter skills included.
- **Attachments**: drop, paste or pick files in the chat. Text/code/data, PDF, Word, Excel, PowerPoint, OpenDocument, RTF, notebooks and ZIP archives are read to text and passed to the workflow; images/media are stored with metadata.
- **Code tab**: every file an agent writes (fenced blocks like ```` ```ts src/app.ts ````) appears in a VS Code-style explorer with a Monaco editor (tabs, minimap, ⌘S). Edits are saved per run, can be reverted, and the preview renders your edited version (local CSS/JS inlined).
- **Node details**: click any node on a run canvas to see its task, full response, each worker's output, every tool call (arguments + result), model, time and tokens.
- **MCP servers** (MCP servers page): give agents the tools of Model Context Protocol servers — remote over **Streamable HTTP** or the older **HTTP + SSE**, with no auth, a bearer token / custom headers, or **OAuth** (discovery, dynamic client registration and PKCE; tokens encrypted and refreshed), or local programs over **stdio** (npx, uvx, docker, any binary). Presets: HeyGen, ElevenLabs, GitHub, Notion, Linear, Sentry, Context7, Playwright, Filesystem, Fetch, Memory, plus custom. Tool lists are cached; tools can be turned off per server; agents take single tools or a whole server (`mcp__<server>__*`). API models call them through native tool calling, other CLIs through the `<tool_call>` protocol, and Claude Code runs them with its own MCP client (`--strict-mcp-config --mcp-config <generated file>`, tools pre-allowed). MCP output is labelled as untrusted data.
- **Claude Code with your skills**: an optional switch on the Claude Code provider runs it with `--setting-sources user` and the Skill tool, so skills in `~/.claude/skills` are available to agents.
- **Media pipeline** (Settings → Media pipeline, off by default): the `run_media_pipeline` tool runs only allowlisted programs on the host — `*.py` scripts from chosen folders (default `~/.claude/skills/canal-dark-cyber/scripts`, run with `uv run` or `python3`), `ffmpeg`/`ffprobe` and `playwright install` — with no shell, paths confined to the output folder (default `~/Videos`) and script folders, a long timeout (default 2 h, max 12 h), output streamed to the run log and a full log in `<output>/.synapse-logs`.
- **Browser extension**: agents control your Chrome/Firefox through `browser_control` — in background tabs grouped per run, or on a tab you already have open (`tabs_find` + `use_tab`; a page that is already open is reused instead of opened again, and your own tabs are never closed). The extension's **New task on this page** button (⌥⇧S) opens a compact task bar: type what to do, and Synapse plans and runs it as a chat about that tab, with progress in the bar and a link to the chat. **Install into a folder** (Settings → Browser Extension) writes the extension, already paired, into a folder you choose — by path on the Synapse machine, or with the system folder picker from any Chrome/Edge — and Synapse rewrites it on every new version, so after one *Load unpacked* it updates itself (the extension reloads when told a newer version shipped). The .zip still works but does not update itself. Pairing key required (Settings → Browser Extension).
- **Schedule history**: each schedule has its own page (Schedules → *History & outputs*) listing every run it made, newest first, with status, duration, tokens, the output and the files it produced, plus its instructions, recurrence, approval mode, permissions and notification setting.
- **Remote approvals** (Settings → Notifications): when a run stops at an approval step, Telegram gets *Approve / Reject* buttons (Synapse long-polls the bot, so no public address is needed) and Slack, Discord, ntfy and webhooks get a link to a confirmation page — opening it decides nothing; its buttons do. Deciding in Synapse updates the Telegram message.
- **Remote access** (Settings → Remote access, instance owner): reach Synapse from another network through **Tailscale** (`tailscale serve`, private to your devices), **Cloudflare Tunnel** (quick `*.trycloudflare.com` link or your named tunnel) or **ngrok** (authtoken, optional reserved domain). Tunnels point at a separate port (`PORT+1`, or the next free one); nothing arriving there — or carrying proxy headers or a public Host — counts as a request from this machine, so the terminal, *Open folder* and the MCP bridge stay local. While a tunnel is up, notification links and approval links use its address. Starting a tunnel is only possible from the machine itself.
- **Follow-ups adjust the workflow, they don't rebuild it**: a message about the current workflow comes back as an *edit* of only the steps it concerns (change, add, remove — other steps keep their ids and settings). Each change saves the previous version and shows what changed (changed / added / removed / rewired) with **Undo**. Prompts no longer wait for the run in progress: they are planned right away; steps that have not started pick the change up in that run, and what already ran is redone by a follow-up run when it ends. A follow-up run keeps the results of every step that did not change (nor anything before it) and runs only the changed steps and what depends on them.
- **Effort**: every step runs at an explicit effort — low, medium or high — set by the planner per step (low for simple work, high for hard reasoning and final results), in the step inspector, or by the default in Settings → Models. It is passed to Claude Code (`--effort`), Codex (`model_reasoning_effort`), Claude API models (`output_config.effort`) and OpenAI/OpenRouter reasoning models; providers without it ignore it.
- **Language**: workflows, step instructions, replies and results follow the language you write in.
- **Downloads**: the `download` tool lets agents fetch what they need instead of asking — any direct file (PDF, image, audio, video, archive, dataset; up to 4 GB, private addresses blocked unless allowed, never overwriting), or video/audio from YouTube, Vimeo, TikTok, X, Instagram and similar sites through `yt-dlp` (installed on the host), optionally just a section such as a 10-second clip. Files go to the media output folder (media pipeline on) or with the run, and are listed as run artifacts. Agents with the browser extension fall back to `browser_control` when a site blocks plain fetching.
- **Answerable approvals**: an approval step can offer choices; the person picks one, types an answer or just approves/rejects — in the app, on the canvas, on the remote-approval page or with Telegram buttons — and the answer reaches the next steps. The planner only uses approvals for decisions the person must make, not for material the agents can find themselves. With full machine access, agents install command-line tools they need (Homebrew, pipx, npm, go, cargo, apt or official GitHub releases).
- **Image generation without an API key**: in *Automatic* mode, `generate_image` uses the first provider that works — an API provider with image models, else **Codex CLI**, whose built-in image tool uses your ChatGPT plan (images are read from `~/.codex/generated_images`) — and moves to the next one when one fails during a run (a provider that just failed is skipped for 30 minutes). Settings → Image generation runs a doctor over everything that can make images (signed in, installed, recently failing), tests each one, and can pin one or switch images off.
- **MCP logos**: ready-made servers show their logo; any server can get your own (upload or https URL) when you add or edit it. Ready-made servers and *Add your own server* are listed separately.
- **Media artifacts**: video, audio and images produced by the media pipeline or returned by MCP tools are recorded as run artifacts — never added to the project's files or git — and listed under *Media* in the Code tab (run and project) with a video/audio player and image preview (signed, seekable URLs).
- **Per-workflow limits**: the trigger's *Run limits* (e.g. 3 h and 10M tokens) override the Settings defaults for long productions, up to 24 h / 200M tokens; the planner sets them for long pipelines.
- **Security tooling** (real, Node built-ins): DNS lookup, TCP port scan (≤1024 ports), TLS inspection, HTTP security-header grading, CT-log subdomain enumeration, HTTP request, web fetch. Usable as standalone steps or as agent tools. **Only scan systems you own or are authorised to test.**

## Architecture

```
server/src
  index.ts              express app, static hosting in production
  routes/api.ts         auth, providers, workflows, runs (NDJSON stream), sessions/chat, webhooks, stats
  engine/executor.ts    DAG executor: parallel branches, workers, tool loop, approvals, cancellation
  engine/reducer.ts     pure run-state reducer, shared with the web client
  engine/planner.ts     prompt → workflow spec → graph + auto-layout; model teams; patch plans
  engine/project.ts     project workspaces (shared files, change log, memory notes), patch base files, project tools, CLI working copies
  engine/schedule.ts    schedule maths shared with the web UI (next run, descriptions)
  engine/scheduler.ts   fires due schedules (checked every 30s) and posts runs to their chat
  engine/sandbox.ts     Docker sandbox for run_command
  engine/gitsync.ts     per-project git repository: commits, push, import
  engine/notify.ts      notification channels for scheduled runs
  providers/llm.ts      streaming adapters: OpenAI-compatible, Anthropic (official SDK), Gemini
  providers/cli.ts      subscription CLIs: detection, sign-in, headless streaming, tool-call bridge
  providers/demo.ts     Sandbox simulator
  routes/library.ts     skills + uploads
  uploads.ts            text extraction for attachments
  tools/index.ts        tool implementations
web/src
  pages/                Login, Chat, Workflows, Editor, Runs, Schedules, Skills, Usage, Providers, Settings
  canvas/               React Flow nodes, edges, inspector, read-only animated GraphView
  components/           RunPanel (output/preview/steps/logs/tokens), BrowserPreview, UI kit
```

Runs stream to the browser as NDJSON (`/api/runs/:id/stream`): a snapshot, then events, which the client applies with the same reducer as the server. Runs interrupted by a server restart resume from their last finished step (at most twice).

### Notes on providers

- Anthropic: no sampling parameters are sent (current Claude models reject `temperature`); thinking blocks are replayed unchanged in tool loops; `refusal` stop reasons surface as a step error.
- OpenAI-compatible: unsupported optional params (`stream_options`, `temperature`, `max_tokens`) are retried without them automatically; reasoning models get `max_completion_tokens`.
- Gemini: thought signatures are preserved across tool calls.

## License

Synapse is free software under the **GNU Affero General Public License v3.0** ([LICENSE](LICENSE)): you may use, study, modify and share it, and if you run a modified version for others over a network (for example as a hosted service), you must offer them its source code under the same license.

**Commercial license:** to embed Synapse in a closed-source product or offer it as a service without the AGPL's obligations, a separate commercial license is available from the copyright holder — open an issue or contact the maintainer.

Copyright © 2026 Joas A Santos.
