import { NavLink, Outlet } from 'react-router-dom';
import {
  Archive,
  Blocks,
  Boxes,
  ExternalLink,
  LayoutGrid,
  Server,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { cn, ThemeToggle } from '@infra-builder/ui';

const navigation = [
  { to: '/', label: 'Projects', icon: LayoutGrid, end: true },
  { to: '/instances', label: 'Instances', icon: Server },
  { to: '/audits', label: 'Audits', icon: ShieldCheck },
  { to: '/backups', label: 'Backups', icon: Archive },
  { to: '/plugins', label: 'Plugins', icon: Blocks },
];

export function AppShell() {
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside className="flex w-[60px] shrink-0 flex-col items-center gap-1 border-r border-border bg-card/40 py-3">
        <NavLink
          to="/"
          aria-label="Infra Builder home"
          className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-sky-600 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/20"
        >
          IB
        </NavLink>
        <nav className="flex flex-1 flex-col items-center gap-1" aria-label="Primary">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={item.label}
              className={({ isActive }) =>
                cn(
                  'group relative flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                  isActive && 'bg-primary/10 text-primary',
                )
              }
            >
              <item.icon className="h-[18px] w-[18px]" />
              <span className="pointer-events-none absolute left-12 z-50 hidden whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-lg group-hover:block">
                {item.label}
              </span>
            </NavLink>
          ))}
        </nav>
        <div className="flex flex-col items-center gap-1">
          <a
            href="https://github.com/403access/infra-builder"
            target="_blank"
            rel="noreferrer"
            title="GitHub repository"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Boxes className="h-[18px] w-[18px]" />
          </a>
          <ThemeToggle className="h-10 w-10" />
          <NavLink
            to="/settings"
            title="Settings"
            className={({ isActive }) =>
              cn(
                'flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                isActive && 'bg-primary/10 text-primary',
              )
            }
          >
            <Settings className="h-[18px] w-[18px]" />
          </NavLink>
          <a
            href="https://403access.github.io/infra-builder/docs"
            target="_blank"
            rel="noreferrer"
            title="Documentation"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ExternalLink className="h-[16px] w-[16px]" />
          </a>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}
