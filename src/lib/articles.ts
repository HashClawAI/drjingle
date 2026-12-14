import { getCollection, type CollectionEntry } from 'astro:content';
import type { Locale } from '@/lib/i18n';
import catalog from '@/data/article-catalog.json';
import { topicOf } from './topics';

export type ArticleEntry = CollectionEntry<'articles'>;

export async function getPublishedArticles(locale: Locale = 'en'): Promise<ArticleEntry[]> {
  const all = await getCollection('articles');
  return all
    .filter((a) => !a.data.draft && a.data.locale === locale)
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

/** URL slug shared by zh/en pairs (en files live under content/articles/en/). */
export function articleSlug(entry: ArticleEntry): string {
  return entry.data.articleSlug ?? entry.slug.replace(/^en\//, '');
}

export async function getArticlesByCategory(
  category: ArticleEntry['data']['category'],
  locale: Locale = 'zh',
): Promise<ArticleEntry[]> {
  const items = await getPublishedArticles(locale);
  return items.filter((a) => a.data.category === category);
}

export function articleHref(slug: string, locale: Locale): string {
  const base = `/article/${slug}/`;
  return locale === 'zh' ? `/zh${base}` : base;
}

export function categoryHref(slug: string, locale: Locale): string {
  const base = `/category/${slug}/`;
  return locale === 'zh' ? `/zh${base}` : base;
}

export function formatDate(date: Date, locale: Locale): string {
  return date.toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function excerpt(entry: ArticleEntry, max = 140): string {
  if (entry.data.description) return entry.data.description.slice(0, max);
  const body = entry.body.replace(/^#.+$/m, '').replace(/\*\*/g, '').trim();
  return body.slice(0, max);
}

type CatalogEntry = {zh?: string[]; en?: string[]; cover?: string};
const lookup = new Map<string,CatalogEntry>(Object.entries(catalog));

export function articleTags(entry: ArticleEntry): string[] {
  const declared = entry.data.tags?.map(tag => tag.trim()).filter(Boolean);
  return declared?.length ? declared : lookup.get(articleSlug(entry))?.[entry.data.locale] ?? [];
}

export function articleImage(entry: ArticleEntry): string | undefined {
  const cover = lookup.get(articleSlug(entry))?.cover;
  if (cover) return `/images/social/${cover}-${entry.data.locale}.jpg`;
  return entry.data.image ?? entry.body.match(/!\[[^\]]*\]\((\/[^)\s]+)(?:\s+"[^"]*")?\)/)?.[1];
}

export function articleImageAlt(entry: ArticleEntry): string {
  if (lookup.get(articleSlug(entry))?.cover) return entry.data.title + ' · Dr.Jingle';
  return entry.data.imageAlt ?? entry.body.match(/!\[([^\]]*)\]\(\//)?.[1] ?? 'Dr.Jingle · Michael Cheung';
}

export function relatedArticles(entry: ArticleEntry, all: ArticleEntry[]): ArticleEntry[] {
  const tags = new Set(articleTags(entry).map((tag) => tag.toLowerCase()));
  const topic = topicOf(entry);
  const score = (a: ArticleEntry) =>
    articleTags(a).filter((tag) => tags.has(tag.toLowerCase())).length * 2
    + (entry.data.series && entry.data.series === a.data.series ? 3 : 0)
    + Number(topic.id !== 'markets' && topicOf(a) === topic);
  return all.filter((a) => articleSlug(a) !== articleSlug(entry))
    .filter((a) => score(a) > 0 || a.data.category === entry.data.category)
    .sort((a, b) => score(b) - score(a) || b.data.pubDate.valueOf() - a.data.pubDate.valueOf())
    .slice(0, 5);
}
