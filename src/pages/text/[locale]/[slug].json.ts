import { render } from 'astro:content';
import { articleSlug, getPublishedArticles } from '@/lib/articles';
import { author, discoveryArticles, fullTextUrl } from '@/lib/discovery';

export async function getStaticPaths() {
  const metadata = new Map((await discoveryArticles()).map(a => [a.fullTextUrl, a]));
  const paths = [];
  for (const locale of ['en', 'zh'] as const) {
    const articles = await getPublishedArticles(locale);
    for (const entry of articles) {
      const slug = articleSlug(entry);
      const article = metadata.get(fullTextUrl(slug, locale))!;
      const { headings } = await render(entry);
      const sections = headings.filter(h => h.depth === 2 || h.depth === 3)
        .map(h => ({ title: h.text, depth: h.depth, url: new URL('#' + h.slug, article.url).href }));
      paths.push({ params: { locale, slug }, props: { article, sections } });
    }
  }
  return paths;
}

export function GET({ props }: { props: Awaited<ReturnType<typeof getStaticPaths>>[number]['props'] }) {
  const { article, sections } = props;
  return Response.json({ ...article, author, sections, format: 'text/markdown' });
}
