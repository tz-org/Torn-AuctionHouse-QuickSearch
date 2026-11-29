// 领域类型：与 spec 的「数据契约」逐字对应，纯类型、无依赖。
export type Rarity = 'yellow' | 'orange' | 'red' | null
export type RarityFilter = 'yellow' | 'orange' | 'red' | 'none'
/** 槽位枚举的单一真相源；类型与运行时校验都从这里派生。 */
export const SLOT_CATEGORIES = ['Primary', 'Secondary', 'Melee', 'Temporary'] as const
export type SlotCategory = (typeof SLOT_CATEGORIES)[number]
export type Kind = 'Weapon' | 'Armor'
export type CombatStat = 'damage' | 'accuracy' | 'armor'

export interface Bonus {
  type: string
  value: number
}

export interface PlayerRef {
  id: number
  name: string
}

export interface CombatStats {
  damage: number | null
  accuracy: number | null
  armor: number | null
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
  stats: CombatStats
  price: number
  bids: number
  seller: PlayerRef
  /** 当前最高出价人；无人出价时为 null。 */
  buyer: PlayerRef | null
  endTime: number
}

export interface BonusCondition {
  type: string
  min: number | null
  max: number | null
}

export interface FilterCriteria {
  names: string[]
  slots: SlotCategory[]
  rarities: Array<Rarity>
  /** 0–2 行，行间 AND。 */
  bonusConditions: BonusCondition[]
  /** 命中任一，与 bonusConditions 之间是 AND。 */
  bonusSet: string[]
  qualityMin: number | null
  qualityMax: number | null
}

export interface Snapshot {
  listings: Listing[]
  /** unix 秒，来自 auctionhouse_timestamp。 */
  generatedAt: number
}
