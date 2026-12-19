# Workflows

A workflow is a graph of steps on a canvas; this page explains each step type, the agent settings, approvals, and how to recover a run with Resume and Redo.

## The canvas and the editor

The chat shows the workflow of the current chat on a live canvas. To edit a workflow in full, open it in the **Workflows** list (or from the chat) in the visual editor:

- A drag-and-drop palette with every step type.
- An inspector for the selected step.
- Auto-layout and autosave.
- Branch handles on condition and approval steps.
- A model choice per agent and per worker.

Click any step on a run canvas to see its task, full response, each worker's output, every tool call with arguments and results, the model, the time and the tokens.

In step instructions you can use `{{input}}` (the run's input) and `{{node-label}}` (the output of another step, by its label).

## Step types

| Step | Purpose |
|---|---|
| **Trigger** | Starts a run manually, on a schedule or via webhook. |
| **Agent** | A model with its own instruction, model, tools, skills and workers. |
| **Tool** | Runs one deterministic tool with fixed parameters (HTTP, DNS, TLS, scans…). |
| **Condition** | Branches on an LLM judgement, a keyword or a regular expression. |
| **Approval** | Pauses until a person approves, rejects or answers. |
| **Output** | Delivers the result: notification, report, web preview or webhook. |

### Trigger

| Setting | Values |
|---|---|
| **Mode** | **Manual**, **Schedule** or **Webhook**. |
| Schedule | **Enabled** switch and the timing. See [Schedules](schedules.md). |
| **Webhook URL** | Shown in Webhook mode, with a button that copies a ready `curl` command. See [Webhooks](schedules.md#webhooks). |
| **Default input** | Available to steps as `{{input}}`. |
| **Run limits** | Time (hours) and tokens (millions) for this workflow only. Overrides **Settings → Run Limits** for long productions, up to 24 h and 200M tokens. Presets: **3 h · 10M** and **6 h · 25M**; **Use defaults** clears them. |

### Agent

| Setting | What it does |
|---|---|
| **Agent name** and **Model** | Who the agent is and which model runs it. Without a model, the default agent model is used. |
| **Instruction** | The task. Supports `{{input}}` and `{{node-label}}`. |
| **System prompt** | Optional persona or rules. |
| **Output format** | **Markdown**, **HTML / Web** (renders live in the embedded browser while it streams), **JSON** or **Code** (one fenced block per file, with its path, so the files form a project tree). |
| **Tools** | The tools the agent may call. See [Agent tools](tools.md), [MCP servers](mcp.md). |
| **Skills** | Skills from your library to attach. See [Skills](skills.md). |
| **Workers** | Sub-agents that tackle parts of the task; the agent then synthesises their reports. Each worker has a name, a sub-task and its own model. With two or more workers, choose **Parallel** or **Sequential**. |
| **Effort** | **Default (Settings)**, **Low** (quick, simple work), **Medium** (balanced) or **High** (hard reasoning, final results). |

Under **Advanced**:

| Setting | Default | What it does |
|---|---|---|
| **Temperature** | auto | Ignored by models that do not support it. |
| **Max steps** | 8 | Maximum tool-calling rounds (1–20). |
| **Max tokens** | auto | Output token cap. |
| **Retries on failure** | 2 | Extra attempts (0–3) after 5 s, then 20 s, for errors that may not repeat. |
| **Continue on error** | off | If the step still fails, the next steps run anyway and are told it failed. |

Effort is passed to Claude Code (`--effort`), Codex (`model_reasoning_effort`), Claude API models and OpenAI/OpenRouter reasoning models. Providers without an effort setting ignore it.

### Tool

Pick a **Tool** and fill in its parameters. Parameters accept `{{input}}`. The security tools (`port_scan`, `subdomain_enum`, `tls_inspect`, `security_headers`, `dns_lookup`) show a reminder: only run them against systems you own or are authorised to test.

### Condition

| Mode | Field |
|---|---|
| **LLM judge** | A yes/no question, and an optional **Judge model**. |
| **Contains** | Text to look for. |
| **Regex** | A pattern. |

Connect the ✓ handle for the true path and the ✕ handle for the false path.

### Approval

Set the **Question for the reviewer**. The planner can also give an approval step a list of choices (up to six). See [Approvals](#approvals).

### Output

| Setting | Values |
|---|---|
| **Kind** | **Notification**, **Report**, **Web preview** or **Webhook (POST JSON)**. |
| **Title** | The result's title. |
| **Webhook URL** | For the Webhook kind (Slack, Discord, Teams, your API…). |

When the output step finishes, it shows **View result** (or **Open preview** for a web preview). See [Runs and results](runs.md#view-result).

## Approvals

When a run reaches an approval step it waits, and the run's status becomes *waiting*. The prompt appears on the canvas step, in the run card in the chat and in the run panel.

- **Choices.** If the step has choices, click one to approve with that answer.
- **Typed answers.** Type your own answer or extra instructions in the field. The button changes from **Approve** to **Send**; Enter sends it.
- **Approve** continues without an answer. **Reject** takes the rejected branch.

The answer reaches the next steps first, above the context they would get anyway, as "The person's answer to …".

You can also decide away from the screen: on Telegram with buttons, or through a confirmation page linked from Slack, Discord, ntfy or a webhook. See [Remote approvals](remote-and-notifications.md#remote-approvals).

### Approvals in auto mode

With `/mode auto` on (or **Approvals: Automatic** on a schedule), approval steps approve themselves. The answer they pass on is, in order:

1. what you answered to the same question in an earlier run of this chat (or of this workflow, for runs outside a chat), such as a link or a file name;
2. otherwise, the first choice of the step;
3. otherwise, a note telling the next steps that you are away and that they should decide on their own, go on, and say what they chose.

The run log records each auto-approval and which answer it used. See [/mode](commands.md#mode).

## Blocked steps

An agent that cannot do its step (an input that does not exist, a folder or program it cannot reach) is told not to pretend or hand a placeholder to the next steps. Instead it starts its answer with `BLOCKED:` followed by what is missing and what you must do. A JSON answer of the form `{"status": "blocked", "reason": "…"}` counts too.

A blocked step stops the run, which is reported as failed rather than completed, with the message "Blocked: *reason* — fix this, then press Resume (finished steps are kept)." Fix what it asked for, then use **Resume**.

## Resume

**Resume** (on the run card of a failed or stopped run, or `/resume`) continues the run:

- Finished steps keep their results.
- Failed and skipped steps run again.
- An interrupted step continues from its checkpoint: it gets a summary of its saved tool calls and the files it already produced, even after a model change.
- For the same step and worker, identical media scripts, FFmpeg jobs, image generations and MCP actions can reuse recorded successes instead of running again.

A manual Resume starts the time budget and the interruption count afresh.

## Redo from a step

When a run finished but a step did the wrong thing, use **Redo from a step…** on the run card of a finished run:

1. Optionally type instructions for the selected agent ("Optional instructions for the selected agent").
2. Choose the step. It and every step that depends on it run again; earlier steps are kept.

Redo clears the saved tool calls of the selected step and its dependents, so it can repeat paid actions.

## Fallback models and usage limits

When a model runs out (plan usage limit, quota, credits, rate limit, too many requests, overloaded), the step switches to a fallback model and carries on from its checkpoint.

- Set the order in **Settings → Models → Fallback Models**. The first model that is not on the exhausted provider is used; your default model is the last resort.
- Fallbacks that cannot be used at all (not signed in, not on the plan) are skipped and the next one is tried.
- The log says, for example, "*model* (*provider*) hit a usage limit — switching to *model* (*provider*)".
- Without fallback models, the log says the model "hit a usage limit and no fallback model is set (Settings → Fallback models)".

### Automatic resume after a usage limit

If every model has run out, the run ends as failed but keeps its finished work and plans an automatic resume. The run's message says: "*N* step(s) ran out of usage — finished work is saved; Synapse resumes this run by itself at *time* (Stop to call it off)."

- The time comes from the provider's message when it gives one ("try again in 2 hours", "resets 3pm"), plus one minute. Otherwise Synapse waits 30 minutes, doubling on each attempt up to 4 hours.
- On resume, steps that had switched to a fallback go back to their own model.
- Synapse tries this up to 8 times before leaving the run failed.
- **Stop** (or `/stop`) cancels the planned resume. A manual **Resume** replaces it.
