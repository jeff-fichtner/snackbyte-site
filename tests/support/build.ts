import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
/** The built web app: the one folder the server answers files from. */
export const webRoot = join(repoRoot, 'public');
/** The compiled server, which no address answers with. */
export const serverRoot = join(repoRoot, 'dist');

// What the tests read from a build. One that lacks any of these predates it; build again.
const EXPECTED = [
  join(webRoot, 'index.html'),
  join(webRoot, '404.html'),
  join(webRoot, 'privacy/index.html'),
  join(serverRoot, 'server.js'),
];

/** How long a hook that calls `ensureBuilt` may take: a whole build, on a busy machine. */
export const BUILD_TIMEOUT_MS = 120_000;

/** Builds the app unless a complete build is already there. */
export function ensureBuilt(): void {
  if (EXPECTED.every((file) => existsSync(file))) return;
  execFileSync('node', ['scripts/build.mjs'], { cwd: repoRoot, stdio: 'ignore' });
}

/** Every file under `dir`, as paths relative to it with forward slashes. */
export function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
}
