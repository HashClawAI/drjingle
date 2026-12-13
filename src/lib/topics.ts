import type { ArticleEntry } from './articles';

// Match the shared slug first so translations stay in the same reading group.
export const topics = [
  { id: 'agents', zh: 'AI 智能体与机器经济', en: 'AI agents & the machine economy',
    match: /agent|machine-economy|^sic-|原生组织|ai-native|未来网站|worldclaw|机器经济/i },
  { id: 'models', zh: '大模型、算力与安全', en: 'Language models, compute & security',
    match: /deepseek|liang-wenfeng|anthropic|行为指纹|token-dusk|fable-5|data-centers|中国-token|最危险的-ai|大模型|llm/i },
  { id: 'bitcoin', zh: '比特币与数字黄金', en: 'Bitcoin & digital gold',
    match: /比特币|btc|bitcoin|saylor|strategy-|黄金|financial-order|stay-unhurried/i },
  { id: 'finance', zh: '稳定币、RWA 与区块链', en: 'Stablecoins, RWA & blockchain',
    match: /稳定币|stablecoin|rwa|canton|代币|区块链|open-usd|clarity-act|sec-innovation|blockchain/i },
  { id: 'work', zh: '教育、工作与个人成长', en: 'Learning, work & personal growth',
    match: /messy-jobs|qs-|大压缩|董事长|固执|顶刊|贫富|教育|就业/ },
  { id: 'markets', zh: '商业、市场与社会观察', en: 'Business, markets & society', match: /./ },
];

export function topicOf(entry: ArticleEntry) {
  const slug = entry.data.articleSlug ?? entry.slug.replace(/^en\//, '');
  const candidates = topics.slice(0, -1);
  return candidates.find(t => t.match.test(slug))
    ?? candidates.find(t => t.match.test([entry.data.title, ...(entry.data.tags ?? [])].join(' ')))
    ?? topics[topics.length - 1];
}
