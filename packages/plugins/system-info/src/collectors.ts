import type { CollectContext, Collector, SystemFact } from '@infra-builder/core';

const PERMISSION_PATHS = [
  '/srv/acme',
  '/etc/infra-builder/backup.env',
  '/home/deploy/.ssh/id_ed25519',
  '/var/run/docker.sock',
];

interface CommandOutput {
  code: number;
  stdout: string;
  stderr: string;
}

async function run(ctx: CollectContext, args: string[], timeoutMs = 8_000): Promise<CommandOutput | null> {
  if (!ctx.run) return null;
  try {
    return await ctx.run(args, timeoutMs);
  } catch (error) {
    return { code: 1, stdout: '', stderr: error instanceof Error ? error.message : String(error) };
  }
}

function fact(
  collector: string,
  key: string,
  label: string,
  value: SystemFact['value'],
  extra: Partial<SystemFact> = {},
): SystemFact {
  return {
    id: `system-info:${collector}:${key}`,
    source: 'system-info',
    collector,
    key: `${collector}.${key}`,
    label,
    value,
    ...extra,
  };
}

function permissionStatus(mode: number, path: string): SystemFact['status'] {
  if (path.includes('.ssh/')) return mode & 0o077 ? 'critical' : 'ok';
  if (path === '/var/run/docker.sock') return mode & 0o002 ? 'critical' : 'ok';
  if (path.includes('backup.env')) return mode & 0o077 ? 'warning' : 'ok';
  if (mode & 0o002) return 'warning';
  return 'ok';
}

function permissionDetail(mode: number, path: string): string {
  if (path.includes('.ssh/')) {
    return mode & 0o077
      ? 'Private keys must not be readable or writable by group/others (expected 600 or 400).'
      : 'Private key permissions are restrictive.';
  }
  if (path === '/var/run/docker.sock') {
    return mode & 0o002
      ? 'The Docker socket is world-writable. This is equivalent to unauthenticated host root.'
      : 'Docker socket is restricted to root and the docker group.';
  }
  if (path.includes('backup.env') && mode & 0o077) {
    return 'Secret environment files must not be readable by group or others (expected 600).';
  }
  return mode & 0o002 ? 'Path is world-writable.' : 'Permissions are within the expected range.';
}

const systemCollector: Collector = {
  id: 'system',
  label: 'System & user',
  description: 'Operating system, kernel, host and current user identity.',
  async collect(ctx) {
    if (!ctx.run) return fixtureSystemFacts();
    const [os, kernel, hostname, arch, user, uid, groups, uptime] = await Promise.all([
      run(ctx, ['uname', '-s']),
      run(ctx, ['uname', '-r']),
      run(ctx, ['hostname']),
      run(ctx, ['uname', '-m']),
      run(ctx, ['id', '-un']),
      run(ctx, ['id', '-u']),
      run(ctx, ['id', '-Gn']),
      run(ctx, ['uptime', '-p']),
    ]);
    const value = (output: CommandOutput | null, fallback: string) =>
      output && output.code === 0 ? output.stdout.trim() || fallback : fallback;
    const uidValue = Number(value(uid, '1000'));
    const groupList = value(groups, '');
    return [
      fact('system', 'os', 'Operating system', value(os, 'unknown'), { status: 'ok' }),
      fact('system', 'kernel', 'Kernel', value(kernel, 'unknown')),
      fact('system', 'hostname', 'Hostname', value(hostname, 'unknown')),
      fact('system', 'arch', 'Architecture', value(arch, 'unknown')),
      fact('system', 'uptime', 'Uptime', value(uptime, 'unknown')),
      fact('system', 'user', 'Current user', value(user, ctx.target?.id ?? 'unknown'), { status: 'ok' }),
      fact('system', 'uid', 'User ID', uidValue),
      fact('system', 'groups', 'Groups', groupList, { status: 'ok' }),
      fact('system', 'root', 'Runs as root', uidValue === 0 ? 'yes' : 'no', {
        status: uidValue === 0 ? 'critical' : 'ok',
        detail: uidValue === 0 ? 'The collector runs as root. Docker access is root-equivalent.' : 'Dedicated non-root user.',
      }),
    ];
  },
};

const permissionCollector: Collector = {
  id: 'permissions',
  label: 'File permissions',
  description: 'Modes and ownership for application, secret and Docker paths.',
  async collect(ctx) {
    if (!ctx.run) return fixturePermissionFacts();
    const facts: SystemFact[] = [];
    for (const path of PERMISSION_PATHS) {
      const output = await run(ctx, ['stat', '-c', '%a:%U:%G', path]);
      if (!output || output.code !== 0) {
        facts.push(
          fact('permissions', `permission:${path}`, `Permissions: ${path}`, 'not found', {
            path,
            status: 'info',
            detail: 'Path does not exist or cannot be inspected with the current user.',
          }),
        );
        continue;
      }
      const [modeText = '', owner = '?', group = '?'] = output.stdout.trim().split(':');
      const mode = Number.parseInt(modeText, 8);
      const status = Number.isNaN(mode) ? 'warning' : permissionStatus(mode, path);
      facts.push(
        fact('permissions', `permission:${path}`, `Permissions: ${path}`, `0${modeText} ${owner}:${group}`, {
          path,
          status,
          detail: Number.isNaN(mode) ? 'Could not parse file mode.' : permissionDetail(mode, path),
        }),
      );
    }
    return facts;
  },
};

const dockerCollector: Collector = {
  id: 'docker',
  label: 'Docker',
  description: 'Docker version, rootless mode, socket access and group membership.',
  async collect(ctx) {
    if (!ctx.run) return fixtureDockerFacts();
    const [version, security, groups, socket] = await Promise.all([
      run(ctx, ['docker', 'version', '--format', '{{.Server.Version}}']),
      run(ctx, ['docker', 'info', '--format', '{{.SecurityOptions}}']),
      run(ctx, ['id', '-Gn']),
      run(ctx, ['stat', '-c', '%a:%U:%G', '/var/run/docker.sock']),
    ]);

    const facts: SystemFact[] = [];
    const versionValue = version && version.code === 0 ? version.stdout.trim() : '';
    facts.push(
      fact('docker', 'version', 'Docker server version', versionValue || 'unavailable', {
        status: versionValue ? 'ok' : 'warning',
        detail: versionValue ? undefined : 'The Docker daemon is not reachable for this user.',
      }),
    );
    const securityValue = security && security.code === 0 ? security.stdout.trim() : '';
    facts.push(
      fact('docker', 'security', 'Docker security options', securityValue || 'unknown', {
        status: securityValue.includes('rootless') ? 'ok' : 'info',
        detail: securityValue.includes('rootless') ? 'Docker runs rootless.' : 'Docker runs as root unless configured otherwise.',
      }),
    );
    const groupList = groups && groups.code === 0 ? groups.stdout.trim() : '';
    facts.push(
      fact('docker', 'group', 'Docker group membership', groupList.includes('docker') ? 'member' : 'not a member', {
        status: 'info',
        detail: groupList.includes('docker')
          ? 'Members of the docker group can control the daemon and effectively become root.'
          : 'The current user cannot control Docker without sudo.',
      }),
    );
    if (socket && socket.code === 0) {
      const [modeText = '', owner = '?', group = '?'] = socket.stdout.trim().split(':');
      const mode = Number.parseInt(modeText, 8);
      facts.push(
        fact('docker', 'socket', 'Docker socket', `0${modeText} ${owner}:${group}`, {
          path: '/var/run/docker.sock',
          status: !Number.isNaN(mode) && mode & 0o002 ? 'critical' : 'ok',
          detail: !Number.isNaN(mode) && mode & 0o002 ? 'The socket is world-writable.' : 'Socket access is restricted.',
        }),
      );
    }
    return facts;
  },
};

export const systemInfoCollectors: Collector[] = [systemCollector, permissionCollector, dockerCollector];

function fixtureSystemFacts(): SystemFact[] {
  return [
    fact('system', 'os', 'Operating system', 'Ubuntu 24.04.2 LTS', { status: 'ok' }),
    fact('system', 'kernel', 'Kernel', '6.8.0-45-generic'),
    fact('system', 'hostname', 'Hostname', 'prod-eu-1'),
    fact('system', 'arch', 'Architecture', 'x86_64'),
    fact('system', 'uptime', 'Uptime', 'up 12 days, 4 hours'),
    fact('system', 'user', 'Current user', 'deploy', { status: 'ok' }),
    fact('system', 'uid', 'User ID', 1000),
    fact('system', 'groups', 'Groups', 'deploy sudo docker', { status: 'ok' }),
    fact('system', 'root', 'Runs as root', 'no', { status: 'ok', detail: 'Dedicated non-root user.' }),
  ];
}

function fixturePermissionFacts(): SystemFact[] {
  return [
    fact('permissions', 'permission:/srv/acme', 'Permissions: /srv/acme', '0750 deploy:deploy', {
      path: '/srv/acme',
      status: 'ok',
      detail: 'Permissions are within the expected range.',
    }),
    fact('permissions', 'permission:/etc/infra-builder/backup.env', 'Permissions: /etc/infra-builder/backup.env', '0600 deploy:deploy', {
      path: '/etc/infra-builder/backup.env',
      status: 'ok',
      detail: 'Secret environment file is private.',
    }),
    fact('permissions', 'permission:/home/deploy/.ssh/id_ed25519', 'Permissions: /home/deploy/.ssh/id_ed25519', '0600 deploy:deploy', {
      path: '/home/deploy/.ssh/id_ed25519',
      status: 'ok',
      detail: 'Private key permissions are restrictive.',
    }),
    fact('permissions', 'permission:/srv/acme/uploads', 'Permissions: /srv/acme/uploads', '0777 deploy:deploy', {
      path: '/srv/acme/uploads',
      status: 'warning',
      detail: 'Uploads directory is world-writable. Tighten it and serve through the application.',
    }),
    fact('permissions', 'permission:/var/run/docker.sock', 'Permissions: /var/run/docker.sock', '0660 root:docker', {
      path: '/var/run/docker.sock',
      status: 'ok',
      detail: 'Docker socket is restricted to root and the docker group.',
    }),
  ];
}

function fixtureDockerFacts(): SystemFact[] {
  return [
    fact('docker', 'version', 'Docker server version', '27.3.1', { status: 'ok' }),
    fact('docker', 'security', 'Docker security options', 'name=seccomp,profile=builtin', {
      status: 'info',
      detail: 'Docker runs as root unless configured otherwise.',
    }),
    fact('docker', 'group', 'Docker group membership', 'member', {
      status: 'info',
      detail: 'Members of the docker group can control the daemon and effectively become root.',
    }),
    fact('docker', 'socket', 'Docker socket', '0660 root:docker', {
      path: '/var/run/docker.sock',
      status: 'ok',
      detail: 'Socket access is restricted.',
    }),
  ];
}

export { permissionStatus, PERMISSION_PATHS };
