import {
  Archive,
  Box,
  Boxes,
  Database,
  HardDrive,
  KeyRound,
  Layers,
  Network,
  RefreshCw,
  ScrollText,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const icons: Record<string, LucideIcon> = {
  Archive,
  Box,
  Boxes,
  Database,
  HardDrive,
  KeyRound,
  Layers,
  Network,
  RefreshCw,
  ScrollText,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Workflow,
  Zap,
};

export function ComponentIcon({ name, className }: { name?: string; className?: string }) {
  const Icon = (name ? icons[name] : undefined) ?? Box;
  return <Icon className={className} aria-hidden />;
}

export const categoryColors: Record<string, string> = {
  app: '#38bdf8',
  proxy: '#22c55e',
  database: '#60a5fa',
  network: '#a78bfa',
  storage: '#f59e0b',
  logging: '#f472b6',
  monitoring: '#fb7185',
  backup: '#34d399',
  security: '#f87171',
  custom: '#94a3b8',
};
