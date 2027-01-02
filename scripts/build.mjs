/**
 * Build runner. Produces the two folders the container runs:
 *   - public/: the web app (vite build), with build-time prerendered HTML. Everything in it is
 *     served to anyone who asks.
 *   - dist/: the compiled server that serves public/ and exposes the API. None of it is served.
 */
import './load-env.mjs';
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const binDir = fileURLToPath(new URL('../node_modules/.bin/', import.meta.url));
/** Resolves a locally-installed CLI binary (Windows uses the .cmd shim). */
const bin = (name) => `${binDir}${name}${process.platform === 'win32' ? '.cmd' : ''}`;

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: false });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

// Client-section landing pages, generated from each section.json before the frontend
// build copies src/web/public/ into public/.
run(process.execPath, ['scripts/build-sections.mjs']);

// Favicons and the social card, from the generated brand assets, likewise.
run(process.execPath, ['scripts/copy-brand-assets.mjs']);

// /style, the readable preview of the brand, filled from the brand package.
run(process.execPath, ['scripts/build-style.mjs']);

// /privacy and /terms, rendered from their markdown sources in src/web/legal/.
run(process.execPath, ['scripts/build-legal.mjs']);

// Frontend build.
run(bin('vite'), ['build']);

// Prerender build-time-known content into the emitted HTML. The web tsconfig selects
// the automatic JSX runtime so the React entries render under tsx.
run(bin('tsx'), ['--tsconfig', 'tsconfig.web.json', 'scripts/prerender.mjs']);

// Compile the server that serves the build and exposes the API. tsc leaves files it did not write,
// so dist/ is emptied first and holds only what the source compiles to.
rmSync(fileURLToPath(new URL('../dist', import.meta.url)), { recursive: true, force: true });
run(bin('tsc'), ['-p', 'tsconfig.build.json']);
