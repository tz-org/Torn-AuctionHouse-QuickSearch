---
status: accepted
---

# 发布目标定为 GitHub Pages 项目页，放弃自定义响应头与长缓存

生产发布从「托管端可配响应头」改为 GitHub Pages 项目页（`https://tz-org.github.io/Torn-AuctionHouse-QuickSearch/`），推 `vX.Y.Z` tag 后由 GitHub Actions 构建并发布 artifact。不绑自定义域名，因此站点长期居于子路径，`vite.config.ts` 的生产 `base` 固定为 `/Torn-AuctionHouse-QuickSearch/`。

这个选择换来的是：无外部账号、无 API Token、无托管端配额账（公开仓库的 Actions 分钟不限，Pages 的 10 次/小时构建限制对自定义工作流不适用）。付出的是 GitHub Pages 的两条硬边界——**不支持自定义响应头**、**不保留部署历史**。

## Considered Options

- **托管端可配响应头的方案（Cloudflare Pages 直传）**：能保留 `_headers` 的两条缓存语义与一键 Rollback，但要额外维护 Cloudflare 账号、Pages 权限 Token 与两个仓库 Secrets，且 Git 集成项目无法转为 Direct Upload，选型一旦走错需要重建项目。
- **保留 `public/_headers` 并在产物里一起上传**：行为上是空操作——GitHub Pages 不解析该文件，只会把一个无效配置留在仓库里误导后来者。故删除，把意图记入本 ADR。
- **为找回缓存语义而引入 Service Worker 或 CDN 前置**：都超出「纯静态、无后端、无第三方」的硬约束，且 Service Worker 的升级语义本身会带来新的陈旧风险。

## Consequences

- **`public/_headers` 删除**。`valuation-manifest.json`（57 B）不再有 `no-cache`，`valuation-*.json` 不再有 `immutable`。GitHub Pages 对所有资源统一给 `cache-control: max-age=600`。
- **资产体积不是问题**：ADR-0002 的产物实测 2,812,765 B 原始 / 808,457 B gzip（本地 `gzip -6`；线上平台压缩实测传输 804,650 B，压缩器不同故略有差异），GitHub Pages 自带 `content-encoding: gzip`，单次冷访问约 790 KB，100 GB/月软上限约合 12.6 万次冷访问。
- **ETag 是「mtime + 文件字节数」而非内容哈希**，这是本项目最主要的具体损失：`valuation-2026-11-18.214c1a00.json` 已内容寻址、内容永不变，但每次部署的 mtime 变化会让 ETag 变化，回访用户仍会重下 808 KB。若日后需要消除，可在构建后对含内容哈希的 `dist/data/valuation-*.json` 与 `dist/assets/*` 归一化 mtime；**`index.html` 不可归一化**——同名且长度可能恰好相同，会把陈旧内容当最新返回。
- **新模型的发现延迟上限从「即时」变成约 10 分钟**：manifest 短缓存 + 资产长缓存的设计意图在平台侧只实现了后半段。
- **回退方式改变**：没有部署历史 UI，回退需对旧 ref 重跑 `workflow_dispatch`。
- **站点与源码均公开**（仓库为 public）。这是用 Pages 免费额度换来的前提，不是副作用。
- **一次性人工设置**：仓库 Settings → Pages → Source 必须手动选为 `GitHub Actions`，工作流不代劳（避免 CI 握有开站权限）。该工作流在进入默认分支之前不会被 GitHub 注册，因此首轮部署只能在合并之后由 tag 或手动触发。
- **另一项一次性人工设置：`github-pages` 环境必须允许 tag 部署，否则 tag 触发的发布永远失败**。环境的 `deployment_branch_policy` 在 `custom_branch_policies: true` 时初始只登记 `branch: main`，不含任何 tag 规则；此时 deploy 作业在 1 秒内被拒，报错为 `Tag "vX.Y.Z" is not allowed to deploy to github-pages due to environment protection rules`，文案不提「缺 tag 规则」，极易误判为工作流配置问题。修复：

  ```bash
  gh api --method POST \
    repos/tz-org/Torn-AuctionHouse-QuickSearch/environments/github-pages/deployment-branch-policies \
    -f name='v*.*.*' -f type='tag'
  ```

  只放开 `v*.*.*` 而非 `*`：生产门禁的意义就是「只有打版本 tag 才上线」，放开任意 tag 会把门禁削弱成「任何 ref 都能部署」。规则是环境级设置、与代码无关，修复后无需重打 tag，`gh run rerun <id> --failed` 复用同一次运行的构建产物即可。

若日后出现「模型显著增长」或「用户量使 790 KB 重下成为可测量成本」，按 ADR-0002 的触发条件重新评估重采样，而不是先动托管方案。
