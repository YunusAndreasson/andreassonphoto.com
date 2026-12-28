import { appendFileSync, globSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Adds to dist/_redirects, which is public/_redirects until then: /poems -> /poems/
 * with a 308, one line per page. Without them Workers answers a missing slash with
 * a 307, and a search engine takes only a permanent redirect as the word on which
 * address counts.
 *
 * @returns {import('astro').AstroIntegration}
 */
export default function pageRedirects() {
  return {
    name: 'page-redirects',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const pages = globSync('*/**/index.html', { cwd: fileURLToPath(dir) })
          .map((file) => `/${file.replace(/\/index\.html$/, '')}`)
          .sort();
        appendFileSync(
          new URL('_redirects', dir),
          `\n# Every page without its slash (scripts/page-redirects.mjs).\n${pages.map((page) => `${page} ${page}/ 308\n`).join('')}`,
        );
        logger.info(`${pages.length} pages answer without their slash, by redirect`);
      },
    },
  };
}
