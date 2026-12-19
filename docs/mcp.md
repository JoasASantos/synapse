# MCP servers

Model Context Protocol (MCP) servers give agents extra tools, such as generating avatar videos, reading Notion pages or controlling a headless browser.

## How it works

Add a server on the **MCP servers** page. Synapse connects to it, lists its tools and caches the list. You then give agents the tools you want, one by one or the whole server.

- API models call MCP tools through native tool calling.
- Subscription CLIs call them through Synapse's tool protocol.
- Claude Code runs them with its own MCP client (`--strict-mcp-config` with a generated config file, tools pre-allowed).

MCP output is labelled as untrusted data for the agent.

## Ready-made servers

**Ready-made servers** are services Synapse already knows how to connect: pick one, then sign in or paste its key. Each shows its logo.

| Server | What it offers | How it connects |
|---|---|---|
| HeyGen | AI avatar videos, voices, translation and lip-sync | Streamable HTTP, sign in with OAuth |
| ElevenLabs | Text-to-speech, voice cloning, sound effects, transcription | Local program (`uvx elevenlabs-mcp`), needs an API key |
| GitHub | Repositories, issues, pull requests and Actions (GitHub's hosted server) | Streamable HTTP, personal access token |
| Notion | Search, read and write pages and databases | Streamable HTTP, sign in with OAuth |
| Linear | Issues, projects and cycles | Streamable HTTP, sign in with OAuth |
| Sentry | Errors, issues and releases | Streamable HTTP, sign in with OAuth |
| Context7 | Up-to-date library documentation and code examples | Streamable HTTP, no auth |
| Playwright browser | A headless browser: navigate, click, fill forms, take screenshots | Local program |
| Filesystem | Read and write files in folders you choose | Local program |
| Fetch | Web pages as Markdown | Local program (`uvx`) |
| Memory | A persistent knowledge graph agents can read and add to | Local program |

The form of each preset asks only for what it needs (a key, a token or a folder) and links to its documentation.

## Adding your own server

**Add your own server** covers any other MCP server: paste its URL, or the command that starts it on this machine. Choices: **Custom (Streamable HTTP)**, **Custom (HTTP + SSE, legacy)** and **Custom (stdio command)**.

| Field | Meaning |
|---|---|
| **Name** | How the server appears in tool pickers. |
| **Logo** | Optional. **Upload image**, or paste an `https://` image URL. Without one, a letter in the server's color is shown. |
| **Transport** | **Streamable HTTP**, **HTTP + SSE (legacy)** or **stdio (local)**. |
| **Tool call timeout (seconds)** | Default 300, from 10 to 21,600. The timer restarts whenever the server reports progress. |

### Remote servers (HTTP)

| Field | Meaning |
|---|---|
| **Server URL** | For example `https://example.com/mcp` (or `/sse` for the legacy transport). |
| **Authentication** | **None**, **Bearer token** (sent as `Authorization: Bearer …`) or **OAuth (sign in)**. |
| **Extra headers** | `Name: value` per line. |

With OAuth, save the server, then click **Sign in**: Synapse registers itself with the server (discovery, dynamic client registration, PKCE), you approve access in your browser, and the tokens are stored encrypted and refreshed automatically.

### Local servers (stdio)

| Field | Meaning |
|---|---|
| **Command** | `npx`, `uvx`, `docker` or the path to a binary. |
| **Working folder** | Default `~`. |
| **Arguments** | One per line. |
| **Environment** | `KEY=value` per line. |

A stdio server runs on the Synapse host with your user's permissions whenever an agent uses one of its tools. Only add servers you trust. The stdio transport is offered only to accounts allowed to run programs on the host. See [Host access](permissions-and-security.md#host-access).

## Managing a server

Each server card has:

- **Connect** (or **Reload** once it has tools) to fetch the tool list again.
- **Sign in** for OAuth servers that are not connected yet.
- **Edit** and **Remove**.
- The list of tools, with a **Filter tools** box and **All on** / **All off**. Turned-off tools are hidden from every agent; fewer tools also means smaller prompts.

## Giving MCP tools to agents

In an agent's **Tools** picker, MCP servers appear next to the built-in tools. Pick single tools, or the whole server (`mcp__<server>__*`), which also covers tools the server adds later. The planner can do the same when it designs a workflow.

Video, audio and images returned by MCP tools are recorded as run artifacts and shown under **Media** in the Code tab. For the same step, an identical MCP action that already succeeded can be reused on [Resume](workflows.md#resume) instead of running again.
