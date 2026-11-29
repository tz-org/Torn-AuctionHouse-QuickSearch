# Torn 拍卖行筛选器

一个纯前端页面：用访客自己的 Torn API key 拉取拍卖行在售条目，按装备的各项属性联合筛选，并按结束时间排序。

## 用字规则

**游戏原有名词一律保留英文原文，不翻译。** 具体包括 `quality`、`bonuses`、`rarity`、`damage`、`accuracy`、`armor`，以及 `bonus` 的类型名（Quicken、Blood Lust 等）。界面语言是中文，这些词作为专有名词直接嵌在中文句子里（例：「按 rarity 筛选」「quality 区间」「armor 45.41」），代码标识符同理。不要出现「品质」「加成」「稀有度」「词条」「伤害值」「护甲值」这类译名。

`price` 等数值字段展示时使用千位分隔符（`27,000,001`），不做缩写（不写成 `27M`）。

## Language

**拍卖条目（Listing）**：
拍卖行上的一次挂牌，包含卖家、当前最高出价、出价次数、结束时间，以及一件具体物品。
_Avoid_: 拍卖、商品、记录

**物品实例（Item Instance）**：
一次挂牌对应的那一件具体装备，以 `uid` 标识。同名的两把武器是两个不同的实例。
_Avoid_: 物品、道具

**非装备条目（Stackable Listing）**：
拍卖行里按普通物品（而非实例）拍卖的条目，只有名称与类型，没有 `quality`、`bonuses` 与 `rarity`。
_Avoid_: 杂物、其他物品

**槽位（Category）**：
武器在装备栏中的归属，恰好四个取值：Primary（主手）、Secondary（副手）、Melee（近战）、Temporary（临时）。
_Avoid_: 类型、武器类型

**伤害类型（Sub-type）**：
武器的攻击方式分类（Rifle、SMG、Pistol、Clubbing 等共 11 个）。与槽位是多对一关系，不能由它推导槽位。
_Avoid_: 武器类型、子类型、分类

**rarity**：
物品的品级：`yellow`（Superior）、`orange`（Epic）、`red`（Legendary）；没有 bonus 时为 `null`。它描述 bonus 的**等级**，不描述 bonus 的**数量**——`yellow` 恒为 1 条，`orange` / `red` 为 1 或 2 条。
_Avoid_: 稀有度、颜色、等级、品质

**bonuses**：
物品上的附加效果数组，长度 0–2，每条由类型（如 Quicken）与数值（如 63）组成。**同一件物品的两条 bonus 类型必然不同**，这是游戏规则，不是数据巧合。
_Avoid_: 加成、词条、属性、buff

**bonus 条件（Bonus Condition）**：
筛选器中的一行「类型 + 数值区间」。判定方式是「物品的 bonuses 中存在一条与之匹配」，与它在数组中的位置无关。0 到 2 行，多行之间是 AND。
_Avoid_: Bonus1、Bonus2、槽位、第几条

**bonus 集合条件（Bonus Set Condition）**：
筛选器中的一组 bonus 类型，判定方式是「物品的 bonuses 中至少有一条类型属于该集合」。与 bonus 条件之间是 AND。
_Avoid_: 多选、任一、OR 条件

**quality**：
装备相对同款基准的强化程度，浮点百分比，可以超过 100%（实测最大 299.57）。武器与护甲都有。
_Avoid_: 品质、品级

**price**：
拍卖的当前最高出价。无人出价时为 `0`（不是起拍价），数值可超过 int32（实测最大 54.5 亿），按 JS safe integer 处理。
_Avoid_: 价格、金额、出价（`出价次数` 才对应 `bids`）

**最高出价人（Highest Bidder）**：
当前出价最高的玩家，对应 API 的 `buyer`。无人出价时为 `null`（API 返回 `{id:0,name:null}`，领域层归一为 null）。条目上同时展示卖家与最高出价人，两个名字都链接到 `profiles.php?XID=<id>`。
_Avoid_: 买家、bidder、中标者

**战斗数值（Combat Stats）**：
武器的 `damage` 与 `accuracy`、护甲的 `armor`。三者互斥：武器只有前两项，护甲只有 `armor`，缺的那项是 `null`。
_Avoid_: 属性、伤害值、护甲值、命中率

**快照（Snapshot）**：
一次拉取得到的在售全集，附带它的生成时刻。同一份快照可能被反复返回而内容不变。
_Avoid_: 缓存、数据、结果集

**数据年龄（Data Age）**：
从快照生成时刻到当前时刻的间隔。它只描述数据有多旧，与某条拍卖还剩多久无关。
_Avoid_: 延迟、滞后

**剩余时间（Time Left）**：
拍卖结束时刻减去当前时刻。为负即视为已结束。
_Avoid_: 倒计时（那是它的展示形式）

**已结束（Expired）**：
结束时刻早于当前时刻的条目。默认不显示，且不计入跳转偏移。
_Avoid_: 过期、失效

**跳转偏移（Start Offset）**：
游戏内拍卖行列表的行偏移量，每页 10 行，按结束时间升序，只在同一槽位类型（武器页 / 护甲页）内部计数。
_Avoid_: 页码、页索引

**物品目录（Item Catalog）**：
物品类型的静态清单，提供每种武器的槽位归属与每种护甲的覆盖范围。变化极慢，长期缓存，不设过期。
_Avoid_: 物品表、字典
