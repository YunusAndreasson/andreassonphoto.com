import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../src/worker.ts';

const SITE = 'https://andreassonphoto.com';
const LABEL = 'viewer/gs-andreassonphoto-se-01';
// The files, as Cloudflare answers for them. The 404 page has an address of its own.
const ASSETS = {
  fetch: async ({ method, url }: Request) => {
    if (method !== 'GET') return new Response(null, { status: 405 });
    if (new URL(url).pathname !== '/404') return new Response(null, { status: 404 });
    return new Response('the 404 page', {
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Content-Type': 'text/html', ETag: '"x"', 'X-Frame-Options': 'DENY' },
    });
  },
};

async function post(body: string, headers: Record<string, string> = {}, { site = SITE, path = '/api/engagement' } = {}) {
  const written: unknown[] = [];
  const request = new Request(site + path, {
    method: 'POST',
    headers: { Origin: site, 'Content-Length': String(body.length), ...headers },
    body,
  });
  const env = { ASSETS, SEARCH_COUNTS: { writeDataPoint: (point: unknown) => written.push(point) } };
  const answer = await worker.fetch(request, env);
  return { status: answer.status, written, headers: Object.fromEntries(answer.headers) };
}

// This is the site's only server code, and anyone can call it. The footer
// promises an anonymous count, so nothing but the fixed label is kept.
test('an opened photograph is counted by its campaign alone, and nothing else gets in', async () => {
  assert.deepEqual(await post(LABEL, { 'User-Agent': 'someone', 'CF-Connecting-IP': '192.0.2.1' }), {
    status: 204,
    written: [{ blobs: ['open', 'viewer', 'site', 'google', 'gs-andreassonphoto-se-01'] }],
    headers: {},
  });
  const refused: [string, number, string, Record<string, string>?][] = [
    ['another site', 403, LABEL, { Origin: 'https://example.com' }],
    ['a long body', 413, LABEL.padEnd(65, '0')],
    ['an unknown event', 400, 'click/gs-andreassonphoto-se-01'],
    ['text after the label', 400, `${LABEL}?email=a@b.c`],
    ['text before the label', 400, `x${LABEL}`],
  ];
  for (const [what, status, body, headers] of refused) {
    assert.deepEqual(await post(body, headers), { status, written: [], headers: {} }, what);
  }
  assert.equal((await post(LABEL, {}, { path: '/api/engagement/' })).written.length, 1, 'the slash makes no difference');
  assert.deepEqual(await post(LABEL, {}, { path: '/api/engagement/x' }), { status: 405, written: [], headers: {} });
});

test('on workers.dev the count stays out of search, as the files do', async () => {
  const { headers } = await post('x', {}, { site: 'https://andreassonphoto-site.example.workers.dev' });
  assert.deepEqual(headers, { 'x-robots-tag': 'noindex' });
});

// A missing /_astro/ file must not be kept for a year, as the files there are: it
// can be there a second later, when a new version has reached every location.
test('an address that isn’t a file is the 404 page, and nobody may keep it', async () => {
  for (const path of ['/no-such-page', '/_astro/gone.css', '/api/engagement']) {
    const answer = await worker.fetch(new Request(SITE + path), { ASSETS });
    assert.equal(answer.status, 404);
    assert.equal(await answer.text(), 'the 404 page');
    assert.deepEqual(Object.fromEntries(answer.headers), { 'cache-control': 'no-store', 'content-type': 'text/html', 'x-frame-options': 'DENY' });
  }
});
