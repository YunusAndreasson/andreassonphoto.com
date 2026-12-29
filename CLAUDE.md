# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Photography portfolio site (andreassonphoto.com). **Astro 7 static site** (SSG),
served by a **Cloudflare Worker**. Photos live in `photos/`,
which is outside git (`.gitignore`), organized by quality tier
(`tier1_masterpiece_10` … `tier9_decent_6`, plus `gallery_bw`, which
`src/assets/gallery_bw` links to); site source in `src/` (content collections
defined in `src/content.config.ts`). Without the photos (a fresh clone, CI),
`pnpm stand-ins` fills each missing print with its link preview so the build
runs; it never overwrites a file that exists.

Shared UI tokens, type roles, component states and responsive rules live in
`src/styles/global.css`. Identity and navigation live in `src/utils/site.ts`;
fullscreen transforms live in `src/utils/gallery.ts`. Where each print hangs, and
why, is one list, `src/content/gallery/hang.ts`: rooms of rows, where a bracketed
pair is a stack. Look at the rendered wall, desktop and phone, after changing it.
Use the existing warm grey wall, Garamond faces and restrained spacing
consistently.

Every tone derives from `--hue` and `--wall-bg`, and the wall and ink are
repeated in the favicon, manifest, `theme-color` and the icon and card scripts.
`tests/palette.test.ts` holds all of it. The viewer takes its shade from each
print's `edgeColor` in `images.json` (the mean tone along its border), so
recompute that when a print is replaced.

Cloudflare Web Analytics (cookieless, no personal data) is the one
third-party script: a single beacon tag in `src/layouts/BaseLayout.astro`,
persisted across `<ClientRouter />` navigations. Disclosed by one quiet `.footer-note` line
in the footer; keep it that low-key. The only server code is
`src/worker.ts`. It runs only for addresses that aren't files, and does two
things: at `/api/engagement` it counts the first print opened by a visitor from
an ad on `/photographs/<country>/`, and it answers 404s so that no browser keeps
one.

## Commands

```bash
pnpm dev       # Start Astro dev server (read its output for the port; 4321 may be taken)
pnpm build     # refresh /code screenshots + astro build + scripts/prune-orphan-images.mjs
pnpm check     # astro check
pnpm deadcode  # knip: files, exports, types and packages nothing uses
pnpm test      # node --test tests/
pnpm preview   # Preview the built site locally
pnpm verify    # check + deadcode + test + build (full check — run before finishing)
pnpm stand-ins # Stand-in prints for a tree without photos/
pnpm ship:dry  # After a build: publishing without the upload (see Deploy)
pnpm ship      # verify, then publish. Ask first
```

## Deploy

`pnpm ship` is the only way to publish: never run `cf deploy` or
`wrangler deploy` yourself. It runs `pnpm verify`, then `scripts/ship.mjs`:

1. **Guard** (`scripts/ship-config.mjs`, held to its refusals by
   `tests/ship.test.ts`): `cloudflare.config.ts` names the Worker
   `andreassonphoto-site`, sets nothing the guard doesn't know, and has one of
   two shapes. *Beside* is on workers.dev with no domain, for checking the
   Worker while something else serves the site. *Live* is on andreassonphoto.com
   alone. Publishing the live shape moves the domain to the Worker, even from a
   DNS record that points elsewhere. Stand-in prints are refused.
2. **Rehearsal** with `cf deploy --dry-run`, which can't reach Cloudflare, then
   the upload.
3. **Check** of the served site: every page, script, stylesheet and font is this
   build's, plus the 404s, every redirect, caching, security headers, and that
   the count refuses what it should. Nothing is counted. Every answer on
   workers.dev says `noindex`, and none on the domain does.
4. **Roll back** to the version before if the check fails.

- `pnpm ship:dry` after a build is all of that without the upload, against
  Cloudflare's runtime on this machine. It needs no login, works on stand-ins,
  and CI runs it after `pnpm verify`. `pnpm ship:check` asks andreassonphoto.com
  whether it serves the build in `dist/` from the Worker, and changes nothing.
- Auth: `cf auth login` once. `wrangler` stays installed because `cf` bundles
  the Worker with it, and because `cf dev` starts Astro's server in an Astro
  project. How the Worker is built is in `wrangler.config.ts`.
- Headers live in `public/_headers`, redirects from old addresses in
  `public/_redirects`. The build adds `/poems` → `/poems/` as a permanent
  redirect, one line per page (`scripts/page-redirects.mjs`), because Workers
  would answer with a temporary one.
- Publishing is from this machine: CI has no photographs and no credentials.
- www.andreassonphoto.com is redirected by a rule on the zone, not by this repo.

## Open source

The repository is public. MIT covers the code; the photographs, poems and marks
are all rights reserved ([NOTICE.md](NOTICE.md)).

- New photographs and writing fall under that notice. Anything by someone else
  needs a licence that lets it be redistributed here, and a line in NOTICE.md.
- Dependabot opens grouped pull requests weekly. `.github/dependabot.yml` holds
  TypeScript back until `astro check` supports its native compiler. A merge
  deploys nothing; `pnpm ship` does.
