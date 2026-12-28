import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindings, triggers } from 'cf/config';
import shipped from '../cloudflare.config.ts';
import { checkBuildConfig, shapeOf } from '../scripts/ship-config.mjs';
import build from '../wrangler.config.ts';

const beside = { ...shipped.worker, domains: undefined, workersDev: true };
const live = { ...beside, domains: ['andreassonphoto.com'], workersDev: false };

// The guard is all that stands between a changed config and the wrong Worker, or
// the live domain moving early, so every way past it that we know of is here.
test('only this site’s Worker may be published, in one of two shapes', () => {
  assert.ok(['beside', 'live'].includes(shapeOf(shipped)));
  assert.equal(shapeOf({ worker: beside }), 'beside');
  assert.equal(shapeOf({ worker: live }), 'live');

  const refused: [string, unknown, RegExp][] = [
    ['another Worker', { worker: { ...beside, name: 'openarabic-site' } }, /Only andreassonphoto-site/],
    ['a function', () => ({ worker: beside }), /never a function/],
    ['a function as the Worker', { worker: () => beside }, /never a function/],
    ['a promise', Promise.resolve({ worker: beside }), /never a function or a promise/],
    ['the live shape without its domain', { worker: { ...live, domains: [] } }, /exactly andreassonphoto/],
    ['the live shape with no domains key', { worker: { ...live, domains: undefined } }, /exactly andreassonphoto/],
    ['a second domain', { worker: { ...live, domains: ['andreassonphoto.com', 'www.andreassonphoto.com'] } }, /exactly andreassonphoto/],
    ['another domain', { worker: { ...live, domains: ['openarabic.io'] } }, /exactly andreassonphoto/],
    ['the domain with previews on it', { worker: { ...live, domains: [{ hostname: 'andreassonphoto.com', previews: true }] } }, /exactly andreassonphoto/],
    ['the domain and workers.dev', { worker: { ...live, workersDev: true } }, /exactly andreassonphoto/],
    ['workers.dev left to its default', { worker: { ...beside, workersDev: undefined } }, /exactly andreassonphoto/],
    ['preview addresses', { worker: { ...beside, previewUrls: true } }, /previewUrls/],
    ['a route', { worker: { ...beside, triggers: [triggers.fetch({ pattern: 'andreassonphoto.com/*' })] } }, /also sets triggers/],
    ['a log of requests', { worker: { ...beside, observability: { enabled: true } } }, /also sets observability/],
    ['other code', { worker: { ...beside, entrypoint: './src/other.ts' } }, /must have entrypoint/],
    ['code in front of the files', { worker: { ...beside, assets: { ...beside.assets, runWorkerFirst: true } } }, /must have assets/],
    ['404s that may be kept', { worker: { ...beside, assets: { ...beside.assets, notFoundHandling: '404-page' } } }, /must have assets/],
    ['another dataset', { worker: { ...beside, env: { ...beside.env, SEARCH_COUNTS: bindings.analyticsEngineDataset({ name: 'openarabic_site_counts' }) } } }, /must have env/],
    ['no dataset', { worker: { ...beside, env: { ASSETS: bindings.assets() } } }, /must have env/],
    ['another account', { worker: beside, accountId: 'x' }, /also sets accountId/],
  ];
  for (const [what, config, why] of refused) assert.throws(() => shapeOf(config), why, what);
});

test('nothing but dist/ ships with the Worker', () => {
  checkBuildConfig(build);
  assert.throws(() => checkBuildConfig({ ...build, assetsDirectory: './photos' }), /assetsDirectory/);
  assert.throws(() => checkBuildConfig(() => build), /assetsDirectory/);
});
