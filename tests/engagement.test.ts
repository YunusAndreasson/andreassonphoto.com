import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequestPost } from '../functions/api/engagement.js';

const SITE = 'https://andreassonphoto.com';
const LABEL = 'viewer/gs-andreassonphoto-se-01';

async function post(body: string, headers: Record<string, string> = {}) {
  const written: unknown[] = [];
  const request = new Request(`${SITE}/api/engagement`, {
    method: 'POST',
    headers: { Origin: SITE, 'Content-Length': String(body.length), ...headers },
    body,
  });
  const env = { SEARCH_COUNTS: { writeDataPoint: (point: unknown) => written.push(point) } };
  const { status } = await onRequestPost({ request, env });
  return { status, written };
}

// The function is the site's only server code, and anyone can call it. The
// footer promises an anonymous count, so nothing but the fixed label is kept.
test('an opened photograph is counted by its campaign alone, and nothing else gets in', async () => {
  assert.deepEqual(await post(LABEL, { 'User-Agent': 'someone', 'CF-Connecting-IP': '192.0.2.1' }), {
    status: 204,
    written: [{ blobs: ['open', 'viewer', 'site', 'google', 'gs-andreassonphoto-se-01'] }],
  });
  const refused: [string, number, string, Record<string, string>?][] = [
    ['another site', 403, LABEL, { Origin: 'https://example.com' }],
    ['a long body', 413, LABEL.padEnd(65, '0')],
    ['an unknown event', 400, 'click/gs-andreassonphoto-se-01'],
    ['text after the label', 400, `${LABEL}?email=a@b.c`],
    ['text before the label', 400, `x${LABEL}`],
  ];
  for (const [what, status, body, headers] of refused) {
    assert.deepEqual(await post(body, headers), { status, written: [] }, what);
  }
});
