import clsx from 'clsx';
import { BarChart3, Blocks, Boxes, History, LogOut, MessageSquarePlus, Plug, Settings, Workflow, Sparkles, CalendarClock, BookOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '@/lib/store';
import { Logo } from './ui';
import { UpdateChecker } from './UpdateChecker';

const NAV = [
  { to: '/chat', label: 'Chat', icon: MessageSquarePlus },
  { to: '/workflows', label: 'Workflows', icon: Workflow },
  { to: '/runs', label: 'Runs', icon: History },
  { to: '/schedules', label: 'Schedules', icon: CalendarClock },
  { to: '/skills', label: 'Skills', icon: Sparkles },
  { to: '/usage', label: 'Usage', icon: BarChart3 },
  { to: '/providers', label: 'Providers', icon: Plug },
  { to: '/mcp', label: 'MCP servers', icon: Blocks },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/docs', label: 'Docs', icon: BookOpen },
];

export function Shell({ children }: { children: ReactNode }) {
  const { user, logout, providers } = useApp();
  const nav = useNavigate();
  const connected = providers.filter((p) => !p.builtin).length;
  return (
    <div className="h-full flex">
      <aside className="w-[220px] shrink-0 h-full flex flex-col border-r border-white/[0.05] bg-ink-900">
        <div className="h-14 flex items-center px-4">
          <Logo />
        </div>
        <nav className="px-2.5 py-2 space-y-0.5">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-2.5 h-8.5 px-2.5 rounded-lg text-[13px] font-medium transition',
                  isActive ? 'bg-white/[0.07] text-ink-50' : 'text-ink-300 hover:text-ink-100 hover:bg-white/[0.03]',
                )
              }
            >
              <n.icon className="size-4" />
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto p-3 space-y-2">
          {connected === 0 && (
            <button onClick={() => nav('/providers')} className="w-full text-left rounded-xl border border-lav-400/20 bg-lav-400/[0.06] p-3 hover:bg-lav-400/10 transition">
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-lav-200">
                <Boxes className="size-3.5" /> Connect a model
              </div>
              <div className="text-[11.5px] text-ink-300 mt-1 leading-snug">You're on the simulated Sandbox. Connect a subscription (Claude Code, Codex, Gemini…) or an API key to run real agents.</div>
            </button>
          )}
          <div className="flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-white/[0.03] group">
            <button onClick={() => nav('/settings')} title="Profile & password" className="size-8 rounded-full bg-gradient-to-br from-lav-300 to-lav-600 grid place-items-center text-[12px] font-semibold text-ink-950 hover:ring-2 hover:ring-lav-300/40 transition">
              {user?.name?.[0]?.toUpperCase()}
            </button>
            <div className="min-w-0 flex-1 cursor-pointer" onClick={() => nav('/settings')}>
              <div className="text-[12.5px] font-medium text-ink-50 truncate">{user?.name}</div>
              <div className="text-[11px] text-ink-400 truncate">{user?.email}</div>
            </div>
            <button
              title="Sign out"
              onClick={() => {
                logout();
                nav('/login');
              }}
              className="text-ink-400 hover:text-ink-50 opacity-0 group-hover:opacity-100 transition"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
        {(user?.settings as any)?.passwordGenerated && (
          <button onClick={() => nav('/settings')} className="shrink-0 w-full bg-warn/10 border-b border-warn/20 px-4 py-1.5 text-[12px] text-warn text-left hover:bg-warn/15">
            You are signed in with the password generated at setup. Change it in Settings → Password.
          </button>
        )}
        <div className="flex-1 min-h-0">{children}</div>
      </main>
      <UpdateChecker />
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-7">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-ink-50">{title}</h1>
        {sub && <p className="text-[13px] text-ink-300 mt-1">{sub}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
