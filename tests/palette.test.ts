import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('src/styles/global.css');

type RGB = [number, number, number]; // 0–255

// The tokens as global.css writes them: a hex, or an oklch() in the one hue.
function tokens(block: string) {
  const hue = Number(css.match(/--hue: ([\d.]+);/)![1]) * (Math.PI / 180);
  return (name: string): RGB => {
    const value = block.match(new RegExp(`${name}: ([^;]+);`))![1];
    if (value.startsWith('#')) return hex(value);
    const [, L, C] = value.match(/^oklch\(([\d.]+) ([\d.]+) var\(--hue\)\)$/)!.map(Number);
    return oklch(L, C, hue);
  };
}

const hex = (value: string) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as RGB;
const toHex = (rgb: RGB) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;

function oklch(L: number, C: number, hue: number): RGB {
  const a = C * Math.cos(hue);
  const b = C * Math.sin(hue);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))) as RGB;
}

function contrast(...pair: [RGB, RGB]) {
  const [light, dark] = pair.map((rgb) => {
    const [r, g, b] = rgb.map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }).sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

function readable(what: string, ink: RGB, ground: RGB, least: number) {
  const ratio = contrast(ink, ground);
  assert.ok(ratio >= least, `${what} on ${toHex(ground)} is ${ratio.toFixed(2)}:1, and needs ${least}:1`);
}

const lit = (wall: RGB) => wall.map((c) => c + 8) as RGB;
const mix = (over: RGB, under: RGB, alpha: number) => over.map((c, i) => c * alpha + under[i] * (1 - alpha)) as RGB;

const room = tokens(css.slice(css.indexOf('\n:root {'), css.indexOf('@supports')));
const more = tokens(css.slice(css.indexOf('@media (prefers-contrast: more)'), css.indexOf('@media print')));
const wall = room('--wall-bg');

test('every ink is readable on the wall and under its light', () => {
  for (const ground of [wall, lit(wall)]) {
    readable('--prose-ink', room('--prose-ink'), ground, 6);
    readable('--ink', room('--ink'), ground, 4.5);
    // The margin's large figures (a mix, so near enough in sRGB).
    readable('--ink-faint', mix(room('--ink'), wall, 0.75).map(Math.round) as RGB, ground, 3);
  }
  for (const ground of [more('--wall-bg'), lit(more('--wall-bg'))]) {
    readable('--prose-ink, more contrast,', more('--prose-ink'), ground, 7);
    readable('--ink, more contrast,', more('--ink'), ground, 7);
  }
});

test('the navigation is readable over a pure white print', () => {
  // 66% shade where the letters stand; a link at rest is at 92% strength.
  const shaded = mix(room('--shade'), [255, 255, 255], 0.66).map(Math.round) as RGB;
  readable('a link at rest', mix(room('--prose-ink'), shaded, 0.92), shaded, 4.5);
});

test('every colour in the styles is the wall’s paint, or pure black or white', () => {
  const colour = /#[\da-f]{3,8}\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\((?!from )[^)]*|\b[a-z]*gr[ae]y\b/gi;
  const paint = /var\(--hue$|^rgb\(0 0 0\b|^#(?:000|fff){1,2}$/;
  const given = /^\s*(?:--wall-bg|--edge|initial-value):/; // the paint itself, and the viewer's stand-ins for a print
  const loose = globSync('src/**/*.{css,astro}').flatMap((file) => {
    const source = file.endsWith('.css') ? read(file) : (read(file).match(/<style[^]*?<\/style>/g) ?? []).join('\n');
    return source.replace(/\/\*[^]*?\*\//g, '').split('\n')
      .filter((line) => !given.test(line) && line.match(colour)?.some((tone) => !paint.test(tone)))
      .map((line) => `${file}: ${line.trim()}`);
  });
  assert.deepEqual(loose, []);
});

test('tones written outside the stylesheet are the same paint', () => {
  const [ground, glow, ink] = [wall, lit(wall), room('--ink')].map(toHex);
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.background_color, ground);
  assert.equal(manifest.theme_color, glow);
  assert.match(read('src/layouts/BaseLayout.astro'), new RegExp(`name="theme-color" content="${glow}"`));
  assert.ok(read('scripts/make-og.mjs').includes(`linear-gradient(180deg, ${glow} 0%, ${ground}`));
  for (const file of ['public/favicon.svg', 'scripts/make-icons.mjs']) {
    assert.ok(read(file).includes(ground) && read(file).includes(ink), file);
  }
});
