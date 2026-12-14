import QRCode from 'qrcode-terminal/vendor/QRCode/index.js';
import { getCollection } from 'astro:content';
import { articleHref, articleSlug } from '@/lib/articles';
import { qrKey } from '@/lib/qr';

export async function getStaticPaths() {
  const articles = await getCollection('articles', ({data}) => !data.draft);
  return articles.map(entry => {
    const url = new URL(articleHref(articleSlug(entry), entry.data.locale), import.meta.env.SITE).href;
    return { params: {key: qrKey(url)}, props: {url} };
  });
}

export function GET({props}: {props: {url: string}}) {
  const code = new QRCode(-1, 0); // Auto size, error correction M.
  code.addData(props.url);
  code.make();
  const n = code.getModuleCount();
  const path = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!code.isDark(y, x)) continue;
      const start = x;
      while (x + 1 < n && code.isDark(y, x + 1)) x++;
      path.push(`M${start + 4} ${y + 4}h${x - start + 1}v1H${start + 4}z`);
    }
  }
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n+8} ${n+8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${path.join('')}"/></svg>`, {headers: {'Content-Type':'image/svg+xml'}});
}
