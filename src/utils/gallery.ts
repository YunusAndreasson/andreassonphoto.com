import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import type { CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { HANG } from '../content/gallery/hang';

// Single source of truth: inferred from the gallery collection schema
// (src/content.config.ts).
export type GalleryImage = CollectionEntry<'gallery'>['data'];

// The wall as it hangs (src/content/gallery/hang.ts): rooms of rows of columns,
// a column being one print or a stack of two.
export async function getRooms(): Promise<GalleryImage[][][][]> {
  const waiting = new Map((await getCollection('gallery')).map(({ data }) => [data.id, data]));
  const take = (id: string) => {
    const image = waiting.get(id);
    if (!image) throw new Error(`Gallery: "${id}" in hang.ts hangs twice or is not in images.json.`);
    waiting.delete(id);
    return image;
  };
  const rooms = HANG.map((room) => room.map((row) => row.map((column) => [column].flat().map(take))));
  if (waiting.size) throw new Error(`Gallery: not hung in hang.ts: ${[...waiting.keys()].join(', ')}.`);
  return rooms;
}

// The same prints as one sequence, for the print pages and the image sitemap.
export const getGalleryImages = async () => (await getRooms()).flat(3);

// A print's address: 65_whooper_swan → /whooper-swan/, the wall opened on it.
export const printSlug = (id: string) => id.replace(/^\d+_/, '').replaceAll('_', '-');

// The second line of a print's label: "Halland, 2021", "Halland", "2021",
// or nothing. The viewer, the print's own page and its link preview
// (scripts/make-og.mjs, which repeats this one line) all say it the same way.
export const printPlace = ({ place, year }: { place?: string; year?: number }) =>
  [place, year].filter(Boolean).join(', ');

// AVIF quality for every gallery variant. The encoder default (50) smooths
// away the film grain the prints are made of; 70 keeps it for about twice the
// bytes.
export const AVIF_QUALITY = 70;

// The print at its own size (up to 2400px) as an AVIF, for the image sitemap.
// It is the same file as `src` on the wall's <img>, which the viewer uses as the
// top of its srcset: the options match, so Astro emits it only once.
export function getFullscreenImage(meta: ImageMetadata) {
  return getImage({ src: meta, width: Math.min(2400, meta.width), format: 'avif', quality: AVIF_QUALITY });
}
