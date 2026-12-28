import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const names = (path: string) => readdirSync(path).map((name) => name.replace(/\.\w+$/, ''));

// printSlug in src/utils/gallery.ts: 65_whooper_swan → whooper-swan.
const prints = (JSON.parse(readFileSync('src/content/gallery/images.json', 'utf8')) as { id: string }[])
  .map(({ id }) => id.replace(/^\d+_/, '').replaceAll('_', '-'));
const poems = [...readFileSync('src/content/poems/pieces.yaml', 'utf8').matchAll(/^- id: (\S+)$/gm)]
  .map(([, id]) => id);
const pages = names('src/pages').filter((name) => !/^(index|404|\[)/.test(name));

// Cloudflare Pages follows a redirect even where a page exists, so a work that
// takes back an old address would be out of reach, with nothing failing.
test('every address leads to one page, and a redirect only from one that is gone', () => {
  const taken = [...pages, ...names('functions'), ...names('public')];
  assert.deepEqual(prints.filter((slug, i) => taken.includes(slug) || prints.indexOf(slug) !== i), []);

  const live = new Set(['/', ...[...pages, ...prints, ...poems.map((id) => `poems/${id}`)].map((path) => `/${path}/`)]);
  const rules = readFileSync('public/_redirects', 'utf8').split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => line.trim().split(/\s+/));
  assert.ok(rules.length > 0);
  assert.deepEqual(rules.filter(([from]) => live.has(from.replace(/\/*$/, '/'))), [], 'redirects that hide a page');
  assert.deepEqual(rules.filter(([, to]) => !live.has(to)), [], 'redirects to no page');
});

test('every print and poem has the link preview its page names', () => {
  const cards = [...prints.map((slug) => `prints/${slug}`), ...poems.map((id) => `poems/${id}`)];
  assert.deepEqual(cards.filter((card) => !existsSync(`public/og/${card}.jpg`)), []);
});
