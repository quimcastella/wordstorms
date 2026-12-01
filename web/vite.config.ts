import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { EXAMPLES, type Example } from './src/app/example-list.ts';

const SITE = 'https://wordstorms.org/';

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The site's pages besides the front page: Make your own, and one per example. */
type Route = { page: 'create'; path: string; root: string } | { page: 'example'; path: string; root: string; example: Example };

const ROUTES: Route[] = [
  { page: 'create', path: 'create/', root: '../' },
  ...EXAMPLES.map((example): Route => ({ page: 'example', path: `examples/${example.id}/`, root: '../../', example })),
];

const routeFor = (url: string): Route | undefined => {
  const path = new URL(url, 'http://x').pathname.replace(/^\//, '');
  return ROUTES.find((r) => r.path === path);
};

function swap(page: string, pattern: RegExp, value: string): string {
  if (!pattern.test(page)) throw new Error(`site-pages: no match for ${pattern} in index.html`);
  return page.replace(pattern, value);
}

/** The front page's HTML made into a route's page: which page it is, where the root is, and its title and description. */
function pageHtml(html: string, route: Route, rewriteLinks: boolean): string {
  let page = swap(html, /<html lang="en" data-page="home">/, `<html lang="en" data-page="${route.page}" data-root="${route.root}"${route.page === 'example' ? ` data-example="${attr(route.example.id)}"` : ''}>`);
  // Built pages link to assets as ./assets/…: from a page in a folder, those are up the tree.
  if (rewriteLinks) page = swap(page, /(src|href)="\.\//g, `$1="${route.root}`);
  const url = `${SITE}${route.path}`;
  const title = route.page === 'example' ? `${route.example.title} · Word Storms` : 'Make your own word storm · Word Storms';
  const description =
    route.page === 'example' ? route.example.blurb : 'Make word clouds that line up from your own text files or a table of results. It runs in your browser; nothing is uploaded.';
  page = swap(page, /<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`);
  page = swap(page, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${attr(description)}" />`);
  page = swap(page, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`);
  page = swap(page, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${attr(title)}" />`);
  page = swap(page, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${attr(description)}" />`);
  page = swap(page, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`);
  if (route.page === 'example') {
    const ex = route.example;
    page = swap(page, /<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${SITE}gallery/${ex.id}-card.jpg" />`);
    page = swap(page, /<meta property="og:image:alt" content="[^"]*" \/>/, `<meta property="og:image:alt" content="${attr(`${ex.title}: word clouds side by side`)}" />`);
  }
  return page;
}

/**
 * The site's pages: the front page (index.html), Make your own at create/ and a
 * page per example at examples/<id>/, so each can be linked and shared with its
 * own title, description and picture. They're all index.html, marked on <html>
 * with which page they are (data-page), where the site's root is (data-root,
 * relative, so any sub-path works) and which example (data-example). The dev
 * server serves them the same way. Also writes the sitemap.
 */
function sitePages(): Plugin {
  let outDir = 'dist';
  let build = false;
  return {
    name: 'site-pages',
    configResolved(config) {
      outDir = config.build.outDir;
      build = config.command === 'build';
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = new URL(req.url ?? '/', 'http://x').pathname;
        // Folders without the slash, as a static host would redirect them.
        if (!path.endsWith('/') && routeFor(`${path}/`)) {
          res.statusCode = 301;
          res.setHeader('Location', `${path}/`);
          res.end();
          return;
        }
        if (routeFor(path)) req.url = '/index.html';
        next();
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const route = ctx.originalUrl ? routeFor(ctx.originalUrl) : undefined;
        return route ? pageHtml(html, route, false) : html;
      },
    },
    closeBundle() {
      if (!build) return;
      const html = readFileSync(join(outDir, 'index.html'), 'utf8');
      for (const route of ROUTES) {
        mkdirSync(join(outDir, route.path), { recursive: true });
        writeFileSync(join(outDir, route.path, 'index.html'), pageHtml(html, route, true));
      }
      const urls = [SITE, ...ROUTES.map((r) => `${SITE}${r.path}`)];
      writeFileSync(
        join(outDir, 'sitemap.xml'),
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          urls.map((u) => `  <url>\n    <loc>${u}</loc>\n  </url>\n`).join('') +
          '</urlset>\n',
      );
    },
  };
}

/**
 * The feedback tool (dev/feedback.ts), on every page of the dev server and never in a build:
 * click "Feedback" at the bottom right, then click things on the page to leave notes on them.
 */
function feedbackTool(): Plugin {
  return {
    name: 'feedback-tool',
    apply: 'serve',
    transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: '/dev/feedback.ts' }, injectTo: 'body' }],
  };
}

export default defineConfig({
  // Relative asset paths so the build works from any sub-path (e.g. GitHub Pages).
  base: './',
  worker: { format: 'es' },
  // The example documents live in ../examples.
  server: { fs: { allow: ['..'] } },
  plugins: [sitePages(), feedbackTool()],
});
