# Runs and results

A run is one execution of a workflow; this page covers watching it, finding its results and files, and what survives a stop, a restart or running out of credits.

## Watching a run

While a run is going:

- The canvas animates: active edges glow, each agent streams its tokens, and tool calls appear with their arguments and results.
- A progress strip at the top of the canvas shows the status of every step.
- The run card in the chat shows the status, the run id, the elapsed time, a progress bar (`done/total steps`) and the token count. If a step waits for approval, the card shows the approval prompt.
- Click any step for its details: task, full response, each worker's output, every tool call, model, time and tokens.

Runs stream to the browser live, so you can close the tab and come back: the run continues on the server.

## The run panel

| Tab | Contents |
|---|---|
| **Output** | The final result of the run. |
| **Preview** | HTML output rendered as it streams: desktop, tablet and mobile sizes, source view, open in a new tab. Shown when the workflow produces HTML or has a web preview output. |
| **Files** | Every file the run saved on disk: renders, audio, images, scripts, reports. |
| **Code** | Files the agents wrote as code, in an editor. See [Code tab and checks](#code-tab-and-checks). |
| **Steps** | Each step with its status, output and tool calls. |
| **Logs** | The run log: start and end, approvals, retries, fallbacks, resumes and errors. |
| **Tokens** | Token usage. See [Tokens](#tokens). |
| **Terminal** | A shell on the Synapse machine, in the run's folder. See [Terminal](#terminal). |

## View result

When the output step finishes it shows **View result** (or **Open preview** for a web preview). It opens the step's details with the finished files shown by type:

- The main file is picked from what the step's answer names; failing that, a video first, then an image, then audio, then other files, larger and newer first.
- Video and audio get a player, images a preview, other files a link.
- The other files the answer named are listed below it, and every file of the run is one click away.
- Each file has **Copy path**, **Show in folder** and **Download**.

## Files tab

The Files tab lists everything the run produced on disk, grouped by folder, with the total count and size. While the run is going, new files appear as they are made.

- The run's folder path is shown at the top. Click it to copy the path.
- **Open** opens that folder in Finder, Explorer or the Linux file manager.
- **Filter** narrows the list by name.
- Each file has **Copy path** and **Download**.

Opening folders works only in a browser on the computer Synapse runs on, for an account allowed to run programs on the host. Through a tunnel it is refused with "Opening folders works only on the computer Synapse runs on".

## Code tab and checks

Every file an agent writes as a fenced code block with a path (for example `ts src/app.ts`) appears in a VS Code-style explorer with an editor (tabs, minimap, ⌘S to save). Your edits are saved per run, can be reverted, and the preview renders your edited version. In project chats, your edits carry over into the next patch.

- Patch runs mark added files (**A**) and changed files (**C**), can filter to just the changes, and show a side-by-side diff against the previous version.
- Video, audio and images from the media pipeline or MCP tools are listed under **Media**, with a player or image preview. They are never added to the project's files or git.
- **Run checks** runs the project's checks on saved files. If a check fails, **Fix errors** starts a separate run using the default model. **Review snapshot** shows the diff. In a linked project, **Apply file** publishes one reviewed file if the original has not changed.

**Checks** (the switch under the chat box) installs dependencies and runs project scripts in a temporary Docker container with network access. Synapse looks for npm scripts at the project root (typecheck, lint, test, build), Python files and pytest tests, a Go module, a Cargo manifest, or a static `index.html` with local scripts and stylesheets. A failing check can trigger up to two AI repair attempts. Missing Docker, unsupported projects and unresolved failures block automatic publication to the shared project. Checks do not roll back external effects of workflow tools.

## Terminal

The Terminal tab opens a shell on the machine Synapse runs on, in the folder the run works in: the project's repository, else the folder holding the files the run made, else the media output folder, else your home folder. It stays alive while you switch tabs; closing the run panel ends it.

It is available only to a browser on that machine (not through a tunnel) and only for accounts allowed to run programs on the host.

## Tokens

The Tokens tab shows input and output tokens for the run, per step and per worker, and how much of the input came from the provider's prompt cache ("of which cached"). Cached input is billed at a fraction of fresh input.

The **Usage** page totals tokens per session, day and model across all runs.

## Run limits

**Settings → Run Limits** sets guard rails for every run, including scheduled ones:

| Setting | Default |
|---|---|
| **Tokens per run** | 2,000,000 fresh tokens |
| **Minutes per run** | 45 |
| **Runs at once** | 3 |

A run that goes over is stopped and marked failed, keeping what it finished. Extra runs wait for a free slot instead of failing. The time limit counts running time, not time waiting for an approval. A workflow can override these limits on its trigger. See [Trigger](workflows.md#trigger).

## Persistence and checkpoints

Synapse saves each run's state as it goes, including the tool calls each step completed (its checkpoint).

| Event | What happens |
|---|---|
| **You stop a run** (`/stop` or cancel) | Finished steps are kept. **Resume** continues from where it was. |
| **A step fails** | The run fails; finished steps and the failed step's files are kept for inspection. **Resume** or **Redo from a step** retries. |
| **The server restarts** | Runs that were going resume automatically from their last finished step, and an interrupted step continues from its checkpoint. A clean stop (Ctrl-C, `docker stop`, a reload in development) does not use up resume attempts. |
| **A step is cut off repeatedly** | If automatic resumes cut the same step off more than three times, the run stops with "A step was cut off 3 times before it could finish. Check the run log, then use Resume to try again." |
| **A model runs out of credits or usage** | The step moves to a fallback model. If every model has run out, finished work is saved and the run resumes by itself when the limit resets. See [Fallback models and usage limits](workflows.md#fallback-models-and-usage-limits). |

Automatic resumes keep the run's time budget; a manual Resume starts it afresh.

## Sound and desktop alerts

Synapse plays a short chime when the run you are viewing asks for approval or ends (a different tone for done and for failed). When the tab is in the background, it also shows a desktop notification.

Alerts are on by default and set per browser in **Settings → Notifications → Sound and desktop alerts in this browser**. **Test** plays the chime. Turning alerts on asks the browser for notification permission.

To be notified away from the screen, see [Notifications](remote-and-notifications.md).
