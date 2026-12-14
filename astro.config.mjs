import { monitorProxy } from './scripts/preview.mjs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import articleHeadings from './scripts/remark-article-headings.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const base = process.env.BASE_PATH || '/';
const site = process.env.PUBLIC_SITE_URL || 'https://drjingle.com';

function legacyEnRedirects() {
  const articlesDir = path.join(__dirname, 'src/content/articles');
  const redirects = {
    '/article/one-token-llm-behavioral-fingerprinting':
      '/article/问ai一个简单问题-一篇论文发现了大模型的行为指纹',
    '/category/sites': '/category/ecosystem',
    '/category/papers': '/archive/',
    '/zh/category/papers': '/zh/archive/',
    '/zh/category/sites': '/zh/category/ecosystem',
    '/en': '/',
  };

  for (const file of readdirSync(articlesDir)) {
    if (!file.endsWith('.md')) continue;
    const slug = file.replace(/\.md$/, '');
    redirects[`/en/article/${slug}`] = `/article/${slug}`;
  }

  for (const cat of ['insights', 'research', 'events', 'ecosystem', 'papers', 'sites']) {
    const target =
      ['papers','insights','research'].includes(cat) ? '/archive/' : cat === 'sites' ? '/category/ecosystem' : `/category/${cat}`;
    redirects[`/en/category/${cat}`] = target;
  }

  for (const series of ['ai-agent-pitfalls', 'stablecoin-2026']) {
    redirects[`/en/series/${series}`] = `/series/${series}`;
  }

  return redirects;
}

export default defineConfig({
  site,
  base,
  markdown: { remarkPlugins: [articleHeadings] },
  integrations: [sitemap({
    // Static tools under public/ are not Astro routes.
    customPages: [
      '/2.5d/',
      ...['', 'en/'].flatMap(lang => [
        `/labs/transformer-3d/${lang}`, `/labs/transformer-3d/${lang}basic.html`,
        `/labs/transformer-notes/${lang}`,
      ]),
    ].map(p => new URL(p, site).href),
    serialize(item) {
      // Use the rendered article's editorial date, never the deployment date.
      const pathname = decodeURIComponent(new URL(item.url).pathname);
      if (/\/category\/(insights|research)\//.test(pathname)) return undefined;
      if (pathname.includes('/category/')) {
        const html = readFileSync(path.join(__dirname, 'dist', pathname, 'index.html'), 'utf8');
        if (html.includes('name="robots" content="noindex')) return undefined;
      }
      if (pathname.includes('/article/')) {
        const html = readFileSync(path.join(__dirname, 'dist', pathname, 'index.html'), 'utf8');
        const modified = html.match(/"dateModified":"([^"]+)"/);
        if (modified) item.lastmod = new Date(modified[1]);
      }
      return item;
    },
  })],
  vite: {
    server: { proxy: monitorProxy },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
  },
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'zh'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  redirects: legacyEnRedirects(),
});
