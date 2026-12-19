import type { ToolImpl } from './index.ts';
import { browserConnected, sendBrowserCommand } from '../browser-bridge.ts';
import { get } from '../db.ts';

export function browserToolImpl(): ToolImpl | null {
  return {
    label: 'Browser control',
    category: 'web',
    def: {
      name: 'browser_control',
      description:
        'Control a browser tab via the Synapse Browser Control extension. ' +
        'Commands: tabs_list, tabs_find, use_tab, tabs_create, tabs_close, navigate, read_page, get_page_text, click, type, form_input, find, screenshot, execute_js, read_console. ' +
        'The extension must be installed and connected. Use navigate to open pages, read_page/get_page_text to read content, click/type/form_input for interaction, screenshot to capture the view. ' +
        "This run works in its own background tabs, kept in a tab group named after the workflow: without tabId, commands use the run's current tab (navigate opens one if there is none), never the tab the person is using. " +
        'tabs_create opens another background tab in the group. tabs_list shows the run\'s tabs (all: true for every open tab). ' +
        "To work on a page the person already has open (e.g. a site they are signed in to), find it with tabs_find (text: part of its title or address) and call use_tab with its tabId: it becomes this run's tab and stays where it is (never close it). navigate to a page that is already open in a tab uses that tab instead of opening another. " +
        'When the task gives a link, open it with navigate and read it before acting.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            enum: ['tabs_list', 'tabs_find', 'use_tab', 'tabs_create', 'tabs_close', 'navigate', 'read_page', 'get_page_text', 'click', 'type', 'form_input', 'find', 'screenshot', 'execute_js', 'read_console'],
            description: 'The browser command to execute',
          },
          tabId: { type: 'number', description: "Target tab id (optional; defaults to this run's current tab)" },
          all: { type: 'boolean', description: 'For tabs_list: list every open tab, not just this run\'s tabs' },
          url: { type: 'string', description: 'URL for navigate/tabs_create' },
          selector: { type: 'string', description: 'CSS selector for read_page/click/type/form_input' },
          text: { type: 'string', description: 'Text for type, search text for find, or part of a title/address for tabs_find' },
          value: { type: 'string', description: 'Value for form_input (replaces field content)' },
          code: { type: 'string', description: 'JavaScript code for execute_js' },
          pattern: { type: 'string', description: 'Regex pattern for read_console filtering' },
          clear: { type: 'boolean', description: 'Clear console logs after reading (read_console) or clear field before typing (type)' },
          active: { type: 'boolean', description: 'For tabs_create: bring the new tab to the front (default: open it in the background)' },
        },
        required: ['command'],
      },
    },
    async run(args, _signal, opts) {
      if (browserConnected() && opts?.userId && !browserConnected(opts.userId)) {
        throw new Error('The connected browser extension belongs to another Synapse account. Connect your own with your pairing key (Settings → Browser Extension).');
      }
      if (!browserConnected()) {
        throw new Error(
          'Browser extension is not connected. Install the Synapse Browser Control extension, ' +
          'open the popup, and connect to this server at ws://127.0.0.1:8787/ws/browser with your pairing key (Settings → Browser Extension)'
        );
      }
      const { command, ...rest } = args;
      const cleanArgs: Record<string, any> = {};
      for (const [k, v] of Object.entries(rest)) {
        if (v !== undefined && v !== null && v !== '') cleanArgs[k] = v;
      }
      const timeout = command === 'screenshot' ? 15000 : command === 'navigate' ? 20000 : 10000;
      const runId = opts?.runId;
      const title = runId ? String(get('SELECT workflow_name FROM runs WHERE id=?', runId)?.workflow_name || 'Synapse') : 'Synapse';
      return sendBrowserCommand(command, cleanArgs, timeout, runId ? { id: runId, title } : undefined);
    },
  };
}
