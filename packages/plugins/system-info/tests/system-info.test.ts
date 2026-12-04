import { describe, expect, test } from 'bun:test';
import { runAudit, type ProjectSnapshot, type SystemFact } from '@infra-builder/core';
import { permissionStatus, PERMISSION_PATHS, systemInfoCollectors, systemInfoPlugin } from '../src/index';

const project: ProjectSnapshot = {
  id: 'p1',
  name: 'System',
  environment: 'production',
  settings: {},
};

describe('system info collectors', () => {
  test('expose deterministic simulated facts', async () => {
    const system = systemInfoCollectors.find((collector) => collector.id === 'system')!;
    const permissions = systemInfoCollectors.find((collector) => collector.id === 'permissions')!;
    const docker = systemInfoCollectors.find((collector) => collector.id === 'docker')!;
    const facts = [...(await system.collect({})), ...(await permissions.collect({})), ...(await docker.collect({}))];
    expect(facts.find((fact) => fact.key === 'system.user')?.value).toBe('deploy');
    expect(facts.find((fact) => fact.path === '/var/run/docker.sock')?.status).toBe('ok');
    expect(facts.find((fact) => fact.key === 'docker.version')?.value).toBe('27.3.1');
    expect(facts.filter((fact) => fact.status === 'warning')).toHaveLength(1);
    expect(facts.every((fact) => fact.id.startsWith('system-info:'))).toBe(true);
  });

  test('collects live facts through the injected runner', async () => {
    const responses: Record<string, string> = {
      'uname -s': 'Linux',
      'uname -r': '6.8.0-45-generic',
      hostname: 'prod-eu-1',
      'uname -m': 'x86_64',
      'id -un': 'deploy',
      'id -u': '1000',
      'id -Gn': 'deploy sudo docker',
      'uptime -p': 'up 12 days',
      'docker version --format {{.Server.Version}}': '27.3.1',
      'docker info --format {{.SecurityOptions}}': 'name=seccomp,rootless',
    };
    const run = async (args: string[]) => {
      if (args[0] === 'stat') {
        const path = args[3] ?? '';
        if (path === '/var/run/docker.sock') return { code: 0, stdout: '660 root:docker', stderr: '' };
        if (path.includes('backup.env')) return { code: 0, stdout: '600 deploy:deploy', stderr: '' };
        if (path.includes('.ssh/')) return { code: 0, stdout: '600 deploy:deploy', stderr: '' };
        return { code: 0, stdout: '750 deploy:deploy', stderr: '' };
      }
      const key = args.join(' ');
      return { code: responses[key] ? 0 : 1, stdout: responses[key] ?? '', stderr: '' };
    };

    const system = systemInfoCollectors.find((collector) => collector.id === 'system')!;
    const permissions = systemInfoCollectors.find((collector) => collector.id === 'permissions')!;
    const docker = systemInfoCollectors.find((collector) => collector.id === 'docker')!;
    const target = { id: 'inst', mode: 'live' as const, pluginId: 'docker-compose' };

    const systemFacts = await system.collect({ target, run });
    expect(systemFacts.find((fact) => fact.key === 'system.os')?.value).toBe('Linux');
    expect(systemFacts.find((fact) => fact.key === 'system.root')?.status).toBe('ok');

    const permissionFacts = await permissions.collect({ target, run });
    expect(permissionFacts).toHaveLength(PERMISSION_PATHS.length);
    expect(permissionFacts.every((fact) => fact.status === 'ok')).toBe(true);

    const dockerFacts = await docker.collect({ target, run });
    expect(dockerFacts.find((fact) => fact.key === 'docker.version')?.value).toBe('27.3.1');
    expect(dockerFacts.find((fact) => fact.key === 'docker.security')?.detail).toContain('rootless');
  });

  test('flags unsafe permissions and root execution', () => {
    expect(permissionStatus(0o777, '/srv/acme/uploads')).toBe('warning');
    expect(permissionStatus(0o644, '/home/deploy/.ssh/id_ed25519')).toBe('critical');
    expect(permissionStatus(0o666, '/var/run/docker.sock')).toBe('critical');
    expect(permissionStatus(0o600, '/home/deploy/.ssh/id_ed25519')).toBe('ok');
  });

  test('evaluates security findings from facts', () => {
    const facts: SystemFact[] = [
      {
        id: 'f1',
        source: 'system-info',
        collector: 'permissions',
        key: 'permission:/home/deploy/.ssh/id_ed25519',
        label: 'SSH key',
        path: '/home/deploy/.ssh/id_ed25519',
        value: '0644 deploy:deploy',
        status: 'critical',
      },
      {
        id: 'f2',
        source: 'system-info',
        collector: 'system',
        key: 'system.root',
        label: 'Runs as root',
        value: 'yes',
        status: 'critical',
      },
      {
        id: 'f3',
        source: 'system-info',
        collector: 'permissions',
        key: 'permission:/srv/app/uploads',
        label: 'Uploads',
        path: '/srv/app/uploads',
        value: '0777 deploy:deploy',
        status: 'warning',
      },
    ];
    const report = runAudit(project, { nodes: [], edges: [] }, [systemInfoPlugin], facts);
    expect(report.findings.some((entry) => entry.ruleId === 'system.ssh-key-permissions')).toBe(true);
    expect(report.findings.some((entry) => entry.ruleId === 'system.running-as-root')).toBe(true);
    expect(report.findings.some((entry) => entry.ruleId === 'system.world-writable-path')).toBe(true);
    expect(report.score).toBeLessThan(80);
  });
});
