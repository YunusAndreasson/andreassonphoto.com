// Fixed categories only. No cookie, visitor ID, story URL or raw request data.
export async function onRequestPost({ request, env }) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return new Response(null, { status: 403 })
  if (Number(request.headers.get('Content-Length') ?? Infinity) > 64) return new Response(null, { status: 413 })
  const hit = /^(viewer)\/(gs-andreassonphoto-[a-z]{2}-[0-9]{2})$/.exec(await request.text())
  if (!hit) return new Response(null, { status: 400 })
  if (!env.SEARCH_COUNTS) return new Response(null, { status: 503 })
  env.SEARCH_COUNTS.writeDataPoint({ blobs: ['open', hit[1], 'site', 'google', hit[2]] })
  return new Response(null, { status: 204 })
}
