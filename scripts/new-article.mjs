import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { checkSlug } from './article-slug.mjs';

const [slug, zhTitle, enTitle] = process.argv.slice(2);
checkSlug(slug);
const catalog = JSON.parse(readFileSync(new URL('../src/data/article-catalog.json', import.meta.url)));
const articles = new URL('../src/content/articles/', import.meta.url);
const files = [new URL(slug + '.md',articles),new URL('en/' + slug + '.md',articles)];
if (Object.hasOwn(catalog,slug) || files.some(f => existsSync(f))) {
  throw new Error('An article already uses this slug. Existing editions have not been changed.');
}
const day = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Hong_Kong', year:'numeric', month:'2-digit',day:'2-digit' }).format(new Date());
for (const [i, file] of files.entries()) {
  const data = [
    '---', 'title: ' + JSON.stringify([zhTitle,enTitle][i] || ''), 'description: ""',
    'pubDate: ' + day, 'category: insights', 'locale: ' + (i ? 'en' : 'zh'),
    'articleSlug: ' + JSON.stringify(slug), 'tags: []', 'draft: true', '---', '',
  ];
  writeFileSync(file,data.join('\n'),{flag:'wx'});
  console.log('Created draft',file.pathname);
}
