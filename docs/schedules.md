# Schedules and webhooks

Workflows can run by themselves at set times, or whenever another system calls a webhook.

## Scheduling from the chat

Tell the chat *when* as well as *what*:

```text
Every weekday at 8:00, check example.com's TLS certificate and security headers and give me a status note.
```

```text
Tomorrow at 15:00, summarise the open issues in our tracker.
```

The workflow is built and armed instead of run on the spot, and the reply says when it will first run. In **Plan** mode the schedule is created paused, so you can review it first.

Scheduled runs are posted back into the chat that created the schedule.

## Timing options

| Option | Meaning |
|---|---|
| **Once** | A single run at a date and time. |
| **Every N minutes** | A fixed interval. |
| **Hourly** | Every hour. |
| **Daily** | Every day at a time. |
| **Weekdays (Mon–Fri)** | Monday to Friday at a time. |
| **Weekly** | Chosen days of the week at a time. |
| **Monthly** | A day of the month at a time. |

Times are the local time of the machine Synapse runs on. In Docker, set `TZ` (for example `TZ=America/Sao_Paulo`).

Synapse checks for due schedules every 30 seconds. Changing a schedule never triggers a catch-up run. After downtime, a missed schedule runs once.

You can also set the schedule on a workflow's trigger in the editor: set **Mode** to **Schedule**, turn on **Enabled** and choose the timing.

## The Schedules page

**Schedules** lists every scheduled workflow:

- Totals at the top: **Active**, **Next up** (with a countdown) and **Scheduled runs so far**, with the time zone in use.
- For each schedule: its next run, its last run and result, and a pause switch.
- **Run now** starts a run immediately.
- **History & outputs** opens the schedule's page.
- **Edit schedule** changes the timing (**When**), **Notify me** and the **Input for each run**.
- The remove button deletes the schedule; the workflow stays.

**Schedule a workflow** puts any existing workflow on a schedule.

## Schedule history

Each schedule has its own page (**Schedules → History & outputs**):

- **History**: every run it made, newest first, with status, duration and tokens. Expand a run to see its output and the files it produced. Runs waiting for approval are marked **Needs approval**.
- **Run now**, and an **Active / Paused** switch.
- **Instructions**: the input each run starts with. **Edit** to change it.
- **Recurrence**: the timing, in words. **Edit** to change it.
- **Approvals**: **Automatic** (approval steps approve themselves) or **Ask me** (runs wait at approval steps until you decide). This is the same setting as `/mode` in the chat that owns the workflow. See [Approvals in auto mode](workflows.md#approvals-in-auto-mode).
- **Permissions**: **Project** (agents stay sandboxed in the project) or **Whole machine** (agents run commands anywhere on this machine). **Change** opens the Permissions dialog. See [Permissions](permissions-and-security.md).
- **Notifications**: when to report to your channels.
- **Open the chat that made it**.

## Notifications for scheduled runs

Each schedule chooses when to notify the channels set up in **Settings → Notifications**:

| Choice | Sends a notification |
|---|---|
| When the result changes (default) | When the result differs from the previous run, or the run fails. |
| After every run | Every time. |
| Only when it fails | On failure only. |
| Never | Never. |

See [Notification channels](remote-and-notifications.md#notification-channels).

## Webhooks

Every workflow has a secret webhook URL. To use it, open the workflow in the editor, select the trigger, and set **Mode** to **Webhook**. The **Webhook URL** field shows the address, and the copy button copies a ready `curl` command:

```bash
curl -X POST http://127.0.0.1:8787/api/hooks/<workflowId>/<token> \
  -H 'content-type: application/json' \
  -d '{"input":"hello"}'
```

The request body sets the run's input:

- `{"input": "…"}` uses that text as the input.
- Any other JSON body is passed as the input in full.
- A plain-text body (content type `text/*`) is used as is.

The answer is `{"runId": "…"}`. A wrong workflow id or token returns 404.

Webhook runs use the workflow's approval mode and permissions, like scheduled runs. To call a webhook from outside your machine, Synapse must be reachable there, for example through a [tunnel](remote-and-notifications.md#remote-access).
