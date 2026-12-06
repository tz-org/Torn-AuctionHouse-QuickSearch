# AGENTS.md

## 项目

Torn 拍卖行筛选器：纯静态 SPA（Vue 3 + TypeScript + Vite）。用户填入自己的 Torn API key，拉取拍卖行在售的武器与护甲，做多维度联合筛选并按结束时间排序，点击行跳回游戏内对应分页。

武器与护甲是**两个独立页面**，共享同一份快照。

## 必读

- **`GLOSSARY.md`** —— 领域术语 + **用字规则**。`quality`、`bonuses`、`rarity` 及 bonus 类型名一律保留英文（禁止「品质」「加成」「稀有度」「词条」）；`price` 展示必须带千位分隔符。
- **`docs/specs/`** —— 当前 spec，是行为的最终依据。
- **`docs/research/torn-auctionhouse-api.md`** —— API 实测事实。任何关于字段、分页、限流、跳转语义的判断以此为准，不要凭印象改。
- **`docs/agents/`** —— issue tracker、triage 标签、domain docs 的消费规则。

## 命令

```bash
npm install
npm run dev       # 本地开发（根路径，不受 base 影响）
npm run build     # 静态构建产物（生产 base 为 /Torn-AuctionHouse-QuickSearch/）
npm test          # vitest
```

发布：推 `vX.Y.Z` tag 触发 `.github/workflows/deploy-pages.yml` 发布到 GitHub Pages；回退用 `workflow_dispatch` 对旧 ref 重跑。缓存与子路径约束见 `docs/adr/0003`。tag 部署依赖 `github-pages` 环境允许 `v*.*.*` tag 模式，否则 deploy 会被保护规则拒绝（ADR-0003 的 Consequences 有修复命令）。

## 硬约束

- **不引入后端、代理、遥测。** key 只存 `localStorage`，只放 `Authorization: ApiKey` 请求头，绝不进 URL。
- **游戏专有名词保留英文。** 界面语言是中文，这些词作为专有名词嵌入。
- **已结束条目默认隐藏，且不参与跳转偏移计算。**
- **快照会冻结**（实测 20 分钟以上不变）。刷新必须能判定并提示「数据未更新」，不能假装成功。
- **`cat=ongoing` 必须显式传**，默认值是 `complete`。
- **翻页只能跟随 `links.next`**，`offset` 被静默忽略，`from` 是闭区间需按 `id` 去重。
- **非装备条目必须先过滤**（Clothing / Collectible 缺 `stats`、`bonuses`、`rarity` 键），否则筛选会崩。

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `tz-org/Torn-AuctionHouse-QuickSearch`. All non-idempotent `gh` writes must go through `gh_safe.py`. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical labels with unchanged names: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at repo root, ADRs under `docs/adr/`. See `docs/agents/domain.md`.
