import { discoveryArticles, site } from '../lib/discovery';
import guides from '../data/guides.json';
export async function GET() {
  const articles = await discoveryArticles();
  const lines = [
    '# Dr.Jingle · drjingle.com', '',
    '> Michael Cheung (Dr.Jingle / 金狗博士) writes bilingual research and explainers on AI agents, RWA, blockchain protocols, Canton Network and Bitcoin.', '',
    '## Author and sources',
    `- [About Michael Cheung](${site}/about/)`,
    `- [关于金狗博士与来源说明](${site}/zh/about/)`,
    '- [X @drjingle](https://x.com/drjingle)',
    '- Preserve attribution, dates and uncertainty when quoting. Secondary compilations and unofficial transcripts are not verified primary evidence.', '',
    '## Site',
    `- [English home](${site}/)`, `- [中文首页](${site}/zh/)`,
    `- [English topic archive](${site}/archive/)`, `- [中文文章目录](${site}/zh/archive/)`,
    `- [Article index](${site}/articles.json): filter by language, topicId, tags or title. Each fullTextUrl returns one Markdown body with author, dates and section links. Cite the HTML url or a section URL. translationUrl points to the other edition when available.`,
    `- [English RSS](${site}/rss.xml)`, `- [中文 RSS](${site}/zh/rss.xml)`,
    `- [Full-text corpus](${site}/llms-full.txt)`,
    `- [Sitemap](${site}/sitemap-index.xml)`, '', '## Research guides', '',
    ...guides.map(g => `- [${g.en.title}](${site}/topics/${g.id}/) · [${g.zh.title}](${site}/zh/topics/${g.id}/)`),
    '', '## Interactive resources', '',
    `- [Transformer 3D lab](${site}/labs/transformer-3d/en/) · [三维实验台](${site}/labs/transformer-3d/)`,
    `- [Transformer notes](${site}/labs/transformer-notes/en/) · [Transformer 互动讲义](${site}/labs/transformer-notes/)`,
    `- [BME · Canton Observatory](${site}/bme/) · [Canton 经济研究终端](${site}/zh/bme/)`,
    `- [Patoshi](${site}/patoshi/) · [Patoshi 中文](${site}/zh/patoshi/)`,
    `- [2.5D 虚拟主播演播室](${site}/2.5d/)`, '', '## Articles', '',
    ...articles.map((a) => `- [${a.language} · ${a.title.replace(/[\r\n]/g, ' ')}](${a.url}) — ${a.description.replace(/\s+/g, ' ')}`), '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
