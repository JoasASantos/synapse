# Synapse documentation

Synapse turns a request typed in a chat into a team of AI agents, wires them into a workflow on a live canvas, and runs it while you watch.

## What Synapse is

Synapse is a self-hosted web app (a Node.js server and a React interface) for multi-agent workflows. You describe a goal in the chat. A planner model designs a workflow: agents with roles, instructions, tools and skills, plus triggers, conditions, approval steps and outputs. Synapse then runs the workflow, streaming every agent's tokens, tool calls and hand-offs onto the canvas.

Each agent can use a different model. Models come from API keys (OpenAI, Anthropic, Gemini, OpenRouter, local Ollama and many more) or from subscriptions you already pay for, driven through their official command-line tools: Claude Code, Codex, Gemini CLI, OpenCode, Cursor Agent, GitHub Copilot CLI, Qwen Code and Grok CLI. One workflow can mix them.

Synapse is free software under the GNU Affero General Public License v3.0. See [License](permissions-and-security.md#license).

## Main concepts

| Concept | What it is |
|---|---|
| **Chat** | A conversation (a *session*) with its own workflow, runs and token totals. You type requests here. See [The chat](chat.md). |
| **Planner** | The model that turns your message into a workflow, or into an edit of the current one. By default it is the first model picked in the chat's model menu. |
| **Workflow** | A graph of steps on a canvas: trigger, agent, tool, condition, approval and output. You can edit it in the visual editor. See [Workflows](workflows.md). |
| **Run** | One execution of a workflow. Independent branches run at the same time; each agent gets the outputs it depends on. See [Runs and results](runs.md). |
| **Results** | The final output, files the agents wrote (Code tab), media and other files (Files tab), logs and token usage. |
| **Project** | A folder in the chat sidebar whose chats share one codebase and one memory. See [Projects](chat.md#projects). |
| **Schedule** | A workflow that runs by itself at set times. See [Schedules and webhooks](schedules.md). |

The flow is always the same:

1. You write a request in the chat.
2. The planner designs a workflow (or changes the existing one).
3. Synapse runs it. Approval steps wait for you unless auto mode is on.
4. You review the results, then ask for changes, run it again, or put it on a schedule.

## Where to go next

Get started

- [Getting started](getting-started.md): install Synapse, sign in, connect models and run a first workflow.

Using Synapse

- [The chat](chat.md): Ask, Plan and Build modes, follow-ups, the queue, references, attachments, dictation and skills.
- [Chat commands](commands.md): every slash command and its options.
- [Workflows](workflows.md): the canvas, step types, agent settings, approvals, Resume and Redo.
- [Runs and results](runs.md): watching a run, the result player, Files, Terminal and Tokens tabs, persistence and alerts.
- [Schedules and webhooks](schedules.md): running workflows on a timetable or from another system.

Tools and integrations

- [Agent tools](tools.md): web, downloads, commands, the media pipeline, image generation and browser control.
- [Skills](skills.md): reusable instructions invoked with `/name`.
- [MCP servers](mcp.md): giving agents the tools of Model Context Protocol servers.
- [Browser extension](browser-extension.md): letting agents work in your Chrome or Firefox.
- [Remote access and notifications](remote-and-notifications.md): notification channels, remote approvals and tunnels.

Administration

- [Permissions and security](permissions-and-security.md): project versus full machine access, host access, sandboxing and the license.
- [Updates](updates.md): the update notice, Update Now and manual updates.

Reference

- [Troubleshooting](troubleshooting.md): common problems and how to fix them.
