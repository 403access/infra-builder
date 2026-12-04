export function formatRelative(iso: string): string {
  const date = new Date(iso).getTime();
  if (Number.isNaN(date)) return 'unknown';
  const diff = Date.now() - date;
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

export function severityColor(severity: string): string {
  switch (severity) {
    case 'critical':
    case 'error':
      return 'text-danger';
    case 'high':
    case 'warning':
    case 'warn':
      return 'text-warning';
    case 'medium':
      return 'text-amber-600 dark:text-amber-400';
    case 'low':
    case 'info':
      return 'text-sky-600 dark:text-sky-400';
    default:
      return 'text-muted-foreground';
  }
}

export function readinessLabel(value: number): string {
  if (value >= 90) return 'Production ready';
  if (value >= 70) return 'Needs attention';
  if (value >= 40) return 'At risk';
  return 'Not ready';
}
