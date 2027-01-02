# snackbyte-site

Vite + React + TypeScript app, deployed to Google Cloud Run.

## Develop

This app runs on Node 24 (see `.nvmrc`); confirm `node --version` prints `v24.x`
(`nvm use` switches to it in an interactive shell).

```bash
node --version   # expect v24.x
npm install
npm run dev      # dev server at the URL Vite prints
```

The local environment is the committed `.env`, which documents every variable. It is
plain config with no secret, so `npm run dev` needs no `op run` (see
[App secrets](#app-secrets)).

## Scripts

```bash
npm run dev          # dev server
npm run build        # build the web app into public/ and the server into dist/
npm run start        # run the built server
npm run lint         # ESLint
npm run format       # Prettier (write)
npm run typecheck    # tsc, frontend + backend
npm test             # Vitest
npm run check:env    # tracked env files hold only declared config and op:// references
npm run check:all    # format check + lint + typecheck + check:env + test
```

## App secrets

The site has none today: every variable in the committed `.env` is plain config,
listed on the file's `# config:` line. `npm run check:env` (part of `check:all`) fails
if a tracked env file holds a raw value for any other key, so a secret pasted into
`.env` never gets past the gate. It names the file, line and key, never the value.

If a secret is ever needed, it lives in 1Password: vault `app-secrets`, item
`snackbyte-site.local`, one field named after the variable. `.env` holds only its
reference (`KEY=op://app-secrets/snackbyte-site.local/KEY`), and the dev server runs as
`op run --env-file=.env -- npm run dev`. Started without `op run`, the dev and build
scripts stop at startup and name the unresolved variable.

Production and staging never read an env file. The server does not load `.env` (only
the dev and build scripts do), `.dockerignore` keeps every `.env*` out of the image
build, and the image's runtime stage copies only `dist/` and `public/`. The Cloud Run
services run on the environment `cloudbuild.yaml` sets at deploy.

## Rendering

Runtime-driven views render on the client. Where content is known at build time, it can be
prerendered to real HTML so those pages ship as markup rather than an empty shell.

Prerendering runs at **build** time, not in dev — so in `npm run dev` the page is the
empty shell (`<div id="root"></div>`) that React mounts into. Run `npm run build` to see
the prerendered markup.

## CI

A GitHub Action (`.github/workflows/ci-cd.yml`) gates pull requests and, on each push, runs
the checks and **derives a version tag from git history** — `dev` → `vX.Y.Z-dev` (staging),
`main` → `vX.Y.Z` (production). The PATCH is not stored in `package.json` (which holds only
`MAJOR.MINOR`); CI creates and pushes the **tag only**, never a commit. The tag is the deploy
signal.

**One-time setup, before the first push:** enable
**Settings → Actions → General → Workflow permissions → "Read and write permissions"** (so CI
can push the tag), and set branch protection requiring the `validate (merge gate)` check. The
first push tags on success; without write permission the checks pass but the tag step 403s.
See [DEPLOY.md](DEPLOY.md) for the full versioning + CI/deploy model.

## Deploy

There is one deploy path: **`cloudbuild.yaml`**, which builds the image and deploys it to Cloud
Run behind the shared load balancer. There is no manual deploy script — see
[DEPLOY.md](DEPLOY.md) for the `gcloud builds submit` command that runs the same build by hand.

Idle cost is near zero — Cloud Run scales to zero and bills only while handling a request.

## Version

The app reports its version at `/api/version` and (in non-prod) a small on-page chip. The
server endpoint reads `APP_VERSION` / `BUILD_GIT_COMMIT` / `BUILD_DATE` from **runtime
environment variables** — the deploy sets these, so a deployed release reports
its true `vX.Y.Z` / commit / date at `/api/version`. Built and run locally (no deploy
env), it self-reports `0.0.0-dev` / `commit: dev` / `environment: development` — that's
expected, not a bug. (The frontend chip's version comes from `package.json` at build
time; its commit/date are populated only if the build passes them as Docker build-args —
see [DEPLOY.md](DEPLOY.md).)

## How work reaches main

This repository is governed by its constitution — read it first:
`.specify/memory/constitution.md`. It binds the owner's global rules and
`snackbyte-base`'s constitution by reference rather than restating them.

The short version:

- **The site renders the brand; it does not own it.** Colour, type, spacing, the marks
  and the voice come from `@snackbyte/brand`. Never write a brand value here.
- **Derived, never hand-cut.** Favicons, the link-preview card and each client section's
  landing page are generated at build. Fix the generator, not the output.
- **Nothing is linked that is not finished.** Client sections are never linked from the
  homepage; pages shared deliberately are `noindex` and reached by URL.
- **Proven in the built thing.** A change is not done when it compiles: the production
  build is served by the real server, every route it touches is requested, and the page
  is read in both themes and at phone width.
- **Pinned, linted, type-safe, tested.** Node 24 LTS, TypeScript throughout, and
  `npm run check:all` green on every change.

A unit of work is a branch with a pull request as its handle, reviewed before it merges.
