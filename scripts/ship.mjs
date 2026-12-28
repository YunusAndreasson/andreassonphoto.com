#!/usr/bin/env node
// Publishes dist/ to the Cloudflare Worker named in cloudflare.config.ts, checks
// that the site serves exactly this build, and rolls back to the version before
// if it doesn't. `pnpm ship` builds first. CLAUDE.md, Deploy, has the steps.
//
// --dry-run  everything except the upload: cf checks the config and the files,
//            then Cloudflare's own runtime serves the Worker and dist/ on this
//            machine and the same checks run against it. Needs no login.
// --check    no upload either: asks the live domain whether it serves dist/.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkBuildConfig, CONFIG, DOMAIN, shapeOf, WORKER } from './ship-config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const bin = (name) => path.join(ROOT, 'node_modules/.bin', name);
const LIVE = `https://${DOMAIN}`;
// How cf lists each shape's address among a deploy's targets.
const TARGETS = {
  beside: new RegExp(`^https://${WORKER}\\.[a-z0-9-]+\\.workers\\.dev$`),
  live: new RegExp(`^(https://)?${DOMAIN.replace('.', '\\.')}(/?\\*?| \\(custom domain\\))$`),
};
const MODES = ['--dry-run', '--check'];

const log = (step, detail) => console.log(`[${step}] ${detail}`);
class ShipError extends Error {}
const fail = (message) => {
  throw new ShipError(message);
};
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const read = (route) => fs.readFileSync(path.join(DIST, route));

/**
 * cf's output is piped, never the terminal itself: at a terminal cf asks before
 * it replaces the DNS record that points the domain at Pages, and here nobody
 * can answer. The guard has already limited it to this site's own domain.
 */
const cf = (argv, env = {}) =>
  spawnSync(bin('cf'), argv, {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

/** Both config files as cf loads them, checked before anything uses them. */
async function guard() {
  const load = async (name) => {
    try {
      return (await import(pathToFileURL(path.join(ROOT, name)).href)).default;
    } catch (error) {
      return fail(`${name} doesn't load: ${String(error?.message ?? error).split('\n')[0]}`);
    }
  };
  const config = await load(CONFIG);
  const build = await load('wrangler.config.ts');
  let shape;
  try {
    shape = shapeOf(config);
    checkBuildConfig(build);
  } catch (error) {
    fail(error.message);
  }
  for (const name of ['index.html', '404.html', '_headers', '_redirects', 'sitemap-images.xml']) {
    if (!fs.existsSync(path.join(DIST, name))) {
      fail(`dist/${name} is missing. Run \`pnpm verify\` first, which builds dist/.`);
    }
  }
  const where = shape === 'live' ? `on ${DOMAIN} alone` : `on workers.dev, beside ${DOMAIN}`;
  log('guard', `${CONFIG} names ${WORKER}, files first, ${where}; dist/ is built`);
  return shape;
}

/**
 * CI and a fresh clone build with each print's link preview in the print's place
 * (scripts/stand-in-prints.mjs). Good enough to check, never to publish.
 */
function refuseStandIns() {
  const prints = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/content/gallery/images.json'), 'utf8'));
  const cards = new Set(
    fs.globSync('public/og/prints/*.jpg', { cwd: ROOT }).map((name) => sha(fs.readFileSync(path.join(ROOT, name)))),
  );
  const standIns = prints.filter(({ file }) =>
    cards.has(sha(fs.readFileSync(path.join(ROOT, 'src/content/gallery', file)))),
  );
  if (standIns.length > 0) {
    fail(`${standIns.length} of ${prints.length} prints are stand-ins (${standIns[0].file}). Put the photographs in photos/ and build again.`);
  }
}

/**
 * The served site against dist/. Returns what's wrong with it. `self` is the
 * origin the Worker sees itself at, when that isn't the address asked.
 */
async function check(origin, { indexable, self = origin }) {
  const problems = [];
  const expect = (ok, what) => {
    if (!ok) problems.push(what);
  };
  const get = async (route, init = {}) => {
    const res = await fetch(origin + route, { redirect: 'manual', ...init });
    const body = Buffer.from(await res.arrayBuffer());
    const header = (name) => res.headers.get(name) ?? '';
    // Every answer, redirects and the 404 included.
    const noindex = header('x-robots-tag').includes('noindex');
    expect(
      noindex !== indexable,
      indexable
        ? `${route} carries X-Robots-Tag: noindex, which keeps the live site out of search`
        : `${route} has no X-Robots-Tag: noindex, so a second copy of the site could be indexed`,
    );
    return { status: res.status, body, header };
  };
  const file = async (route, name = route) => {
    const res = await get(route);
    expect(res.status === 200, `${route} answers ${res.status}`);
    expect(sha(res.body) === sha(read(name)), `${route} is not this build's file`);
    return res;
  };

  // First, because Pages can serve the same bytes: only this redirect tells them
  // apart. Pages answers it with a 308.
  const index = await get('/index.html');
  expect(
    index.status === 307 && index.header('location') === '/',
    `/index.html answers ${index.status}, not 307, so this isn't the Worker's answer`,
  );

  const pages = fs.globSync('**/index.html', { cwd: DIST });
  while (pages.length > 0) {
    await Promise.all(
      pages.splice(0, 8).map((name) => file(`/${name.replace(/index\.html$/, '')}`, name)),
    );
  }

  const home = await get('/');
  expect(home.header('x-frame-options') === 'DENY', '/ can be framed by other sites');
  expect(home.header('strict-transport-security') !== '', '/ has no Strict-Transport-Security');

  const moved = async (from, to, status) => {
    const res = await get(from);
    expect(
      res.status === status && res.header('location') === to,
      `${from} answers ${res.status} to "${res.header('location')}", not ${status} to ${to}`,
    );
  };
  await moved('/poems?a=1', '/poems/?a=1', 308);
  const rules = fs.readFileSync(path.join(ROOT, 'public/_redirects'), 'utf8').split('\n');
  for (const rule of rules.filter((line) => line.startsWith('/'))) {
    const [from, to, status] = rule.split(/\s+/);
    await moved(from, to, Number(status));
  }

  // The second is where a 404 could be kept for a year, like the files beside it.
  for (const name of ['/no-such-page', '/_astro/no-such-file.css']) {
    const { status, body, header } = await get(name);
    expect(status === 404, `${name} answers ${status}, not 404`);
    expect(sha(body) === sha(read('404.html')), `${name} isn't this build's 404.html`);
    expect(header('cache-control') === 'no-store', `The 404 at ${name} is cached as "${header('cache-control')}", not no-store`);
  }
  for (const name of ['/_headers', '/_redirects']) {
    const res = await get(name);
    expect(res.status === 404, `${name} is served (${res.status})`);
  }

  // The count, asked only what it refuses, so that a check never counts.
  for (const [from, status] of [['https://example.com', 403], [self, 400]]) {
    const res = await get('/api/engagement', { method: 'POST', headers: { Origin: from }, body: 'check' });
    expect(res.status === status, `A bad POST to /api/engagement from ${from} answers ${res.status}, not ${status}`);
  }

  for (const name of fs.globSync('_astro/**/*.{js,css,woff2}', { cwd: DIST })) {
    const { header } = await file(`/${name}`);
    expect(header('cache-control').includes('immutable'), `/${name} isn't cached as immutable`);
  }
  const print = `/${fs.globSync('_astro/*.avif', { cwd: DIST }).sort()[0]}`;
  const { header } = await file(print);
  expect(header('content-type') === 'image/avif', `${print} is served as "${header('content-type')}", not image/avif`);
  const card = await file('/og/the-lone-tree.jpg');
  expect(
    card.header('cache-control') === 'public, max-age=2592000',
    `/og/the-lone-tree.jpg is cached as "${card.header('cache-control')}", not for 30 days`,
  );
  // On the domain, the zone's AI crawler setting puts Cloudflare's own rules before the file.
  const robots = await get('/robots.txt');
  expect(
    robots.status === 200 && robots.body.toString().endsWith(read('/robots.txt').toString()),
    "/robots.txt doesn't end with this build's file",
  );
  for (const name of ['/llms.txt', '/sitemap-index.xml', '/sitemap-0.xml', '/sitemap-images.xml']) {
    await file(name);
  }

  return problems;
}

/** A new version takes some seconds to reach every location, so this asks again until `wait` runs out. */
async function smoke(origin, { wait, ...expected }) {
  const deadline = Date.now() + wait;
  for (;;) {
    let problems;
    try {
      problems = await check(origin, expected);
    } catch (error) {
      problems = [`a request failed: ${error.message}`];
    }
    if (problems.length === 0 || Date.now() >= deadline) return problems;
    await sleep(3000);
  }
}

/** A wrong build fails on every page, so only the first few are shown. */
const list = (problems) => {
  const more = problems.length > 8 ? [`and ${problems.length - 8} more`] : [];
  return [...problems.slice(0, 8), ...more].map((problem) => `\n  ${problem}`).join('');
};

/**
 * Bundles the Worker and puts it with dist/ in .cloudflare/output, where cf
 * deploys it from. `cf deploy` alone would build with Astro, which makes no
 * Worker without Astro's Cloudflare adapter. cf-wrangler is what cf itself runs
 * in a project without a framework.
 */
function bundle() {
  const { status } = spawnSync(bin('cf-wrangler'), ['build'], { cwd: ROOT, stdio: 'inherit' });
  if (status !== 0) fail('cf-wrangler build failed.');
}

/**
 * `cf deploy`, and cf's own record of what it did, or null if it failed.
 * cf shares wrangler's deploy code and writes that record to the file this
 * variable names, but its docs don't list the variable: rehearse() proves that
 * it still works before every upload.
 */
function deploy(argv, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'andreassonphoto-ship-'));
  const output = path.join(dir, 'out.ndjson');
  try {
    const result = cf(['deploy', '--prebuilt', ...argv], {
      ...env,
      WRANGLER_OUTPUT_FILE_PATH: output,
    });
    process.stdout.write(result.stdout ?? '');
    process.stderr.write(result.stderr ?? '');
    if (result.status !== 0) return null;
    const lines = fs.existsSync(output) ? fs.readFileSync(output, 'utf8').split('\n') : [];
    const records = lines.filter(Boolean).map((line) => JSON.parse(line));
    return records.findLast((record) => record.type === 'deploy') ?? {};
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Bundles, then the deploy as a dry run, with a made-up token and an API address nobody answers on, so it can't upload even if the flag were ignored. */
function rehearse() {
  bundle();
  const plan = deploy(['--dry-run'], {
    CLOUDFLARE_API_BASE_URL: 'http://127.0.0.1:9',
    CLOUDFLARE_API_TOKEN: 'rehearsal',
    CLOUDFLARE_ACCOUNT_ID: 'rehearsal',
  });
  if (!plan) fail('cf deploy --dry-run failed.');
  if (plan.worker_name !== WORKER) {
    fail(
      `cf would deploy "${plan.worker_name}", not ${WORKER}. Look for a variable that overrides the name.`,
    );
  }
  log('rehearsal', 'cf accepts the config and the files (dry run, nothing sent)');
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** Cloudflare's runtime on this machine, asked as `host`. `cf dev` would start Astro's server instead. */
async function serve(host, ask) {
  const port = await freePort();
  const server = spawn(
    bin('wrangler'),
    [
      ...['dev', '--experimental-new-config', '--local-upstream', host],
      ...['--ip', '127.0.0.1', '--port', String(port), '--inspector-port', '0'],
      ...['--show-interactive-dev-session=false', '--log-level', 'warn'],
    ],
    {
      cwd: ROOT,
      env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
      stdio: ['ignore', 'inherit', 'inherit'],
    },
  );
  const gone = new Promise((resolve) => server.once('exit', resolve));
  try {
    const deadline = Date.now() + 60_000;
    for (;;) {
      if (server.exitCode !== null) {
        fail(`The local server exited with ${server.exitCode}.`);
      }
      try {
        await fetch(`http://127.0.0.1:${port}/robots.txt`);
        break;
      } catch {
        if (Date.now() > deadline) fail("The local server didn't answer within a minute.");
        await sleep(500);
      }
    }
    return await ask(`http://127.0.0.1:${port}`);
  } finally {
    server.kill('SIGTERM');
    await gone;
  }
}

/** Both addresses the Worker can have, whichever shape the config has now. */
async function dry() {
  rehearse();
  for (const [host, indexable] of [
    [`${WORKER}.example.workers.dev`, false],
    [DOMAIN, true],
  ]) {
    const problems = await serve(host, (origin) =>
      smoke(origin, { indexable, self: `http://${host}`, wait: 0 }),
    );
    if (problems.length > 0) fail(`As ${host}, the build isn't served right:${list(problems)}`);
    log('smoke', `as ${host}, this build is served right, ${indexable ? 'indexable' : 'noindex'}`);
  }
}

/** What's live now, to roll back to. null before the first deploy. */
function current() {
  const result = cf(['workers', 'deployments', 'list', '--worker', WORKER]);
  if (result.status !== 0) {
    if (/"code":\s*10007\b/.test(result.stdout + result.stderr)) return null;
    fail(`cf workers deployments list failed:\n${result.stderr || result.stdout}`);
  }
  // The newest deployment is the one that takes the traffic.
  const versions = JSON.parse(result.stdout).deployments?.[0]?.versions;
  const version = versions?.find((v) => v.percentage === 100)?.version_id;
  if (!version) {
    fail(
      "The live deployment isn't one version at 100%, so there's no single version to roll back to. Look in the dashboard first.",
    );
  }
  return version;
}

/** cf has no rollback command: sending all traffic to an old version is what wrangler's did. */
const rollbackCommand = (version, reason) => [
  ...['workers', 'deployments', 'create', '--worker', WORKER, '--body'],
  JSON.stringify({
    strategy: 'percentage',
    versions: [{ version_id: version, percentage: 100 }],
    annotations: { 'workers/message': reason },
  }),
];

/** True only when Cloudflare's answer names that version, alone and at 100%. The answer isn't printed: it holds the account's email. */
function rollBack(version, reason) {
  const result = cf(rollbackCommand(version, reason));
  if (result.status !== 0) {
    process.stderr.write(result.stderr ?? '');
    return false;
  }
  try {
    const { versions } = JSON.parse(result.stdout);
    return (
      versions.length === 1 && versions[0].version_id === version && versions[0].percentage === 100
    );
  } catch {
    return false;
  }
}

/** The commit, for the version's message. */
function commit() {
  const git = (...argv) =>
    spawnSync('git', argv, { cwd: ROOT, encoding: 'utf8' }).stdout?.trim() ?? '';
  const dirty = git('status', '--porcelain') === '' ? '' : ' plus uncommitted changes';
  return `${git('rev-parse', '--short=12', 'HEAD')}${dirty}: ${git('log', '-1', '--format=%s')}`;
}

async function ship(shape) {
  refuseStandIns();
  rehearse();
  const previous = current();
  // The switch needs a checked version to go back to, and a Worker that is known
  // to serve the site before the domain points at it.
  if (!previous && shape === 'live') {
    fail(`${WORKER} doesn't exist yet. Publish it beside the live site first, on workers.dev.`);
  }
  log('before', previous ? `${WORKER} serves version ${previous}` : `${WORKER} is new`);

  const message = commit().slice(0, 100);
  const deployed = deploy(['--message', message]);
  if (!deployed) {
    fail(
      `cf deploy failed, and nothing was checked. It can fail after the upload, so look at which version ${WORKER} serves before shipping again.`,
    );
  }
  if (!deployed.version_id) fail('cf deploy reported no version. Look at what is live first.');
  if (deployed.worker_name !== WORKER) {
    fail(`cf deployed "${deployed.worker_name}", not ${WORKER}.`);
  }
  const targets = deployed.targets ?? [];
  log('upload', `version ${deployed.version_id}, ${message}; at ${targets.join(', ') || 'none'}`);

  // A new Worker's first address can take minutes; a version spreads in seconds.
  const problems =
    targets.length === 1 && TARGETS[shape].test(targets[0])
      ? await smoke(shape === 'live' ? LIVE : targets[0], {
          indexable: shape === 'live',
          wait: previous ? 180_000 : 600_000,
        })
      : [`the deploy's addresses aren't the one it should have: ${targets.join(', ') || 'none'}`];
  if (problems.length === 0) {
    log('smoke', `${shape === 'live' ? LIVE : targets[0]} serves this build`);
    return;
  }

  const lines = [`The new version isn't served right:${list(problems)}`];
  if (!previous) {
    lines.push("There's no earlier version to roll back to, so it stays up, on workers.dev only.");
  } else if (rollBack(previous, `ship: smoke failed on ${deployed.version_id}`)) {
    lines.push(`Rolled ${WORKER} back to ${previous}. A rollback doesn't move the domain.`);
  } else {
    const command = rollbackCommand(previous, 'rollback by hand')
      .map((arg) => (/^[\w-]+$/.test(arg) ? arg : `'${arg}'`))
      .join(' ');
    lines.push(
      `THE ROLLBACK FAILED. ${WORKER} may still serve the failed version. Run: pnpm exec cf ${command}`,
    );
  }
  fail(lines.join('\n'));
}

const args = process.argv.slice(2);
try {
  if (args.length > 1 || args.some((arg) => !MODES.includes(arg))) {
    fail(
      `Unknown arguments: ${args.join(' ')}. The options are ${MODES.join(' or ')}; the Worker comes from ${CONFIG}.`,
    );
  }
  const shape = await guard();
  if (args[0] === '--dry-run') await dry();
  else if (args[0] === '--check') {
    const problems = await smoke(LIVE, { indexable: true, wait: 0 });
    if (problems.length > 0) fail(`${LIVE} doesn't serve this build:${list(problems)}`);
    log('smoke', `${LIVE} serves this build, from a Worker`);
  } else await ship(shape);
} catch (error) {
  if (!(error instanceof ShipError)) throw error;
  console.error(`\n${error.message}`);
  process.exit(1);
}
