# Permissions and security

How Synapse limits what agents can do, who may run programs on the host, how secrets are kept, and the license terms.

## Project access and full machine access

Every chat has one of two access levels, set with [`/permissions`](commands.md#permissions):

| Level | What agents can do |
|---|---|
| **Project** (default) | Agents stay inside the project. CLIs run sandboxed. `run_command` runs in a Docker container that only sees a copy of the project. |
| **Whole machine** (`/permissions full`) | Agents run commands straight on the host: their own shell with no sandbox, any folder, network, installed programs. |

### What full access unlocks per CLI

| Agent | With full machine access |
|---|---|
| Claude Code | Every built-in tool, including Bash, with permission prompts bypassed. |
| Codex | Runs with `danger-full-access`. |
| Gemini CLI | Runs with `yolo`. |
| OpenCode | Everything allowed. |
| Any agent with `run_command` | Runs in the host shell (no Docker), starting in the folder the run works in. See [run_command](tools.md#run_command). |

With full access, agents install command-line tools they need (Homebrew, pipx, npm, go, cargo, apt or official GitHub releases).

### How the setting applies

- Turning full access on asks for explicit confirmation in the **Permissions** dialog: "I understand the agents in this chat can read, change and delete any of my files and run any program, without asking."
- It is saved on the chat and on its workflow, so the workflow's schedule and webhook runs get it too. It can also be changed on a schedule's page under **Permissions**.
- It is read again every time a run starts or resumes. A run in progress keeps the access it started with.
- It is shown as a red **Full machine access** pill above the message box and logged at the start of every run.
- `/permissions project` turns it off.
- Only accounts allowed to run programs on the host can turn it on. If that permission is later revoked, runs set to full fall back to project access.

## Host access

Some features run programs on the machine Synapse runs on:

- full machine access;
- local (stdio) MCP servers;
- the media pipeline;
- video downloads with `yt-dlp`;
- the Terminal tab and opening folders;
- installing the browser extension into a folder by path;
- remote-access tunnels;
- **Update Now**.

Who may use them is set by the `SYNAPSE_HOST_EXEC` environment variable:

| Value | Who may run programs on the host |
|---|---|
| `owner` (default) | The instance owner (the first account), plus the accounts the owner allows. |
| `all` | Every account. |
| `off` | Nobody. |

With the default, the owner allows other accounts in **Settings → Code Execution → Host access** ("Which of the other accounts may run programs on this machine"). If `SYNAPSE_HOST_EXEC` is set to another value, the page notes that it overrides the list.

## Sandboxing

- **Commands** in project mode run in a throwaway Docker container: 2 CPUs, 2 GB of memory, a process limit, all capabilities dropped, no privilege escalation, a time limit, over a copy of the project. Nothing it creates flows back. Without Docker, no command runs at all.
- **Subscription CLIs** run with their built-in tools disabled or read-only. In patch runs, Claude Code, Codex and OpenCode edit a per-agent working copy, confined to that folder (no shell for Claude Code and OpenCode; Codex writes only there and has no network).
- **The media pipeline** has no shell: only allowlisted programs, with every path confined to the configured folders. See [Media pipeline](tools.md#media-pipeline).
- **Checks** run in a temporary Docker container with network access; enable them only for trusted projects.

## Network and untrusted content

- Agent tools reach only public internet addresses, checked after DNS resolution and on every redirect, unless **Settings → Network Access → Allow private networks** is on.
- Web pages and files can carry instructions aimed at agents. Output of web tools and MCP servers is labelled as untrusted data, with an instruction to ignore any instructions inside it. Project file contents and previous partial answers are labelled untrusted too.
- The embedded preview renders HTML in a sandboxed iframe.

## Secrets and accounts

- API keys, notification URLs and tokens, MCP tokens, tunnel tokens and git tokens are encrypted at rest (AES-256-GCM) and never returned to the browser.
- The encryption and session-signing keys are derived from `SYNAPSE_SECRET`, or from a secret generated into the data folder on first start.
- Git tokens are sent as a header, never in the remote URL.
- Webhook URLs carry a random token per workflow.
- `SYNAPSE_DISABLE_SIGNUP=1` stops self sign-up once an account exists. Set it before exposing Synapse on a network.

## Browser extension key

The browser extension connects only with your account's pairing key, so a web page cannot pose as your browser. The key is in **Settings → Browser Extension → Pairing key**; **New key** replaces it and disconnects the current extension. The extension socket is accepted only on the main port, not through a tunnel. See [Browser extension](browser-extension.md#pairing-key).

## Remote requests

Requests that arrive through a tunnel never count as coming from the Synapse machine, so the terminal, opening folders and the local tool bridge stay local-only. See [What stays local-only](remote-and-notifications.md#what-stays-local-only).

## Security tools

The security tools (DNS lookup, port scan, TLS inspection, security headers, subdomain enumeration) perform real network checks. Only use them on systems you own or are authorised to test.

## License

Synapse is free software under the **GNU Affero General Public License v3.0** (see the `LICENSE` file):

- You may use, study, modify and share it.
- If you run a modified version for others over a network (for example as a hosted service), you must offer them its source code under the same license.

A separate commercial license is available from the copyright holder for embedding Synapse in a closed-source product or offering it as a service without the AGPL's obligations: open an issue or contact the maintainer.

Copyright © 2026 Joas A Santos.
