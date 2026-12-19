# Browser extension

The Synapse Browser Control extension lets workflow agents navigate, read, click, type and take screenshots in your own Chrome, Edge, Brave or Firefox, and lets you start a Synapse task from any page.

## Install into a folder (recommended)

Install into a folder keeps the extension up to date by itself.

1. Open **Settings → Browser Extension** and find **Install into a folder (updates itself)**.
2. Choose where Synapse writes the extension, already paired with your account:
   - On the Synapse machine, type a path (or keep the suggested one) and click **Install here**. The suggested folder is `~/Library/Application Support/Synapse/browser-extension` on macOS, `%APPDATA%\Synapse\browser-extension` on Windows and `~/.local/share/synapse/browser-extension` on Linux. This option needs an account with host access and a browser on the Synapse machine.
   - From any Chrome or Edge, click **Choose a folder…** and pick a folder with the system folder picker.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Remove an older Synapse Browser Control, if there is one.
5. Click **Load unpacked** and select the folder. The extension connects by itself.

Synapse rewrites the folder on every new version. A folder chosen with the folder picker shows **Update it to v*x.y.z*** when it is behind; click it to rewrite the files.

## Other ways to install

- **Download Extension (.zip)**: extract it and load the folder with **Load unpacked**. The .zip is already paired and connects by itself, but it does not update itself.
- **Synapse's own extension folder**: the Installation steps on the settings page show the path of the `extension` folder inside Synapse. Load it unpacked, then open the extension's popup, paste the pairing key and click **Connect**.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and select `manifest.json` from the extracted folder. The downloaded copy connects by itself; otherwise paste your pairing key in the popup.

## Pairing key

The extension connects only with your pairing key, so a web page cannot pose as your browser. Find it in **Settings → Browser Extension → Pairing key**: **Show**, **Copy**, or **New key**. Making a new key disconnects the current extension until it gets the new key (a re-installed folder or .zip contains it; otherwise paste it in the popup).

The extension's popup has the **Server URL** (for example `ws://127.0.0.1:8787/ws/browser`), the **Pairing key**, and **Connect** / **Disconnect** buttons.

## Checking the connection

**Settings → Browser Extension** shows **Extension connected** or **Extension not connected**, with **Refresh**. Under Installation it also says which extension version this Synapse ships and whether the connected one is up to date. `/btw` in the chat reports the connection too.

## Automatic updates

When the extension connects, Synapse tells it which version it ships. If that version is newer:

- An extension loaded unpacked (Install into a folder, or Synapse's own folder) reloads itself and picks up the new files. No reinstall.
- An extension installed another way shows that an update is available in its popup.

Versions before 0.3.0 cannot update themselves. Load the extension once from a folder with **Load unpacked**; it keeps itself up to date from then on.

## What agents can do

An agent with the `browser_control` tool can list and find tabs, open pages, read page content and text, click, type and fill forms by CSS selector, search the page, take screenshots, run JavaScript and read the console. See [browser_control](tools.md#browser_control) for every command.

### Per-run tab groups in the background

Each run works in its own background tabs, kept together in a collapsed tab group named "Synapse · *workflow name*". Commands without a tab id use the run's current tab, never the tab you are using. Opening another tab adds it to the same group.

### Using tabs you already have open

To work on a page you have open (for example a site you are signed in to), the agent finds it with `tabs_find` and adopts it with `use_tab`. The tab stays where it is, is not moved into the run's group, and the run may not close it. Navigating to a page that is already open uses that tab instead of opening another; if it is already on that page, it is not reloaded, so nothing you typed is lost.

Agents also fall back to `browser_control` when a site blocks plain downloads.

## The New task bar

You can start a Synapse task about the page you are on:

1. Press **⌥⇧S** (Alt+Shift+S), or open the extension's popup and click **New task on this page**.
2. A compact bar opens, showing the current tab as a chip. Click the × on the chip if the task should not use this tab.
3. Type what Synapse should do ("What should Synapse do on this page?") and press Enter.

Synapse plans and runs it as a chat about that tab. Progress appears in the bar, with **Open in Synapse ↗** to open the chat. When a previous task exists, **Continue the last task's chat** (on by default) sends the new task to the same chat. The extension badge shows ✓ when the task is done and ! on an error.

The shortcut can be changed in the browser's extension shortcut settings.

## Troubleshooting

| Symptom | Meaning and fix |
|---|---|
| Badge **KEY** (amber) | The pairing key is missing or wrong, or it was replaced with **New key**. Paste the current key from Settings in the popup and click **Connect**, or install the folder or .zip again. |
| Badge **OFF** (grey) | Not connected. The extension retries every few seconds. Check that Synapse is running and that the **Server URL** in the popup points to it. |
| "Not connected to Synapse" in the task bar | Same as OFF: connect first. |
| Settings says the connected version is older | Load the extension once from a folder (see above). |
| The extension is not connected through a tunnel | The extension socket is available only on the main port, from the Synapse machine. Requests through a [tunnel](remote-and-notifications.md#remote-access) never count as local. |
