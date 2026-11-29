# Torn 拍卖行 API 调研

> 调研日期：2026-11-29　｜　修订：按 team-lead 收窄范围，schema 不再推导，只引用原文
> 约束：**无可用 API key**。数据来源限于官方 `openapi.json`、官方文档页、官方 Wiki/论坛、开源客户端与用户脚本源码，以及无认证的 HTTP 头探测。
> 凡未经认证请求验证者标 `UNVERIFIED`，并在 §7 给出可直接粘贴的验证请求。

---

## 0. 结论速览

| 问题 | 结论 |
|------|------|
| 接口 | 仅 v2：`GET https://api.torn.com/v2/market/auctionhouse`，`cat` 必须显式传 `ongoing` |
| 分页 | `limit`(1–100，默认 20) + `from`/`to`；**无 offset/page/total**，靠 `_metadata.links.next` |
| 字段完备性 | **bonuses / quality / rarity 都在列表响应里**，无需逐条补查 |
| 武器分类 | **不在列表响应里**，需 `/v2/torn/{ids}/items` 建 id→category 映射 |
| CORS | 完全开放（`Access-Control-Allow-Origin: *`），纯静态可直连 |
| 权限 | public key 即可 |
| 限流 | **100 请求/分钟/用户**（跨该用户所有 key）、5000/分钟/IP；与 key 等级无关 |
| 游戏内跳转 | 只能近似：`#itemtab=weapons\|armor&start=N`，10 条/页，无按 auction id 的深链 |
| 在售规模 | **约 820–860 条**（武器+护甲，两个独立来源同一时点） |

---

## 1. 已确证：接口契约（官方 openapi 6.22.0 直接读取）

来源：`https://www.torn.com/swagger/openapi.json`（`info.version = "6.22.0"`，公开可访问）。下列每个结论都标注对应的 `path` / `schema` 名。

### 1.1 端点与参数

`paths./market/auctionhouse.get`（≈ `paths./market/{id}/auctionhouse.get`，后者多一个 `id`=item id）

| 参数 | 定义位置 | 取值 |
|------|----------|------|
| `cat` | `schemas.MarketAuctionHouseCategory` | `complete` \| `ongoing`，**默认 complete** |
| `limit` | `parameters.ApiLimit100Default20` | 1–100，默认 20 |
| `sort` | `parameters.ApiSort` | `DESC` \| `ASC`，"sorted by the greatest timestamps" |
| `from` / `to` | `parameters.ApiFrom` / `ApiTo` | 结束时间戳的下/上界，左闭右闭 |
| `timestamp` / `comment` / `key` | `parameters.Api*` | 绕缓存 / 日志备注 / key |

- 另有 `paths./market/{id}/auctionhouselisting.get`：按**拍卖 id** 取单条（`schemas.AuctionListingId`）。
- 通用入口 `paths./market.get` 的 `selections` 枚举 `schemas.MarketSelectionName` 含 `auctionhouse`、`auctionhouselisting`。
- **该端点没有 `offset`、没有 `page`、没有 `total`**：`schemas.RequestMetadataWithLinks` 只有 `links{next, prev}`。

### 1.2 响应结构

`schemas.AuctionHouseResponse` = `{ auctionhouse: AuctionHouseListing[], auctionhouse_timestamp?, auctionhouse_delay?, _metadata }`

`schemas.AuctionHouseListing`（必填 `id/seller/buyer/timestamp/price/bids/item`）：

```
id         AuctionListingId (int32)        拍卖 id
seller     BasicUser {id,name}
buyer      BasicUser                       进行中时为空，UNVERIFIED 具体形态
timestamp  int32                           官方描述 "Timestamp when the auction ended"
price      int32                           当前价
bids       int32                           出价次数
item       TornItemDetails | AuctionHouseStackableItem
```

`schemas.TornItemDetails` = `schemas.ItemMarketListingItemDetails`（`uid/stats/bonuses/rarity`）+ `{id,name,type,sub_type}`：

```
uid      ItemUid (int64)
stats    { damage|null, accuracy|null, armor|null, quality:float }   // schemas.ItemMarketListingItemStats
bonuses  [{ id:int, title:string, description:string, value:int }]   // schemas.ItemMarketListingItemBonus
rarity   "yellow" | "orange" | "red" | null
type     schemas.TornItemTypeEnum   // Weapon / Armor / ...
sub_type schemas.TornItemWeaponTypeEnum | null   // 伤害类型，非槽位
```

> 结论：**列表接口一次返回全部筛选所需字段**（bonus 种类与数值、稀有度、质量、结束时间、当前价、出价数、卖家）。不需要「先列表再逐条补查」。

### 1.3 缓存与排序（`paths./market/auctionhouse.get.description` 原文）

> `<b>Globally cached selection (15 minutes, ongoing listings only).</b><br><br>Requires public access key. <br>Ongoing listings are cached and delayed; auctionhouse_timestamp and auctionhouse_delay are returned only for the ongoing category. <br>Listings are sorted by their end time: complete listings descending by default, ongoing listings ascending by default.`

即：`cat=ongoing` 返回的是一个**全局冻结快照**（openapi 写「缓存 15 分钟」，实测 20 分钟以上仍未推进，见 §7.2），`auctionhouse_timestamp` 与 `auctionhouse_delay`（实测 **900 秒**）只在 ongoing 出现。

**剩余时间必须用 listing 的 `timestamp` 减真实本地时钟**；`auctionhouse_timestamp` 只用于在 UI 上标注「数据截至 HH:MM」。把它当作"现在"会系统性低估剩余时间。

### 1.4 CORS（无认证实测，2026-11-29）

```
GET  https://api.torn.com/v2/market/lookup?key=invalid   (+ Origin: https://example.com)
→ 200  access-control-allow-origin: *
        access-control-allow-headers: *
        cache-control: no-store

OPTIONS 同上 (+ Access-Control-Request-Method: GET)
→ 204  access-control-allow-origin: https://example.com   (回显)
        access-control-allow-methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
        access-control-allow-headers: Authorization, Content-Type
```

纯静态前端可直接 `fetch`。要点：`ACAO: *` 时**不可**带 `credentials`；key 建议走 `Authorization: ApiKey <key>`（`components.securitySchemes.api_key` 原文示例即为此形式），避免 key 进 URL 日志/历史。

### 1.5 权限

三个 auctionhouse operation 的 `description` 首句均为 `Requires public access key.` → **public key 足够**，无需 owner、无需特殊 selection 授权。

---

## 2. 速率限制（专项）

### 结论

- **一手数值**：官方文档页 `https://www.torn.com/api.html` 的「Automatic limits & blocks」章节：
  - `Each user can make up to 100 individual requests per minute across all of their keys`
  - `5,000 requests per minute per IP address, regardless of how many keys are used from that address`
  - `These limits may also change without notice`
- **按「用户」而非「key」计数**：同一账号下所有 key 共享 100/min。
- **与 key 等级无关**：Public / Minimal / Limited / Full 四个等级**没有**不同限流值；等级只决定可访问哪些 selection（`api.html` 权限章节 + 错误码 16 `Access level of this key is not high enough`）。
- **IP 档只对「聚合了大量 key 的服务」生效**，单用户浏览器应用永远先撞 100/min 这一档。
- 超限**不是**返回 429，而是业务错误码：`5 Too many requests — Requests are blocked for a small period of time because of too many requests per user (max 100 per minute)`。

### 证据与来源

| 内容 | 来源 |
|------|------|
| 100/min/user、5000/min/IP、可随时变更 | `https://www.torn.com/api.html`（"Automatic limits & blocks" 章节，逐字） |
| 同上（官方 Wiki 转录官方 API 站文案） | `https://torn.com/wiki/API`：`Each user can make up to 100 individual requests per minute` |
| 错误码 5 = 100/min | `api.html` 错误码表；官方 openapi 未记载该表 |
| 100/min 是「上限共识」，社区无异议 | 官方论坛帖 `https://www.torn.com/forums.php?f=63&p=threads&t=16584635`：`I understand there is 100 api calls / min hard cap`（staff 未纠正） |
| 100/min 亦被第三方客户端当作约束实现 | `https://neon0404.github.io/torn-client/classes/TornAPI.html`（`rateLimitMode: 'autoDelay'` → "ensure you do not exceed the 100 requests/minute limit"） |

### 注意

- **官方 openapi 全文 0 命中**限流数值（`rate limit` / `per minute` / `requests per` 均无）——这不算「无一手来源」，因为数值在 `api.html` 里；但**v2 是否有独立于 v1 的数值，官方未单独列出** → 视为「同一 host、同一账号计数，同一套限制」，若将来出现差异属 `UNVERIFIED`。
- **命中 30 秒服务缓存的请求是否消耗配额**：`api.html` 原文说 `Requests which hit the service cache are not consuming the API key quota`；但 auctionhouse ongoing 是「全局缓存」，全局缓存是否同样不计数，文档未明说 → `UNVERIFIED`（可用 `/key/log` 对照验证）。

---

## 3. 游戏内 URL 语义（专项）

### 结论

| 问题 | 结论 | 把握 |
|------|------|------|
| `#itemtab=` 取值 | `weapons` / `armor` / `items` 三个 tab | 高（三个脚本 + Wiki 分类一致） |
| 每页条数 | **10** | 高（两个独立脚本硬编码 10） |
| `start=N` | **该 tab 内的行偏移（0 起，步长 10）**，不是页码 | 高 |
| 默认排序 | **最快结束在前（结束时间升序）** | 中高（脚本注释一致，官方文档未记载） |
| API 顺序是否一致 | **一致**：v2 ongoing 默认也是 end time 升序（openapi description 原文） | 高 |
| 按 auction id / uid 精确定位 | **不存在**。第三方自述只能 "drops you **near** the item" | 高 |
| 跳转精度 | **近似**：落到 `floor(该 tab 内升序下标 / 10) * 10` 那一页 | 高 |

额外发现（影响实现）：**`start` 是 per-tab 的**。拍卖行的三个 tab 各自维护自己的分页状态，未加载的 tab 连分页条都是空的（下引 gist 注释）。所以「全局升序第 57 条」不能直接除以 10，必须**按 weapons / armor 分别计数**。

### 证据与来源（用户脚本源码为一手，直接操作该页面）

1. **DOM 结构与 tab**（`https://gist.githubusercontent.com/bzimor/ce92c4d87b8c6529ab4de467d96a1c60/raw`，`Auction item parser` v2.0，直接读取）：
   ```js
   const PANEL_SELECTOR = '.tabContent[data-itemtype="weapons"], .tabContent[data-itemtype="armor"]';
   const ROW_SELECTOR   = 'div.items-list-wrap > ul.items-list > li';
   // 卖家：div.seller-wrap div.name a[href*="XID="]  |  div.mob-wrap .seller-mob-wrap a[href*="XID="]
   // 结束时间：div.time-wrap span[title]  → "HH:MM:SS - DD/MM/YY"
   // 物品：span.item-hover 的 armoury(=uid) 与 item(=item id) 属性
   ```
   同文件注释：`// Only the two tabs that hold UID items. The third tab ("items") lists ordinary stock`。
2. **每页 10 条**（`https://greasyfork.org/scripts/574263-swervelord-auctions-companion/code`）：
   ```js
   const PAGE_STEP = 10
   const KNOWN_TABS = ['weapons', 'armor', 'items']
   const TAB_TYPES = { 1: 'Weapon', 2: 'Armor' }
   ```
3. **`start` 是行偏移 + 10 条/页**（`https://greasyfork.org/en/scripts/488319-auction-house-tracker/code`）：
   ```js
   // https://www.torn.com/amarket.php#itemtab=weapons&start=0
   // https://www.torn.com/amarket.php#itemtab=weapons&start=10
   // https://www.torn.com/amarket.php#itemtab=armor&start=0
   function getDescriptionFromItemOrder(order) {
       if (order > 9999) return "Unknown";
       else if (order > 0) return `P${parseInt((order - 1) / 10) + 1}-${parseInt((order - 1) % 10) + 1}`;
       else return "Sold";
   }
   ```
4. **`start` 是 per-tab**（同上 gist 注释原文）：
   > `v1.4 kept a list of 'start' values, which does not say *which* tab that offset belonged to, so after walking the weapons pages every armor page looked "already done" until you reloaded.`
   以及：`// An unloaded tab ships an empty pager; nothing to mirror yet.`
5. **默认按「最快结束」排序**（`https://greasyfork.org/en/scripts/583296-torn-auction-house-monitor/code` 头部）：
   > `Scrapes the first N pages of each enabled auction tab (sorted soonest-ending, so prices reflect what items are actually selling for).`
6. **没有按 id 的深链**（`https://www.torn.com/forums.php#/p=threads&t=16368100`，bzimor 站点自述）：
   > `See auctions sorted by ending soonest, with a link that drops you near the item instead of on page one`
7. **页面是「session-locked」**（`https://swervelord.dev/auctions`）：
   > `because Torn's auction house is session-locked, the same script quietly syncs the Weapons and Armor tabs to the live floor while you browse`
   —— 解释了为什么所有第三方都退回「让用户装脚本、逐页浏览」而不是「服务端直接抓某个 URL」。此说法在官方文档中无对应条目，属第三方观察。

> 官方 Wiki 的 Auction House 页面只写了分类（Weapons/Armors/Items）、时长 1–7 天、每人最多 5 条在挂，**没有**写排序与分页语义（`https://wiki.torn.com/wiki/Auction_House`）。

---

## 4. 在售规模（专项）

### 结论

**实测（2026-11-29 16:40，真实 key，7 页爬到底）：688 条在售** —— Weapon 530 / Armor 156 / Clothing 5 / Collectible 3。量级是「几百」，不是几千更不是几万。

第三方同日给出的 819 / 855 反而更高，原因是它们的 "live" 计数来自用户脚本上报，已结束的条目要等下一次上报才剔除，存在滞后。**以实测为准**；同时注意实测也只是某一时刻的截面。

| 来源 | 数字 | 口径 | 与本项目实测的关系 |
|------|------|------|------|
| 本机实测（`scripts/probe-auctionhouse.mjs`） | **688** | `/v2/market/auctionhouse?cat=ongoing` 全量去重 | 权威 |
| `https://torn.bzimor.dev/` 首页 | 819 | 只统计「带 bonus 的 RW 装备」（Weapons 642 + Armor 177） | 含未及时剔除的已结束条目 |
| `https://swervelord.dev/auctions` | 855 | 其脚本同步的 weapons+armor 两个 tab | 同上 |

两点校准：

1. 第三方数字**偏高**而非偏低：众包上报 + 滞后剔除。任何"在售多少条"的结论都应以一次真实爬取为准。
2. 交叉验证：全站三渠道在售约 10,000 件（bzimor 论坛帖：`roughly 10,000 listed for sale at any given moment`），拍卖行 688 约占 7%，与量级自洽。

### 对请求量的含义

实测 **7 页 / 8 次请求** 拉完全量（688 条，含 6 条跨页重复），占 100/min 配额的 8%。成本极低——但快照是冻结的（§7.2），**高频轮询拿不到新数据**，所以本项目采用「进页面拉一次 + 手动刷新」。

### 证据

- `https://torn.bzimor.dev/`：`269,713 Rare items tracked · 10,600 For sale now · 819 Live auctions`；分区 `Weapons … Auction 642`、`Armor … Auction 177`。
- `https://swervelord.dev/auctions`：`Live floor 855 on the floor now / Active auction-house lots`；同页 `History 334,152 auctions indexed`。
- `https://www.torn.com/forums.php#/p=threads&t=16368100`：`roughly 10,000 listed for sale at any given moment`。
- 拍卖时长 1–7 天、每人上限 5 条（`https://wiki.torn.com/wiki/Auction_House`）——与「几百条」的稳态规模自洽。

> 精确值仍需一次带 key 的迭代（约 9 次请求），见 §7。

---

## 5. 领域事实（筛选器语义）

| 事实 | 内容 | 来源 |
|------|------|------|
| bonus 数量 | 武器**最多 2 个**；黄=1，橙/红=1 或 2；无 rarity=0 | `https://torn.com/wiki/Weapon_Bonus`、`https://torn.com/wiki/Cache`、`https://tornvault.app/methodology`（"A Torn weapon carries at most two bonuses"） |
| 稀有度命名 | yellow=Superior，orange=Epic，red=Legendary；无色称 grey/vanilla | `Weapon_Bonus` |
| 护甲 bonus | 每个部件 1 个套装 bonus（Riot/Assault/Dune/Delta/Marauder/Sentinel/Vanguard/EOD） | `https://wiki.torn.com/wiki/Armor`「Advanced Armor Bonuses」 |
| quality | **武器和护甲都有**，0–100% 为常规，强化后可 >100%（举例 >300%） | `https://wiki.torn.com/wiki/Weapon` Patch #157；`https://www.torn.com/forums.php?f=61&p=threads&t=16139061` |
| quality 算法 | 武器 = 50% 伤害 + 50% 命中（各自 `(v-min)/5.00`）；护甲 = 100% 护甲值 | 上引论坛帖 |
| 武器槽位 | Primary / Secondary / Melee / **Temporary**（4 个，不是 3 个） | `https://wiki.torn.com/wiki/Weapon`；`schemas.TornItemWeaponCategoryEnum` |
| `sub_type` | 11 种**伤害类型**（Pistol/Rifle/Clubbing/Piercing/Slashing/Mechanical/…） | `schemas.TornItemWeaponTypeEnum` |
| 武器分类从哪取 | `schemas.TornItem.details.category`，需 `GET /v2/torn/items?cat=Primary|Secondary|Melee|Temporary`；**`cat=All` 时 details 不填充** | `paths./torn/items.get.description` 原文 |
| 护甲分类 | 列表响应 `sub_type` 为 null；只有 `details.coverage[]`（`Full Body/Heart/Stomach/Chest/Arm/Groin/Leg/Throat/Hand/Foot/Head` 覆盖率），**无「部位」字段** | `schemas.TornItemArmorCoverage` / `TornItemArmorCoveragePartEnum` |

---

## 6. 先例与坑

| 项目 | 数据源 | 值得抄 / 要避 |
|------|--------|----------------|
| **TornVault** `tornvault.app` | v2 `/market/auctionhouse`，仅 `cat=complete` | 5 分钟轮询；**滚动窗口、无回填**，漏一次永久丢；按 listing id 去重 |
| **bzimor** `torn.bzimor.dev` | 用户脚本扫 DOM | 众包覆盖；跳转只能 "near the item"；早期 changelog 自述拍卖数据「一天更新一次」 |
| **Swervelord** `swervelord.dev` | 脚本扫 DOM | 明确「session-locked」，只能靠用户浏览同步 |
| **Weav3r** | 曾用 API，live 改为脚本同步 | 更新日志：`Live auction house listings are sourced from the latest version of my ... script` |
| **Torn Market Edge** | v2 API（`Authorization: ApiKey`） | 自带 `maxPerMinute` 调度器，可参考其节流实现 |

**共性坑**

1. `cat` 不传 = `complete`（已结束），最容易被误判为「接口返回的全是过期数据」。
2. ongoing 有 15 分钟全局缓存 + `auctionhouse_delay`，倒计时/排序不做校正就会骗人。
3. 无 total / 无 offset：只能 `links.next` 或 `from=末条 timestamp`（秒级），要防同秒多条造成重复/跳过。
4. 列表无武器分类，`sub_type` 不是槽位——这是最容易写错的一处。
5. 「历史成交」不可回补，想存就得自己持续采。

---

## 7. 实测结果（2026-11-29 16:40，真实 public key）

脚本：`scripts/probe-auctionhouse.mjs`（key 只存内存、输出全部脱敏）。

| # | 原待证实项 | 实测结果 |
|---|---|---|
| 1 | `offset` 是否生效 | **静默忽略**：`offset=100` 返回与首页完全相同的内容且不报错（首条 id 两次一致） |
| 2 | `auctionhouse_delay` 单位 | **秒**，实测 `900` = 15 分钟 |
| 3 | ongoing 的 `buyer` | **对象恒存在**，是当前最高出价人（694 条中 0 条缺字段）；但 `bids=0` 的 54 条给的是 `{id:0,name:null}`，判「有无出价」要看 `bids` 或 `buyer.id > 0` |
| 4 | 无出价时的 `price` | **0**（54 条 `bids=0` 的 `price` 全为 0，不是起拍价） |
| 5 | 精确在售条数 | **688**（7 页；抓取 694，跨页重复 6 条） |
| 6 | `from` 是开区间还是闭区间 | **闭区间**：`from=T` 时 T 那一条会再次返回 → 必须按 id 去重 |

### 7.1 六个此前未预料的字段事实

1. **拍卖行混有非装备**：Weapon 530 / Armor 156 / **Clothing 5 / Collectible 3**。后两类走 `AuctionHouseStackableItem`，**没有 `stats` / `bonuses` / `rarity` 键**（是缺键，不是 null）。实现必须先按 `item.type` 过滤。
2. **`rarity` 会出现缺键**：yellow 563 / orange 103 / red 17 / null 3 / **缺键 8**（正是上面 8 条非装备）。
3. **`bonuses` 长度分布**：1 条 659、2 条 24、0 条 3。**双 bonus 仅占 3.5%**——这解释了为什么橙/红也常常只有一条。
4. **`quality` 普遍超 100%**：483/686 大于 100%，最大 **299.57**；8 条缺失（同非装备）。
5. **`price` 会超 int32**：实测最大 5,450,000,001，超出 openapi 声明的 `int32`。实现按 JS safe integer 处理。
6. **全量严格升序**：688 条跨 7 页无一处违反「结束时间升序」。

### 7.2 快照是冻结的（对刷新设计影响最大）

首次观察时该快照**已生成 20.8 分钟**（`now - auctionhouse_timestamp = 1249s`，远超 openapi 声明的 15 分钟缓存），2 分钟后的复查仍是同一份：`auctionhouse_timestamp` 未变，首条的 `price` / `bids` 亦完全一致；追加 `&timestamp=<now>` 也无法强制刷新。

**结论**：ongoing 是一个**全局冻结快照**，手动刷新很可能拿回同一份数据。UI 必须显示「数据截至 HH:MM」，并在快照未变时明确提示「数据未更新」，而不是假装刷新成功。

### 7.3 物品目录

- `cat=All` 1509 条，`details` **全部为 null**（确认不能用于建映射）。
- `cat=Primary` 42 / `Secondary` 40 / `Melee` 74 / `Temporary` 29，`details.category` 与类目一致。
- **`cat=Armor` 与 `cat=Defensive` 返回同一批 74 条**，都带 `coverage` —— 用哪个都行。
- `/torn/{ids}/items` 批量取详情正常（3 个 id 全返回 `details`）。
- 护甲 `coverage` 形如 `[{Full Body:14.41},{Hand:100},{Arm:0.78}]`，是**覆盖率分布**，无法还原成单一部位。

### 7.4 仍未证实

- **游戏内 `start` 与 API 顺序是否逐条对齐**：需人工比对 `sort=ASC` 前 10 条与 `amarket.php#itemtab=weapons&start=0` 前 10 行（item name + 结束时间）。
- **快照刷新周期**：20 分钟内未变，需要更长观察才能确定节奏。
- **v1 是否真无 auctionhouse**：三条间接证据一致指向「没有」，未做直接请求验证（工程上已放弃 v1）。

---

## 8. 对架构的直接影响

1. **纯静态 SPA 成立**：CORS 已实测开放；key 走 `Authorization: ApiKey` 头并只存 `localStorage`，不经过任何后端。

2. **一次请求拿全筛选字段，不需要 N+1**：bonus 类型/数值、rarity、quality、当前价、出价数、结束时间、卖家都在 `/v2/market/auctionhouse` 的列表响应里。实测全量 **688 条 / 7 页 / 8 次请求**，远低于配额。

3. **时间基准（已纠正）**：剩余时间用 **listing 的 `timestamp` 减真实本地时钟**，不要用 `auctionhouse_timestamp` 当"现在"。后者只用于展示「数据截至 HH:MM」，实测它可能已滞后 20 分钟以上；`auctionhouse_delay=900`（秒）只作为"API 另有 15 分钟可见性延迟"的说明展示。

4. **武器分类要多一次目录 join，且必须内置缓存**：启动拉 4 次 `/v2/torn/items?cat=Primary|Secondary|Melee|Temporary` 建 `itemId → category` 映射（静态数据，存 localStorage，不设 TTL）；`cat=All` 拿不到 category，别用。护甲目录 `cat=Armor` 与 `cat=Defensive` 等价（实测同一批 74 条）。类别枚举有 4 个值（含 `Temporary`），UI 只露 3 个，模型留 4 个。

5. **跳转是近似但有界，且必须排除已结束条目**：公式 `start = floor(该类型内、排除已结束后的升序下标 / 10) * 10`。实测到期速率约 **4.15 条/小时**（688 条 / 6.9 天跨度），20 分钟数据延迟内约 1.4 条到期，漂移通常**不到半页**；仍须在刷新后重算，因为快照一旦更新下标整体变化。

6. **数据模型按"数组 + 可缺键"设计**：`bonuses` 长度 0–2（双 bonus 仅 3.5%）；`rarity` 可能为 `yellow|orange|red|null` **或缺键**；`stats.quality` 是 float 且 70% 的条目 >100%（最大实测 299.57）；`price` 会超 int32（实测 54.5 亿）。**非装备条目（Clothing/Collectible）三个字段全部缺键**，必须先按 `item.type === 'Weapon' | 'Armor'` 过滤，否则筛选与统计都会崩。
