/** Chat slash commands handled by Synapse itself (skills are the other things `/` offers). */
export interface ChatCommand {
  name: string;
  title: string;
  description: string;
  usage?: string;
  color: string;
}

export const CHAT_COMMANDS: ChatCommand[] = [
  { name: 'help', title: 'Commands', description: 'List the chat commands', color: '#a3a3a3' },
  { name: 'permissions', title: 'Permissions', description: 'Keep agents in the project, or give them the whole machine', usage: '/permissions [project|full]', color: '#f87171' },
  { name: 'mode', title: 'Mode', description: 'auto: approval steps approve themselves, no need to be at the screen · manual: ask me', usage: '/mode [auto|manual]', color: '#fbbf24' },
  { name: 'stop', title: 'Stop run', description: 'Stop the run in this chat (finished steps are kept)', color: '#fbbf24' },
  { name: 'resume', title: 'Resume run', description: 'Continue the last stopped or failed run from where it was', color: '#34d399' },
  { name: 'new', title: 'New chat', description: 'Start a fresh chat and workflow', color: '#7c8cff' },
  { name: 'btw', title: 'Quick status', description: 'Check how things are — runs, server health, extension', usage: '/btw [question]', color: '#7cc7ff' },
];

/** `/name rest` → the command and its argument text, for Synapse's own commands only. */
export function parseCommand(text: string): { name: string; arg: string } | null {
  const m = text.trim().match(/^\/([a-z]+)\b\s*([\s\S]*)$/i);
  if (!m) return null;
  const name = m[1].toLowerCase();
  return CHAT_COMMANDS.some((c) => c.name === name) ? { name, arg: m[2].trim() } : null;
}

/** "full", "machine", "máquina", "total", "on" → full; "project", "projeto", "off" → project. */
export function accessArg(arg: string): 'full' | 'project' | null {
  const a = arg.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^(full|machine|maquina|maquina inteira|total|all|on|host)$/.test(a)) return 'full';
  if (/^(project|projeto|sandbox|off|default|padrao)$/.test(a)) return 'project';
  return null;
}
