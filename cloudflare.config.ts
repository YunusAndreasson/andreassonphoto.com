import { bindings, defineConfig } from 'cf/config';

// A plain object, never a function: scripts/ship.mjs has to see the one config
// that ships, and scripts/ship-config.mjs refuses any setting it doesn't know.
// How the Worker is built is in wrangler.config.ts.
export default defineConfig({
  worker: {
    // The one Worker this site ships to. Any other name is refused, so a copied
    // config can't overwrite another Worker on the account.
    name: 'andreassonphoto-site',

    // No newer than the workerd that wrangler installs, or the local check
    // (`pnpm ship:dry`) won't start.
    compatibilityDate: '2026-10-23',

    // Files first: Cloudflare answers with dist/ and its _redirects and _headers.
    // The Worker's code runs only for an address that isn't a file: the count, and
    // the 404s. No `notFoundHandling`, because Cloudflare would then answer the
    // 404s itself and let a missing /_astro/ file be kept for a year.
    entrypoint: './src/worker.ts',
    // /poems/ serves poems/index.html, as the canonicals and the sitemap say.
    assets: { htmlHandling: 'auto-trailing-slash' },

    env: {
      ASSETS: bindings.assets(),
      // First prints opened by visitors from a Google ad, by campaign alone.
      SEARCH_COUNTS: bindings.analyticsEngineDataset({ name: 'andreassonphoto_search_counts' }),
    },

    // No `observability`: its log would keep each request's address and browser,
    // and the footer promises an anonymous count.

    // Beside the live site: andreassonphoto.com is still served by Cloudflare
    // Pages. The switch replaces `workersDev: true` with these two lines, and
    // publishing that moves the domain here, so it needs the owner's yes. From
    // then on `domains` has to stay.
    //   domains: ['andreassonphoto.com'],
    //   workersDev: false,
    workersDev: true,
    previewUrls: false,
  },
});
