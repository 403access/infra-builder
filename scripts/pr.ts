/**
 * Creates and merges GitHub pull requests using the token already stored by
 * Git Credential Manager. Keeps the roadmap's "one PR per phase" workflow
 * reproducible without requiring the gh CLI.
 *
 * Usage:
 *   bun run scripts/pr.ts create --head feat/02-builder --base main \
 *     --title "feat: visual builder" --body-file .github/pr/02-builder.md
 *   bun run scripts/pr.ts merge --number 2 --method merge
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const GITHUB_API = 'https://api.github.com';

interface GitHubUser {
  login: string;
}

function getToken(): string {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  const output = execFileSync('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
  });
  const match = output.match(/^password=(.+)$/m);
  if (!match?.[1]) throw new Error('No GitHub token found in Git Credential Manager.');
  return match[1].trim();
}

function getRepo(): { owner: string; repo: string } {
  if (process.env.GITHUB_REPOSITORY) {
    const [owner, repo] = process.env.GITHUB_REPOSITORY.split('/');
    if (owner && repo) return { owner, repo };
  }
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
  const match = remote.match(/github\.com[:/]([^/]+)\/([^/.]+)(?:\.git)?$/);
  if (!match?.[1] || !match[2]) throw new Error(`Cannot parse GitHub remote: ${remote}`);
  return { owner: match[1], repo: match[2] };
}

function parseFlags(args: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg?.startsWith('--')) continue;
    const key = arg.slice(2);
    const value = args[index + 1];
    if (value && !value.startsWith('--')) {
      flags[key] = value;
      index += 1;
    } else {
      flags[key] = 'true';
    }
  }
  return flags;
}

async function api<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      authorization: `token ${token}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'infra-builder-pr-bot',
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status}: ${body}`);
  }
  return body ? (JSON.parse(body) as T) : (undefined as T);
}

const [command, ...rest] = process.argv.slice(2);
const flags = parseFlags(rest);
const token = getToken();
const { owner, repo } = getRepo();

if (command === 'create') {
  const head = flags.head;
  const base = flags.base ?? 'main';
  const title = flags.title;
  if (!head || !title) throw new Error('create requires --head and --title');
  const body = flags['body-file'] ? readFileSync(flags['body-file'], 'utf8') : (flags.body ?? '');
  const user = await api<GitHubUser>(token, '/user');
  let result: { number: number; html_url: string; title: string } | undefined;
  try {
    result = await api(token, `/repos/${owner}/${repo}/pulls`, {
      method: 'POST',
      body: JSON.stringify({ head: `${user.login}:${head}`, base, title, body }),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('A pull request already exists')) {
      const existing = await api<{ number: number; html_url: string; title: string }[]>(
        token,
        `/repos/${owner}/${repo}/pulls?head=${user.login}:${head}&state=open`,
      );
      result = existing[0];
    } else {
      throw error;
    }
  }
  if (!result) throw new Error('Pull request could not be created.');
  console.log(`PR #${result.number}: ${result.title}`);
  console.log(result.html_url);
} else if (command === 'merge') {
  const number = flags.number;
  if (!number) throw new Error('merge requires --number');
  const method = flags.method ?? 'merge';
  await api(token, `/repos/${owner}/${repo}/pulls/${number}/merge`, {
    method: 'PUT',
    body: JSON.stringify({
      merge_method: method,
      commit_title: flags.title,
      commit_message: flags.message,
    }),
  });
  console.log(`Merged PR #${number} with method ${method}.`);
} else {
  console.error('Usage: bun run scripts/pr.ts <create|merge> [flags]');
  process.exit(1);
}
