// PROTOTYPE 数据源：真实快照裁剪，时间轴按本次加载重锚。
// 成型后本文件整体废弃，由领域核心的「原始响应 → 快照条目」取代。
import raw from './fixtures/listings.json'

export type Rarity = 'yellow' | 'orange' | 'red' | null
export type RarityFilter = 'yellow' | 'orange' | 'red' | 'none'
export type SlotCategory = 'Primary' | 'Secondary' | 'Melee' | 'Temporary'
export type Kind = 'Weapon' | 'Armor'

export interface Bonus {
  type: string
  value: number
  description: string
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
  seller: { id: number; name: string }
  endTime: number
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

export const BONUS_TYPES: string[] = [...new Set(LISTINGS.flatMap((l) => l.bonuses.map((b) => b.type)))].sort(
  (a, b) => a.localeCompare(b),
)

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
