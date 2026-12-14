# drjingle.com · GitHub Pages

Dr.Jingle 个人站

- 线上：https://drjingle.com
- 仓库：[HashClawAI/drjingle](https://github.com/HashClawAI/drjingle)（独立 repo）


## 发布文章

使用 `npm run new:article -- agent-payment-risk "智能体支付风险" "Agent Payment Risk"` 建立两份草稿。短网址采用自选的英文关键词，以小写字母开头，只含小写字母、数字和单连字符，最长 48 个字符。两版共用同一 articleSlug，改标题或日期时保留这个值。发布前补齐正文、摘要和对应语言的 tags，再把 draft 设为 false。

在 `src/data/guides.json` 的 articles（导读）或 further（延伸阅读）中加入文章标识，文章页会自动回链。既有 65 组网址列在 `src/data/article-catalog.json`，其中双语标签用于补足旧稿元数据，手工填写的文章标签优先。不要把新稿注册为旧网址。社交封面使用 public/images/social 下的 1200 × 630 双语 JPEG。

运行 `npm run build` 核对网址、互链、标签、分享面板和封面。首页原图更换后可运行 `node scripts/mobile-assets.mjs` 更新手机图片。其余建议见 [备选计划](ROADMAP.md)。
