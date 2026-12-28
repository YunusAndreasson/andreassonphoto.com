// What may ship: one Worker, in one of two shapes. scripts/ship.mjs asks before
// it does anything, and tests/ship.test.ts holds this to its refusals.
import { bindings } from 'cf/config';

export const CONFIG = 'cloudflare.config.ts';
// Constants, never arguments: the one Worker this site may replace, and the one
// domain it may serve.
export const WORKER = 'andreassonphoto-site';
export const DOMAIN = 'andreassonphoto.com';
// The rest of the config, exactly. The code can reach this site's files and the one
// dataset that the count goes to, and answers only what isn't a file:
// `runWorkerFirst` would put it in front of files, and `notFoundHandling` would have
// a missing /_astro/ file kept for a year.
const FIXED = {
  entrypoint: './src/worker.ts',
  assets: { htmlHandling: 'auto-trailing-slash' },
  env: {
    ASSETS: bindings.assets(),
    SEARCH_COUNTS: bindings.analyticsEngineDataset({ name: 'andreassonphoto_search_counts' }),
  },
};

// Routes, logs and other Workers all come in as further keys.
const KNOWN = ['name', 'compatibilityDate', 'domains', 'workersDev', 'previewUrls', ...Object.keys(FIXED)];

const isPlain = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && typeof value.then !== 'function';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * 'beside': on workers.dev alone, while something else serves the domain.
 * 'live': on the domain alone. Throws for every other config.
 *
 * @param {any} config
 * @returns {'beside' | 'live'}
 */
export function shapeOf(config) {
  // A function could answer cf with another name or domain than it answers here.
  if (!isPlain(config) || !isPlain(config.worker)) {
    throw new Error(`${CONFIG} must export one plain object with a plain \`worker\`, never a function or a promise.`);
  }
  const { worker } = config;
  if (worker.name !== WORKER) throw new Error(`${CONFIG} names "${worker.name}". Only ${WORKER} may ship from here.`);
  const extra = [
    ...Object.keys(config).filter((key) => key !== 'worker'),
    ...Object.keys(worker).filter((key) => !KNOWN.includes(key)),
  ];
  if (extra.length > 0) {
    throw new Error(`${CONFIG} also sets ${extra.join(', ')}. Decide first, then allow it in scripts/ship-config.mjs.`);
  }
  for (const [key, value] of Object.entries(FIXED)) {
    if (!same(worker[key], value)) {
      throw new Error(`${CONFIG} must have ${key} ${JSON.stringify(value)}, not ${JSON.stringify(worker[key])}.`);
    }
  }
  const place = [worker.domains ?? [], worker.workersDev, worker.previewUrls];
  if (same(place, [[], true, false])) return 'beside';
  if (same(place, [[DOMAIN], false, false])) return 'live';
  throw new Error(
    `${CONFIG} must have either no domain and workersDev true, or exactly ${DOMAIN} and workersDev false, with previewUrls false in both. It has domains ${JSON.stringify(worker.domains ?? [])}, workersDev ${worker.workersDev} and previewUrls ${worker.previewUrls}.`,
  );
}

/**
 * wrangler.config.ts can only say that dist/ is what ships with the Worker.
 *
 * @param {any} config
 */
export function checkBuildConfig(config) {
  if (!same(config, { assetsDirectory: './dist', types: { generate: false } })) {
    throw new Error('wrangler.config.ts may only set assetsDirectory to ./dist and turn types.generate off.');
  }
}
