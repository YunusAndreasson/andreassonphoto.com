import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewerSizes, widthsFor } from '../src/utils/layout.ts';

test('wall and viewer share a strictly increasing set ending at the source width', () => {
  for (const [slot, source] of [[283, 1012], [300, 2400], [1120, 1920], [480, 320]]) {
    const widths = widthsFor(slot, source);
    assert.equal(widths.at(-1), source);
    assert.ok(widths.every((w, i) => Number.isInteger(w) && w > (widths[i - 1] ?? 0)));
  }
});

test('nearby wall and phone sizes share one image without losing the full print', () => {
  assert.deepEqual(widthsFor(390, 2400), [390, 585, 780, 1170, 2400]);
});

test('viewer fits a portrait to the dynamic viewport and caps it at source size', () => {
  const sizes = viewerSizes(2 / 3, 1000);
  assert.match(sizes, /min\(100vw - 0px, \(100dvh - 20dvh\) \* 0\.667, 1000px\)/);
  assert.ok(sizes.endsWith('min(100vw - 8rem, (100dvh - 8rem) * 0.667, 1000px)'));
});
