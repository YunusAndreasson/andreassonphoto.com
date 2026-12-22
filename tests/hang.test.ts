import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HANG } from '../src/content/gallery/hang.ts';
import { CONTENT_W, GAP, hangRow } from '../src/utils/layout.ts';

test('every print hangs exactly once', () => {
  const prints = JSON.parse(readFileSync('src/content/gallery/images.json', 'utf8')) as { id: string }[];
  const hung = HANG.flat(3);
  assert.deepEqual([...hung].sort(), prints.map(({ id }) => id).sort());
});

test('a row fills the wall and all its columns end level', () => {
  const rows = [[[2.4]], [[0.67], [1.5]], [[2.44, 3.15], [0.38]], [[1], [1.5, 1.5]], [[1.76, 1.5], [0.8, 1], [0.5]]];
  for (const columns of rows) {
    const row = hangRow(columns);
    const across = row.reduce((sum, { width }) => sum + width, (columns.length - 1) * GAP);
    assert.ok(Math.abs(across - CONTENT_W) < 0.01);
    const heights = columns.map((ars, i) =>
      ars.reduce((sum, ar) => sum + row[i].width / ar, (ars.length - 1) * GAP));
    for (const h of heights) assert.ok(Math.abs(h - heights[0]) < 0.01);
  }
});
