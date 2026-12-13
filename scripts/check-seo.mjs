import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const root = resolve('dist');
const read = (path) => readFileSync(join(root, path), 'utf8');
const localFile = (url) => {
  const pathname = decodeURIComponent(new URL(url, 'https://drjingle.com').pathname);
  return join(root, pathname, pathname.endsWith('/') ? 'index.html' : '');
};
const index = JSON.parse(read('articles.json'));
const sitemap = read('sitemap-0.xml');
const llms = read('llms.txt');
const full = read('llms-full.txt');
const guides = JSON.parse(readFileSync('src/data/guides.json', 'utf8'));
const searchTitles = new Set();
const listed = new Set([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => decodeURI(m[1])));
for (const url of listed) {
  const html = readFileSync(localFile(url), 'utf8');
  const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
  assert.equal(decodeURI(canonical), url, 'Sitemap URL must be canonical: ' + url);
  assert.ok(!html.includes('name="robots" content="noindex'), 'Noindex in sitemap: ' + url);
}
const archives = new Map();
for (const [language, prefix] of [['en', ''], ['zh-Hans', 'zh/']]) {
  const path = '/' + prefix + 'archive/';
  assert.ok(listed.has(index.site + path) && read(prefix + 'index.html').includes('href="' + path + '"'));
  const archive = read(prefix + 'archive/index.html');
  const links = [...archive.matchAll(/<a\b[^>]*href="([^"]*\/article\/[^"]+)"/g)].map(m => new URL(m[1], index.site).href);
  const expected = index.articles.filter(a => a.language === language).map(a => a.url);
  assert.deepEqual(links.sort(), expected.sort(), 'Archive must link to every published edition exactly once');
  archives.set(language, archive);
  for (const guide of guides) {
    const path = '/' + prefix + 'topics/' + guide.id + '/';
    const url = index.site + path;
    assert.ok(listed.has(url) && llms.includes(url) && archive.includes('href="' + path + '"'), url);
    const page = readFileSync(localFile(url), 'utf8');
    const counterpart = index.site + (prefix ? '/' : '/zh/') + 'topics/' + guide.id + '/';
    assert.ok(page.includes('hreflang="' + (prefix ? 'en' : 'zh-Hans') + '" href="' + counterpart + '"'));
    const copy = guide[prefix ? 'zh' : 'en'];
    assert.ok(existsSync(localFile(copy.href)) && page.includes('href="' + copy.href + '"'));
    const schema = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const items = schema['@graph'].find(n => n['@type'] === 'CollectionPage').mainEntity.itemListElement;
    assert.ok(items.length >= 2, 'Not enough published articles: ' + path);
    for (const item of items) {
      const post = index.articles.find(a => a.url === item.url);
      assert.equal(post?.language, language);
      assert.equal(post.title, item.name);
      assert.ok(readFileSync(localFile(item.url), 'utf8').includes('href="' + path + '"'));
    }
  }
}
let sectionCount = 0;
assert.equal(new Set(index.articles.map((a) => a.url)).size, index.articles.length);
for (const article of index.articles) {
  assert.ok(existsSync(localFile(article.url)), `Missing article: ${article.url}`);
  const html = readFileSync(localFile(article.url), 'utf8');
  const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
  assert.equal(decodeURI(canonical), decodeURI(article.url));
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1, `H1 count: ${article.url}`);
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const posting = graph.find((node) => node['@type'] === 'BlogPosting');
  assert.equal(posting.headline, article.title);
  const decodeText = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
  assert.equal(decodeText(html.match(/<h1[^>]*>(.*?)<\/h1>/)[1]), article.title);
  for (const field of ['og:title', 'twitter:title']) {
    const shareTitle = html.match(new RegExp(field + '" content="([^"]+)"'))[1];
    assert.equal(decodeText(shareTitle), article.title + ' · Dr.Jingle');
  }
  const searchTitle = html.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(searchTitle && !searchTitles.has(searchTitle), 'Missing or duplicate title: ' + canonical);
  searchTitles.add(searchTitle);
  assert.ok(!/…$|^[-*] |\\{2,}/.test(article.description), 'Review abstract: ' + canonical);
  assert.equal(posting.dateModified, article.modified);
  assert.equal(posting.url, article.url);
  assert.equal(posting.inLanguage, article.language);
  assert.equal(posting.about.name, article.topic);
  assert.ok(archives.get(article.language).includes('id="' + article.topicId + '"'));
  assert.ok(html.includes('type="application/json" href="' + article.fullTextUrl + '"'));
  const text = JSON.parse(readFileSync(localFile(article.fullTextUrl), 'utf8'));
  const { body, author, sections, format, ...metadata } = text;
  assert.ok(!/结构层 GEO 改造|Structural GEO adaptation|See that section;|详见正文「/.test(body));
  for (const [, link] of body.matchAll(/\]\((https:\/\/drjingle\.com\/(?:zh\/)?(?:article|topics|labs)\/[^\s)]+)/g)) {
    assert.ok(existsSync(localFile(link)), 'Broken reference: ' + link);
  }
  assert.deepEqual(metadata, article);
  assert.deepEqual(author, index.author);
  assert.ok(body.trim() && full.includes(body) && format === 'text/markdown');
  const other = index.articles.find(a => a.slug === article.slug && a.language !== article.language);
  assert.equal(article.translationUrl, other?.url ?? null);
  for (const section of sections) {
    const anchor = new URL(section.url);
    assert.equal(section.url.split('#')[0], article.url);
    assert.ok(html.includes('id="' + decodeURIComponent(anchor.hash.slice(1)) + '"'), 'Missing section: ' + section.url);
    sectionCount++;
  }
  const sitemapEntry = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].find((m) => decodeURI(m[1]).includes(`<loc>${decodeURI(article.url)}</loc>`));
  assert.ok(sitemapEntry, `Not in sitemap: ${article.url}`);
  assert.ok(sitemapEntry[1].includes(`<lastmod>${article.modified}</lastmod>`));
  assert.ok(llms.includes(article.url));
  assert.ok(full.includes(article.url));
  for (const alternate of html.matchAll(/rel="alternate" hreflang="[^"]+" href="([^"]+)"/g)) {
    assert.ok(existsSync(localFile(alternate[1])), `Broken alternate: ${alternate[1]}`);
    const other = readFileSync(localFile(alternate[1]), 'utf8');
    const backLinks = [...other.matchAll(/rel="alternate" hreflang="[^"]+" href="([^"]+)"/g)].map((m) => decodeURI(m[1]));
    assert.ok(backLinks.includes(decodeURI(canonical)), `Missing reciprocal alternate: ${canonical}`);
  }
  const image = new URL(posting.image);
  if (image.hostname === 'drjingle.com') assert.ok(existsSync(localFile(image.href)), `Missing image ${image.href}`);
}
for (const prefix of ['', 'zh/']) {
  const feed = JSON.parse(read(`${prefix}feed.json`));
  assert.ok(feed.items.every((item) => item.content_text || item.content_html));
  assert.ok(existsSync(join(root, prefix, 'about/index.html')));
  for (const series of ['ai-agent-pitfalls', 'stablecoin-2026']) {
    const html = read(`${prefix}series/${series}/index.html`);
    assert.ok(html.includes(`href="/${prefix}article/`), `Empty series ${prefix}${series}`);
  }
  const html = read(`${prefix}article/liang-wenfeng-52-views/index.html`);
  assert.ok(!html.includes('Primary source: elsewhere'));
  assert.ok(html.includes('2026-09-12'));
  assert.ok(html.includes('liang-wenfeng-meeting-essentials/cover.png'));
}
console.log(`SEO checks passed: ${listed.size} canonical pages, ${index.articles.length} articles and JSON exports, ${sectionCount} section links, archives, hreflang, images, dates, feeds, author pages and series.`);
