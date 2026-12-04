import { eq } from 'drizzle-orm';
import type { AppDatabase } from './client';
import {
  activity,
  auditFindings,
  auditRuns,
  backupRuns,
  graphRevisions,
  graphs,
  instances,
  projects,
} from './schema';

/**
 * Demo workspace distilled from the IT Works Dev-Infra repository:
 * `server.md`, `server/README.md`, the step docker-compose files,
 * `server/lab.env.example` and `visualisierung/daten.js` (status 2026-11-27).
 *
 * The canvas is intentionally a blueprint, not a 1:1 dump of every shell script:
 * external network gear (Sophos XGS, mail relay) is modelled with the closest
 * available component and explained in the node notes.
 */
export const ITWORKS_PROJECT_ID = 'proj_itw_dev';

interface SeedNode {
  id: string;
  type: string;
  x: number;
  y: number;
  label: string;
  properties: Record<string, unknown>;
  notes?: string;
}

const NOW = new Date('2026-11-27T18:00:00.000Z');
const DEPLOYED_AT = new Date('2026-11-27T13:20:00.000Z');
const BACKUP_AT = new Date('2026-11-27T03:00:00.000Z');

const NODES: SeedNode[] = [
  {
    id: 'node_itw_waf',
    type: 'proxy.nginx',
    x: 40,
    y: 300,
    label: 'sophos-waf',
    properties: {
      serverName: '*.it-works.hn',
      listenPort: 443,
      tls: true,
      redirectHttp: true,
      image: 'nginx:1.27-alpine',
      clientMaxBodyMb: 100,
      extraConfig: '# Sophos XGS publishes gitea.it-works.hn and coolify.it-works.hn.',
    },
    notes:
      'Perimeter: Sophos XGS at 217.6.247.166, modelled as the edge proxy. It publishes gitea.it-works.hn -> 172.18.52.11:3000 and coolify.it-works.hn -> :8000. No hairpin: the server and its containers get 403 for their own domains, so Coolify uses http://gitea:3000. Large HTTPS pushes can hit the WAF request limit (HTTP 413).',
  },
  {
    id: 'node_itw_coolify',
    type: 'docker.service',
    x: 340,
    y: 160,
    label: 'coolify',
    properties: {
      image: 'ghcr.io/coollabsio/coolify:4.5.2',
      command: '',
      containerPort: 8080,
      port: 8000,
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 2048,
      cpuLimit: 1.5,
      healthcheck: 'wget -qO- http://localhost:8000/api/health',
      environment:
        'APP_ENV=production\nAPP_URL=http://172.18.52.11:8000\nAUTOUPDATE=false\nTZ=Europe/Berlin',
      volumes: '/data/coolify/source:/data/coolify/source\n/data/coolify/ssh:/var/www/html/storage/app/ssh',
    },
    notes:
      'Deployment platform v4.5. Receives Gitea webhooks on :8000, clones http://gitea:3000, runs the build helper and rolls out apps. Realtime/terminal on 6001/6002. Auto-update is off. The first admin is created by the installer (ROOT_USER_*).',
  },
  {
    id: 'node_itw_gitea',
    type: 'docker.service',
    x: 340,
    y: 340,
    label: 'gitea',
    properties: {
      image: 'gitea/gitea:latest',
      command: '',
      containerPort: 3000,
      port: 3000,
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 1024,
      cpuLimit: 1,
      healthcheck: '',
      environment:
        'GITEA__server__ROOT_URL=https://gitea.it-works.hn/\nGITEA__database__DB_TYPE=sqlite3\nGITEA__service__REQUIRE_SIGNIN_VIEW=true\nGITEA__service__DISABLE_REGISTRATION=true\nGITEA__webhook__ALLOWED_HOST_LIST=172.18.52.11\nGITEA__ui__DEFAULT_THEME=itworks-auto\nTZ=Europe/Berlin',
      volumes:
        '/data/gitea/data:/data\n/usr/share/zoneinfo/Europe/Berlin:/etc/localtime:ro',
    },
    notes:
      'Git server with SQLite, no web installer, sign-in required and the IT Works theme. Users browser https://gitea.it-works.hn; Coolify and the build helper clone http://gitea:3000 over the coolify Docker network. Git SSH is published on 2222. Registration is disabled; Microsoft Entra sign-in is optional.',
  },
  {
    id: 'node_itw_coolify_db',
    type: 'database.postgres',
    x: 640,
    y: 440,
    label: 'coolify-db',
    properties: {
      version: '15',
      database: 'coolify',
      user: 'coolify',
      password: 'itw-coolify-db-rotate-me-2026',
      volumeName: 'coolify_pgdata',
      port: '',
      memoryLimitMb: 1024,
    },
    notes:
      "Coolify's PostgreSQL. The installer is overridden so its data lives in /data/coolify/postgres instead of a Docker volume, keeping the whole platform under the /data backup.",
  },
  {
    id: 'node_itw_coolify_redis',
    type: 'database.redis',
    x: 640,
    y: 560,
    label: 'coolify-redis',
    properties: {
      version: '7',
      maxmemory: '256mb',
      password: '',
      port: '',
      memoryLimitMb: 512,
    },
    notes:
      'Queues and cache for Coolify deployments. Data is bind-mounted to /data/coolify/redis. Not critical: a full queue can be rebuilt.',
  },
  {
    id: 'node_itw_traefik',
    type: 'docker.service',
    x: 640,
    y: 40,
    label: 'coolify-proxy',
    properties: {
      image: 'traefik:v3.1.0',
      command: '',
      containerPort: 8080,
      port: 8080,
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 512,
      cpuLimit: 0.5,
      healthcheck: 'traefik healthcheck --ping',
      environment: '',
      volumes:
        '/var/run/docker.sock:/var/run/docker.sock:ro\n/data/coolify/proxy:/traefik',
    },
    notes:
      'Traefik reverse proxy managed by Coolify. Ports 80/443 are fixed by Coolify; 8080 is the dashboard (shown here to avoid clashing with the external Sophos edge in the blueprint). Today apps are mostly reached by port mapping (:8081+); domain routing needs a Sophos rule and DNS from IT.',
  },
  {
    id: 'node_itw_kuma',
    type: 'docker.service',
    x: 640,
    y: 160,
    label: 'uptime-kuma',
    properties: {
      image: 'louislam/uptime-kuma:2',
      command: '',
      containerPort: 3001,
      port: 3001,
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 512,
      cpuLimit: 0.5,
      healthcheck: 'wget -qO- http://localhost:3001/',
      environment: 'UPTIME_KUMA_DB_TYPE=sqlite\nTZ=Europe/Berlin',
      volumes: '/data/uptime-kuma/data:/app/data',
    },
    notes:
      'Monitoring on :3001, deliberately outside Coolify so it can still alert when Coolify is down. Checks Gitea, Coolify and Coolify realtime every 60 s and mails alerts through the internal relay (172.19.52.1:25). Reachable only through an SSH tunnel.',
  },
  {
    id: 'node_itw_apps',
    type: 'docker.service',
    x: 940,
    y: 300,
    label: 'hello-docker',
    properties: {
      image: 'ghcr.io/it-works/hello-docker:1.0.0',
      command: '',
      containerPort: 80,
      port: 8081,
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 128,
      cpuLimit: 0.5,
      healthcheck: 'wget -qO- http://localhost:80/',
      environment: 'APP_ENV=development',
      volumes: '',
    },
    notes:
      'Example application built and deployed by Coolify from Gitea. Rolling updates: the new container starts before the old one is removed. Preview deployments per pull request are served at pr-<n>--<slug>.preview.it-works.hn (step 11).',
  },
  {
    id: 'node_itw_portainer',
    type: 'docker.service',
    x: 640,
    y: 680,
    label: 'portainer',
    properties: {
      image: 'portainer/portainer-ce:2.27.9',
      command: '',
      containerPort: 9443,
      port: 9443,
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 512,
      cpuLimit: 0.5,
      healthcheck: 'wget --no-check-certificate -qO- https://localhost:9443/api/system/status',
      environment: 'TZ=Europe/Berlin',
      volumes:
        '/var/run/docker.sock:/var/run/docker.sock\n/data/portainer/data:/data',
    },
    notes:
      'Optional Docker UI on HTTPS 9443 with a self-signed certificate. It mounts the Docker socket, so it is root-equivalent: tunnel only, never publish it through the Sophos. Look at Coolify containers, do not change them.',
  },
  {
    id: 'node_itw_verdaccio',
    type: 'docker.service',
    x: 340,
    y: 500,
    label: 'verdaccio',
    properties: {
      image: 'verdaccio/verdaccio:6',
      command: '',
      containerPort: 4873,
      port: 4873,
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 512,
      cpuLimit: 0.5,
      healthcheck: 'wget -qO- http://localhost:4873/-/ping',
      environment:
        'VERDACCIO_PUBLIC_READ=false\nVERDACCIO_UPLINK=https://registry.npmjs.org/\nVERDACCIO_TITLE=IT Works npm\nTZ=Europe/Berlin',
      volumes:
        '/data/verdaccio/data/storage:/verdaccio/storage\n/data/verdaccio/data/conf:/verdaccio/conf',
    },
    notes:
      'Optional private npm registry and npmjs cache on :4873. Builds reach it as http://verdaccio:4873. Step 9 refuses to start unless the data folder is on /dev/sdb (/data). Self-registration is off.',
  },
  {
    id: 'node_itw_infra_viz',
    type: 'docker.service',
    x: 940,
    y: 40,
    label: 'infra-viz',
    properties: {
      image: 'nginxinc/nginx-unprivileged:1.28-alpine',
      command: '',
      containerPort: 8080,
      port: 3080,
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 64,
      cpuLimit: 0.25,
      healthcheck: 'wget -qO- http://localhost:8080/ >/dev/null',
      environment: '',
      volumes:
        '/data/infra-viz/site:/usr/share/nginx/html:ro\n/data/infra-viz/live:/live:ro\n/data/infra-viz/nginx.conf:/etc/nginx/conf.d/default.conf:ro',
    },
    notes:
      'The interactive infrastructure diagram. Read-only, unprivileged nginx bound to 127.0.0.1:3080, without a Docker socket. The host timer lab-infra-snapshot writes /data/infra-viz/live/live.json every 60 s; the container only serves it.',
  },
  {
    id: 'node_itw_coolify_net',
    type: 'docker.network',
    x: 40,
    y: 620,
    label: 'coolify-net',
    properties: {
      name: 'coolify',
      driver: 'bridge',
      subnet: '172.20.1.0/24',
      internal: false,
    },
    notes:
      'Shared bridge network of Coolify, its apps, Gitea and Verdaccio. Containers resolve each other by name (gitea:3000, verdaccio:4873). This subnet is the allowed internal target in Coolify.',
  },
  {
    id: 'node_itw_platform_net',
    type: 'docker.network',
    x: 340,
    y: 620,
    label: 'platform-net',
    properties: {
      name: 'platform',
      driver: 'bridge',
      subnet: '',
      internal: false,
    },
    notes:
      'Additional shared network created by the Gitea step and joined by Gitea and Coolify. The Docker address pool is 172.20.0.0/14, /24 per network, outside the 172.18/172.19 LAN ranges.',
  },
  {
    id: 'node_itw_data',
    type: 'docker.volume',
    x: 940,
    y: 440,
    label: 'data-disk',
    properties: {
      name: 'itw-data',
      driver: 'local',
      sizeGb: 250,
    },
    notes:
      'Persistent data on /dev/sdb mounted at /data: coolify/, gitea/, uptime-kuma/, portainer/, verdaccio/, infra-viz/ and .state. Disk size is not documented in the source repository; 250 GB is a placeholder. One backup of /data covers the platform.',
  },
  {
    id: 'node_itw_nas',
    type: 'docker.volume',
    x: 1220,
    y: 440,
    label: 'nas-backup',
    properties: {
      name: 'nas-backups',
      driver: 'nfs',
      sizeGb: 1000,
    },
    notes:
      'Optional offsite target for backup.sh (BACKUP_REMOTE, for example backup@nas:/backups/lab). lab.env.example ships with BACKUP_REMOTE empty, so the default setup keeps backups only on the server.',
  },
  {
    id: 'node_itw_backup',
    type: 'backup.rsync',
    x: 940,
    y: 620,
    label: 'nightly-backup',
    properties: {
      source: '/data',
      destination: '/var/backups/lab',
      schedule: '0 2 * * *',
      excludes: '',
      deleteExtraneous: false,
      sshKey: '/root/.ssh/id_ed25519',
      bandwidthLimitKbps: 0,
    },
    notes:
      'tools/backup.sh: dumps the Coolify database, briefly stops Coolify, Gitea and Uptime Kuma (and Portainer) for a consistent archive of /data, then starts them again. Keeps 7 local copies outside /data. Offsite rsync to the NAS is optional and disabled while BACKUP_REMOTE is empty. Restore has not been drilled yet.',
  },
];

const EDGES = [
  { id: 'edge_itw_waf_gitea', source: 'node_itw_waf', target: 'node_itw_gitea', kind: 'traffic' as const },
  { id: 'edge_itw_waf_coolify', source: 'node_itw_waf', target: 'node_itw_coolify', kind: 'traffic' as const },
  { id: 'edge_itw_gitea_coolify', source: 'node_itw_gitea', target: 'node_itw_coolify', kind: 'traffic' as const },
  { id: 'edge_itw_coolify_gitea', source: 'node_itw_coolify', target: 'node_itw_gitea', kind: 'dependency' as const },
  { id: 'edge_itw_coolify_db', source: 'node_itw_coolify', target: 'node_itw_coolify_db', kind: 'dependency' as const },
  { id: 'edge_itw_coolify_redis', source: 'node_itw_coolify', target: 'node_itw_coolify_redis', kind: 'dependency' as const },
  { id: 'edge_itw_coolify_traefik', source: 'node_itw_coolify', target: 'node_itw_traefik', kind: 'dependency' as const },
  { id: 'edge_itw_coolify_apps', source: 'node_itw_coolify', target: 'node_itw_apps', kind: 'dependency' as const },
  { id: 'edge_itw_traefik_apps', source: 'node_itw_traefik', target: 'node_itw_apps', kind: 'traffic' as const },
  { id: 'edge_itw_gitea_kuma', source: 'node_itw_gitea', target: 'node_itw_kuma', kind: 'traffic' as const },
  { id: 'edge_itw_coolify_kuma', source: 'node_itw_coolify', target: 'node_itw_kuma', kind: 'traffic' as const },
  { id: 'edge_itw_apps_kuma', source: 'node_itw_apps', target: 'node_itw_kuma', kind: 'traffic' as const },
  { id: 'edge_itw_coolify_net_coolify', source: 'node_itw_coolify', target: 'node_itw_coolify_net', kind: 'traffic' as const },
  { id: 'edge_itw_coolify_net_gitea', source: 'node_itw_gitea', target: 'node_itw_coolify_net', kind: 'traffic' as const },
  { id: 'edge_itw_platform_net_coolify', source: 'node_itw_coolify', target: 'node_itw_platform_net', kind: 'traffic' as const },
  { id: 'edge_itw_platform_net_gitea', source: 'node_itw_gitea', target: 'node_itw_platform_net', kind: 'traffic' as const },
  { id: 'edge_itw_coolify_net_verdaccio', source: 'node_itw_verdaccio', target: 'node_itw_coolify_net', kind: 'traffic' as const },
  { id: 'edge_itw_backup_data', source: 'node_itw_backup', target: 'node_itw_data', kind: 'backup' as const },
  { id: 'edge_itw_backup_nas', source: 'node_itw_backup', target: 'node_itw_nas', kind: 'backup' as const },
  { id: 'edge_itw_data_infra_viz', source: 'node_itw_infra_viz', target: 'node_itw_data', kind: 'volume' as const },
  { id: 'edge_itw_data_portainer', source: 'node_itw_portainer', target: 'node_itw_data', kind: 'volume' as const },
];

function graphNodes() {
  return NODES.map((node) => ({
    id: node.id,
    type: node.type,
    position: { x: node.x, y: node.y },
    data: {
      label: node.label,
      properties: node.properties,
      ...(node.notes ? { notes: node.notes } : {}),
    },
  }));
}

/**
 * Adds the IT Works Dev Infrastructure demo project if it does not exist yet.
 * Safe to call on a database that already contains the Acme demo.
 */
export function seedItWorksDev(db: AppDatabase): boolean {
  const existing = db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, ITWORKS_PROJECT_ID))
    .get();
  if (existing) return false;

  db.insert(projects)
    .values({
      id: ITWORKS_PROJECT_ID,
      name: 'IT Works - Dev Infrastructure',
      description:
        'Single Ubuntu server (itwrepo, 172.18.52.11) running the IT Works development platform: Coolify deployments, Gitea, Uptime Kuma, Portainer, Verdaccio, the infrastructure diagram and nightly backups.',
      environment: 'development',
      status: 'active',
      settingsJson: JSON.stringify({
        domain: 'it-works.hn',
        timezone: 'Europe/Berlin',
        composeVersion: '3.9',
        environment: 'development',
        serverIp: '172.18.52.11',
        labDir: '/data',
        dockerAddressPool: '172.20.0.0/14',
        source: 'infra repo: server.md, server/README.md, server/lab.env.example, visualisierung/daten.js',
      }),
      createdAt: new Date('2026-10-20T07:00:00.000Z'),
      updatedAt: NOW,
    })
    .run();

  db.insert(graphs)
    .values({
      projectId: ITWORKS_PROJECT_ID,
      version: 3,
      nodesJson: JSON.stringify(graphNodes()),
      edgesJson: JSON.stringify(EDGES),
      viewportJson: JSON.stringify({ x: 20, y: 20, zoom: 0.55 }),
      updatedAt: NOW,
    })
    .run();

  db.insert(graphRevisions)
    .values({
      id: 'rev_itw_seed_1',
      projectId: ITWORKS_PROJECT_ID,
      version: 3,
      label: 'Dev infrastructure as of 2026-11-27',
      nodesJson: JSON.stringify(graphNodes()),
      edgesJson: JSON.stringify(EDGES),
      createdAt: NOW,
    })
    .run();

  db.insert(instances)
    .values({
      id: 'inst_itwrepo',
      projectId: ITWORKS_PROJECT_ID,
      name: 'itwrepo',
      pluginId: 'docker-compose',
      mode: 'simulated',
      host: '172.18.52.11',
      status: 'online',
      health: 97,
      detailJson: JSON.stringify({
        services: [
          'coolify',
          'coolify-db',
          'coolify-redis',
          'coolify-proxy',
          'gitea',
          'uptime-kuma',
          'portainer',
          'verdaccio',
          'infra-viz',
          'hello-docker',
        ],
        region: 'it-works LAN',
        os: 'Ubuntu',
        dockerVersion: '28.3.1',
        composeVersion: '2.29.7',
        cpu: 12,
        memoryGb: 16,
        dataDisk: '/dev/sdb -> /data',
        dockerAddressPool: '172.20.0.0/14',
      }),
      createdAt: new Date('2026-11-17T03:25:32.000Z'),
      lastSeenAt: new Date('2026-11-27T13:25:12.000Z'),
    })
    .run();

  db.insert(activity)
    .values([
      {
        id: 'act_itw_1',
        instanceId: 'inst_itwrepo',
        projectId: ITWORKS_PROJECT_ID,
        level: 'info',
        source: 'deploy',
        message: 'Coolify deployed hello-docker from Gitea after a push to main (rolling update).',
        metadataJson: '{"app":"hello-docker","source":"gitea","port":8081}',
        createdAt: DEPLOYED_AT,
      },
      {
        id: 'act_itw_2',
        instanceId: 'inst_itwrepo',
        projectId: ITWORKS_PROJECT_ID,
        level: 'info',
        source: 'webhook',
        message: 'Gitea webhook delivered to http://172.18.52.11:8000 (HTTP 200).',
        metadataJson: '{"target":"coolify","status":200}',
        createdAt: new Date('2026-11-27T13:18:00.000Z'),
      },
      {
        id: 'act_itw_3',
        instanceId: 'inst_itwrepo',
        projectId: ITWORKS_PROJECT_ID,
        level: 'info',
        source: 'backup',
        message: 'Backup itwrepo-20261127-0300 completed (2.0 GB); offsite rsync skipped because BACKUP_REMOTE is empty.',
        metadataJson: '{"archive":"itwrepo-20261127-0300","offsite":false}',
        createdAt: BACKUP_AT,
      },
      {
        id: 'act_itw_4',
        instanceId: 'inst_itwrepo',
        projectId: ITWORKS_PROJECT_ID,
        level: 'warn',
        source: 'health',
        message: 'Large HTTPS push was rejected by the Sophos WAF with HTTP 413; retry over SSH or a smaller push.',
        metadataJson: '{"status":413,"path":"gitea.it-works.hn"}',
        createdAt: new Date('2026-11-27T12:55:00.000Z'),
      },
      {
        id: 'act_itw_5',
        instanceId: 'inst_itwrepo',
        projectId: ITWORKS_PROJECT_ID,
        level: 'info',
        source: 'monitoring',
        message: 'Uptime Kuma is monitoring Gitea, Coolify and Coolify realtime; all checks are up.',
        metadataJson: '{"intervalSeconds":60,"monitors":3}',
        createdAt: new Date('2026-11-27T12:30:00.000Z'),
      },
      {
        id: 'act_itw_6',
        instanceId: 'inst_itwrepo',
        projectId: ITWORKS_PROJECT_ID,
        level: 'info',
        source: 'mail',
        message: 'Test mail sent through the company relay 172.19.52.1:25 (sender dev@it-works.hn).',
        metadataJson: '{"relay":"172.19.52.1:25","tls":"none"}',
        createdAt: new Date('2026-11-26T16:40:00.000Z'),
      },
    ])
    .run();

  db.insert(auditRuns)
    .values({
      id: 'run_itw_seed_audit',
      projectId: ITWORKS_PROJECT_ID,
      instanceId: 'inst_itwrepo',
      status: 'completed',
      score: 78,
      summaryJson: JSON.stringify({ critical: 0, high: 1, medium: 3, low: 2, info: 1, total: 7 }),
      factsJson: JSON.stringify([
        {
          id: 'system-info:docker.version:itwrepo',
          source: 'system-info',
          collector: 'docker',
          key: 'docker.version',
          label: 'Docker Engine',
          value: '28.3.1',
          status: 'ok',
        },
        {
          id: 'system-info:permissions:itwrepo:/data',
          source: 'system-info',
          collector: 'permissions',
          key: 'permissions./data',
          label: '/data permissions',
          value: 'drwxr-xr-x root:root',
          status: 'ok',
          path: '/data',
        },
      ]),
      createdAt: new Date('2026-11-27T09:00:00.000Z'),
      completedAt: new Date('2026-11-27T09:00:06.000Z'),
    })
    .run();

  db.insert(auditFindings)
    .values([
      {
        id: 'finding_itw_1',
        runId: 'run_itw_seed_audit',
        ruleId: 'backup.no-offsite',
        severity: 'high',
        category: 'backup',
        title: 'Backups do not leave the server',
        detail:
          'backup.sh keeps seven archives in /var/backups/lab on the same host. BACKUP_REMOTE is empty, so a disk or server loss destroys both data and backups.',
        remediation:
          'Set BACKUP_REMOTE to an rsync target on the NAS (for example backup@nas:/backups/lab) or add a restic repository in a separate failure domain.',
        nodeId: 'node_itw_backup',
        resource: 'nightly-backup',
        evidenceJson: JSON.stringify({ destination: '/var/backups/lab', backupRemote: '' }),
      },
      {
        id: 'finding_itw_2',
        runId: 'run_itw_seed_audit',
        ruleId: 'compose.latest-tag',
        severity: 'medium',
        category: 'reliability',
        title: 'Gitea image tag is not pinned',
        detail: 'gitea uses gitea/gitea:latest, so a restart can silently pull a different release.',
        remediation:
          'Pin a version tag (for example gitea/gitea:1.24) and update it deliberately, then run the theme build for the new version.',
        nodeId: 'node_itw_gitea',
        resource: 'gitea',
        evidenceJson: JSON.stringify({ image: 'gitea/gitea:latest' }),
      },
      {
        id: 'finding_itw_3',
        runId: 'run_itw_seed_audit',
        ruleId: 'compose.no-healthcheck',
        severity: 'medium',
        category: 'reliability',
        title: 'Several containers have no health check',
        detail:
          'Gitea, Uptime Kuma, Portainer and Verdaccio cannot report container health, so routing and restart decisions depend only on process state.',
        remediation:
          'Add a CMD-SHELL health check in the inspector (Gitea has /api/healthz, Kuma /, Portainer /api/system/status, Verdaccio /-/ping).',
        nodeId: 'node_itw_gitea',
        resource: 'gitea',
        evidenceJson: JSON.stringify({ services: ['gitea', 'uptime-kuma', 'portainer', 'verdaccio'] }),
      },
      {
        id: 'finding_itw_4',
        runId: 'run_itw_seed_audit',
        ruleId: 'audit.no-logging',
        severity: 'medium',
        category: 'operations',
        title: 'No central log aggregation',
        detail:
          'Coolify, Gitea, Kuma and the deployed apps run without a log aggregation component; incident debugging means opening each container separately.',
        remediation:
          'Add a Loki component and ship container logs to it, then expose it through Grafana or a tunnel-only UI.',
        resource: 'platform',
        evidenceJson: JSON.stringify({ services: 7, logging: null }),
      },
      {
        id: 'finding_itw_5',
        runId: 'run_itw_seed_audit',
        ruleId: 'compose.single-replica',
        severity: 'low',
        category: 'reliability',
        title: 'Single replicas for Gitea and Coolify',
        detail:
          'Both platform entry points run one container. A host reboot or image update during working hours interrupts Git and deployments.',
        remediation:
          'Accept the maintenance window or move the platform to a highly available setup; at minimum announce updates and keep a tested backup.',
        nodeId: 'node_itw_gitea',
        resource: 'gitea',
        evidenceJson: JSON.stringify({ replicas: 1 }),
      },
      {
        id: 'finding_itw_6',
        runId: 'run_itw_seed_audit',
        ruleId: 'backup.restore-untested',
        severity: 'low',
        category: 'backup',
        title: 'Restore procedure has not been drilled',
        detail:
          'The backup script archives /data and dumps the Coolify database, but no restore run is recorded for the last 30 days.',
        remediation:
          'Restore the latest archive to a scratch host, start Gitea and Coolify, and document the procedure in the runbook.',
        nodeId: 'node_itw_backup',
        resource: 'nightly-backup',
        evidenceJson: JSON.stringify({ lastRestore: null }),
      },
      {
        id: 'finding_itw_7',
        runId: 'run_itw_seed_audit',
        ruleId: 'audit.orphan-component',
        severity: 'info',
        category: 'operations',
        title: 'Optional tools are not wired into a workflow',
        detail:
          'Portainer and the infrastructure diagram are connected to the data disk but not to the monitoring or deployment flows.',
        remediation:
          'Keep them tunnel-only and document them in the runbook, or remove them if the team no longer uses them.',
        nodeId: 'node_itw_portainer',
        resource: 'portainer',
        evidenceJson: JSON.stringify({ optional: ['portainer', 'infra-viz'] }),
      },
    ])
    .run();

  db.insert(backupRuns)
    .values([
      {
        id: 'backup_itw_1',
        projectId: ITWORKS_PROJECT_ID,
        nodeId: 'node_itw_backup',
        provider: 'rsync',
        status: 'success',
        bytes: 2_147_483_648,
        durationMs: 184_000,
        message: 'Archived /data to /var/backups/lab/itwrepo-20261127-0300 (Coolify DB dumped first).',
        createdAt: BACKUP_AT,
      },
      {
        id: 'backup_itw_2',
        projectId: ITWORKS_PROJECT_ID,
        nodeId: 'node_itw_backup',
        provider: 'rsync',
        status: 'success',
        bytes: 2_120_000_000,
        durationMs: 176_000,
        message: 'Archived /data to /var/backups/lab/itwrepo-20261126-0300.',
        createdAt: new Date('2026-11-26T03:00:00.000Z'),
      },
      {
        id: 'backup_itw_3',
        projectId: ITWORKS_PROJECT_ID,
        nodeId: 'node_itw_backup',
        provider: 'rsync',
        status: 'success',
        bytes: 2_090_000_000,
        durationMs: 171_000,
        message: 'Archived /data to /var/backups/lab/itwrepo-20261125-0300 (offsite copy skipped: BACKUP_REMOTE empty).',
        createdAt: new Date('2026-11-25T03:00:00.000Z'),
      },
    ])
    .run();

  return true;
}
