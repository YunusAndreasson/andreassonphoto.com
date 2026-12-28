// Runs only for an address that isn't a file (cloudflare.config.ts): the count of
// opened photographs, and the 404s. Everything else is dist/ itself.
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  SEARCH_COUNTS?: { writeDataPoint(point: { blobs: string[] }): void };
}

// The first print opened by a visitor from an ad on /photographs/<country>/.
// Fixed categories only. No cookie, visitor ID, story URL or raw request data.
async function countOpening(request: Request, env: Env): Promise<number> {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return 403;
  if (Number(request.headers.get('Content-Length') ?? Infinity) > 64) return 413;
  const hit = /^(viewer)\/(gs-andreassonphoto-[a-z]{2}-[0-9]{2})$/.exec(await request.text());
  if (!hit) return 400;
  if (!env.SEARCH_COUNTS) return 503;
  env.SEARCH_COUNTS.writeDataPoint({ blobs: ['open', hit[1], 'site', 'google', hit[2]] });
  return 204;
}

// The 404 page, which nobody may keep: the address can be a file tomorrow. By its
// own address the page is a 200, with the headers in public/_headers.
async function notFound({ method, url }: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new Request(new URL('/404', url), { method }));
  if (page.status !== 200) return page; // the 405 to anything but GET and HEAD
  const headers = new Headers(page.headers);
  headers.set('Cache-Control', 'no-store');
  headers.delete('ETag');
  return new Response(page.body, { status: 404, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { hostname, pathname } = new URL(request.url);
    if (request.method !== 'POST' || !/^\/api\/engagement\/?$/.test(pathname)) return notFound(request, env);
    const answer = new Response(null, { status: await countOpening(request, env) });
    // public/_headers keeps the copy on workers.dev out of search, but reaches
    // only the files.
    if (hostname.endsWith('.workers.dev')) answer.headers.set('X-Robots-Tag', 'noindex');
    return answer;
  },
};
