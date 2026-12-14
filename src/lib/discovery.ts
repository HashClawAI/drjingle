import { getPublishedArticles, articleHref, articleTags, articleSlug } from './articles';
import { topicOf } from './topics';
import type { Locale } from './i18n';

export const site = 'https://drjingle.com';
export const author = { name: 'Michael Cheung', alternateNames: ['Dr.Jingle', '金狗博士'], url: site + '/about/' };

export function fullTextUrl(slug: string, locale: Locale) {
  return new URL(`/text/${locale}/${slug}.json`, site).href;
}

// The export lives outside /article/. Keep images and internal references portable.
export function portableMarkdown(body: string) {
  return body.replace(/\]\((\/(?!\/)[^\s)]+)/g, (_, path) => {
    if (/^\/(zh\/)?article\/[^/?#]+$/.test(path)) path += '/';
    return '](' + new URL(path, site).href;
  });
}

/** Use the same validated collection and slugs as the public article routes. */
export async function discoveryArticles() {
  const all = [...await getPublishedArticles('zh'), ...await getPublishedArticles('en')];
  const paths = new Set(all.map(a => articleHref(articleSlug(a), a.data.locale)));
  return all.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf())
    .map(entry => {
      const locale = entry.data.locale;
      const slug = articleSlug(entry);
      const other = articleHref(slug, locale === 'en' ? 'zh' : 'en');
      const topic = topicOf(entry);
      return {
        slug,
        title: entry.data.title,
        description: entry.data.description ?? '',
        category: entry.data.category,
        language: entry.data.locale === 'zh' ? 'zh-Hans' : 'en',
        published: entry.data.pubDate.toISOString(),
        modified: (entry.data.updatedDate ?? entry.data.pubDate).toISOString(),
        url: new URL(articleHref(slug, locale), site).href,
        fullTextUrl: fullTextUrl(slug, locale),
        translationUrl: paths.has(other) ? new URL(other, site).href : null,
        topic: topic[locale],
        topicId: topic.id,
        tags: articleTags(entry),
        body: portableMarkdown(entry.body),
      };
    });
}
