import type { Locale } from '@/lib/i18n';

const labels: Record<string, { zh: string; en: string }> = {
  insights: { zh: '文章', en: 'Articles' },
  research: { zh: '文章', en: 'Articles' },
  papers: { zh: '文章', en: 'Articles' },
  events: { zh: '活动', en: 'Events' },
  ecosystem: { zh: '生态', en: 'Ecosystem' },
};

export function categoryLabel(slug: string, locale: Locale): string {
  const row = labels[slug];
  if (row) return locale === 'en' ? row.en : row.zh;
  return slug;
}

export function categorySignal(slug: string, locale: Locale): string {
  return categoryLabel(slug, locale);
}
