import type { ToolImpl } from './index.ts';
import { browserConnected, sendBrowserCommand } from '../browser-bridge.ts';

export function browserToolImpl(): ToolImpl | null {
  return {
    label: 'Browser control',
    category: 'web',
    def: {
      name: 'browser_control',
      description:
        'Control a browser tab via the Synapse Browser Control extension. ' +
        'Commands: tabs_list, tabs_create, tabs_close, navigate, read_page, get_page_text, click, type, form_input, find, screenshot, execute_js, read_console. ' +
        'The extension must be installed and connected. Use navigate to open pages, read_page/get_page_text to read content, click/type/form_input for interaction, screenshot to capture the view.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            enum: ['tabs_list', 'tabs_create', 'tabs_close', 'navigate', 'read_page', 'get_page_text', 'click', 'type', 'form_input', 'find', 'screenshot', 'execute_js', 'read_console'],
            description: 'The browser command to execute',
          },
          tabId: { type: 'number', description: 'Target tab id (optional, defaults to active tab)' },
          url: { type: 'string', description: 'URL for navigate/tabs_create' },
          selector: { type: 'string', description: 'CSS selector for read_page/click/type/form_input' },
          text: { type: 'string', description: 'Text for type command or search text for find' },
          value: { type: 'string', description: 'Value for form_input (replaces field content)' },
          code: { type: 'string', description: 'JavaScript code for execute_js' },
          pattern: { type: 'string', description: 'Regex pattern for read_console filtering' },
          clear: { type: 'boolean', description: 'Clear console logs after reading (read_console) or clear field before typing (type)' },
          active: { type: 'boolean', description: 'Whether to make the new tab active (tabs_create)' },
        },
        required: ['command'],
      },
    },
    async run(args) {
      if (!browserConnected()) {
        throw new Error(
          'Browser extension is not connected. Install the Synapse Browser Control extension, ' +
          'open the popup, and connect to this server at ws://127.0.0.1:8787/ws/browser'
        );
      }
      const { command, ...rest } = args;
      const cleanArgs: Record<string, any> = {};
      for (const [k, v] of Object.entries(rest)) {
        if (v !== undefined && v !== null && v !== '') cleanArgs[k] = v;
      }
      const timeout = command === 'screenshot' ? 15000 : command === 'navigate' ? 20000 : 10000;
      return sendBrowserCommand(command, cleanArgs, timeout);
    },
  };
}
