import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { checkSlug } from './article-slug.mjs';

const read = path => readFileSync(path,'utf8');
const catalog = JSON.parse(read('src/data/article-catalog.json'));
const guides = JSON.parse(read('src/data/guides.json'));
const {articles} = JSON.parse(read('dist/articles.json'));
const covers = new Set();
const seen = new Set(articles.map(a => a.slug));
const route = href => 'dist' + decodeURIComponent(new URL(href).pathname) + 'index.html';

for (const guide of guides) {
  const links = [...guide.articles, ...(guide.further ?? [])];
  assert.equal(new Set(links).size, links.length, 'Duplicate article in ' + guide.id);
  for (const slug of links) assert.ok(seen.has(slug),'Unknown guide article: ' + slug);
}
for (const slug of Object.keys(catalog)) {
  for (const language of ['en','zh-Hans']) assert.ok(articles.some(a => a.slug===slug && a.language===language),'Preserve published URLs: '+slug);
}
for (const a of articles) {
  const lang = a.language === 'en' ? 'en' : 'zh';
  const prefix = lang === 'en' ? '/' : '/zh/';
  const html = read(route(a.url));
  const known = Object.hasOwn(catalog,a.slug);
  if (!known) checkSlug(a.slug);
  assert.ok(a.tags.length && a.tags.every(t => t.trim()), 'Add descriptive tags: ' + a.url);
  const related = guides.filter(g => [...g.articles,...(g.further ?? [])].includes(a.slug));
  if (known) assert.ok(related.length, 'Missing guide for ' + a.url);
  for (const g of related) assert.ok(html.includes(`href="${prefix}topics/${g.id}/"`), a.url);
  for (const tag of a.tags) assert.ok(html.includes(`href="${prefix}archive/?tag=${encodeURIComponent(tag)}"`), a.url);
  const qr = '/qr/' + createHash('sha256').update(a.url).digest('hex').slice(0,24) + '.svg';
  assert.ok(existsSync('dist'+qr), 'Missing QR: ' + a.url);
  assert.equal(html.split('src="'+qr+'"').length-1,2);
  for (const placement of ['top','bottom']) {
    const id = 'dj-wechat-qr-'+placement;
    assert.equal(html.split('id="'+id+'"').length-1,1);
    assert.equal(html.split('aria-controls="'+id+'"').length-1,1);
  }
  const key = catalog[a.slug]?.cover;
  if (!key) continue;
  const path = '/images/social/' + key + '-' + lang + '.jpg';
  const url = new URL(path,a.url).href;
  assert.ok(!covers.has(url) && existsSync('dist'+path), 'Use a distinct localized cover: ' + a.url);
  covers.add(url);
  for (const attr of ['og:image','twitter:image']) assert.ok(html.includes(attr+'" content="'+url+'"'), a.url);
  assert.ok(html.includes('"image":"'+url+'"') && html.includes('og:image:width" content="1200"'));
}
console.log('Publication checks passed:', articles.length, 'tagged editions,', guides.length, 'guides,', covers.size, 'covers and local share codes.');
