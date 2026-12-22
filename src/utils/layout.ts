// The wall's geometry for build-time estimates (`sizes` hints).
// The browser lays the pages out from the CSS tokens in global.css (:root
// --wall-max, --gap, and the 768px breakpoint); these mirror them, so change
// both together.

export const WALL_MAX = 1200; // --wall-max at rest: every page's box, padding included
export const GAP = 40; // a representative --gap (clamp(20px, 3vw, 56px))
export const CONTENT_W = WALL_MAX - 2 * GAP; // the wall inside its padding
export const PHONE_MAX = 768; // the breakpoint where walls become one column

const PHONE_GUTTERS = 2 * 20; // --gap on a phone, both sides
const WIDEST_CONTENT_W = 1600 - 2 * 56; // --wall-max at its largest, inside its padding

// How much bigger a print renders on the widest wall than on the resting one.
export const WIDEST_SCALE = WIDEST_CONTENT_W / CONTENT_W;

// How a row of prints fills the wall. Each column is one print or a stack, given
// by aspect ratios (width / height). Every row spans the full width and all its
// columns end level, so the wall's edges are straight from top to bottom.
//
// A column of width w stands w / ar tall, plus the gaps inside a stack. Setting
// those heights equal gives each column a share of the row (`grow`) and, where
// a neighbour spends height on a gap, a little width to make up for it
// (`gaps`, in units of --gap). The stylesheet hands both to flex, which then
// does this sum exactly at every width; `width` is its answer on the resting
// wall.
export function hangRow(columns: number[][]) {
  const most = Math.max(...columns.map((ars) => ars.length));
  const shares = columns.map((ars) => {
    const grow = 1 / ars.reduce((sum, ar) => sum + 1 / ar, 0);
    return { grow, gaps: (most - ars.length) * grow };
  });
  const spent = columns.length - 1 + shares.reduce((sum, c) => sum + c.gaps, 0);
  const unit = (CONTENT_W - spent * GAP) / shares.reduce((sum, c) => sum + c.grow, 0);
  return shares.map((c) => ({ ...c, width: c.grow * unit + c.gaps * GAP }));
}

// The `sizes` value for something `px` wide on the resting wall, following the
// wall through each of its states: a full column on a phone, a share of the
// window (with its 3vw gaps) on a small screen, its fixed width on a laptop,
// and a share of the growing wall (72vw, less its padding) on a large screen.
export function wallSizes(px: number): string {
  const share = px / CONTENT_W;
  const vw = (n: number) => `${+(share * n).toFixed(1)}vw`;
  const large = `max(${px}px, ${vw(66)})`;
  return `(width <= ${PHONE_MAX}px) calc(100vw - ${PHONE_GUTTERS}px), min(${large}, ${vw(94)}, ${Math.round(px * WIDEST_SCALE)}px)`;
}

// Every width a print can be asked for: its place on the wall at 1x, 1.5x and
// 2x, the same at 2x on the widest wall, and a whole column on a 2x or 3x phone,
// where even a print hanging narrow on the wall fills the screen. Never past
// the source. Neighbours within 15% merge upward: the browser takes the next
// size up, so one encode serves both and the build stays small.
export function widthsFor(px: number, intrinsic: number): number[] {
  const wanted = [px, px * 1.5, px * 2, px * 2 * WIDEST_SCALE, 780, 1170]
    .map((w) => Math.min(Math.round(w), intrinsic))
    .sort((a, b) => b - a);
  const kept: number[] = [];
  for (const w of wanted) if (!kept.length || w < kept.at(-1)! * 0.85) kept.push(w);
  // Include the original once for the viewer.
  if (kept[0] !== intrinsic) kept.unshift(intrinsic);
  return kept.reverse();
}

// The width a print takes in the viewer, for choosing its source: the same
// sum as .detail-img in the stylesheet, with its margins and breakpoints.
export function viewerSizes(ar: number, width: number) {
  const fit = (x: string, y: string) => `min(100vw - ${x}, (100dvh - ${y}) * ${+ar.toFixed(3)}, ${width}px)`;
  return `(height <= 500px) and (width > 768px) ${fit('8rem', '6rem')}, (height <= 500px) ${fit('0px', '6rem')}, (width <= 768px) ${fit('0px', '20dvh')}, ${fit('8rem', '8rem')}`;
}
