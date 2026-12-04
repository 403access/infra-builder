import type { ComponentDefinition } from '@infra-builder/core';

export const rsyncComponent: ComponentDefinition = {
  type: 'backup.rsync',
  title: 'rsync Backup',
  category: 'backup',
  description: 'Incremental file-level backup to a local or remote destination with a systemd timer.',
  icon: 'RefreshCw',
  color: '#34d399',
  tags: ['backup', 'rsync', 'files'],
  inputs: [{ id: 'target', label: 'Backup target', kind: 'backup' }],
  properties: [
    { key: 'source', label: 'Source path', type: 'path', required: true, default: '/srv/app', group: 'Source' },
    {
      key: 'destination',
      label: 'Destination',
      type: 'text',
      required: true,
      default: 'backup@backups.example.com:/backups/app',
      placeholder: 'user@host:/path or /mnt/backup',
      group: 'Destination',
    },
    { key: 'schedule', label: 'Cron schedule', type: 'text', default: '0 2 * * *', required: true, group: 'Schedule', help: 'Standard 5-field cron. Daily/hourly expressions are translated to systemd timers.' },
    { key: 'excludes', label: 'Excludes', type: 'textarea', default: 'node_modules\n.cache', placeholder: 'One pattern per line', group: 'Options', advanced: true },
    { key: 'deleteExtraneous', label: 'Delete extraneous files', type: 'boolean', default: false, group: 'Options', help: 'Adds --delete to the rsync invocation. Use with care.' },
    { key: 'sshKey', label: 'SSH identity file', type: 'path', default: '/home/deploy/.ssh/id_ed25519', group: 'Transport', advanced: true },
    { key: 'bandwidthLimitKbps', label: 'Bandwidth limit (KB/s)', type: 'number', default: 0, min: 0, group: 'Options', advanced: true },
  ],
};

export const resticComponent: ComponentDefinition = {
  type: 'backup.restic',
  title: 'restic Snapshot',
  category: 'backup',
  description: 'Encrypted, deduplicated snapshots with retention and integrity checks.',
  icon: 'Archive',
  color: '#22c55e',
  tags: ['backup', 'restic', 'offsite', 'encrypted'],
  inputs: [{ id: 'target', label: 'Backup target', kind: 'backup' }],
  properties: [
    {
      key: 'repository',
      label: 'Repository',
      type: 'text',
      required: true,
      default: 's3:https://s3.eu-central-1.amazonaws.com/app-backups',
      placeholder: 's3:…, sftp:…, rest:…',
      group: 'Repository',
    },
    {
      key: 'passwordSecret',
      label: 'Password env variable',
      type: 'text',
      default: 'RESTIC_PASSWORD',
      required: true,
      group: 'Repository',
      help: 'Name of the environment variable that holds the repository password. Never put the secret here.',
    },
    { key: 'paths', label: 'Paths to back up', type: 'textarea', default: '/srv/app\n/etc/app', required: true, group: 'Snapshot' },
    { key: 'schedule', label: 'Cron schedule', type: 'text', default: '0 3 * * *', required: true, group: 'Schedule' },
    { key: 'keepDaily', label: 'Keep daily', type: 'number', default: 7, min: 1, group: 'Retention' },
    { key: 'keepWeekly', label: 'Keep weekly', type: 'number', default: 4, min: 0, group: 'Retention' },
    { key: 'keepMonthly', label: 'Keep monthly', type: 'number', default: 6, min: 0, group: 'Retention' },
    { key: 'prune', label: 'Prune after backup', type: 'boolean', default: true, group: 'Retention' },
  ],
};

export const backupComponents = [rsyncComponent, resticComponent];
