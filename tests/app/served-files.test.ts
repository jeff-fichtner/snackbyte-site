// @vitest-environment node
//
// What the site answers with a file: everything in the web build, and nothing else. The compiled
// server sits beside the web build in the image, so these hold the line between the two.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/server.js';
import {
  BUILD_TIMEOUT_MS,
  ensureBuilt,
  filesUnder,
  repoRoot,
  serverRoot,
  webRoot,
} from '../support/build.js';
import { close, listenLocally } from '../support/listen.js';

const NOT_FOUND = 'There is nothing at this address.';

let server: Server;

beforeAll(async () => {
  ensureBuilt();
  server = await listenLocally(createApp());
}, BUILD_TIMEOUT_MS);
afterAll(() => close(server));

describe('the compiled server', () => {
  it.each([
    '/server/server.js',
    '/server/server.js.map',
    '/server.js',
    '/server.js.map',
    '/dist/server.js',
    '/dist/server.js.map',
    '/..%2fdist/server.js',
    '/assets/..%2f..%2fdist/server.js',
    '/package.json',
  ])('is not served at %s', async (path) => {
    const res = await request(server).get(path);
    expect(res.status).toBe(404);
    expect(res.text).toContain(NOT_FOUND);
  });

  it('has no file that any address answers with', async () => {
    const files = filesUnder(serverRoot);
    expect(files).toContain('server.js');
    expect(files).toContain('server.js.map');
    for (const file of files) {
      for (const path of [`/${file}`, `/server/${file}`, `/dist/${file}`]) {
        expect((await request(server).get(path)).status, path).toBe(404);
      }
    }
  });
});

describe('the web build', () => {
  it('is served whole: every page and asset answers 200 with its own bytes', async () => {
    const files = filesUnder(webRoot);
    expect(files).toContain('index.html');
    expect(files.some((file) => /^assets\/.+\.js$/.test(file))).toBe(true);
    expect(files.some((file) => /^assets\/.+\.css$/.test(file))).toBe(true);
    for (const file of files) {
      const res = await request(server)
        .get(`/${file.split('/').map(encodeURIComponent).join('/')}`)
        .buffer(true)
        .parse((stream, done) => {
          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('end', () => done(null, Buffer.concat(chunks)));
        });
      expect(res.status, file).toBe(200);
      expect(readFileSync(join(webRoot, file)).equals(res.body as Buffer), file).toBe(true);
    }
  });
});

describe('the image', () => {
  let app: string;
  let running: ChildProcess;
  let origin: string;

  // The runtime stage's own COPY lines, laid out in an empty folder and started with the image's
  // command, so a folder the server needs and the image lacks fails here.
  beforeAll(async () => {
    const dockerfile = readFileSync(join(repoRoot, 'Dockerfile'), 'utf8');
    const copies = [...dockerfile.matchAll(/^COPY --from=build \/app\/(\S+) \.\/(\S+)$/gm)];
    const command = JSON.parse(/^CMD (\[.*\])$/m.exec(dockerfile)?.[1] ?? '[]') as string[];

    app = mkdtempSync(join(tmpdir(), 'site-image-'));
    for (const [, from, to] of copies) {
      cpSync(join(repoRoot, from!), join(app, to!), { recursive: true });
    }
    cpSync(join(repoRoot, 'package.json'), join(app, 'package.json'));
    symlinkSync(join(repoRoot, 'node_modules'), join(app, 'node_modules'));

    const port = await freePort();
    origin = `http://127.0.0.1:${port}`;
    running = spawn(command[0]!, command.slice(1), {
      cwd: app,
      env: { ...process.env, NODE_ENV: 'production', PORT: String(port) },
      stdio: ['ignore', 'pipe', 'inherit'],
      detached: true,
    });
    await new Promise<void>((resolve, reject) => {
      running.stdout!.on('data', (chunk: Buffer) => {
        if (chunk.toString().includes('Listening')) resolve();
      });
      running.on('error', reject);
      running.on('exit', (code) => reject(new Error(`the server stopped with code ${code}`)));
    });
  }, 30_000);

  afterAll(() => {
    // The command is npm, which runs the server as its child: stop the group, not npm alone.
    if (running?.pid && running.exitCode === null) process.kill(-running.pid, 'SIGTERM');
    if (app) rmSync(app, { recursive: true, force: true });
  });

  it('serves the pages and their assets, and not the server', async () => {
    const home = await fetch(`${origin}/`);
    expect(home.status).toBe(200);
    const asset = /(?:src|href)="(\/assets\/[^"]+)"/.exec(await home.text())?.[1];
    expect(asset).toBeDefined();
    for (const path of [asset!, '/privacy', '/terms', '/style/', '/work/playhouse-395/']) {
      expect((await fetch(origin + path)).status, path).toBe(200);
    }
    expect((await fetch(`${origin}/api/health`)).status).toBe(200);
    for (const path of ['/server/server.js', '/server.js', '/dist/server.js', '/nothing-is-here']) {
      const res = await fetch(origin + path);
      expect(res.status, path).toBe(404);
      expect(await res.text(), path).toContain(NOT_FOUND);
    }
  });
});

/** A port nothing on 127.0.0.1 holds at this moment. */
async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}
