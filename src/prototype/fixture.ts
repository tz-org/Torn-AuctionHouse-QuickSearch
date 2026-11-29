// PROTOTYPE 数据源：真实快照裁剪，时间轴按本次加载重锚。
// 成型后本文件整体废弃，由领域核心的「原始响应 → 快照条目」取代。
import raw from './fixtures/listings.json'

export type Rarity = 'yellow' | 'orange' | 'red' | null
export type RarityFilter = 'yellow' | 'orange' | 'red' | 'none'
export type SlotCategory = 'Primary' | 'Secondary' | 'Melee' | 'Temporary'
export type Kind = 'Weapon' | 'Armor'
export type CombatStat = 'damage' | 'accuracy' | 'armor'

export interface Bonus {
  type: string
  value: number
  description: string
}

export interface PlayerRef {
  id: number
  name: string
}

export interface Listing {
  id: number
  itemId: number
  uid: number
  name: string
  kind: Kind
  subType: string | null
  slot: SlotCategory | null
  rarity: Rarity
  bonuses: Bonus[]
  quality: number
  stats: { damage: number | null; accuracy: number | null; armor: number | null }
  price: number
  bids: number
  seller: PlayerRef
  /** 当前最高出价人；bids 为 0 时没有最高出价人（API 会给 {id:0,name:null}，fixture 归一为 null）。 */
  buyer: PlayerRef | null
  endTime: number
}

/** 装备类型决定看哪几项战斗数值：武器看 damage / accuracy，护甲只有 armor。 */
export const COMBAT_STATS: Record<Kind, CombatStat[]> = {
  Weapon: ['damage', 'accuracy'],
  Armor: ['armor'],
}

export const SOURCE = raw.source

const FETCHED_AT = Math.floor(new Date(raw.source.fetchedAt).getTime() / 1000)
/** 抓取那一刻，快照已经生成了多久。原型保留这段真实的数据年龄。 */
export const AGE_AT_LOAD = Math.max(0, FETCHED_AT - raw.source.snapshotAt)

/**
 * 快照里的绝对时间在原型里不可直接使用：冻结快照会被时间追上，全部变成已结束。
 * 因此把快照时刻重锚到「本次加载 - 抓取时的数据年龄」，每条结束时间按相对偏移平移：
 * 数据年龄仍然真实（页头显示「数据截至 … · 28 分钟前」），剩余时间也照常走动。
 */
export const SESSION_ANCHOR = Math.floor(Date.now() / 1000)
export const SNAPSHOT_AT = SESSION_ANCHOR - AGE_AT_LOAD

export const LISTINGS: Listing[] = (raw.listings as unknown as Listing[]).map((l) => ({
  ...l,
  endTime: SNAPSHOT_AT + (l.endTime - raw.source.snapshotAt),
}))

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b))
}

/** 名称补全候选按页拆分：武器页只给武器名，护甲页只给护甲名，避免选出必然空结果的名称。 */
export const ITEM_NAMES_BY_KIND: Record<Kind, string[]> = {
  Weapon: uniqueSorted(LISTINGS.filter((l) => l.kind === 'Weapon').map((l) => l.name)),
  Armor: uniqueSorted(LISTINGS.filter((l) => l.kind === 'Armor').map((l) => l.name)),
}

/** bonus 类型池同样按页拆分：护甲只有 Impassable 这一类，不该看到武器的 30 种。 */
export const BONUS_TYPES_BY_KIND: Record<Kind, string[]> = {
  Weapon: uniqueSorted(LISTINGS.filter((l) => l.kind === 'Weapon').flatMap((l) => l.bonuses.map((b) => b.type))),
  Armor: uniqueSorted(LISTINGS.filter((l) => l.kind === 'Armor').flatMap((l) => l.bonuses.map((b) => b.type))),
}

export const KIND_OPTIONS: Array<{ value: Kind; label: string }> = [
  { value: 'Weapon', label: '武器' },
  { value: 'Armor', label: '护甲' },
]

export function kindLabel(kind: Kind): string {
  return kind === 'Weapon' ? '武器' : '护甲'
}

export const SLOT_OPTIONS: SlotCategory[] = ['Primary', 'Secondary', 'Melee']

export const RARITY_OPTIONS: Array<{ value: RarityFilter; label: string }> = [
  { value: 'yellow', label: 'yellow' },
  { value: 'orange', label: 'orange' },
  { value: 'red', label: 'red' },
  { value: 'none', label: '无' },
]

/** 按页面类型取列表，按结束时间升序（与 API 顺序一致）。 */
export function listingsOfKind(kind: Kind): Listing[] {
  return LISTINGS.filter((l) => l.kind === kind).sort((a, b) => a.endTime - b.endTime || a.id - b.id)
}
